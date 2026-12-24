<template>
  <div class="summary-page">
    <!-- 顶部筛选 -->
    <el-card shadow="never" class="filter-card">
      <div class="filter-bar">
        <el-select v-model="filters.projectId" placeholder="全部项目" clearable class="fl-select" @change="load">
          <el-option v-for="p in projectOptions" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-select v-model="filters.period" placeholder="全部结算周期" clearable class="fl-select" @change="load">
          <el-option v-for="p in periodOptions" :key="p" :label="p" :value="p" />
        </el-select>
        <el-button :icon="Refresh" @click="load">刷新</el-button>
        <span class="tip">口径：金额优先取统结方提交金额；未走统结环节的取应付金额；已结算 = 流程全部通过；海外采集单独统计</span>
      </div>
    </el-card>

    <!-- 仪表盘按主题分页：国内 / 海外 / 里程，一屏只看一块 -->
    <el-tabs v-model="activeTab" class="dash-tabs">
      <el-tab-pane name="domestic" lazy>
        <template #label>
          <span class="tab-label">国内结算 <span class="tab-badge">{{ domesticBillCount }} 单</span></span>
        </template>
        <SettlementGroupPanel
          title="国内结算"
          subtitle="标准供应商 / 独立结算（非海外采集账号）"
          accent="#3d63dd"
          dimension="costCenter"
          :data="groups.domestic || {}"
        />
      </el-tab-pane>

      <el-tab-pane name="overseas" lazy>
        <template #label>
          <span class="tab-label">海外数据采集 <span class="tab-badge">{{ overseasBillCount }} 单</span></span>
        </template>
        <SettlementGroupPanel
          title="海外数据采集"
          subtitle="持「海外数据采集(20)」身份的供应商账号 · 按项目统计"
          accent="#0e9f6e"
          dimension="project"
          :data="groups.overseas || {}"
        />
      </el-tab-pane>

      <el-tab-pane name="mileage" lazy>
        <template #label>
          <span class="tab-label">里程结算校对
            <span v-if="mileageAbnormalCount" class="tab-badge danger">异常 {{ mileageAbnormalCount }}</span>
            <span v-else class="tab-badge">≤30 元/km</span>
          </span>
        </template>
        <MileageReconciliationPanel
          :data="mileage"
          :period="filters.period"
          :periods="periodOptions"
          @update:period="onMileagePeriodChange"
        />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { settlementSummaryApi, mileageReconciliationApi } from '@/api/finance'
import { listProjectOptionsApi } from '@/api/projects'
import SettlementGroupPanel from './components/SettlementGroupPanel.vue'
import MileageReconciliationPanel from './components/MileageReconciliationPanel.vue'

const activeTab = ref('domestic')
const filters = reactive({ projectId: null, period: '' })
const projectOptions = ref([])
const periodOptions = ref([])
const groups = ref({ domestic: {}, overseas: {} })
const mileage = ref({ rows: [], summary: {}, threshold: 30, source: '' })

const domesticBillCount = computed(() => groups.value.domestic?.totals?.billCount || 0)
const overseasBillCount = computed(() => groups.value.overseas?.totals?.billCount || 0)
const mileageAbnormalCount = computed(() => mileage.value?.summary?.abnormal || 0)

// 图表在隐藏的 Tab 里初始化会得到 0 宽度而变成空白；切 Tab 时等 DOM 显示后再触发一次 resize
watch(activeTab, async () => {
  await nextTick()
  window.dispatchEvent(new Event('resize'))
  // tab 切换后布局可能还有一帧延迟，补一次 resize 确保图表拿到真实宽度
  setTimeout(() => window.dispatchEvent(new Event('resize')), 80)
})

async function onMileagePeriodChange (v) {
  filters.period = v || ''
  await load()
}

async function load () {
  const params = { projectId: filters.projectId, period: filters.period }
  const [sr, mr] = await Promise.allSettled([settlementSummaryApi(params), mileageReconciliationApi(params)])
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
}

onMounted(async () => {
  try { const { data } = await listProjectOptionsApi(); projectOptions.value = data || [] } catch { /* 忽略 */ }
  await load()
})
</script>

<style scoped>
.summary-page { display: flex; flex-direction: column; gap: 16px; }
.filter-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fl-select { width: 190px; }
.tip { font-size: 12px; color: var(--text-3); }
.dash-tabs :deep(.el-tabs__header) { margin-bottom: 16px; }
.dash-tabs :deep(.el-tabs__nav-wrap) {
  background: #fff;
  border: 1px solid var(--border-color, #e4e8f0);
  border-radius: 10px;
  padding: 0 14px;
}
.dash-tabs :deep(.el-tabs__nav-wrap::after) { display: none; }
.dash-tabs :deep(.el-tabs__item) { height: 46px; font-size: 14px; font-weight: 500; }
.dash-tabs :deep(.el-tabs__item.is-active) { font-weight: 600; }
.tab-label { display: inline-flex; align-items: center; gap: 8px; }
.tab-badge {
  font-size: 12px; font-weight: 500; color: var(--text-3);
  background: var(--surface-2, #f2f4f8); border-radius: 10px; padding: 0 8px; line-height: 20px;
}
.tab-badge.danger { color: #d03050; background: #fdecef; }
@media (max-width: 1180px) {
  .fl-select { width: 100%; }
}
</style>
