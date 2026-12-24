<template>
  <div class="group-panel">
    <div class="group-head">
      <span class="group-dot" :style="{ background: accent }"></span>
      <span class="group-title">{{ title }}</span>
      <span class="group-sub">{{ subtitle }}</span>
      <span class="group-sum">累计 ¥{{ formatMoney(totals.amount) }} · {{ totals.billCount }} 单</span>
    </div>

    <el-card v-if="!hasData" shadow="never" class="empty-card">
      <el-empty :image-size="64" :description="`暂无${title}数据`" />
    </el-card>

    <template v-else>
      <!-- 顶部：本组累积结算指标 -->
      <div class="stat-row">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">累计结算金额</div>
          <div class="stat-num">¥{{ formatMoney(totals.amount) }}</div>
          <div class="stat-sub">
            已结算 ¥{{ formatMoney(totals.settledAmount) }} · 在途 ¥{{ formatMoney(totals.pendingAmount) }}
          </div>
        </el-card>
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">结算完成度</div>
          <div class="stat-num">{{ totals.settleRate }}%</div>
          <el-progress :percentage="Math.min(totals.settleRate, 100)" :show-text="false" :stroke-width="8" />
          <div class="stat-sub">{{ totals.settledCount }} 单已通过 / {{ totals.billCount }} 单</div>
        </el-card>
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">供应商</div>
          <div class="stat-num">{{ totals.supplierCount }} <span class="unit">家</span></div>
          <div class="stat-sub">在途 {{ totals.pendingCount }} 单 · 驳回 {{ totals.rejectedCount }} 单</div>
        </el-card>
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">{{ metricLabel }}</div>
          <div class="stat-num">{{ metricCount }} <span class="unit">个</span></div>
          <div class="stat-sub">金额合计 ¥{{ formatMoney(metricAmount) }}</div>
        </el-card>
      </div>

      <!-- 图表：金额分布（国内按成本中心 / 海外按项目）+ 按供应商分布 -->
      <div class="chart-row">
        <el-card shadow="never" class="chart-card">
          <template #header><span class="card-title">{{ pieTitle }}</span></template>
          <div ref="pieRef" class="chart-box"></div>
        </el-card>
        <el-card shadow="never" class="chart-card">
          <template #header><span class="card-title">{{ barTitle }}</span></template>
          <div ref="barRef" class="chart-box"></div>
        </el-card>
      </div>

      <!-- 明细表：同一时间只展示一张，减少数字堆叠 -->
      <el-card shadow="never" class="table-card">
        <template #header>
          <div class="table-head">
            <span class="card-title">{{ tableTitle }}</span>
            <el-radio-group v-model="tableMode" size="small">
              <el-radio-button v-if="isProjectDimension" value="project">项目金额分布</el-radio-button>
              <el-radio-button v-else value="costCenter">成本中心金额分布</el-radio-button>
              <el-radio-button value="supplier">供应商结算明细</el-radio-button>
            </el-radio-group>
          </div>
        </template>

        <!-- 供应商结算明细 -->
        <el-table v-if="tableMode === 'supplier'" :data="suppliers" border size="small" :default-sort="{ prop: 'amount', order: 'descending' }">
          <el-table-column label="供应商" prop="supplierName" min-width="130" fixed="left" />
          <el-table-column label="单据数" prop="billCount" width="90" align="right" />
          <el-table-column label="已通过 / 在途" width="120" align="right">
            <template #default="s">{{ s.row.settledCount }} / {{ s.row.pendingCount }}</template>
          </el-table-column>
          <el-table-column label="累计金额" width="130" align="right" sortable prop="amount">
            <template #default="s"><b>¥{{ formatMoney(s.row.amount) }}</b></template>
          </el-table-column>
          <el-table-column label="已结算" width="125" align="right">
            <template #default="s">¥{{ formatMoney(s.row.settledAmount) }}</template>
          </el-table-column>
          <el-table-column label="在途" width="120" align="right">
            <template #default="s">¥{{ formatMoney(s.row.pendingAmount) }}</template>
          </el-table-column>
          <el-table-column label="完成度" width="130">
            <template #default="s">
              <el-progress :percentage="Math.min(s.row.settleRate, 100)" :stroke-width="6" :text-inside="true" />
            </template>
          </el-table-column>
          <el-table-column label="结算周期" min-width="150" show-overflow-tooltip>
            <template #default="s">{{ s.row.periods.length ? s.row.periods.join('、') : '—' }}</template>
          </el-table-column>
          <el-table-column label="项目" min-width="150" show-overflow-tooltip>
            <template #default="s">{{ s.row.projects.length ? s.row.projects.join('、') : '—' }}</template>
          </el-table-column>
        </el-table>

        <!-- 海外：项目金额分布 -->
        <el-table v-else-if="isProjectDimension" :data="projectRows" border size="small">
          <el-table-column label="项目" prop="shortName" min-width="120" />
          <el-table-column label="金额" width="140" align="right" sortable prop="amount">
            <template #default="s">¥{{ formatMoney(s.row.amount) }}</template>
          </el-table-column>
          <el-table-column label="金额占比" width="110" align="right">
            <template #default="s">{{ s.row.amountPercent }}%</template>
          </el-table-column>
          <el-table-column label="涉及单据" prop="billCount" width="100" align="right" />
          <el-table-column label="涉及供应商" prop="supplierCount" width="110" align="right" />
          <el-table-column label="金额分布" min-width="180">
            <template #default="s">
              <el-progress :percentage="s.row.amountPercent" :stroke-width="10" />
            </template>
          </el-table-column>
        </el-table>

        <!-- 国内：成本中心金额分布 -->
        <el-table v-else :data="costCenters" border size="small">
          <el-table-column label="成本中心" prop="name" min-width="120" />
          <el-table-column label="金额" width="130" align="right" sortable prop="amount">
            <template #default="s">¥{{ formatMoney(s.row.amount) }}</template>
          </el-table-column>
          <el-table-column label="金额占比" width="110" align="right">
            <template #default="s">{{ s.row.amountPercent }}%</template>
          </el-table-column>
          <el-table-column label="平均比例" width="100" align="right">
            <template #default="s">{{ s.row.avgRatio }}%</template>
          </el-table-column>
          <el-table-column label="涉及单据" prop="billCount" width="100" align="right" />
          <el-table-column label="涉及供应商" prop="supplierCount" width="110" align="right" />
          <el-table-column label="金额分布" min-width="180">
            <template #default="s">
              <el-progress :percentage="s.row.amountPercent" :stroke-width="10" />
            </template>
          </el-table-column>
        </el-table>

        <el-empty v-if="tableEmpty" :image-size="70" :description="tableEmptyText" />
      </el-card>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import { formatMoney } from '@/utils/constants'

const props = defineProps({
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  accent: { type: String, default: '#3d63dd' },
  // costCenter：金额按成本中心分布（国内）；project：金额按项目分布（海外：上研 / 汉桐 / 莱斯博）
  dimension: { type: String, default: 'costCenter' },
  data: { type: Object, default: () => ({}) }
})

const EMPTY_TOTALS = {
  amount: 0, settledAmount: 0, pendingAmount: 0, settleRate: 0, billCount: 0,
  settledCount: 0, pendingCount: 0, rejectedCount: 0, supplierCount: 0, costCenterCount: 0
}
const totals = computed(() => ({ ...EMPTY_TOTALS, ...(props.data.totals || {}) }))
const suppliers = computed(() => props.data.suppliers || [])
const supplierCostCenters = computed(() => props.data.supplierCostCenters || [])
const costCenters = computed(() => props.data.costCenters || [])
const projects = computed(() => props.data.projects || [])
const hasData = computed(() => (totals.value.billCount || 0) > 0)
const costCenterTotal = computed(() => costCenters.value.reduce((s, x) => s + (Number(x.amount) || 0), 0))
const isProjectDimension = computed(() => props.dimension === 'project')

// 海外项目名很长（如「汉桐拉美四国数据采集」），图表/表格展示短名：上研 / 汉桐 / 莱斯博
function shortProjectName (name) {
  const raw = String(name || '').trim()
  if (!raw) return '未归属项目'
  const short = raw
    .replace(/海外数据采集$|海外采集$|拉美四国数据采集$|四国数据采集$|数据采集$/, '')
    .trim()
  return short || raw
}

const projectRows = computed(() => {
  const total = projects.value.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  return projects.value.map(p => ({
    ...p,
    shortName: shortProjectName(p.projectName),
    amount: Number(p.amount) || 0,
    amountPercent: total > 0 ? Number(((Number(p.amount) || 0) / total * 100).toFixed(2)) : 0
  }))
})

const pieTitle = computed(() => (isProjectDimension.value ? '按项目金额分布' : '成本中心金额分布'))
const barTitle = computed(() => (isProjectDimension.value ? '按项目分布（已结 / 未结）' : '按供应商分布'))
const detailTitle = computed(() => (isProjectDimension.value ? '项目金额分布明细' : '成本中心金额分布明细'))
const metricLabel = computed(() => (isProjectDimension.value ? '项目' : '成本中心'))
const metricCount = computed(() => (isProjectDimension.value ? projects.value.length : totals.value.costCenterCount))
const metricAmount = computed(() => {
  if (isProjectDimension.value) return projects.value.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  return costCenterTotal.value
})

// 明细表一次只展示一张：海外默认项目分布 / 国内默认成本中心分布，可切到供应商明细
const tableMode = ref(isProjectDimension.value ? 'project' : 'costCenter')
watch(() => props.dimension, () => { tableMode.value = isProjectDimension.value ? 'project' : 'costCenter' })
const tableTitle = computed(() => {
  if (tableMode.value === 'supplier') return '供应商结算明细'
  return isProjectDimension.value ? '项目金额分布明细' : '成本中心金额分布明细'
})
const tableEmpty = computed(() => (
  tableMode.value === 'supplier' ? !suppliers.value.length
    : (isProjectDimension.value ? !projectRows.value.length : !costCenters.value.length)
))
const tableEmptyText = computed(() => (
  tableMode.value === 'supplier' ? '暂无结算数据'
    : (isProjectDimension.value ? '暂无项目数据' : '暂无成本中心数据')
))

const pieRef = ref(null)
const barRef = ref(null)
let pieChart = null
let barChart = null

function renderPie () {
  if (!pieRef.value) return
  if (!pieChart) pieChart = echarts.init(pieRef.value)
  const data = isProjectDimension.value
    ? projectRows.value.filter(x => x.amount > 0).map(x => ({ name: x.shortName, fullName: x.projectName, value: x.amount }))
    : costCenters.value.filter(x => x.amount > 0).map(x => ({ name: x.name, fullName: x.name, value: x.amount }))
  pieChart.setOption({
    tooltip: { trigger: 'item', formatter: (p) => `${(p.data && p.data.fullName) || p.name}<br/>¥${formatMoney(p.value)}（${p.percent}%）` },
    legend: { bottom: 0, type: 'scroll' },
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['50%', '44%'],
      avoidLabelOverlap: true,
      label: { formatter: '{b}\n{d}%', fontSize: 11 },
      data: data.length ? data : [{ name: '暂无数据', value: 0 }]
    }]
  }, true)
}

// 按供应商维度的柱状图：每家一根柱子，堆叠展示「已结 / 未结」（两者之和即累计金额）
function renderBar () {
  if (!barRef.value) return
  if (!barChart) barChart = echarts.init(barRef.value)
  // 海外分组：柱状图也按项目分（上研 / 汉桐 / 莱斯博），堆叠展示已结 / 未结
  if (isProjectDimension.value) {
    const rows = [...projectRows.value].sort((a, b) => (b.amount || 0) - (a.amount || 0))
    const settledP = rows.map(r => Number(r.settledAmount) || 0)
    const unsettledP = rows.map((r, i) => Math.max(0, (Number(r.amount) || 0) - settledP[i]))
    barChart.setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (ps) => {
          const i = ps[0]?.dataIndex
          const r = rows[i]
          if (!r) return ''
          return `${r.projectName}<br/>` +
            `已结 ¥${formatMoney(settledP[i])} · 未结 ¥${formatMoney(unsettledP[i])}<br/>` +
            `合计：¥${formatMoney(r.amount)}（${r.billCount} 单）`
        }
      },
      legend: { bottom: 0 },
      grid: { left: 60, right: 20, top: 20, bottom: 50 },
      xAxis: {
        type: 'category',
        data: rows.map(r => r.shortName),
        axisLabel: { fontSize: 11, interval: 0 }
      },
      yAxis: { type: 'value', axisLabel: { formatter: (v) => (v >= 10000 ? (v / 10000) + '万' : v) } },
      series: [
        { name: '已结', type: 'bar', stack: 'amount', data: settledP, itemStyle: { color: '#67c23a' }, barMaxWidth: 52 },
        { name: '未结', type: 'bar', stack: 'amount', data: unsettledP, itemStyle: { color: '#e6a23c' }, barMaxWidth: 52 }
      ]
    }, true)
    return
  }
  const rows = [...suppliers.value].sort((a, b) => (b.amount || 0) - (a.amount || 0))
  const ccRows = supplierCostCenters.value
  const settled = rows.map(r => Number(r.settledAmount) || 0)
  // 未结 = 累计 − 已结（在途与驳回都算未结，避免出现负数）
  const unsettled = rows.map((r, i) => Math.max(0, (Number(r.amount) || 0) - settled[i]))
  barChart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps) => {
        const i = ps[0]?.dataIndex
        const r = rows[i]
        if (!r) return ''
        // 按成本中心列出明细（海外按项目统计，不展示无意义的海外成本中心逐项）
        const mine = isProjectDimension.value ? [] : ccRows.filter(x => x.supplierName === r.supplierName)
        const lines = mine.map(x => {
          const un = Math.max(0, (Number(x.amount) || 0) - (Number(x.settledAmount) || 0))
          return `&nbsp;&nbsp;${x.costCenter}：¥${formatMoney(x.amount)}（已结 ¥${formatMoney(x.settledAmount)} · 未结 ¥${formatMoney(un)}）`
        })
        return `${r.supplierName}<br/>` +
          `已结 ¥${formatMoney(settled[i])} · 未结 ¥${formatMoney(unsettled[i])}<br/>` +
          `合计：¥${formatMoney(r.amount)}` +
          (lines.length ? `<br/><span style="color:#909399">按成本中心</span><br/>${lines.join('<br/>')}` : '')
      }
    },
    legend: { bottom: 0 },
    grid: { left: 60, right: 20, top: 20, bottom: 50 },
    xAxis: {
      type: 'category',
      data: rows.map(r => r.supplierName),
      axisLabel: { fontSize: 11, interval: 0, rotate: rows.length > 5 ? 30 : 0 }
    },
    yAxis: { type: 'value', axisLabel: { formatter: (v) => (v >= 10000 ? (v / 10000) + '万' : v) } },
    series: [
      { name: '已结', type: 'bar', stack: 'amount', data: settled, itemStyle: { color: '#67c23a' }, barMaxWidth: 52 },
      { name: '未结', type: 'bar', stack: 'amount', data: unsettled, itemStyle: { color: '#e6a23c' }, barMaxWidth: 52 }
    ]
  }, true)
}

function disposeCharts () {
  try { pieChart?.dispose() } catch {}
  try { barChart?.dispose() } catch {}
  pieChart = null
  barChart = null
}

async function renderAll () {
  await nextTick()
  if (!hasData.value) { disposeCharts(); return }
  renderPie()
  renderBar()
}

function handleResize () { pieChart?.resize(); barChart?.resize() }

watch(() => props.data, renderAll, { deep: true })
onMounted(async () => {
  window.addEventListener('resize', handleResize)
  await renderAll()
})
onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  disposeCharts()
})
</script>

<style scoped>
.group-panel { display: flex; flex-direction: column; gap: 16px; }
.group-head { display: flex; align-items: center; gap: 10px; padding: 2px 2px 0; }
.group-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
.group-title { font-size: 19px; font-weight: 700; color: var(--text-1); letter-spacing: 0.3px; }
.group-sub { font-size: 12.5px; color: var(--text-3); }
.group-sum { margin-left: auto; font-size: 13px; font-weight: 600; color: var(--text-2); font-variant-numeric: tabular-nums; }
.stat-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.stat-card :deep(.el-card__body) { padding: 14px 16px; }
.stat-label { font-size: 13px; color: var(--text-3); }
.stat-num { font-size: 24px; font-weight: 700; margin: 6px 0 4px; color: var(--text-1); }
.stat-num .unit { font-size: 13px; font-weight: 400; color: var(--text-3); }
.stat-sub { font-size: 12px; color: var(--text-3); margin-top: 4px; }
.chart-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
.chart-box { height: 280px; }
.card-title { font-weight: 600; }
.table-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.table-card :deep(.el-card__body) { padding-top: 8px; }
.empty-card { border-style: dashed; }
@media (max-width: 1500px) {
  .stat-row { grid-template-columns: repeat(2, 1fr); }
  .chart-row { grid-template-columns: 1fr; }
}
@media (max-width: 1180px) {
  .stat-row { grid-template-columns: 1fr; }
  .group-head { flex-wrap: wrap; }
  .group-sum { margin-left: 0; }
}
</style>
