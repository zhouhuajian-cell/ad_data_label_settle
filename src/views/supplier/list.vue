<template>
  <div class="summary-page">
    <!-- 筛选 -->
    <el-card shadow="never" class="filter-card">
      <div class="filter-bar">
        <el-select v-model="filters.projectId" placeholder="全部项目" clearable class="fl-select" @change="load">
          <el-option v-for="p in projectOptions" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-select v-model="filters.period" placeholder="全部结算周期" clearable class="fl-select" @change="load">
          <el-option v-for="p in periodOptions" :key="p" :label="p" :value="p" />
        </el-select>
        <el-button :icon="Refresh" @click="load">刷新</el-button>
        <span class="tip">口径：金额优先取统结方提交金额；未走统结环节的取「应付金额」（未核算用基础金额）；已结算 = 流程全部通过；<b>海外采集按账号身份单独统计，不混入国内</b></span>
      </div>
    </el-card>

    <!-- 国内 / 海外采集：两块独立统计 -->
    <SettlementGroupPanel
      v-for="g in groupList"
      :key="g.key"
      :title="g.title"
      :subtitle="g.subtitle"
      :accent="g.accent"
      :dimension="g.dimension"
      :data="g.data"
    />

    <!-- 海外结算 × 里程月度校对（≤30 元/km 正常，>30 异常） -->
    <MileageReconciliationPanel
      :data="mileage"
      :period="filters.period"
      :periods="periodOptions"
      @update:period="onMileagePeriodChange"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { settlementSummaryApi, mileageReconciliationApi } from '@/api/finance'
import { listProjectOptionsApi } from '@/api/projects'
import SettlementGroupPanel from './components/SettlementGroupPanel.vue'
import MileageReconciliationPanel from './components/MileageReconciliationPanel.vue'

const filters = reactive({ projectId: null, period: '' })
const projectOptions = ref([])
const periodOptions = ref([])
const groups = ref({ domestic: {}, overseas: {} })
const mileage = ref({ rows: [], summary: {}, threshold: 30, source: '' })

const groupList = computed(() => [
  {
    key: 'domestic',
    title: '国内结算',
    subtitle: '标准供应商 / 独立结算（非海外采集账号）',
    accent: '#3d63dd',
    dimension: 'costCenter',
    data: groups.value.domestic || {}
  },
  {
    key: 'overseas',
    title: '海外数据采集',
    subtitle: '持「海外数据采集(20)」身份的供应商账号 · 独立统计',
    accent: '#0e9f6e',
    dimension: 'project',
    data: groups.value.overseas || {}
  }
])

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
@media (max-width: 1180px) {
  .fl-select { width: 100%; }
}
</style>
