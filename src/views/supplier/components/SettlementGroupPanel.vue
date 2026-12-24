<template>
  <div class="group-panel">
    <el-card v-if="!hasData" shadow="never" class="empty-card animate-fade-up">
      <el-empty :image-size="72" :description="`暂无${title}数据`" />
    </el-card>

    <template v-else>
      <!-- 顶部：4 张现代 KPI 卡片（带语义图标、渐变强调条、滚动数字） -->
      <div class="stat-row">
        <div class="kpi-card animate-fade-up stagger-1" :style="{ '--kpi-accent': accent }">
          <div class="kpi-head">
            <span class="kpi-label">累计结算金额</span>
            <span class="kpi-icon" :style="{ background: softBg(accent), color: accent }">
              <el-icon><Wallet /></el-icon>
            </span>
          </div>
          <div class="kpi-num money">¥{{ formatMoney(animAmount) }}</div>
          <div class="kpi-sub">
            <span class="dot success" /> 已结 ¥{{ formatMoney(totals.settledAmount) }}
            <span class="sep">·</span>
            <span class="dot warning" /> 在途 ¥{{ formatMoney(totals.pendingAmount) }}
          </div>
        </div>

        <div class="kpi-card animate-fade-up stagger-2" style="--kpi-accent: #18a058">
          <div class="kpi-head">
            <span class="kpi-label">结算完成度</span>
            <span class="kpi-icon" style="background: #e6f7ef; color: #18a058">
              <el-icon><CircleCheck /></el-icon>
            </span>
          </div>
          <div class="kpi-num">{{ animRate.toFixed(totals.settleRate % 1 ? 1 : 0) }}<span class="unit">%</span></div>
          <div class="kpi-progress">
            <div class="kpi-progress-bar" :style="{ width: `${Math.min(totals.settleRate, 100)}%` }" />
          </div>
          <div class="kpi-sub">{{ totals.settledCount }} 单已通过 / 共 {{ totals.billCount }} 单</div>
        </div>

        <div class="kpi-card animate-fade-up stagger-3" style="--kpi-accent: #7c5cf0">
          <div class="kpi-head">
            <span class="kpi-label">活跃供应商</span>
            <span class="kpi-icon" style="background: #f1ecfe; color: #7c5cf0">
              <el-icon><OfficeBuilding /></el-icon>
            </span>
          </div>
          <div class="kpi-num">{{ Math.round(animSupplierCount) }}<span class="unit">家</span></div>
          <div class="kpi-sub">
            在途 {{ totals.pendingCount }} 单
            <span class="sep">·</span>
            <span :class="{ 'text-danger': totals.rejectedCount > 0 }">驳回 {{ totals.rejectedCount }} 单</span>
          </div>
        </div>

        <div class="kpi-card animate-fade-up stagger-4" style="--kpi-accent: #0ea5e9">
          <div class="kpi-head">
            <span class="kpi-label">{{ metricLabel }}</span>
            <span class="kpi-icon" style="background: #e6f6fe; color: #0ea5e9">
              <el-icon><Grid /></el-icon>
            </span>
          </div>
          <div class="kpi-num">{{ Math.round(animMetricCount) }}<span class="unit">个</span></div>
          <div class="kpi-sub">金额合计 ¥{{ formatMoney(metricAmount) }}</div>
        </div>
      </div>

      <!-- 图表双栏：环形分布 + 堆叠对比 -->
      <div class="chart-row animate-fade-up stagger-2">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <div class="chart-head">
              <span class="card-title">{{ pieTitle }}</span>
              <span class="chart-hint">悬停查看占比明细</span>
            </div>
          </template>
          <div ref="pieRef" class="chart-box" />
        </el-card>

        <el-card shadow="hover" class="chart-card">
          <template #header>
            <div class="chart-head">
              <span class="card-title">{{ barTitle }}</span>
              <span class="chart-hint">已结 / 未结金额堆叠</span>
            </div>
          </template>
          <div ref="barRef" class="chart-box" />
        </el-card>
      </div>

      <!-- 明细表：支持维度切换与快速搜索，带过渡动画 -->
      <el-card shadow="never" class="table-card animate-fade-up stagger-3">
        <template #header>
          <div class="table-head">
            <div class="th-left">
              <span class="card-title">{{ tableTitle }}</span>
              <span class="th-count">{{ currentRowsCount }} 条</span>
            </div>
            <div class="th-right">
              <el-input
                v-model="tableKeyword"
                placeholder="筛选名称 / 项目..."
                clearable
                size="small"
                :prefix-icon="Search"
                class="table-search"
              />
              <el-radio-group v-model="tableMode" size="small">
                <el-radio-button v-if="isProjectDimension" value="project">地区金额分布</el-radio-button>
                <el-radio-button v-else value="costCenter">成本中心分布</el-radio-button>
                <el-radio-button value="supplier">供应商明细</el-radio-button>
              </el-radio-group>
            </div>
          </div>
        </template>

        <transition name="panel-switch" mode="out-in">
          <!-- 供应商结算明细 -->
          <el-table
            v-if="tableMode === 'supplier'"
            key="supplier"
            :data="filteredSuppliers"
            stripe
            size="small"
            :default-sort="{ prop: 'amount', order: 'descending' }"
          >
            <el-table-column label="供应商" prop="supplierName" min-width="135" fixed="left" align="center">
              <template #default="s">
                <span class="name-cell">{{ s.row.supplierName }}</span>
              </template>
            </el-table-column>
            <el-table-column label="单据数" prop="billCount" width="84" align="center" sortable />
            <el-table-column label="已通过 / 在途" width="118" align="center">
              <template #default="s">
                <span class="num-good">{{ s.row.settledCount }}</span>
                <span class="num-sep"> / </span>
                <span class="num-muted">{{ s.row.pendingCount }}</span>
              </template>
            </el-table-column>
            <el-table-column label="累计金额" width="136" align="center" sortable prop="amount">
              <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
            </el-table-column>
            <el-table-column label="已结算" width="128" align="center">
              <template #default="s"><span class="money num-good">¥{{ formatMoney(s.row.settledAmount) }}</span></template>
            </el-table-column>
            <el-table-column label="在途" width="124" align="center">
              <template #default="s"><span class="money num-warn">¥{{ formatMoney(s.row.pendingAmount) }}</span></template>
            </el-table-column>
            <el-table-column label="完成度" width="145" align="center">
              <template #default="s">
                <el-progress
                  :percentage="Math.min(s.row.settleRate, 100)"
                  :stroke-width="7"
                  :color="progressColor(s.row.settleRate)"
                />
              </template>
            </el-table-column>
            <el-table-column label="结算周期" min-width="175" align="center">
              <template #default="s">{{ s.row.periods?.length ? s.row.periods.join('、') : '—' }}</template>
            </el-table-column>
            <el-table-column label="项目" min-width="175" align="center">
              <template #default="s">{{ s.row.projects?.length ? s.row.projects.join('、') : '—' }}</template>
            </el-table-column>
          </el-table>

          <!-- 海外：地区金额分布 -->
          <el-table
            v-else-if="isProjectDimension"
            key="region"
            :data="filteredRegions"
            stripe
            size="small"
            :default-sort="{ prop: 'amount', order: 'descending' }"
          >
            <el-table-column label="地区" prop="region" min-width="190" align="center">
              <template #default="s"><span class="name-cell">{{ s.row.region }}</span></template>
            </el-table-column>
            <el-table-column label="金额" width="145" align="center" sortable prop="amount">
              <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
            </el-table-column>
            <el-table-column label="金额占比" width="108" align="center" sortable prop="amountPercent">
              <template #default="s">{{ s.row.amountPercent }}%</template>
            </el-table-column>
            <el-table-column label="涉及单据" prop="billCount" width="100" align="center" />
            <el-table-column label="涉及供应商" prop="supplierCount" width="110" align="center" />
            <el-table-column label="占比条" min-width="180" align="center">
              <template #default="s">
                <el-progress :percentage="s.row.amountPercent" :stroke-width="9" :color="accent" />
              </template>
            </el-table-column>
          </el-table>

          <!-- 国内：成本中心金额分布 -->
          <el-table
            v-else
            key="costCenter"
            :data="filteredCostCenters"
            stripe
            size="small"
            :default-sort="{ prop: 'amount', order: 'descending' }"
          >
            <el-table-column label="成本中心" prop="name" min-width="140" align="center">
              <template #default="s"><span class="name-cell">{{ s.row.name }}</span></template>
            </el-table-column>
            <el-table-column label="金额" width="140" align="center" sortable prop="amount">
              <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
            </el-table-column>
            <el-table-column label="金额占比" width="108" align="center" sortable prop="amountPercent">
              <template #default="s">{{ s.row.amountPercent }}%</template>
            </el-table-column>
            <el-table-column label="平均比例" width="100" align="center">
              <template #default="s">{{ s.row.avgRatio }}%</template>
            </el-table-column>
            <el-table-column label="涉及单据" prop="billCount" width="100" align="center" />
            <el-table-column label="涉及供应商" prop="supplierCount" width="110" align="center" />
            <el-table-column label="占比条" min-width="180" align="center">
              <template #default="s">
                <el-progress :percentage="s.row.amountPercent" :stroke-width="9" :color="accent" />
              </template>
            </el-table-column>
          </el-table>
        </transition>

        <el-empty v-if="tableEmpty" :image-size="64" :description="tableEmptyText" />
      </el-card>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import { Wallet, CircleCheck, OfficeBuilding, Grid, Search } from '@element-plus/icons-vue'
import { formatMoney } from '@/utils/constants'
import { useCountUp } from '@/composables/useCountUp'

const CHART_PALETTE = [
  '#3d63dd', '#0e9f6e', '#7c5cf0', '#f59e0b',
  '#0ea5e9', '#ec4899', '#14b8a6', '#f97316',
  '#6366f1', '#84cc16'
]

const props = defineProps({
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  accent: { type: String, default: '#3d63dd' },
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
const regions = computed(() => props.data.regions || [])
const hasData = computed(() => (totals.value.billCount || 0) > 0)
const costCenterTotal = computed(() => costCenters.value.reduce((s, x) => s + (Number(x.amount) || 0), 0))
const isProjectDimension = computed(() => props.dimension === 'project')

const regionRows = computed(() => {
  const total = regions.value.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  return regions.value.map(p => ({
    ...p,
    region: p.region || '未填地区',
    amount: Number(p.amount) || 0,
    amountPercent: total > 0 ? Number(((Number(p.amount) || 0) / total * 100).toFixed(2)) : 0
  }))
})

const pieTitle = computed(() => (isProjectDimension.value ? '按地区金额分布' : '成本中心金额分布'))
const barTitle = computed(() => (isProjectDimension.value ? '按地区分布（已结 / 未结）' : '按供应商分布（已结 / 未结）'))
const metricLabel = computed(() => (isProjectDimension.value ? '覆盖地区' : '成本中心'))
const metricCount = computed(() => (isProjectDimension.value ? regions.value.length : totals.value.costCenterCount))
const metricAmount = computed(() => {
  if (isProjectDimension.value) return regions.value.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  return costCenterTotal.value
})

// 滚动数字动画
const animAmount = useCountUp(() => totals.value.amount, { duration: 700 })
const animRate = useCountUp(() => totals.value.settleRate, { duration: 650 })
const animSupplierCount = useCountUp(() => totals.value.supplierCount, { duration: 550 })
const animMetricCount = useCountUp(metricCount, { duration: 550 })

function softBg (hex) {
  if (hex === '#0e9f6e') return '#e6f7ef'
  return '#edf2fe'
}
function progressColor (rate) {
  const n = Number(rate) || 0
  if (n >= 90) return '#18a058'
  if (n >= 50) return '#3d63dd'
  return '#d68a1c'
}

// 明细表切换与本地搜索过滤
const tableMode = ref(isProjectDimension.value ? 'project' : 'costCenter')
const tableKeyword = ref('')
watch(() => props.dimension, () => {
  tableMode.value = isProjectDimension.value ? 'project' : 'costCenter'
  tableKeyword.value = ''
})

const filteredSuppliers = computed(() => {
  const kw = tableKeyword.value.trim().toLowerCase()
  if (!kw) return suppliers.value
  return suppliers.value.filter(r =>
    String(r.supplierName || '').toLowerCase().includes(kw) ||
    (r.projects || []).some(p => String(p).toLowerCase().includes(kw))
  )
})
const filteredRegions = computed(() => {
  const kw = tableKeyword.value.trim().toLowerCase()
  if (!kw) return regionRows.value
  return regionRows.value.filter(r => String(r.region || '').toLowerCase().includes(kw))
})
const filteredCostCenters = computed(() => {
  const kw = tableKeyword.value.trim().toLowerCase()
  if (!kw) return costCenters.value
  return costCenters.value.filter(r => String(r.name || '').toLowerCase().includes(kw))
})

const currentRowsCount = computed(() => {
  if (tableMode.value === 'supplier') return filteredSuppliers.value.length
  return isProjectDimension.value ? filteredRegions.value.length : filteredCostCenters.value.length
})

const tableTitle = computed(() => {
  if (tableMode.value === 'supplier') return '供应商结算明细'
  return isProjectDimension.value ? '地区金额分布明细' : '成本中心金额分布明细'
})
const tableEmpty = computed(() => currentRowsCount.value === 0)
const tableEmptyText = computed(() => {
  if (tableKeyword.value.trim()) return `未找到包含「${tableKeyword.value.trim()}」的记录`
  return tableMode.value === 'supplier' ? '暂无结算数据'
    : (isProjectDimension.value ? '暂无地区数据' : '暂无成本中心数据')
})

const pieRef = ref(null)
const barRef = ref(null)
let pieChart = null
let barChart = null

const tooltipStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.96)',
  borderColor: '#e4e8f0',
  borderWidth: 1,
  padding: [10, 14],
  textStyle: { color: '#171c26', fontSize: 12.5 },
  extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(23,28,38,0.12);backdrop-filter:blur(6px);'
}

function formatWan (v) {
  if (v >= 10000) return `${Number((v / 10000).toFixed(1))}万`
  return String(v)
}

function renderPie () {
  if (!pieRef.value) return
  if (!pieChart) pieChart = echarts.init(pieRef.value)
  const data = isProjectDimension.value
    ? regionRows.value.filter(x => x.amount > 0).map(x => ({ name: x.region, fullName: x.region, value: x.amount }))
    : costCenters.value.filter(x => x.amount > 0).map(x => ({ name: x.name, fullName: x.name, value: x.amount }))
  const sum = data.reduce((s, d) => s + d.value, 0)

  pieChart.setOption({
    color: CHART_PALETTE,
    animationDuration: 650,
    animationEasing: 'cubicOut',
    tooltip: {
      trigger: 'item',
      ...tooltipStyle,
      formatter: (p) => (
        `<div style="font-weight:600;margin-bottom:4px">${(p.data && p.data.fullName) || p.name}</div>` +
        `<div>金额：<b>¥${formatMoney(p.value)}</b></div>` +
        `<div style="color:#6f7889">占比：${p.percent}%</div>`
      )
    },
    legend: {
      bottom: 0,
      type: 'scroll',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: '#454e5e', fontSize: 12 }
    },
    graphic: sum > 0 ? [{
      type: 'group',
      left: 'center',
      top: '38%',
      children: [
        {
          type: 'text',
          style: {
            text: `¥${formatWan(sum)}`,
            textAlign: 'center',
            fill: '#171c26',
            fontSize: 18,
            fontWeight: 700
          }
        },
        {
          type: 'text',
          top: 22,
          style: {
            text: '分布合计',
            textAlign: 'center',
            fill: '#8a93a3',
            fontSize: 11.5
          }
        }
      ]
    }] : [],
    series: [{
      type: 'pie',
      radius: ['50%', '72%'],
      center: ['50%', '43%'],
      padAngle: 2,
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
      emphasis: {
        scale: true,
        scaleSize: 6,
        itemStyle: { shadowBlur: 14, shadowColor: 'rgba(23,28,38,0.16)' }
      },
      label: {
        formatter: '{b}\n{d}%',
        fontSize: 11.5,
        color: '#454e5e',
        lineHeight: 16
      },
      labelLine: { length: 10, length2: 8, smooth: true },
      data: data.length ? data : [{ name: '暂无数据', value: 0 }]
    }]
  }, true)
}

function renderBar () {
  if (!barRef.value) return
  if (!barChart) barChart = echarts.init(barRef.value)

  const settledColor = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: '#22c55e' },
    { offset: 1, color: '#16a34a' }
  ])
  const unsettledColor = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: '#fbbf24' },
    { offset: 1, color: '#d97706' }
  ])

  const commonBarOpt = {
    animationDuration: 700,
    animationEasing: 'cubicOut',
    legend: {
      bottom: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: '#454e5e', fontSize: 12 }
    },
    grid: { left: 56, right: 18, top: 20, bottom: 52 },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#eef1f6', type: 'dashed' } },
      axisLabel: { color: '#8a93a3', fontSize: 11.5, formatter: formatWan }
    }
  }

  if (isProjectDimension.value) {
    const rows = [...regionRows.value].sort((a, b) => (b.amount || 0) - (a.amount || 0))
    const settledP = rows.map(r => Number(r.settledAmount) || 0)
    const unsettledP = rows.map((r, i) => Math.max(0, (Number(r.amount) || 0) - settledP[i]))
    barChart.setOption({
      ...commonBarOpt,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(61,99,221,0.05)' } },
        ...tooltipStyle,
        formatter: (ps) => {
          const i = ps[0]?.dataIndex
          const r = rows[i]
          if (!r) return ''
          return `<div style="font-weight:600;margin-bottom:6px">${r.region}</div>` +
            `<div style="display:flex;justify-content:space-between;gap:16px"><span>已结</span><b style="color:#16a34a">¥${formatMoney(settledP[i])}</b></div>` +
            `<div style="display:flex;justify-content:space-between;gap:16px"><span>未结</span><b style="color:#d97706">¥${formatMoney(unsettledP[i])}</b></div>` +
            `<div style="border-top:1px solid #eef1f6;margin-top:6px;padding-top:4px;display:flex;justify-content:space-between;gap:16px"><span>合计（${r.billCount} 单）</span><b>¥${formatMoney(r.amount)}</b></div>`
        }
      },
      xAxis: {
        type: 'category',
        data: rows.map(r => r.region),
        axisLine: { lineStyle: { color: '#e6eaf1' } },
        axisTick: { show: false },
        axisLabel: { color: '#454e5e', fontSize: 11.5, interval: 0 }
      },
      series: [
        { name: '已结', type: 'bar', stack: 'amount', data: settledP, itemStyle: { color: settledColor, borderRadius: [0, 0, 4, 4] }, barMaxWidth: 44 },
        { name: '未结', type: 'bar', stack: 'amount', data: unsettledP, itemStyle: { color: unsettledColor, borderRadius: [6, 6, 0, 0] }, barMaxWidth: 44 }
      ]
    }, true)
    return
  }

  const rows = [...suppliers.value].sort((a, b) => (b.amount || 0) - (a.amount || 0))
  const ccRows = supplierCostCenters.value
  const settled = rows.map(r => Number(r.settledAmount) || 0)
  const unsettled = rows.map((r, i) => Math.max(0, (Number(r.amount) || 0) - settled[i]))

  barChart.setOption({
    ...commonBarOpt,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(61,99,221,0.05)' } },
      ...tooltipStyle,
      formatter: (ps) => {
        const i = ps[0]?.dataIndex
        const r = rows[i]
        if (!r) return ''
        const mine = ccRows.filter(x => x.supplierName === r.supplierName)
        const lines = mine.map(x => {
          const un = Math.max(0, (Number(x.amount) || 0) - (Number(x.settledAmount) || 0))
          return `<div style="font-size:11.5px;color:#454e5e;margin-top:2px">· ${x.costCenter}：¥${formatMoney(x.amount)}（已结 ¥${formatMoney(x.settledAmount)} / 未结 ¥${formatMoney(un)}）</div>`
        })
        return `<div style="font-weight:600;margin-bottom:6px">${r.supplierName}</div>` +
          `<div style="display:flex;justify-content:space-between;gap:16px"><span>已结</span><b style="color:#16a34a">¥${formatMoney(settled[i])}</b></div>` +
          `<div style="display:flex;justify-content:space-between;gap:16px"><span>未结</span><b style="color:#d97706">¥${formatMoney(unsettled[i])}</b></div>` +
          `<div style="border-top:1px solid #eef1f6;margin-top:6px;padding-top:4px;display:flex;justify-content:space-between;gap:16px"><span>合计</span><b>¥${formatMoney(r.amount)}</b></div>` +
          (lines.length ? `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #e6eaf1"><div style="font-size:11px;color:#8a93a3">按成本中心</div>${lines.join('')}</div>` : '')
      }
    },
    xAxis: {
      type: 'category',
      data: rows.map(r => r.supplierName),
      axisLine: { lineStyle: { color: '#e6eaf1' } },
      axisTick: { show: false },
      axisLabel: { color: '#454e5e', fontSize: 11.5, interval: 0, rotate: rows.length > 5 ? 24 : 0 }
    },
    series: [
      { name: '已结', type: 'bar', stack: 'amount', data: settled, itemStyle: { color: settledColor, borderRadius: [0, 0, 4, 4] }, barMaxWidth: 44 },
      { name: '未结', type: 'bar', stack: 'amount', data: unsettled, itemStyle: { color: unsettledColor, borderRadius: [6, 6, 0, 0] }, barMaxWidth: 44 }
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

let chartResizeObserver = null

function handleResize () {
  pieChart?.resize()
  barChart?.resize()
}

watch(() => props.data, renderAll, { deep: true })
onMounted(async () => {
  window.addEventListener('resize', handleResize)
  await renderAll()
  if (typeof ResizeObserver !== 'undefined') {
    chartResizeObserver = new ResizeObserver(() => handleResize())
    if (pieRef.value) chartResizeObserver.observe(pieRef.value)
    if (barRef.value) chartResizeObserver.observe(barRef.value)
  }
})
onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  chartResizeObserver?.disconnect()
  chartResizeObserver = null
  disposeCharts()
})
</script>

<style scoped>
.group-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 现代 KPI 卡片网格 */
.stat-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.kpi-card {
  position: relative;
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
  box-shadow: var(--shadow-sm);
  overflow: hidden;
  transition: transform 0.24s var(--ease-out), box-shadow 0.24s var(--ease-out), border-color 0.2s ease;
}
.kpi-card::before {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 0;
  height: 3px;
  background: var(--kpi-accent, var(--primary));
  opacity: 0.78;
}
.kpi-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-md);
  border-color: var(--border-strong);
}
.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.kpi-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
}
.kpi-icon {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}
.kpi-num {
  font-size: 26px;
  font-weight: 700;
  color: var(--text-1);
  letter-spacing: -0.3px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.kpi-num .unit {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-3);
  margin-left: 4px;
}
.kpi-progress {
  margin-top: 10px;
  height: 6px;
  background: #edf1f7;
  border-radius: 999px;
  overflow: hidden;
}
.kpi-progress-bar {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #18a058, #34d399);
  transition: width 0.6s var(--ease-out);
}
.kpi-sub {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-3);
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}
.dot.success { background: #18a058; }
.dot.warning { background: #d68a1c; }
.sep { color: #cbd2dd; }
.text-danger { color: var(--danger); font-weight: 600; }

/* 图表双栏 */
.chart-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}
.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.chart-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-3);
}
.chart-box {
  height: 300px;
  width: 100%;
}
.card-title { font-weight: 600; color: var(--text-1); }

/* 明细表 */
.table-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.th-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.th-count {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-3);
  background: var(--tag-bg);
  border-radius: 999px;
  padding: 1px 8px;
}
.th-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.table-search { width: 185px; }
.table-card :deep(.el-card__body) { padding-top: 10px; }
.name-cell { font-weight: 600; color: var(--text-1); }
.num-good { color: #18a058; font-weight: 600; }
.num-warn { color: #d68a1c; }
.num-muted { color: var(--text-3); }
.num-sep { color: #cbd2dd; }
.empty-card { border-style: dashed; }

@media (max-width: 1500px) {
  .stat-row { grid-template-columns: repeat(2, 1fr); }
  .chart-row { grid-template-columns: 1fr; }
}
@media (max-width: 1180px) {
  .stat-row { grid-template-columns: 1fr; }
  .table-search { width: 100%; }
}
</style>
