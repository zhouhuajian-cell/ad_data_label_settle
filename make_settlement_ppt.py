"""生成一页 PPT：智标数据协作平台 · 验收结算确认流（16:9）"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE


def rgb(hex_str):
    return RGBColor.from_string(hex_str)


BG = rgb('F4F6FB')
WHITE = rgb('FFFFFF')
INK = rgb('171C26')
TEXT2 = rgb('4A5567')
TEXT3 = rgb('7D8798')
LINE = rgb('DCE3F0')
PRIMARY = rgb('3D63DD')
PRIMARY_DARK = rgb('2B4DB8')
PRIMARY_BG = rgb('EDF2FE')
VIOLET = rgb('7C5CF0')
TEAL = rgb('0E9F6E')
GREEN = rgb('18A058')
AMBER = rgb('D68A1C')
PURPLE_BG = rgb('F3EFFE')
GREEN_BG = rgb('E9F7F0')

FONT = 'Microsoft YaHei'

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
slide = prs.slides.add_slide(prs.slide_layouts[6])

# 背景
bg = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
bg.fill.solid(); bg.fill.fore_color.rgb = BG; bg.line.fill.background()

# 顶部品牌条
bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.09))
bar.fill.solid(); bar.fill.fore_color.rgb = PRIMARY; bar.line.fill.background()


def add_text(x, y, w, h, text, size=12, bold=False, color=INK, align=PP_ALIGN.LEFT,
             anchor=MSO_ANCHOR.TOP, line_spacing=1.0, space_after=0):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0; tf.margin_right = 0; tf.margin_top = 0; tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    p.space_after = Pt(space_after)
    r = p.add_run(); r.text = text
    f = r.font; f.name = FONT; f.size = Pt(size); f.bold = bold; f.color.rgb = color
    return box


def add_card(x, y, w, h, fill=WHITE, line=LINE, radius=0.07, line_w=0.75):
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    card.adjustments[0] = radius
    card.fill.solid(); card.fill.fore_color.rgb = fill
    card.line.color.rgb = line; card.line.width = Pt(line_w)
    card.shadow.inherit = False
    return card


# ===== 顶部标题区 =====
add_text(0.62, 0.34, 7.6, 0.3, 'MAXIEYE 数据协作平台 · 验收结算主线', 10, True, PRIMARY)
add_text(0.60, 0.62, 7.4, 0.62, '验收结算确认流', 30, True, INK)
add_text(0.62, 1.22, 7.8, 0.36, '已验收数据 → 线上逐级确认 → 结算闭环，每一笔都可确认、可追溯', 12.5, False, TEXT2)

# 右上角信息胶囊
pill = add_card(9.55, 0.55, 3.18, 0.42, PRIMARY_BG, rgb('D6E0FA'), radius=0.5)
add_text(9.72, 0.63, 2.9, 0.28, '单项目 · 按月结算 · 周期必填 YYYY-MM', 9.5, True, PRIMARY_DARK)
pill2 = add_card(9.55, 1.08, 3.18, 0.42, WHITE, LINE, radius=0.5)
add_text(9.72, 1.16, 2.9, 0.28, '8 个环节 · 3 条链路模板 · 1 套状态机', 9.5, False, TEXT2)

# ===== 流程区 =====
FLOW_X, FLOW_Y, FLOW_W = 0.60, 1.92, 12.13
CARD_GAP = 0.155
CARD_W = (FLOW_W - CARD_GAP * 7) / 8
CARD_H = 1.46

stages = [
    ('1', '供应商提交', '供应商', '上传已验收明细与附件'),
    ('2', '工程师确认', '业务工程师', '核对数据与成本中心（可多人会签）'),
    ('3', '财务确认', '财务', '核算扣款 / 税率 → 应付金额'),
    ('4', '统结方提交', '统一结算方', '导入统结明细，金额自动汇总'),
    ('5', '财务二次确认', '财务', '供应商合计 vs 统结方提交'),
    ('6', '负责人确认', '负责人', '复核确认'),
    ('7', '算法确认', '感知工程师', '确认转入感知库'),
    ('8', 'OA 结算确认', 'OA 结算专员', 'OA 系统完成结算后收尾'),
]
stage_colors = [PRIMARY, PRIMARY, PRIMARY, VIOLET, VIOLET, TEAL, TEAL, GREEN]
stage_bgs = [PRIMARY_BG, PRIMARY_BG, PRIMARY_BG, PURPLE_BG, PURPLE_BG, GREEN_BG, GREEN_BG, GREEN_BG]

for i, (num, label, role, detail) in enumerate(stages):
    x = FLOW_X + i * (CARD_W + CARD_GAP)
    add_card(x, FLOW_Y, CARD_W, CARD_H, WHITE, LINE, radius=0.08)
    # 顶部色条
    strip = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(FLOW_Y), Inches(CARD_W), Inches(0.075))
    strip.adjustments[0] = 0.5
    strip.fill.solid(); strip.fill.fore_color.rgb = stage_colors[i]; strip.line.fill.background()
    # 序号圆
    circ = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x + 0.13), Inches(FLOW_Y + 0.16), Inches(0.27), Inches(0.27))
    circ.fill.solid(); circ.fill.fore_color.rgb = stage_bgs[i]
    circ.line.color.rgb = stage_colors[i]; circ.line.width = Pt(0.75)
    add_text(x + 0.13, FLOW_Y + 0.205, 0.27, 0.2, num, 9, True, stage_colors[i], PP_ALIGN.CENTER)
    add_text(x + 0.14, FLOW_Y + 0.46, CARD_W - 0.26, 0.24, label, 11, True, INK)
    add_text(x + 0.14, FLOW_Y + 0.71, CARD_W - 0.26, 0.2, role, 8.5, True, stage_colors[i])
    add_text(x + 0.14, FLOW_Y + 0.94, CARD_W - 0.26, 0.46, detail, 8.2, False, TEXT2, line_spacing=1.1)

# 流程箭头
for i in range(7):
    ax = FLOW_X + (i + 1) * CARD_W + i * CARD_GAP + 0.012
    arrow = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(ax), Inches(FLOW_Y + 0.68), Inches(0.13), Inches(0.16))
    arrow.fill.solid(); arrow.fill.fore_color.rgb = rgb('BCC8E2'); arrow.line.fill.background()
    arrow.shadow.inherit = False

# ===== 链路分流 =====
BR_Y = 3.55
add_text(0.62, BR_Y + 0.035, 1.15, 0.26, '链路分流', 10.5, True, TEXT3)
# 独立结算
c1 = add_card(1.72, BR_Y, 5.02, 0.52, WHITE, rgb('D9E2F2'), radius=0.35)
add_text(1.90, BR_Y + 0.10, 4.75, 0.34, '独立结算（19）  跳过「统结方提交 + 财务二次确认」', 9.3, True, PRIMARY_DARK)
# 海外采集
c2 = add_card(6.86, BR_Y, 5.02, 0.52, WHITE, rgb('D9E2F2'), radius=0.35)
add_text(7.04, BR_Y + 0.10, 4.75, 0.34, '海外数据采集（20）  仅两环节：工程师确认 → OA 结算确认', 9.3, True, PRIMARY_DARK)

# ===== 关键机制 =====
add_text(0.62, 4.29, 3.0, 0.28, '关键机制', 10.5, True, TEXT3)

K_Y, K_H = 4.60, 1.78
K_GAP = 0.18
K_W = (FLOW_W - K_GAP * 3) / 4
rules = [
    ('状态机唯一', 'status 由 currentStage + rejected 推导；任一环节驳回 = 整单退回供应商，修正后从第一环节重走。', PRIMARY),
    ('增幅红线 3.5%', '单张单据（核算后）与「供应商合计 vs 统结方提交」两处校验，超限拦截并告警留痕。', AMBER),
    ('成本中心二次分摊', 'OA 确认完成后，按「统结金额 × 供应商原占比」二次分摊，得到真实成本分布。', TEAL),
    ('提醒 + 全程留痕', '每个环节站内 + 飞书提醒；确认记录、核算、附件与审计全留档，可导出对账明细。', VIOLET),
]
for i, (title, body, color) in enumerate(rules):
    x = 0.60 + i * (K_W + K_GAP)
    add_card(x, K_Y, K_W, K_H, WHITE, LINE, radius=0.06)
    accent = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x + 0.16), Inches(K_Y + 0.20), Inches(0.05), Inches(0.26))
    accent.fill.solid(); accent.fill.fore_color.rgb = color; accent.line.fill.background()
    add_text(x + 0.30, K_Y + 0.19, K_W - 0.44, 0.3, title, 12.2, True, INK)
    add_text(x + 0.18, K_Y + 0.62, K_W - 0.36, 1.02, body, 9.2, False, TEXT2, line_spacing=1.3)

# ===== 页脚 =====
foot_line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.60), Inches(6.72), Inches(12.13), Pt(0.75))
foot_line.fill.solid(); foot_line.fill.fore_color.rgb = rgb('DFE5F0'); foot_line.line.fill.background()
add_text(0.60, 6.86, 5.6, 0.26, 'Maxieye 数据协作平台 · http://10.2.248.6/', 9.2, True, TEXT3)
add_text(7.2, 6.86, 5.53, 0.26, '口径：已验收数据 · 结算确认 · 财务核算 · 统结对比', 9.2, False, TEXT3, PP_ALIGN.RIGHT)

prs.save('data_label_settlement_flow.pptx')
print('saved', len(prs.slides), 'slide(s)')
