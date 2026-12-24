<template>
  <div class="mileage-panel">
    <!-- 顶部 KPI 概览卡片 -->
    <div class="stat-row">
      <div class="kpi-card animate-fade-up stagger-1" style="--kpi-accent: #3d63dd">
        <div class="kpi-label">汇总结算金额</div>
        <div class="kpi-num money">¥{{ formatMoney(animTotalAmount) }}</div>
        <div class="kpi-sub">共 {{ rows.length }} 条月度校对记录</div>
      </div>

      <div class="kpi-card animate-fade-up stagger-2" style="--kpi-accent: #0ea5e9">
        <div class="kpi-label">累计 2M 里程</div>
        <div class="kpi-num">{{ kmText(animTotalKm) }}<span class="unit">km</span></div>
        <div class="kpi-sub">仅计已结算月（按地区去重）</div>
      </div>

      <div class="kpi-card animate-fade-up stagger-3" :style="{ '--kpi-accent': avgRate > threshold ? '#d64550' : '#18a058' }">
        <div class="kpi-label">加权平均单价</div>
        <div class="kpi-num" :class="avgRate > threshold ? 'rate-bad' : 'rate-good'">
          {{ totalKm > 0 ? `¥${avgRate.toFixed(2)}` : '—' }}<span v-if="totalKm > 0" class="unit">/km</span>
        </div>
        <div class="kpi-sub">阈值 ≤ ¥{{ threshold }}/km</div>
      </div>

      <div class="kpi-card animate-fade-up stagger-4" style="--kpi-accent: #7c5cf0">
        <div class="kpi-label">校对健康度</div>
        <div class="kpi-num">{{ healthPercent }}<span class="unit">%</span></div>
        <div class="kpi-sub">
          <span class="dot success" /> 正常 {{ summary.normal || 0 }}
          <span class="sep">·</span>
          <span class="dot danger" /> 异常 {{ summary.abnormal || 0 }}
        </div>
      </div>
    </div>

    <!-- 单价对比柱状图（带 ¥30/km 阈值警戒线） -->
    <el-card v-if="chartRows.length" shadow="hover" class="chart-card animate-fade-up stagger-2">
      <template #header>
        <div class="chart-head">
          <div>
            <span class="card-title">单价校对对比（元/km）</span>
            <span class="chart-hint">红色虚线为 ¥{{ threshold }}/km 警戒线，超标项高亮标红</span>
          </div>
          <el-radio-group v-model="chartMode" size="small">
            <el-radio-button value="region">按地区</el-radio-button>
            <el-radio-button value="monthly">按月明细</el-radio-button>
          </el-radio-group>
        </div>
      </template>
      <div ref="chartRef" class="chart-box" />
    </el-card>

    <!-- 校对表格主体 -->
    <el-card shadow="never" class="mileage-card animate-fade-up stagger-3">
      <template #header>
        <div class="mileage-head">
          <div>
            <span class="card-title">里程结算校对（按月）</span>
            <span class="mileage-rule">结算金额 ÷ 当月 2M 里程 → 元/km；≤{{ threshold }} 正常，>{{ threshold }} 异常</span>
          </div>
          <div class="mileage-tools">
            <div class="period-filter">
              <span class="filter-label">结算周期</span>
              <el-select
                :model-value="period"
                clearable
                placeholder="全部周期"
                size="small"
                style="width: 132px"
                @update:model-value="onPeriodChange"
              >
                <el-option v-for="p in periodOptions" :key="p" :label="p" :value="p" />
              </el-select>
            </div>
          </div>
        </div>
      </template>

      <div class="toolbar-row">
        <div class="status-chips">
          <button
            type="button"
            class="chip"
            :class="{ active: statusFilter === '' }"
            @click="statusFilter = ''"
          >
            全部 <b>{{ rows.length }}</b>
          </button>
          <button
            type="button"
            class="chip chip-success"
            :class="{ active: statusFilter === 'normal' }"
            @click="statusFilter = statusFilter === 'normal' ? '' : 'normal'"
          >
            正常 <b>{{ summary.normal || 0 }}</b>
          </button>
          <button
            type="button"
            class="chip chip-danger"
            :class="{ active: statusFilter === 'abnormal' }"
            @click="statusFilter = statusFilter === 'abnormal' ? '' : 'abnormal'"
          >
            异常 <b>{{ summary.abnormal || 0 }}</b>
          </button>
          <button
            type="button"
            class="chip chip-info"
            :class="{ active: statusFilter === 'missing' }"
            @click="statusFilter = statusFilter === 'missing' ? '' : 'missing'"
          >
            无里程 <b>{{ summary.missing || 0 }}</b>
          </button>
          <button
            v-if="summary.unmapped"
            type="button"
            class="chip chip-warning"
            :class="{ active: statusFilter === 'unmapped' }"
            @click="statusFilter = statusFilter === 'unmapped' ? '' : 'unmapped'"
          >
            未映射 <b>{{ summary.unmapped }}</b>
          </button>
        </div>

        <div class="mileage-note">
          来源：<a :href="data.source" target="_blank" rel="noopener">里程分析平台</a>
          <span v-if="data.generatedAt"> · 校对 {{ formatTime(data.generatedAt) }}</span>
        </div>
      </div>

      <!-- 按地区汇总 -->
      <div v-if="regionRows.length" class="region-block">
        <div class="sub-title">按地区汇总（总成本 / 总里程）</div>
        <el-table :data="regionRows" stripe size="small">
          <el-table-column label="数据地区" prop="region" min-width="175" align="center">
            <template #default="s"><span class="name-cell nowrap">{{ s.row.region }}</span></template>
          </el-table-column>
          <el-table-column label="采集周期" width="222" align="center">
            <template #default="s"><span class="nowrap">{{ dayRangeText(s.row) }}</span></template>
          </el-table-column>
          <el-table-column label="结算周期" min-width="200" align="center" show-overflow-tooltip>
            <template #default="s">{{ (s.row.periods || []).join('、') || '—' }}</template>
          </el-table-column>
          <el-table-column label="结算金额合计" prop="amount" width="150" align="center" sortable>
            <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
          </el-table-column>
          <el-table-column label="2M里程合计" prop="km" width="144" align="center" sortable>
            <template #default="s"><span class="nowrap">{{ kmText(s.row.km) }} <span class="unit">km</span></span></template>
          </el-table-column>
          <el-table-column label="总成本/里程（元/km）" prop="rate" width="198" align="center" sortable>
            <template #default="s">
              <span :class="['rate', s.row.status]">{{ s.row.rate === null ? '—' : '¥' + Number(s.row.rate).toFixed(2) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="单据组数" prop="billGroups" width="96" align="center" />
          <el-table-column label="汇总结果" width="106" align="center">
            <template #default="s">
              <el-tag :type="statusMeta(s.row.status).type" size="small" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 按月明细 -->
      <div class="monthly-block">
        <div class="sub-title">
          按月明细
          <span v-if="statusFilter" class="sub-filter-tip">
            （已筛选：{{ statusMeta(statusFilter).label }} · {{ filteredRows.length }} 条）
          </span>
        </div>
        <el-table :data="filteredRows" stripe size="small" :default-sort="{ prop: 'period', order: 'descending' }">
          <el-table-column label="结算周期" prop="period" width="108" align="center" sortable />
          <el-table-column label="项目" prop="projectName" min-width="160" align="center" />
          <el-table-column label="数据地区" prop="region" width="166" align="center">
            <template #default="s"><span class="nowrap">{{ s.row.region || '—' }}</span></template>
          </el-table-column>
          <el-table-column label="采集周期" width="224" align="center">
            <template #default="s"><span class="nowrap">{{ dayRangeText(s.row) }}</span></template>
          </el-table-column>
          <el-table-column label="供应商" prop="supplierName" min-width="112" align="center" />
          <el-table-column label="结算金额" prop="amount" width="134" align="center" sortable>
            <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
          </el-table-column>
          <el-table-column label="当月2M里程" prop="km" width="136" align="center" sortable>
            <template #default="s"><span class="nowrap">{{ kmText(s.row.km) }} <span class="unit">km</span></span></template>
          </el-table-column>
          <el-table-column label="采集天数" prop="days" width="90" align="center" />
          <el-table-column label="单价（元/km）" prop="rate" width="150" align="center" sortable>
            <template #default="s">
              <span :class="['rate', s.row.status]">{{ s.row.rate === null ? '—' : '¥' + Number(s.row.rate).toFixed(2) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="校对结果" width="110" align="center" fixed="right">
            <template #default="s">
              <el-tooltip v-if="s.row.error" :content="s.row.error" placement="top">
                <el-tag :type="statusMeta(s.row.status).type" size="small" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
              </el-tooltip>
              <el-tag v-else :type="statusMeta(s.row.status).type" size="small" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-if="!filteredRows.length" :image-size="64" :description="statusFilter ? '该状态下暂无记录' : '暂无海外结算数据可校对'" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import { formatMoney } from '@/utils/constants'
import { useCountUp } from '@/composables/useCountUp'

const props = defineProps({
  data: { type: Object, default: () => ({ rows: [], summary: {}, threshold: 30 }) },
  period: { type: String, default: '' },
  periods: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:period'])

const threshold = computed(() => Number(props.data?.threshold) || 30)
const rows = computed(() => props.data?.rows || [])
const summary = computed(() => props.data?.summary || {})
const regionRows = computed(() => props.data?.regionSummary || [])

const statusFilter = ref('')
const chartMode = ref('region')
const chartRef = ref(null)
let chartInstance = null

const periodOptions = computed(() => {
  if (props.periods?.length) return props.periods
  return [...new Set(rows.value.map(r => r.period).filter(Boolean))].sort().reverse()
})

const filteredRows = computed(() => {
  if (!statusFilter.value) return rows.value
  return rows.value.filter(r => r.status === statusFilter.value)
})

const totalAmount = computed(() => {
  if (regionRows.value.length) {
    return regionRows.value.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  }
  return rows.value.reduce((s, r) => s + (Number(r.amount) || 0), 0)
})
// 里程必须按「地区 × 结算周期」去重汇总，避免同月多项目/多供应商重复累加（与后端 regionSummary 口径一致）
const totalKm = computed(() => {
  if (regionRows.value.length) {
    return regionRows.value.reduce((s, r) => s + (Number(r.km) || 0), 0)
  }
  const seen = new Set()
  let sum = 0
  for (const r of rows.value) {
    const k = `${r.region || ''}|${r.period || ''}`
    if (seen.has(k)) continue
    seen.add(k)
    sum += Number(r.km) || 0
  }
  return sum
})
const avgRate = computed(() => (totalKm.value > 0 ? totalAmount.value / totalKm.value : 0))
const healthPercent = computed(() => {
  const checked = (summary.value.normal || 0) + (summary.value.abnormal || 0)
  return checked > 0 ? Math.round(((summary.value.normal || 0) / checked) * 100) : 0
})

const animTotalAmount = useCountUp(totalAmount, { duration: 700 })
const animTotalKm = useCountUp(totalKm, { duration: 700 })

const chartRows = computed(() => {
  const src = chartMode.value === 'region' && regionRows.value.length ? regionRows.value : rows.value
  return src.filter(r => r.rate !== null && Number.isFinite(Number(r.rate)))
})

function onPeriodChange (v) {
  emit('update:period', v || '')
}

const STATUS = {
  normal: { label: '正常', type: 'success' },
  abnormal: { label: '异常', type: 'danger' },
  missing: { label: '无里程数据', type: 'info' },
  unmapped: { label: '未映射地区', type: 'warning' },
  no_period: { label: '缺结算周期', type: 'info' },
  error: { label: '里程接口异常', type: 'warning' }
}
function statusMeta (s) { return STATUS[s] || { label: s || '—', type: 'info' } }
function kmText (v) {
  const n = Number(v) || 0
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}
function formatDay (s) {
  const t = String(s || '')
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : ''
}
function dayRangeText (row) {
  const a = formatDay(row?.firstDay)
  const b = formatDay(row?.lastDay)
  if (!a && !b) return '—'
  return a === b ? a : `${a} ~ ${b}`
}
function formatTime (iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function renderChart () {
  await nextTick()
  if (!chartRef.value || !chartRows.value.length) {
    try { chartInstance?.dispose() } catch {}
    chartInstance = null
    return
  }
  if (!chartInstance) chartInstance = echarts.init(chartRef.value)

  const shortRegion = (name) => {
    const s = String(name || '未知')
    if (s.includes('东南亚')) return '东南亚'
    if (s.includes('南美')) return '南美洲'
    if (s.includes('欧洲')) return '欧洲'
    if (s.includes('北美')) return '北美洲'
    return s.replace(/地区$/, '')
  }
  const shortPeriod = (p) => {
    const m = /^(\d{4})-(\d{2})$/.exec(String(p || ''))
    return m ? `${m[1].slice(2)}-${m[2]}` : String(p || '')
  }

  const list = chartRows.value
  const isRegionMode = chartMode.value === 'region' && regionRows.value.length
  const fullLabels = list.map(r => (
    isRegionMode ? (r.region || '未知地区') : `${r.period || ''} ${r.region || r.projectName || ''}`.trim()
  ))
  const labels = list.map(r => (
    isRegionMode
      ? shortRegion(r.region)
      : `${shortRegion(r.region || r.projectName)}\n${shortPeriod(r.period)}`
  ))
  const limit = threshold.value
  const maxRate = Math.max(0, ...list.map(r => Number(r.rate) || 0))
  const maxVal = Math.max(limit * 1.25, maxRate * 1.18)

  chartInstance.setOption({
    animationDuration: 650,
    animationEasing: 'cubicOut',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(61,99,221,0.05)' } },
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#e4e8f0',
      borderWidth: 1,
      textStyle: { color: '#171c26', fontSize: 12.5 },
      extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(23,28,38,0.12);',
      formatter: (ps) => {
        const i = ps[0]?.dataIndex
        const r = list[i]
        if (!r) return ''
        const over = Number(r.rate) > limit
        return `<div style="font-weight:600;margin-bottom:4px">${fullLabels[i]}</div>` +
          `<div>单价：<b style="color:${over ? '#d64550' : '#18a058'}">¥${Number(r.rate).toFixed(2)}/km</b> ${over ? '（超标）' : '（正常）'}</div>` +
          `<div style="color:#6f7889;font-size:12px">金额 ¥${formatMoney(r.amount)} · 里程 ${kmText(r.km)} km</div>`
      }
    },
    grid: { left: 54, right: 68, top: 28, bottom: isRegionMode ? 38 : 50 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#e6eaf1' } },
      axisTick: { show: false },
      axisLabel: { color: '#454e5e', fontSize: 11.5, interval: 0, rotate: 0, lineHeight: 16 }
    },
    yAxis: {
      type: 'value',
      max: Math.ceil(maxVal),
      splitLine: { lineStyle: { color: '#eef1f6', type: 'dashed' } },
      axisLabel: { color: '#8a93a3', fontSize: 11.5, formatter: (v) => `¥${v}` }
    },
    series: [{
      type: 'bar',
      barMaxWidth: 46,
      data: list.map(r => {
        const val = Number(r.rate) || 0
        const over = val > limit
        return {
          value: Number(val.toFixed(2)),
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: over
              ? new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#f43f5e' }, { offset: 1, color: '#be123c' }])
              : new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#22c55e' }, { offset: 1, color: '#16a34a' }])
          }
        }
      }),
      label: {
        show: true,
        position: 'top',
        fontSize: 11.5,
        fontWeight: 600,
        color: '#454e5e',
        formatter: (p) => `¥${p.value}`
      },
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { color: '#d64550', type: 'dashed', width: 1.5 },
        label: {
          formatter: `¥${limit}/km`,
          position: 'end',
          distance: 6,
          color: '#d64550',
          backgroundColor: '#fdeaec',
          borderColor: '#f8c6cb',
          borderWidth: 1,
          borderRadius: 4,
          padding: [2, 6],
          fontSize: 11,
          fontWeight: 600
        },
        data: [{ yAxis: limit }]
      }
    }]
  }, true)
}

let resizeObserver = null

function handleResize () { chartInstance?.resize() }

watch([() => props.data, chartMode], renderChart, { deep: true })
onMounted(async () => {
  window.addEventListener('resize', handleResize)
  await renderChart()
  if (typeof ResizeObserver !== 'undefined' && chartRef.value) {
    resizeObserver = new ResizeObserver(() => {
      if (chartInstance && chartRef.value && chartRef.value.clientWidth > 0) {
        chartInstance.resize()
      }
    })
    resizeObserver.observe(chartRef.value)
  }
})
onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  resizeObserver?.disconnect()
  resizeObserver = null
  try { chartInstance?.dispose() } catch {}
  chartInstance = null
})
</script>

<style scoped>
.mileage-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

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
.kpi-label { font-size: 13px; font-weight: 500; color: var(--text-2); margin-bottom: 8px; }
.kpi-num {
  font-size: 25px;
  font-weight: 700;
  color: var(--text-1);
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.kpi-num .unit { font-size: 12.5px; font-weight: 500; color: var(--text-3); margin-left: 4px; }
.kpi-num.rate-bad { color: var(--danger); }
.kpi-num.rate-good { color: var(--success); }
.kpi-sub {
  margin-top: 7px;
  font-size: 12px;
  color: var(--text-3);
  display: flex;
  align-items: center;
  gap: 5px;
}
.dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
.dot.success { background: #18a058; }
.dot.danger { background: #d64550; }
.sep { color: #cbd2dd; }

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.chart-hint { margin-left: 10px; font-size: 12px; font-weight: 400; color: var(--text-3); }
.chart-box { height: 280px; width: 100%; }

.mileage-card :deep(.el-card__body) { padding-top: 10px; }
.mileage-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.card-title { font-weight: 600; color: var(--text-1); }
.mileage-rule { margin-left: 12px; font-size: 12px; color: var(--text-3); }
.mileage-tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.period-filter { display: flex; align-items: center; gap: 6px; }
.filter-label { font-size: 12px; color: var(--text-3); white-space: nowrap; }

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.status-chips {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.chip {
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-2);
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s ease;
  font-variant-numeric: tabular-nums;
}
.chip:hover { border-color: var(--border-strong); background: #fff; }
.chip b { margin-left: 3px; font-weight: 700; }
.chip.active { background: var(--primary); color: #fff; border-color: var(--primary); }
.chip-success.active { background: #18a058; border-color: #18a058; }
.chip-danger.active { background: #d64550; border-color: #d64550; }
.chip-warning.active { background: #d68a1c; border-color: #d68a1c; }
.chip-info.active { background: #64748b; border-color: #64748b; }

.mileage-note { font-size: 12px; color: var(--text-3); }
.mileage-note a { color: var(--primary, #3d63dd); text-decoration: none; }
.mileage-note a:hover { text-decoration: underline; }

.region-block, .monthly-block { margin-top: 16px; }
.sub-title { font-size: 13px; font-weight: 600; color: var(--text-2); margin: 0 0 8px; }
.sub-filter-tip { font-weight: 400; font-size: 12px; color: var(--primary); margin-left: 6px; }
.name-cell { font-weight: 600; color: var(--text-1); }
.nowrap { white-space: nowrap; }
.unit { font-size: 11px; color: var(--text-3); }
.rate { font-weight: 600; font-variant-numeric: tabular-nums; }
.rate.abnormal { color: var(--danger); }
.rate.normal { color: var(--success); }
.rate.missing { color: var(--text-3); }

@media (max-width: 1500px) {
  .stat-row { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 1180px) {
  .stat-row { grid-template-columns: 1fr; }
}
</style>
