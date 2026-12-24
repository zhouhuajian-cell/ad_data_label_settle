// 结算地区映射（结算仪表盘 / 里程校对共用）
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

// 单据上选择的「地区」→ 统一的地区口径：
//   南美洲的细分选项（巴西/智利/厄瓜多尔、墨西哥）→ 南美洲地区；
//   东南亚（泰国）/ 东南亚（印尼）→ 合并为「东南亚（泰国+印尼）」；
//   其余地区（越南/独联体/欧洲/澳新/中国/中东）原样返回。
export function mileageRegionOf(region) {
  const r = String(region || '').trim()
  if (!r) return ''
  if (r.startsWith('南美洲地区')) return '南美洲地区'
  if (r === '东南亚（泰国）' || r === '东南亚（印尼）') return '东南亚（泰国+印尼）'
  return r
}
