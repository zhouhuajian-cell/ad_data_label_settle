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
