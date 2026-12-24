// 海外结算 × 里程月度校对：单价规则与项目→地区映射
import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateMileageRate, regionOfProject, mileageRegionOf, MILEAGE_RATE_LIMIT } from '../server/services/mileage-reconcile.js'

test('里程校对：单价 = 金额 ÷ 有效里程；≤30 正常（低于20也正常），>30 异常', () => {
  assert.equal(MILEAGE_RATE_LIMIT, 30)
  // 例子：10 万 ÷ 1 万公里 = 10 元/km，低于 20 也正常
  assert.deepEqual(evaluateMileageRate(100000, 10000), { rate: 10, status: 'normal' })
  assert.equal(evaluateMileageRate(20000, 1000).status, 'normal') // 20 正常
  assert.equal(evaluateMileageRate(30000, 1000).status, 'normal') // 30 正常（边界）
  const over = evaluateMileageRate(30001, 1000)
  assert.equal(over.status, 'abnormal')
  assert.equal(over.rate, 30) // 展示保留 2 位；阈值判断用原始值 30.001 > 30
  assert.equal(evaluateMileageRate(43070, 1000).status, 'abnormal') // 43.07
  // 无里程：无法校对，不能算正常
  assert.deepEqual(evaluateMileageRate(100000, 0), { rate: null, status: 'missing' })
})

test('里程校对：海外项目 → 里程平台地区映射', () => {
  assert.equal(regionOfProject('上研海外数据采集'), '东南亚（泰国）')
  assert.equal(regionOfProject('汉桐拉美四国数据采集'), '南美洲地区')
  assert.equal(regionOfProject('莱斯博海外数据采集'), '欧洲地区')
  assert.equal(regionOfProject('顺义_印尼数据采集'), '东南亚（印尼）')
  assert.equal(regionOfProject('某独联体项目'), '独联体地区')
  assert.equal(regionOfProject('国内M57项目'), '')
})

test('里程校对：上传地区对接里程平台区域（南美洲细分→汇总）', () => {
  assert.equal(mileageRegionOf('南美洲地区（巴西/智利/厄瓜多尔）'), '南美洲地区')
  assert.equal(mileageRegionOf('南美洲地区（墨西哥）'), '南美洲地区')
  assert.equal(mileageRegionOf('东南亚（泰国）'), '东南亚（泰国）')
  assert.equal(mileageRegionOf('东南亚（越南）'), '东南亚（越南）')
  assert.equal(mileageRegionOf('澳新地区'), '澳新地区')
  assert.equal(mileageRegionOf('中东地区'), '中东地区')
  assert.equal(mileageRegionOf('中国'), '中国')
  assert.equal(mileageRegionOf(''), '')
})
