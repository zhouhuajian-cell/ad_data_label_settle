<template>
  <el-card shadow="never" class="mileage-card">
    <template #header>
      <div class="mileage-head">
        <div>
          <span class="card-title">里程结算校对（按月）</span>
          <span class="mileage-rule">结算金额 ÷ 当月 2M 里程 → 元/km；≤30 正常，>30 异常</span>
        </div>
        <div class="mileage-tools">
          <div class="period-filter">
            <span class="filter-label">结算周期</span>
            <el-select :model-value="period" clearable placeholder="全部周期" size="small"
              style="width: 130px" @update:model-value="onPeriodChange">
              <el-option v-for="p in periodOptions" :key="p" :label="p" :value="p" />
            </el-select>
          </div>
          <div class="mileage-chips">
            <el-tag type="success" effect="light">正常 {{ summary.normal || 0 }}</el-tag>
            <el-tag type="danger" effect="light">异常 {{ summary.abnormal || 0 }}</el-tag>
            <el-tag type="info" effect="light">无里程 {{ summary.missing || 0 }}</el-tag>
            <el-tag v-if="summary.unmapped" type="warning" effect="light">未映射 {{ summary.unmapped }}</el-tag>
          </div>
        </div>
      </div>
    </template>

    <div class="mileage-note">
      口径：2M 里程 = GPS 覆盖 ∩ 2M 录制；泰国、印尼合并计算。
      来源：<a :href="data.source" target="_blank" rel="noopener">里程分析平台</a>
      <span v-if="data.generatedAt"> · 校对 {{ formatTime(data.generatedAt) }}</span>
    </div>

    <!-- 按地区汇总：总成本 / 总里程（加权） -->
    <div v-if="regionRows.length" class="region-block">
      <div class="sub-title">
        按地区汇总（总成本 / 总里程）
        <span class="sub-tip">总成本/里程 = 金额合计 ÷ 2M 里程合计（加权；只算有结算单的结算月，采集周期不超出结算月）</span>
        <span v-if="hasManualMileage" class="sub-tip">东南亚总里程按平台口径 19,448 km 计</span>
      </div>
      <el-table :data="regionRows" border size="small">
        <el-table-column label="数据地区" prop="region" min-width="200" />
        <el-table-column label="采集周期" width="210">
          <template #default="s">{{ dayRangeText(s.row) }}</template>
        </el-table-column>
        <el-table-column label="结算周期" min-width="240" show-overflow-tooltip>
          <template #default="s">{{ (s.row.periods || []).join('、') || '—' }}</template>
        </el-table-column>
        <el-table-column label="结算金额合计" prop="amount" width="160" align="right" sortable>
          <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
        </el-table-column>
        <el-table-column label="2M里程合计" prop="km" width="150" align="right" sortable>
          <template #default="s">{{ kmText(s.row.km) }} <span class="unit">km</span></template>
        </el-table-column>
        <el-table-column label="总成本/里程（元/km）" prop="rate" width="180" align="right" sortable>
          <template #default="s">
            <span :class="['rate', s.row.status]">{{ s.row.rate === null ? '—' : '¥' + Number(s.row.rate).toFixed(2) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="单据组数" prop="billGroups" width="100" align="right" />
        <el-table-column label="汇总结果" width="120" align="center">
          <template #default="s">
            <el-tag :type="statusMeta(s.row.status).type" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="monthly-block">
      <div class="sub-title">按月明细</div>
      <el-table :data="rows" border size="small" :default-sort="{ prop: 'period', order: 'descending' }">
      <el-table-column label="结算周期" prop="period" width="100" sortable />
      <el-table-column label="项目" prop="projectName" min-width="160" show-overflow-tooltip />
      <el-table-column label="数据地区" prop="region" width="130">
        <template #default="s">{{ s.row.region || '—' }}</template>
      </el-table-column>
      <el-table-column label="供应商" prop="supplierName" min-width="110" show-overflow-tooltip />
      <el-table-column label="结算金额" prop="amount" width="140" align="right" sortable>
        <template #default="s"><b class="money">¥{{ formatMoney(s.row.amount) }}</b></template>
      </el-table-column>
      <el-table-column label="当月2M里程" prop="km" width="130" align="right" sortable>
        <template #default="s">{{ kmText(s.row.km) }} <span class="unit">km</span></template>
      </el-table-column>
      <el-table-column label="采集天数" prop="days" width="90" align="right" />
      <el-table-column label="单价（元/km）" prop="rate" width="130" align="right" sortable>
        <template #default="s">
          <span :class="['rate', s.row.status]">{{ s.row.rate === null ? '—' : '¥' + Number(s.row.rate).toFixed(2) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="校对结果" width="120" align="center" fixed="right">
        <template #default="s">
          <el-tooltip v-if="s.row.error" :content="s.row.error" placement="top">
            <el-tag :type="statusMeta(s.row.status).type" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
          </el-tooltip>
          <el-tag v-else :type="statusMeta(s.row.status).type" effect="light">{{ statusMeta(s.row.status).label }}</el-tag>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!rows.length" :image-size="70" description="暂无海外结算数据可校对" />
    </div>
  </el-card>
</template>

<script setup>
import { computed } from 'vue'
import { formatMoney } from '@/utils/constants'

const props = defineProps({
  data: { type: Object, default: () => ({ rows: [], summary: {}, threshold: 30 }) },
  period: { type: String, default: '' },
  periods: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:period'])
const rows = computed(() => props.data?.rows || [])
const summary = computed(() => props.data?.summary || {})
const regionRows = computed(() => props.data?.regionSummary || [])
const hasManualMileage = computed(() => regionRows.value.some(r => r.manualMileage))
const periodOptions = computed(() => {
  if (props.periods?.length) return props.periods
  return [...new Set(rows.value.map(r => r.period).filter(Boolean))].sort().reverse()
})
function onPeriodChange (v) { emit('update:period', v || '') }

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
// 采集周期：里程平台 first_day/last_day（YYYYMMDD）→ YYYY-MM-DD
function formatDay (s) {
  const t = String(s || '')
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : ''
}
function dayRangeText (row) {
  const a = formatDay(row?.firstDay); const b = formatDay(row?.lastDay)
  if (!a && !b) return '—'
  return a === b ? a : `${a} ~ ${b}`
}
function formatTime (iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
</script>

<style scoped>
.mileage-card :deep(.el-card__body) { padding-top: 6px; }
.mileage-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.card-title { font-weight: 600; }
.mileage-rule { margin-left: 12px; font-size: 12px; color: var(--text-3); }
.mileage-chips { display: flex; gap: 6px; }
.mileage-tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.period-filter { display: flex; align-items: center; gap: 6px; }
.filter-label { font-size: 12px; color: var(--text-3); white-space: nowrap; }
.mileage-note { font-size: 12px; color: var(--text-3); line-height: 1.7; margin: 2px 0 0; }
/* 每个表格区块间距统一 16px（与页面卡片间距一致） */
.region-block, .monthly-block { margin-top: 16px; }
.sub-title { font-size: 13px; font-weight: 600; color: var(--text-2); margin: 0 0 8px; }
.sub-tip { font-weight: 400; font-size: 12px; color: var(--text-3); margin-left: 10px; }
.mileage-note a { color: var(--primary, #3d63dd); text-decoration: none; }
.unit { font-size: 11px; color: var(--text-3); }
.rate { font-weight: 600; font-variant-numeric: tabular-nums; }
.rate.abnormal { color: #d03050; }
.rate.normal { color: #18a058; }
.rate.missing { color: var(--text-3); }
</style>
