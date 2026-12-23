# 内置字体

| 文件 | 字体 | 用途 | 许可 |
| --- | --- | --- | --- |
| `inter-latin-wght-normal.woff2`、`inter-latin-ext-wght-normal.woff2` | Inter Variable | 拉丁字母 / 数字（单号、金额、统计数字） | SIL Open Font License 1.1 |
| `noto-sans-sc/` | Noto Sans SC Variable（思源黑体） | 中文界面文字 | SIL Open Font License 1.1 |

说明：
- 均为本地打包（不走外网），`src/main.js` 引入 `noto-sans-sc/index.css`，`theme.css` 里定义 Inter 的 `@font-face`；
- Noto Sans SC 按 unicode-range 分片，浏览器只加载当前页面用到的字形分片；
- 来源：`@fontsource-variable/inter@5.0.16`、`@fontsource-variable/noto-sans-sc@5.3.1`（npm/jsDelivr），原始字体版权归各自作者所有，许可证见各上游仓库。
