// 验收数据解析：兼容「柏通-智驾南美四国数」类海外数采结算单模板
// 表头：序号 | 成本类目 | 数量 | 单位 | 类别 | 含税单价（元） | 含税总价（元） | 备注
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parseAcceptanceExcel, parseSettlementSheet } from '../server/services/excel.js'

const admin = { roleType: 1, id: 1, userName: '测试管理员' }
const body = () => ({
  fileData: fs.readFileSync(path.resolve('tests/fixtures/baotong-overseas-template.xlsx')).toString('base64'),
  fileName: 'baotong-overseas-template.xlsx'
})

test('解析兼容：成本类目 / 含税单价（元） / 含税总价（元）模板', async () => {
  const out = await parseAcceptanceExcel(admin, body())
  // 0 数量的占位行 + 小计行都不进明细，只剩 3 条有效成本项
  assert.equal(out.total, 3)
  assert.deepEqual(out.items.map(i => i.taskName), ['驾驶员工资', '燃料费', '数据回传-快递带回'])
  assert.deepEqual(out.items.map(i => [i.quantity, i.unit, i.unitPrice, i.amount]), [
    [2, '人天', 100, 200],
    [1.5, '百公里', 150, 225],
    [2, '次', 4500, 9000]
  ])
  assert.equal(out.items[1].remark, '实际采集里程说明')
  // WPS 单元格图片公式不应当成备注文本
  assert.equal(out.items[2].remark, '')
  assert.equal(Number(out.items.reduce((s, i) => s + i.amount, 0).toFixed(3)), 9425)
  assert.equal(out.suggestedFormula, '数量*单价')
  assert.ok(out.matchedFields.includes('taskName'))
  assert.ok(out.matchedFields.includes('amount'))
})

test('解析兼容：同一模板用于待结算单也能识别', async () => {
  const out = await parseSettlementSheet(admin, body())
  assert.equal(out.total, 3)
  assert.equal(out.suggestedFormula, '数量*单价')
  assert.equal(Number(out.items.reduce((s, i) => s + i.amount, 0).toFixed(3)), 9425)
})

test('解析兼容：费用项为费用大类 + 项目名作明细列 + 未税/含税合计（MAXI 欧洲项目模板）', async () => {
  const fileData = fs.readFileSync(path.resolve('tests/fixtures/maxi-europe-template.xlsx')).toString('base64')
  const out = await parseAcceptanceExcel(admin, { fileData, fileName: 'maxi-europe-template.xlsx' })
  // 占位行（数量0无金额）与「总计」行不进明细
  assert.equal(out.total, 4)
  assert.deepEqual(out.items.map(i => i.taskName), ['采集工程师工天（天）', '采集工程师差旅费（天）', '车辆运营费（Km）', '物资物品'])
  assert.equal(out.items[0].quantity, 10)
  assert.equal(out.items[0].unitPrice, 100, '采集单价(元) 不能错配到费用项列')
  assert.equal(out.items[1].remark, '差旅说明')
  // 单价未税、金额取含税合计：金额直接取表内「合计（含税）」，不用 数量×未税单价 重算
  assert.deepEqual(out.items.map(i => i.amount), [1060, 106, 424, 106])
  assert.equal(Number(out.items.reduce((s, i) => s + i.amount, 0).toFixed(2)), 1696)
  assert.equal(out.suggestedFormula, '金额')
})
