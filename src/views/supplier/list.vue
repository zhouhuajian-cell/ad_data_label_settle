<template>
  <div class="summary-page">
    <!-- 顶部总览与筛选合一：告别多层标题堆叠 -->
    <section class="hero-bar animate-fade-up">
      <div class="hero-left">
        <div class="hero-title-row">
          <h2 class="hero-title">结算数据总览</h2>
          <el-tooltip
            content="金额优先取统结方提交金额；未走统结环节的取应付金额；已结算 = 流程全部通过；海外采集单独统计"
            placement="bottom"
          >
            <span class="rule-pill">
              <el-icon><InfoFilled /></el-icon>
              <span>统计口径</span>
            </span>
          </el-tooltip>
          <span v-if="lastUpdated" class="updated-at">更新于 {{ lastUpdated }}</span>
        </div>
        <div class="hero-metrics">
          <div class="hero-metric">
            <span class="hm-label">合计结算金额</span>
            <span class="hm-val money">¥{{ formatMoney(animatedTotalAmount) }}</span>
          </div>
          <div class="hm-divider" />
          <div class="hero-metric">
            <span class="hm-label">总单据</span>
            <span class="hm-val">{{ Math.round(animatedTotalBills) }} <small>单</small></span>
          </div>
          <div class="hm-divider" />
          <div class="hero-metric">
            <span class="hm-label">总体完成度</span>
            <span class="hm-val accent">{{ totalSettleRate }}<small>%</small></span>
          </div>
          <div class="hm-divider" />
          <div class="hero-metric">
            <span class="hm-label">里程异常</span>
            <span class="hm-val" :class="mileageAbnormalCount ? 'danger' : 'safe'">
              {{ mileageAbnormalCount }} <small>项</small>
            </span>
          </div>
        </div>
      </div>

      <div class="hero-filters">
        <el-select
          v-model="filters.projectId"
          placeholder="全部项目"
          clearable
          filterable
          class="fl-select"
          @change="load"
        >
          <el-option v-for="p in projectOptions" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-select
          v-model="filters.period"
          placeholder="全部周期"
          clearable
          class="fl-select-sm"
          @change="load"
        >
          <el-option v-for="p in periodOptions" :key="p" :label="p" :value="p" />
        </el-select>
        <el-button
          v-if="hasActiveFilter"
          text
          type="info"
          class="reset-btn"
          @click="resetFilters"
        >
          重置
        </el-button>
        <el-button
          type="primary"
          :icon="Refresh"
          :loading="loading"
          @click="load"
        >
          刷新
        </el-button>
      </div>
    </section>

    <!-- 现代分段胶囊 Tab：国内 / 海外 / 里程 -->
    <div class="segment-wrap animate-fade-up stagger-1">
      <div class="segment-tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.name"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.name"
          class="seg-btn"
          :class="{ active: activeTab === tab.name }"
          @click="activeTab = tab.name"
        >
          <span class="seg-dot" :style="{ background: tab.accent }" />
          <span class="seg-text">{{ tab.label }}</span>
          <span class="seg-badge" :class="tab.badgeClass">{{ tab.badge }}</span>
        </button>
      </div>
      <div v-if="activeTabMeta.sub" class="segment-sub">{{ activeTabMeta.sub }}</div>
    </div>

    <!-- 主内容区：平滑过渡 + 加载遮罩 -->
    <div v-loading="loading && !initialized" element-loading-text="正在加载仪表盘数据..." class="dash-content">
      <transition name="panel-switch" mode="out-in">
        <SettlementGroupPanel
          v-if="activeTab === 'domestic'"
          key="domestic"
          title="国内结算"
          accent="#3d63dd"
          dimension="costCenter"
          :data="groups.domestic || {}"
        />
        <SettlementGroupPanel
          v-else-if="activeTab === 'overseas'"
          key="overseas"
          title="海外数据采集"
          accent="#0e9f6e"
          dimension="project"
          :data="groups.overseas || {}"
        />
        <MileageReconciliationPanel
          v-else
          key="mileage"
          :data="mileage"
          :period="filters.period"
          :periods="periodOptions"
          @update:period="onMileagePeriodChange"
        />
      </transition>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { Refresh, InfoFilled } from '@element-plus/icons-vue'
import { settlementSummaryApi, mileageReconciliationApi } from '@/api/finance'
import { listProjectOptionsApi } from '@/api/projects'
import { formatMoney } from '@/utils/constants'
import { useCountUp } from '@/composables/useCountUp'
import SettlementGroupPanel from './components/SettlementGroupPanel.vue'
import MileageReconciliationPanel from './components/MileageReconciliationPanel.vue'

const activeTab = ref('domestic')
const filters = reactive({ projectId: null, period: '' })
const projectOptions = ref([])
const periodOptions = ref([])
const groups = ref({ domestic: {}, overseas: {} })
const mileage = ref({ rows: [], summary: {}, threshold: 30, source: '' })
const loading = ref(false)
const initialized = ref(false)
const lastUpdated = ref('')

const domesticBillCount = computed(() => groups.value.domestic?.totals?.billCount || 0)
const overseasBillCount = computed(() => groups.value.overseas?.totals?.billCount || 0)
const mileageAbnormalCount = computed(() => mileage.value?.summary?.abnormal || 0)

const totalAmount = computed(() =>
  (Number(groups.value.domestic?.totals?.amount) || 0) +
  (Number(groups.value.overseas?.totals?.amount) || 0)
)
const totalSettledAmount = computed(() =>
  (Number(groups.value.domestic?.totals?.settledAmount) || 0) +
  (Number(groups.value.overseas?.totals?.settledAmount) || 0)
)
const totalBills = computed(() => domesticBillCount.value + overseasBillCount.value)
const totalSettleRate = computed(() =>
  totalAmount.value > 0 ? Math.round((totalSettledAmount.value / totalAmount.value) * 100) : 0
)

const animatedTotalAmount = useCountUp(totalAmount, { duration: 700 })
const animatedTotalBills = useCountUp(totalBills, { duration: 600 })

const hasActiveFilter = computed(() => Boolean(filters.projectId || filters.period))

const tabs = computed(() => [
  {
    name: 'domestic',
    label: '国内结算',
    sub: '标准供应商 / 独立结算（非海外采集账号）',
    accent: '#3d63dd',
    badge: `${domesticBillCount.value} 单`,
    badgeClass: ''
  },
  {
    name: 'overseas',
    label: '海外数据采集',
    sub: '按地区统计（欧洲 / 东南亚 / 南美洲）',
    accent: '#0e9f6e',
    badge: `${overseasBillCount.value} 单`,
    badgeClass: ''
  },
  {
    name: 'mileage',
    label: '里程结算校对',
    sub: '结算金额 ÷ 当月 2M 里程，阈值 ≤ ¥30/km',
    accent: mileageAbnormalCount.value ? '#d64550' : '#7c5cf0',
    badge: mileageAbnormalCount.value ? `异常 ${mileageAbnormalCount.value}` : '≤30 元/km',
    badgeClass: mileageAbnormalCount.value ? 'danger' : ''
  }
])

const activeTabMeta = computed(() => tabs.value.find(t => t.name === activeTab.value) || {})

// 切 Tab 时等 transition 完成后触发 resize，确保 ECharts 拿到真实宽度
watch(activeTab, async () => {
  await nextTick()
  setTimeout(() => window.dispatchEvent(new Event('resize')), 120)
  setTimeout(() => window.dispatchEvent(new Event('resize')), 280)
})

function formatClock (d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

async function onMileagePeriodChange (v) {
  filters.period = v || ''
  await load()
}

async function resetFilters () {
  filters.projectId = null
  filters.period = ''
  await load()
}

async function load () {
  loading.value = true
  try {
    const params = { projectId: filters.projectId, period: filters.period }
    const [sr, mr] = await Promise.allSettled([
      settlementSummaryApi(params),
      mileageReconciliationApi(params)
    ])
    if (sr.status === 'fulfilled') {
      const d = sr.value.data || {}
      groups.value = { domestic: d.groups?.domestic || {}, overseas: d.groups?.overseas || {} }
      if (!periodOptions.value.length) {
        periodOptions.value = (d.periods || []).map(p => p.period).filter(p => p && p !== '未填周期')
      }
    } else {
      groups.value = { domestic: {}, overseas: {} }
    }
    if (mr.status === 'fulfilled') {
      mileage.value = mr.value.data || { rows: [], summary: {}, threshold: 30, source: '' }
    } else {
      mileage.value = { rows: [], summary: {}, threshold: 30, source: '' }
    }
    lastUpdated.value = formatClock()
  } finally {
    loading.value = false
    initialized.value = true
  }
}

onMounted(async () => {
  try {
    const { data } = await listProjectOptionsApi()
    projectOptions.value = data || []
  } catch { /* 忽略 */ }
  await load()
})
</script>

<style scoped>
.summary-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 顶部总览 Hero 栏 */
.hero-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 20px 24px;
  border-radius: var(--radius-lg, 14px);
  background:
    radial-gradient(600px circle at 0% 0%, rgba(61, 99, 221, 0.08), transparent 60%),
    radial-gradient(480px circle at 100% 100%, rgba(14, 159, 110, 0.06), transparent 60%),
    #ffffff;
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
}
.hero-left {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.hero-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.hero-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-1);
  letter-spacing: 0.2px;
}
.rule-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--primary);
  background: var(--primary-bg);
  border: 1px solid var(--primary-border);
  cursor: help;
  transition: background 0.18s ease;
}
.rule-pill:hover { background: #dfe8fc; }
.updated-at {
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.hero-metrics {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}
.hero-metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hm-label {
  font-size: 12px;
  color: var(--text-3);
}
.hm-val {
  font-size: 21px;
  font-weight: 700;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}
.hm-val small {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-3);
  margin-left: 2px;
}
.hm-val.accent { color: var(--primary); }
.hm-val.safe { color: var(--success); }
.hm-val.danger { color: var(--danger); }
.hm-divider {
  width: 1px;
  height: 28px;
  background: var(--border);
}

.hero-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fl-select { width: 200px; }
.fl-select-sm { width: 145px; }
.reset-btn { padding: 0 6px; }

/* 现代分段胶囊导航 */
.segment-wrap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.segment-tabs {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px;
  background: #e9edf4;
  border-radius: 12px;
  border: 1px solid rgba(23, 28, 38, 0.04);
}
.seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: none;
  background: transparent;
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-2);
  cursor: pointer;
  transition: all 0.22s var(--ease-out);
}
.seg-btn:hover {
  color: var(--text-1);
  background: rgba(255, 255, 255, 0.55);
}
.seg-btn.active {
  background: #ffffff;
  color: var(--text-1);
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(23, 28, 38, 0.08);
}
.seg-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  transition: transform 0.2s var(--ease-spring);
}
.seg-btn.active .seg-dot { transform: scale(1.2); }
.seg-badge {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-3);
  background: var(--tag-bg);
  border-radius: 999px;
  padding: 1px 8px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.seg-btn.active .seg-badge {
  background: var(--primary-bg);
  color: var(--primary);
}
.seg-badge.danger {
  color: var(--danger) !important;
  background: var(--danger-bg) !important;
}
.segment-sub {
  font-size: 12.5px;
  color: var(--text-3);
}

.dash-content {
  min-height: 280px;
}

@media (max-width: 1180px) {
  .hero-bar { padding: 16px; }
  .fl-select, .fl-select-sm { width: 100%; }
  .hero-filters { width: 100%; }
  .hm-divider { display: none; }
  .segment-tabs { width: 100%; overflow-x: auto; }
}
</style>
