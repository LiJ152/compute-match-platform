<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <section class="modal-card quote-modal" role="dialog" aria-modal="true" aria-label="生成脱敏对客报价单">
      <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px">
          <b>脱敏对客报价方案卡</b>
          <span class="tag teal">已隐藏上游名称与底价</span>
        </div>
        <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="$emit('close')">×</button>
      </div>

      <div v-if="recentQuotes.length" class="banner blue" style="margin-bottom:12px">
        <div>
          <b>防串价提醒</b>：曾向「{{ form.customerName }}」发出过 {{ recentQuotes.length }} 次报价，最近一次为
          <b class="num">{{ String(recentQuotes[0].sentAt).slice(0, 10) }}</b> 报
          <b class="num">¥{{ Number(recentQuotes[0].price || 0).toLocaleString('zh-CN') }} {{ recentQuotes[0].unit }}</b>（{{ recentQuotes[0].channel }}）。
        </div>
      </div>

      <div v-if="upstreamBasePrice > 0" class="markup-box">
        <div class="markup-head">
          <span>内部加价测算 <small class="muted">（仅本窗口可见，绝不会出现在对客文案与报价图中）</small></span>
          <strong class="num">上游参考底价：¥{{ upstreamBasePrice.toLocaleString('zh-CN') }}</strong>
        </div>
        <div class="markup-controls">
          <div class="markup-mode">
            <button :class="['qv-pill', { active: markupMode === 'amount' }]" type="button" @click="setMarkupMode('amount')">+ 元</button>
            <button :class="['qv-pill', { active: markupMode === 'percent' }]" type="button" @click="setMarkupMode('percent')">+ %</button>
          </div>
          <input
            v-model.number="markupValue"
            type="number"
            min="0"
            step="any"
            class="input markup-input"
            :placeholder="markupMode === 'percent' ? '加价比例 %' : '加价金额 元'"
            @input="applyMarkup"
          />
          <button v-for="p in markupPresets" :key="p.label" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="pickMarkupPreset(p)">
            {{ p.label }}
          </button>
          <span v-if="estimatedSpread !== null" class="tag teal num" style="margin-left:auto">
            每单位毛利 {{ estimatedSpread >= 0 ? '+' : '' }}¥{{ estimatedSpread.toLocaleString('zh-CN') }}
          </span>
        </div>
      </div>

      <div class="form-grid cols-3" style="margin-bottom:12px">
        <label class="field">目标客户（用于防串价留痕）<input v-model="form.customerName" class="input" placeholder="如：深圳智语大模型科技" /></label>
        <label class="field">对客单价（元）<input v-model.number="form.customerPrice" class="input" type="number" min="0" step="0.01" /></label>
        <label class="field">计价单位
          <select v-model="form.customerUnit" class="select">
            <option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option>
          </select>
        </label>
        <label class="field">含税口径
          <select v-model="form.priceMode" class="select"><option>含税</option><option>未税</option></select>
        </label>
        <label class="field">发票类型
          <select v-model="form.invoiceType" class="select"><option>专票</option><option>普票</option><option>待补</option></select>
        </label>
        <label class="field">报价有效至<input v-model="form.validUntil" class="input" type="date" /></label>
        <label class="field">脱敏节点代号
          <select v-model="form.nodeLabel" class="select">
            <option>节点 A</option><option>节点 B</option><option>节点 C</option>
          </select>
        </label>
        <label class="field span-2">补充说明<input v-model="form.note" class="input" placeholder="如：含远程测试窗口" /></label>
      </div>
      <label class="field">
        <span>对外报价文本预览（可直接发微信或生成 B+C 高清报价图）</span>
        <textarea :value="quoteText" class="textarea" style="min-height:175px;font-family:var(--font-mono)" readonly></textarea>
      </label>
      <div class="modal-actions quote-actions">
        <button class="btn" type="button" @click="printPdf">打印 / 另存 PDF</button>
        <button class="btn" type="button" @click="downloadQuoteImage">下载报价图</button>
        <button class="btn" type="button" @click="copyQuote">复制微信文字版</button>
        <button class="btn btn-orange" type="button" @click="copyQuoteImage">复制高清报价图（发微信）</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { QUOTE_UNITS, buildCustomerQuoteText, getRecentQuotesForCustomer, recordQuoteDispatch } from '../data.js'

const props = defineProps({
  resource: { type: Object, default: () => ({}) },
  deal: { type: Object, default: () => ({}) },
  demand: { type: Object, default: () => ({}) },
  initialPrice: { type: [Number, String], default: '' },
  initialUnit: { type: String, default: '元 / 台 / 月' },
  initialInvoice: { type: String, default: '专票' },
  initialPriceMode: { type: String, default: '含税' },
  initialValidUntil: { type: String, default: '' }
})
const emit = defineEmits(['close', 'notify'])

const form = reactive({
  customerName: props.demand?.customerName || '',
  customerPrice: props.initialPrice === '' ? null : Number(props.initialPrice),
  customerUnit: props.initialUnit || '元 / 台 / 月',
  priceMode: props.initialPriceMode || '含税',
  invoiceType: props.initialInvoice || '专票',
  validUntil: props.initialValidUntil || '',
  nodeLabel: '节点 A',
  note: ''
})

const recentQuotes = computed(() => getRecentQuotesForCustomer(form.customerName, 5))

const upstreamBasePrice = computed(() => {
  const quotes = [...(props.resource?.quotes || [])].reverse()
  const latest = quotes.find(q => !q.supersededAt && q.status !== '已被新版本取代' && Number(q.amount) > 0) || quotes.find(q => Number(q.amount) > 0)
  return latest ? Number(latest.amount) : 0
})
const markupMode = ref('amount')
const markupValue = ref('')
const markupPresets = [
  { mode: 'percent', value: 5, label: '+5%' },
  { mode: 'percent', value: 10, label: '+10%' },
  { mode: 'amount', value: 2000, label: '+2000' },
  { mode: 'amount', value: 5000, label: '+5000' }
]
const estimatedSpread = computed(() => {
  if (!(upstreamBasePrice.value > 0) || form.customerPrice == null || form.customerPrice === '') return null
  const diff = Number(form.customerPrice) - upstreamBasePrice.value
  return Number.isFinite(diff) ? Math.round(diff * 100) / 100 : null
})
function setMarkupMode(mode) {
  markupMode.value = mode
  applyMarkup()
}
function applyMarkup() {
  if (!(upstreamBasePrice.value > 0)) return
  const val = Number(markupValue.value)
  if (!Number.isFinite(val) || val < 0 || markupValue.value === '') return
  const next = markupMode.value === 'percent'
    ? upstreamBasePrice.value * (1 + val / 100)
    : upstreamBasePrice.value + val
  form.customerPrice = Math.round(next * 100) / 100
}
function pickMarkupPreset(p) {
  markupMode.value = p.mode
  markupValue.value = p.value
  applyMarkup()
}

function logDispatch(channel) {
  if (!form.customerName.trim() && !(form.customerPrice > 0)) return
  recordQuoteDispatch({
    customerName: form.customerName.trim() || '未指定客户',
    resourceName: props.resource?.supplierName || '',
    spec: props.resource?.modelText || props.resource?.model || '',
    price: form.customerPrice,
    unit: form.customerUnit,
    priceMode: form.priceMode,
    invoiceType: form.invoiceType,
    channel,
    isDemo: Boolean(props.resource?.isDemo || props.demand?.isDemo)
  })
}

const quoteText = computed(() => buildCustomerQuoteText({
  resource: props.resource,
  deal: props.deal,
  demand: { ...(props.demand || {}), customerName: form.customerName || props.demand?.customerName },
  customerPrice: form.customerPrice,
  customerUnit: form.customerUnit,
  priceMode: form.priceMode,
  invoiceType: form.invoiceType,
  validUntil: form.validUntil,
  nodeLabel: form.nodeLabel,
  note: form.note
}))

async function copyQuote() {
  logDispatch('微信文字版')
  try {
    await navigator.clipboard?.writeText(quoteText.value)
    emit('notify', '脱敏对客报价文本已复制并记入防串价日志')
  } catch {
    emit('notify', '请手动全选文本框内容复制')
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function renderQuoteCardCanvas() {
  const r = props.resource || {}
  const d = props.demand || {}
  const regionText = typeof r.region === 'string'
    ? r.region
    : [r.region?.province, r.region?.city].filter(Boolean).join(' ') || '待确认'
  const brandModel = [
    r.machineBrand === '其他' ? r.machineBrandCustom : r.machineBrand,
    r.modelText || (r.model === '其他' ? r.customModel : r.model)
  ].filter(Boolean).join(' · ') || d.modelText || '算力服务器'
  const scale = [
    r.cardsPerMachine ? `单机 ${r.cardsPerMachine} 卡` : '',
    r.rentableMachines ? `可供 ${r.rentableMachines} 台` : ''
  ].filter(Boolean).join(' / ') || '待确认'

  const rows = [
    ['方案节点', `${form.nodeLabel || '节点 A'}（已隐藏上游主体）`],
    ['核心配置', `${brandModel}${r.vram ? `（显存 ${r.vram}）` : ''}`],
    ['规模与地域', `${scale} · ${regionText}`],
    ['交付与付款', `${r.deliveryMode || '待确认'} · ${r.paymentMethod || '待确认'}`],
    ['起租与租期', `起租 ${r.minRentalUnit || '1 台'} / 租期 ${r.rentTerm || '待确认'}`],
    ['验证条件', `${r.trialSupported ? '支持远程试机' : '试机待协商'} / ${r.siteVisitAllowed ? '可预约看机房' : '看机房待协商'}`]
  ]
  if (r.clusterNetwork && r.clusterNetwork !== '待确认') rows.push(['集群组网', r.clusterNetwork])
  const hw = [
    r.machineSpec?.cpu ? `CPU ${r.machineSpec.cpu}` : '',
    r.machineSpec?.memory ? `内存 ${r.machineSpec.memory}` : '',
    r.machineSpec?.storage ? `存储 ${r.machineSpec.storage}` : '',
    r.machineSpec?.bandwidth ? `带宽 ${r.machineSpec.bandwidth}` : ''
  ].filter(Boolean)
  if (hw.length) rows.push(['硬件细节', hw.join(' · ')])
  if (form.note) rows.push(['补充说明', form.note])

  const width = 760
  const pad = 28
  const cardX = pad
  const cardY = pad
  const cardW = width - pad * 2
  const rowHeight = 42
  const headerH = 82
  const priceH = 92
  const footerH = 54
  const cardH = headerH + priceH + rows.length * rowHeight + footerH + 20
  const height = cardH + pad * 2

  const dpr = 2
  const canvas = document.createElement('canvas')
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  // 天青瓷白底 + 16px 极淡点阵纹理
  ctx.fillStyle = '#F4F7F8'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = 'rgba(27, 77, 92, 0.1)'
  for (let gx = 16; gx < width; gx += 16) {
    for (let gy = 16; gy < height; gy += 16) {
      ctx.fillRect(gx, gy, 1.2, 1.2)
    }
  }

  // 主浮岛白卡
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#DCE4E7'
  ctx.lineWidth = 1
  ctx.stroke()

  // 朱砂方印 Logo「算」
  drawRoundedRect(ctx, cardX + 28, cardY + 24, 34, 34, 8)
  ctx.fillStyle = '#D6453A'
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '700 17px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('算', cardX + 36, cardY + 47)

  // 标题与日期
  ctx.fillStyle = '#141C21'
  ctx.font = '700 20px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('算力资源配置与报价方案', cardX + 74, cardY + 40)
  ctx.fillStyle = '#7A8B94'
  ctx.font = '400 12px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`${d.customerName ? `致 ${d.customerName} · ` : ''}生成日期 ${new Date().toISOString().slice(0, 10)}`, cardX + 74, cardY + 59)

  // 暗墨 LCD 价格块
  const priceTop = cardY + headerH
  drawRoundedRect(ctx, cardX + 28, priceTop, cardW - 56, priceH, 10)
  ctx.fillStyle = '#171B18'
  ctx.fill()
  ctx.fillStyle = '#8CD6A8'
  ctx.font = '500 12px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`对客报价（${form.priceMode || '含税'} · ${form.invoiceType || '专票'}）`, cardX + 46, priceTop + 26)
  ctx.fillStyle = '#74E3A0'
  ctx.font = '700 28px "JetBrains Mono", Inter, "Microsoft YaHei", sans-serif'
  const priceText = form.customerPrice != null && form.customerPrice !== ''
    ? `¥${Number(form.customerPrice).toLocaleString('zh-CN')} ${form.customerUnit || '元 / 台 / 月'}`
    : '待报价确认'
  ctx.fillText(priceText, cardX + 46, priceTop + 66)

  // 虚线参数行
  let y = priceTop + priceH + 24
  rows.forEach(([label, val], idx) => {
    if (idx > 0) {
      ctx.save()
      ctx.setLineDash([4, 4])
      ctx.strokeStyle = '#E5ECEE'
      ctx.beginPath()
      ctx.moveTo(cardX + 28, y - 12)
      ctx.lineTo(cardX + cardW - 28, y - 12)
      ctx.stroke()
      ctx.restore()
    }
    ctx.fillStyle = '#7A8B94'
    ctx.font = '500 13px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(label, cardX + 30, y + 12)
    ctx.fillStyle = '#141C21'
    ctx.font = '500 14px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
    const clipped = String(val).length > 42 ? String(val).slice(0, 41) + '…' : String(val)
    ctx.fillText(clipped, cardX + 142, y + 12)
    y += rowHeight
  })

  // 底部有效期
  ctx.fillStyle = '#7A8B94'
  ctx.font = '400 12px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`报价有效期：${form.validUntil || '7 日内有效（以正式书面盖章为准）'}`, cardX + 28, cardY + cardH - 22)

  return canvas
}

function triggerDownloadCanvas(canvas) {
  const url = canvas.toDataURL('image/png')
  const a = document.createElement('a')
  a.href = url
  a.download = `算力报价方案-${new Date().toISOString().slice(0, 10)}.png`
  a.click()
}

function downloadQuoteImage() {
  logDispatch('下载报价图')
  const canvas = renderQuoteCardCanvas()
  triggerDownloadCanvas(canvas)
  emit('notify', '脱敏报价方案图已下载并记入防串价日志')
}

async function copyQuoteImage() {
  logDispatch('微信报价图')
  const canvas = renderQuoteCardCanvas()
  try {
    const blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob failed')), 'image/png'))
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      emit('notify', '高清报价图已复制到剪贴板，可在微信/QQ 直接 Ctrl+V 发送')
      return
    }
  } catch {}
  triggerDownloadCanvas(canvas)
  emit('notify', '当前环境不支持直接写图片到剪贴板，已自动下载报价图')
}

function printPdf() {
  logDispatch('PDF打印')
  const win = window.open('', '_blank', 'width=760,height=820')
  if (!win) { emit('notify', '浏览器拦截了弹窗，请允许弹窗后重试'); return }
  const escaped = quoteText.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br/>')
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>算力方案报价单</title><style>body{font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif;padding:42px;color:#141C21;line-height:1.8;font-size:14px}h1{font-size:20px;border-bottom:1px solid #DCE4E7;padding-bottom:10px;margin-bottom:20px}.box{background:#F4F7F8;border:1px solid #DCE4E7;border-radius:10px;padding:20px}</style></head><body><h1>算力资源配置与报价方案</h1><div class="box">${escaped}</div><script>window.print()<\/script></body></html>`)
  win.document.close()
}
function onModalEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopImmediatePropagation()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onModalEsc, true))
onUnmounted(() => window.removeEventListener('keydown', onModalEsc, true))
</script>

<style scoped>
.quote-modal { width: min(680px, calc(100% - 32px)); max-height: 88vh; overflow: auto; }
.quote-actions { flex-wrap: wrap; }
.markup-box {
  margin-bottom: 12px; padding: 10px 12px; border-radius: var(--r-sm);
  background: var(--surface-soft); border: 1px solid var(--line-soft);
  display: grid; gap: 8px;
}
.markup-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.84rem; color: var(--ink-2); }
.markup-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.markup-mode { display: inline-flex; gap: 4px; }
.markup-input { width: 124px; min-height: 30px; padding: 4px 8px; font-size: 0.85rem; }
</style>
