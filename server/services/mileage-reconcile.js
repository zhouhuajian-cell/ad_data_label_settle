// 海外结算 × 里程月度校对
// 规则：单价（元/km）= 结算金额 ÷ 当月 2M 里程；>30 元/km 判异常，≤30 都算正常（低于 20 也正常）。
// 里程口径：海外里程分析平台的「2M 覆盖里程」= GPS 覆盖 ∩ 2M 录制（covered_2m_m，米）。
import { ApiError } from '../lib/http.js'
import { bills } from '../repositories/data.js'
import { ROLE, isOverseasCollect } from '../lib/bill-flow.js'
import { hasRole } from '../lib/roles.js'
import { roundMoney } from '../lib/money.js'

export const MILEAGE_RATE_LIMIT = 30 // 元/km，超过即异常
export const MILEAGE_API_DEFAULT = 'http://10.2.248.6:8901'
const CACHE_TTL_MS = 60 * 1000

// 业务确认的「全部周期」地区总里程校正值（km）：东南亚总里程按里程平台口径 19,448 km 计。
// 只影响「全部周期」按地区汇总的总里程/总成本每公里；按月明细仍逐月取平台当月 2M 里程。
export const REGION_MILEAGE_OVERRIDES = { '东南亚（泰国+印尼）': 19448 }
export function manualRegionMileage(region, period) {
  if (period) return null
  return REGION_MILEAGE_OVERRIDES[String(region || '')] ?? null
}

// 项目 → 里程平台区域。按项目名关键字匹配（业务口径）：
//   上研海外数据采集 → 东南亚（泰国）；汉桐拉美四国数据采集 → 南美洲地区；莱斯博海外数据采集 → 欧洲地区
// 以后如果项目名直接带国家/区域（泰国/印尼/欧洲/独联体/南美），也会自动识别。
const REGION_RULES = [
  [/上研|泰国/, '东南亚（泰国）'],
  [/印尼/, '东南亚（印尼）'],
  [/欧洲|莱斯博|MAXI/i, '欧洲地区'],
  [/独联体/, '独联体地区'],
  [/南美|拉美|汉桐/, '南美洲地区']
]

export function regionOfProject(projectName) {
  const name = String(projectName || '')
  for (const [re, region] of REGION_RULES) if (re.test(name)) return region
  return ''
}

// 单据上选择的「地区」→ 里程平台实际提供的区域口径：
// 里程平台目前南美洲只有一个汇总「南美洲地区」，巴西/智利/厄瓜多尔、墨西哥都取这个汇总数据；
// 泰国、印尼按业务要求合并统计——两边都取「东南亚（泰国）+ 东南亚（印尼）」的 2M 里程合计；
// 其余地区（越南/独联体/欧洲/澳新/中国/中东）原样传里程平台，平台没数据时判「无里程数据」。
export function mileageRegionOf(region) {
  const r = String(region || '').trim()
  if (!r) return ''
  if (r.startsWith('南美洲地区')) return '南美洲地区'
  if (r === '东南亚（泰国）' || r === '东南亚（印尼）') return '东南亚（泰国+印尼）'
  return r
}

// 单价校对：公里数必须 > 0；rate > 30 异常；否则正常（包含 <20）
// 里程平台返回的 2M 覆盖里程（GPS 覆盖 ∩ 2M 录制，米）→ km
export function mileageKmOf(data) {
  return Number((Number(data?.covered_2m_m || 0) / 1000).toFixed(2))
}

export function evaluateMileageRate(amount, km) {
  const a = Number(amount) || 0
  const k = Number(km) || 0
  if (!(k > 0)) return { rate: null, status: 'missing' }
  const rate = a / k
  return { rate: Number(rate.toFixed(2)), status: rate > MILEAGE_RATE_LIMIT ? 'abnormal' : 'normal' }
}

const mileageCache = new Map()

function monthRange(period) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(period || ''))
  if (!m) return null
  const year = Number(m[1]); const month = Number(m[2])
  if (month < 1 || month > 12) return null
  const last = new Date(year, month, 0).getDate()
  return { from: `${m[1]}-${m[2]}-01`, to: `${m[1]}-${m[2]}-${String(last).padStart(2, '0')}` }
}

// 合并统计地区 → 需要向里程平台分别查询并相加的区域
const COMBINED_MILEAGE_REGIONS = {
  '东南亚（泰国+印尼）': ['东南亚（泰国）', '东南亚（印尼）']
}

// 单个里程平台区域的原始查询（带缓存）：period 为空 = 全量；YYYY-MM = 当月
async function fetchRawMileage(region, period) {
  let range = null
  if (period) {
    range = monthRange(period)
    if (!range) return null
  }
  const key = `raw|${region}|${period || 'ALL'}`
  const hit = mileageCache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value
  const base = process.env.MILEAGE_API_BASE || MILEAGE_API_DEFAULT
  const qs = new URLSearchParams({ days: '0', region })
  if (range) { qs.set('date_from', range.from); qs.set('date_to', range.to) }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(`${base}/api/dashboard/mileage?${qs}`, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (data && data.ok === false) throw new Error(String(data.error || data.message || 'mileage api error'))
    const reg = Array.isArray(data?.regions) ? data.regions.find(x => x.region === region) : null
    const value = {
      // 按 2M 里程校对：2M 覆盖里程 = GPS 覆盖 ∩ 2M 录制（不用 2M∩8M 的有效里程口径）
      km: mileageKmOf(data),
      days: Number(data?.days || 0),
      gpsKm: Number((Number(data?.gps_stable_m || 0) / 1000).toFixed(2)),
      // 里程平台该区域（或当月）有数据的起止日期 YYYYMMDD
      firstDay: String(reg?.first_day || ''),
      lastDay: String(reg?.last_day || '')
    }
    mileageCache.set(key, { at: Date.now(), value })
    return value
  } finally {
    clearTimeout(timer)
  }
}

// 对外统一取数：合并地区（泰国+印尼）会把各自 2M 里程、天数相加后返回
async function fetchMonthlyMileage(region, period) {
  if (period && !monthRange(period)) return null
  const parts = COMBINED_MILEAGE_REGIONS[region] || [region]
  if (parts.length === 1) return fetchRawMileage(parts[0], period)
  const key = `combined|${region}|${period || 'ALL'}`
  const hit = mileageCache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value
  let km = 0; let days = 0; let gpsKm = 0; let firstDay = ''; let lastDay = ''
  for (const part of parts) {
    const v = await fetchRawMileage(part, period)
    if (!v) return null
    km += v.km; days += v.days; gpsKm += v.gpsKm
    if (v.firstDay && (!firstDay || v.firstDay < firstDay)) firstDay = v.firstDay
    if (v.lastDay && v.lastDay > lastDay) lastDay = v.lastDay
  }
  const value = { km: Number(km.toFixed(2)), days, gpsKm: Number(gpsKm.toFixed(2)), firstDay, lastDay }
  mileageCache.set(key, { at: Date.now(), value })
  return value
}

export async function mileageReconciliation(user, query = {}) {
  if (!hasRole(user, ROLE.CLIENT_PM) && !hasRole(user, ROLE.FINANCE)) {
    throw new ApiError(403, 'FORBIDDEN', '仅管理员或财务可查看里程结算校对')
  }
  const period = String(query.period || '').trim()
  const projectId = Number(query.projectId || 0)

  // 可选的结算周期（不受周期筛选影响，供前端下拉）
  const allPeriods = new Set()
  for (const b of bills) {
    if (!isOverseasCollect(b) || b.status === 'REJECTED') continue
    if (projectId && Number(b.projectId) !== projectId) continue
    if (b.period) allPeriods.add(String(b.period))
  }

  const groups = new Map()
  for (const b of bills) {
    if (!isOverseasCollect(b)) continue
    if (b.status === 'REJECTED') continue
    if (period && String(b.period || '') !== period) continue
    if (projectId && Number(b.projectId) !== projectId) continue
    const p = b.finance?.payableAmount
    const amount = Number(p === undefined || p === null ? b.totalAmount : p) || 0
    // 优先用上传时选的地区；老单据没有地区时按项目名兜底映射。
    // 展示/分组用合并后的地区口径（泰国+印尼 → 东南亚（泰国+印尼）；南美洲细分 → 南美洲地区）
    const rawRegion = String(b.region || '').trim() || regionOfProject(b.projectName)
    const mileageRegion = mileageRegionOf(rawRegion)
    const displayRegion = mileageRegion || rawRegion
    const key = `${b.projectId || 0}|${b.period || ''}|${b.supplierName || ''}|${displayRegion}`
    const g = groups.get(key) || {
      projectId: b.projectId || null, projectName: b.projectName || '未归属项目',
      supplierName: b.supplierName || '', period: String(b.period || ''),
      region: displayRegion, mileageRegion,
      amount: 0, billCount: 0, billNos: [], km: 0, days: 0
    }
    g.amount += amount
    g.billCount++
    g.billNos.push(b.billNo)
    groups.set(key, g)
  }

  // 同一区域+周期只请求一次里程接口
  const mileageByKey = new Map()
  const errorsByKey = new Map()
  for (const g of groups.values()) {
    if (!g.mileageRegion || !monthRange(g.period)) continue
    const key = `${g.mileageRegion}|${g.period}`
    if (!mileageByKey.has(key) && !errorsByKey.has(key)) {
      try { mileageByKey.set(key, await fetchMonthlyMileage(g.mileageRegion, g.period)) }
      catch (e) { errorsByKey.set(key, e?.name === 'AbortError' ? '里程接口超时' : String(e?.message || '里程接口异常')) }
    }
  }

  const rows = []
  for (const g of groups.values()) {
    const key = `${g.mileageRegion}|${g.period}`
    const mm = g.mileageRegion && monthRange(g.period) ? mileageByKey.get(key) : null
    const err = errorsByKey.get(key) || ''
    let status = 'unmapped'; let rate = null; let km = 0; let days = 0
    if (!g.mileageRegion) status = 'unmapped'
    else if (!monthRange(g.period)) status = 'no_period'
    else if (err) status = 'error'
    else if (mm) {
      km = mm.km; days = mm.days
      const ev = evaluateMileageRate(g.amount, km)
      rate = ev.rate; status = ev.status
    }
    rows.push({
      projectId: g.projectId, projectName: g.projectName, supplierName: g.supplierName,
      period: g.period, region: g.region, mileageRegion: g.mileageRegion, amount: roundMoney(g.amount),
      km, days, rate, status, error: err, billCount: g.billCount, billNos: g.billNos,
      firstDay: mm?.firstDay || '', lastDay: mm?.lastDay || ''
    })
  }
  rows.sort((a, b) => String(b.period).localeCompare(String(a.period)) || a.projectName.localeCompare(b.projectName))

  // 按地区汇总：总成本 / 总里程（金额合计 ÷ 2M里程合计，加权口径，不是各月单价的简单平均）
  // 口径：只统计「有结算单的结算月」的里程，不用该地区未结算月份的全量里程（否则单公里成本被摊薄/不准）；
  //       同一地区同一月份多个项目只计一次该月的地区里程。
  const regionMap = new Map()
  const seenRegionPeriod = new Set()
  for (const r of rows) {
    const key = r.region || '未选择地区'
    const g = regionMap.get(key) || {
      region: key, amount: 0, km: 0, days: 0, billGroups: 0,
      normal: 0, abnormal: 0, missing: 0, firstDay: '', lastDay: '', periods: new Set()
    }
    g.amount += r.amount; g.billGroups++
    if (r.period) g.periods.add(String(r.period))
    if (r.status === 'normal') g.normal++
    else if (r.status === 'abnormal') g.abnormal++
    else if (r.status === 'missing') g.missing++
    // 采集周期：只取参与汇总的结算月里程起止日期（不超过结算月份）
    const rpKey = `${key}|${r.period}`
    if (!seenRegionPeriod.has(rpKey)) {
      seenRegionPeriod.add(rpKey)
      g.km += Number(r.km) || 0
      g.days += Number(r.days) || 0
      if (r.firstDay && (!g.firstDay || r.firstDay < g.firstDay)) g.firstDay = r.firstDay
      if (r.lastDay && r.lastDay > g.lastDay) g.lastDay = r.lastDay
    }
    regionMap.set(key, g)
  }
  const regionSummary = [...regionMap.values()].map(g => {
    const manualKm = manualRegionMileage(g.region, period)
    const km = manualKm === null ? g.km : manualKm
    const ev = evaluateMileageRate(g.amount, km)
    return {
      ...g, amount: roundMoney(g.amount), km: Number(km.toFixed(2)),
      // 该地区汇总包含的结算周期（升序，如 2026-06、2026-07...）
      periods: [...g.periods].sort(),
      manualMileage: manualKm !== null,
      rate: ev.rate, status: ev.status
    }
  }).sort((a, b) => b.amount - a.amount)

  const count = (s) => rows.filter(r => r.status === s).length
  return {
    rows,
    // 按地区汇总：结算金额合计 / 2M里程合计 / 总成本每公里（加权）
    regionSummary,
    // 可选结算周期（降序）
    periods: [...allPeriods].sort().reverse(),
    threshold: MILEAGE_RATE_LIMIT,
    rule: '单价（元/km）= 结算金额 ÷ 当月 2M 里程（GPS覆盖∩2M录制）；≤30 正常（低于20也正常），>30 异常',
    // 正常/异常/无里程/未映射/周期缺失/接口异常
    summary: {
      total: rows.length, normal: count('normal'), abnormal: count('abnormal'),
      missing: count('missing'), unmapped: count('unmapped'), noPeriod: count('no_period'), error: count('error'),
      amount: roundMoney(rows.reduce((s, r) => s + r.amount, 0))
    },
    source: `${process.env.MILEAGE_API_BASE || MILEAGE_API_DEFAULT}/mileage.html`,
    generatedAt: new Date().toISOString()
  }
}
