<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <section class="modal-card quote-modal" role="dialog" aria-modal="true" aria-label="生成高清对客报价图">
      <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px">
          <b>对客报价方案卡</b>
          <span class="tag teal">防串价留痕</span>
        </div>
        <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="$emit('close')">×</button>
      </div>

      <div v-if="deal?.id" :class="['banner', dealRegistrationInfo.registered ? 'teal' : 'amber']" style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div>
          <template v-if="dealRegistrationInfo.registered">
            <b>✓ 防跳单已报备</b>：已向「{{ dealRegistrationInfo.reportedTo || '上游机房' }}」登记报备<template v-if="dealRegistrationInfo.firstRecommendedAt">（{{ dealRegistrationInfo.firstRecommendedAt }}）</template><template v-if="dealRegistrationInfo.protectionDays"> · 保护期 {{ dealRegistrationInfo.protectionDays }} 天</template>
          </template>
          <template v-else>
            <b>防跳单提醒</b>：本单尚未登记上游报备，发报价前建议先书面报备客户保护期（不阻断当前发图）
          </template>
        </div>
        <button
          v-if="!dealRegistrationInfo.registered"
          type="button"
          class="btn btn-sm"
          @click="$emit('goto-registration')"
        >去登记报备 →</button>
      </div>

      <div v-if="recentQuotes.length" class="banner blue" style="margin-bottom:12px">
        <div>
          <b>防串价提醒</b>：曾向「{{ form.customerName }}」发出过 {{ recentQuotes.length }} 次报价，最近一次为
          <b class="num">{{ formatQuoteDate(recentQuotes[0].sentAt) }}</b> 报
          <b class="num">¥{{ Number(recentQuotes[0].price || 0).toLocaleString('zh-CN') }} {{ recentQuotes[0].unit }}</b>（{{ recentQuotes[0].channel }}）。
        </div>
      </div>

      <div v-if="state.role === 'boss' && upstreamBasePrice > 0" class="markup-box">
        <div class="markup-head">
          <span>内部加价测算 <small class="muted">（仅本窗口可见，绝不会出现在对客文案与报价图中）</small></span>
          <strong class="num">上游参考底价：¥{{ upstreamBasePrice.toLocaleString('zh-CN') }} {{ upstreamBaseUnit }}</strong>
        </div>
        <div v-if="!isUnitMatched" class="unit-mismatch-warn">
          单位不一致：上游底价为「{{ upstreamBaseUnit }}」，当前对客计价为「{{ form.customerUnit }}」，已暂停自动加价与毛利测算，请统一单位或手动核对单价。
        </div>
        <div class="markup-controls">
          <div class="markup-mode">
            <button :class="['qv-pill', { active: markupMode === 'amount' }]" type="button" :disabled="!isUnitMatched" @click="setMarkupMode('amount')">+ 元</button>
            <button :class="['qv-pill', { active: markupMode === 'percent' }]" type="button" :disabled="!isUnitMatched" @click="setMarkupMode('percent')">+ %</button>
          </div>
          <input
            v-model.number="markupValue"
            type="number"
            min="0"
            step="any"
            class="input markup-input"
            :disabled="!isUnitMatched"
            :placeholder="markupMode === 'percent' ? '加价比例 %' : '加价金额 元'"
            @input="applyMarkup"
          />
          <button v-for="p in markupPresets" :key="p.label" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" :disabled="!isUnitMatched" @click="pickMarkupPreset(p)">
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
        <div class="field"><span>报价有效至</span><DatePicker v-model="form.validUntil" preset="validity" aria-label="报价有效至" /></div>
        <label class="field">方案节点代号
          <select v-model="form.nodeLabel" class="select">
            <option>节点 A</option><option>节点 B</option><option>节点 C</option>
          </select>
        </label>
        <label class="field span-2">补充说明<input v-model="form.note" class="input" placeholder="如：含远程测试窗口" /></label>
      </div>
      <label class="field">
        <span>对外报价文本预览（可直接发微信或生成高清报价图）</span>
        <textarea :value="quoteText" class="textarea" style="min-height:160px;font-family:var(--font-mono)" readonly></textarea>
      </label>
      <div v-if="previewImageUrl" class="quote-preview-box">
        <div class="quote-preview-head">
          <span>高清报价卡片实时预览</span>
          <small class="muted">打印、下载与复制微信图均采用此卡片样式</small>
        </div>
        <img :src="previewImageUrl" alt="对客报价方案卡片预览" class="quote-preview-img" />
      </div>
      <div v-if="syncedNote" class="banner teal" style="margin-top:12px">
        <b>✓ 已保存</b><span>{{ syncedNote }}</span>
      </div>
      <div v-else-if="deal?.id" class="small muted" style="margin-top:12px">复制或下载报价后，会自动记入本单「对客报价」并推进商机阶段，无需另外保存。</div>
      <div class="modal-actions quote-actions">
        <button class="btn" type="button" @click="printPdf">打印卡片 / 另存 PDF</button>
        <button class="btn" type="button" @click="downloadQuoteImage">下载报价图</button>
        <button class="btn" type="button" @click="copyQuote">复制微信文字版</button>
        <button class="btn btn-orange" type="button" @click="copyQuoteImage">复制高清报价图（发微信）</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { QUOTE_UNITS, buildCustomerQuoteText, formatFieldValue, formatLocalDate, getRecentQuotesForCustomer, recordQuoteDispatch, state } from '../data.js'
import DatePicker from './DatePicker.vue'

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
const emit = defineEmits(['close', 'notify', 'dispatched', 'goto-registration'])

const dealRegistrationInfo = computed(() => {
  const reg = props.deal?.registration || {}
  const firstRecommendedAt = String(reg.firstRecommendedAt || '').trim()
  const reportedTo = String(reg.reportedTo || '').trim()
  const protectionDays = Number(reg.protectionDays ?? props.deal?.fee?.protectionDays ?? 0) || 0
  const registered = Boolean(firstRecommendedAt || reportedTo)
  return { registered, firstRecommendedAt, reportedTo, protectionDays }
})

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

function formatQuoteDate(sentAt) {
  if (!sentAt) return formatLocalDate()
  const d = new Date(sentAt)
  return Number.isNaN(d.getTime()) ? String(sentAt).slice(0, 10) : formatLocalDate(d)
}

const recentQuotes = computed(() => {
  const hideDemo = Boolean(state.settings?.hideDemo)
  return getRecentQuotesForCustomer(form.customerName, 20)
    .filter(q => !hideDemo || !q.isDemo)
    .slice(0, 5)
})

const upstreamBaseQuote = computed(() => {
  const quotes = [...(props.resource?.quotes || [])].reverse()
  return quotes.find(q => !q.supersededAt && q.status !== '已被新版本取代' && Number(q.amount) > 0) || quotes.find(q => Number(q.amount) > 0) || null
})
const upstreamBasePrice = computed(() => upstreamBaseQuote.value ? Number(upstreamBaseQuote.value.amount) : 0)
const upstreamBaseUnit = computed(() => String(upstreamBaseQuote.value?.unit || '').trim())
function normalizeUnitText(u) {
  return String(u || '').replace(/\s+/g, '')
}
const isUnitMatched = computed(() => {
  if (!upstreamBaseUnit.value) return true
  return normalizeUnitText(upstreamBaseUnit.value) === normalizeUnitText(form.customerUnit)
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
  if (!isUnitMatched.value || !(upstreamBasePrice.value > 0) || form.customerPrice == null || form.customerPrice === '') return null
  const diff = Number(form.customerPrice) - upstreamBasePrice.value
  return Number.isFinite(diff) ? Math.round(diff * 100) / 100 : null
})
function setMarkupMode(mode) {
  markupMode.value = mode
  applyMarkup()
}
function applyMarkup() {
  if (!isUnitMatched.value || !(upstreamBasePrice.value > 0)) return
  const val = Number(markupValue.value)
  if (!Number.isFinite(val) || val < 0 || markupValue.value === '') return
  const next = markupMode.value === 'percent'
    ? upstreamBasePrice.value * (1 + val / 100)
    : upstreamBasePrice.value + val
  form.customerPrice = Math.round(next * 100) / 100
}
function pickMarkupPreset(p) {
  if (!isUnitMatched.value) return
  markupMode.value = p.mode
  markupValue.value = p.value
  applyMarkup()
}

function emitDispatched(channel) {
  if (!(Number(form.customerPrice) > 0)) return
  emit('dispatched', {
    price: Number(form.customerPrice),
    unit: form.customerUnit || '元 / 台 / 月',
    priceMode: form.priceMode || '含税',
    invoiceType: form.invoiceType || '专票',
    validUntil: form.validUntil || '',
    channel
  })
  if (props.deal?.id) {
    syncedNote.value = `已自动记入本单「对客报价」：¥${Number(form.customerPrice).toLocaleString('zh-CN')} ${form.customerUnit || '元 / 台 / 月'}，商机阶段已同步推进`
  }
}
const syncedNote = ref('')

let lastDispatchSig = ''
let lastDispatchAt = 0
function logDispatch(channel) {
  emitDispatched(channel)
  if (!form.customerName.trim() && !(form.customerPrice > 0)) return false
  const customerName = form.customerName.trim() || '未指定客户'
  const sig = [
    customerName.toLowerCase(),
    form.customerPrice ?? '',
    normalizeUnitText(form.customerUnit),
    form.priceMode,
    form.invoiceType,
    channel
  ].join('|')
  const nowTs = Date.now()
  if (sig === lastDispatchSig && nowTs - lastDispatchAt < 15000) {
    return false
  }
  const latest = recentQuotes.value[0]
  if (latest) {
    const latestSig = [
      String(latest.customerName || '').trim().toLowerCase(),
      latest.price ?? '',
      normalizeUnitText(latest.unit),
      latest.priceMode,
      latest.invoiceType,
      latest.channel
    ].join('|')
    const latestTs = new Date(latest.sentAt || 0).getTime()
    if (latestSig === sig && Number.isFinite(latestTs) && nowTs - latestTs < 15000) {
      lastDispatchSig = sig
      lastDispatchAt = nowTs
      return false
    }
  }
  lastDispatchSig = sig
  lastDispatchAt = nowTs
  recordQuoteDispatch({
    customerName,
    resourceName: props.resource?.supplierName || '',
    spec: props.resource?.modelText || props.resource?.model || '',
    price: form.customerPrice,
    unit: form.customerUnit,
    priceMode: form.priceMode,
    invoiceType: form.invoiceType,
    channel,
    isDemo: Boolean(props.resource?.isDemo || props.demand?.isDemo)
  })
  return true
}

const quoteText = computed(() => {
  let text = buildCustomerQuoteText({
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
  })
  text = text.replace(/（已脱敏）|（已隐藏上游主体）/g, '')
  if (!props.resource?.minRentalUnit && /卡/.test(String(form.customerUnit || ''))) {
    text = text.replace(/起租\s*1\s*台/g, '按实际卡时计费')
  }
  return text
})

async function copyQuote() {
  const logged = logDispatch('微信文字版')
  try {
    await navigator.clipboard?.writeText(quoteText.value)
    emit('notify', logged ? '对客报价文本已复制并记入防串价日志' : '对客报价文本已复制（短时内已记入日志，未重复写入）')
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

function wrapCanvasText(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split(/\r?\n/)
  const lines = []
  for (const para of paragraphs) {
    if (!para) {
      lines.push('')
      continue
    }
    let current = ''
    for (const ch of para) {
      const next = current + ch
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current)
        current = ch
      } else {
        current = next
      }
    }
    if (current) lines.push(current)
  }
  return lines.length ? lines : ['']
}

function renderQuoteCardCanvas() {
  const r = props.resource || {}
  const d = props.demand || {}
  const customerTitle = String(form.customerName || d.customerName || '').trim()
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
  const isCardUnit = /卡/.test(String(form.customerUnit || ''))
  const rentalText = r.minRentalUnit
    ? `起租 ${r.minRentalUnit}`
    : (isCardUnit ? '按实际卡时计费' : '起租 1 台')

  const rows = [
    ['方案节点', `${form.nodeLabel || '节点 A'}`],
    ['核心配置', `${brandModel}${r.vram ? `（显存 ${r.vram}）` : ''}`],
    ['规模与地域', `${scale} · ${regionText}`],
    ['交付与付款', `${r.deliveryMode || '待确认'} · ${r.paymentMethod || '待确认'}`],
    ['起租与租期', `${rentalText} / 租期 ${r.rentTerm || '待确认'}`],
    ['验证条件', `${r.trialSupported ? '支持远程试机' : '试机待协商'} / ${r.siteVisitAllowed ? '可预约看机房' : '看机房待协商'}`]
  ]
  if (r.clusterNetwork && r.clusterNetwork !== '待确认') rows.push(['集群组网', r.clusterNetwork])
  const hw = [
    r.machineSpec?.cpu ? `CPU ${r.machineSpec.cpu}` : '',
    r.machineSpec?.memory ? `内存 ${r.machineSpec.memory}` : '',
    r.machineSpec?.storage ? `存储 ${r.machineSpec.storage}` : '',
    r.machineSpec?.interconnect ? `节点内互联 ${r.machineSpec.interconnect}` : '',
    r.machineSpec?.bandwidth ? `带宽 ${r.machineSpec.bandwidth}` : ''
  ].filter(Boolean)
  if (hw.length) rows.push(['硬件细节', hw.join(' · ')])
  const inclusions = formatFieldValue(r.feeInclusions || {})
  if (inclusions && inclusions !== '待确认' && inclusions !== '—') {
    rows.push(['费用包含', inclusions])
  }
  if (form.note) rows.push(['补充说明', form.note])

  const width = 760
  const pad = 28
  const cardX = pad
  const cardY = pad
  const cardW = width - pad * 2
  const headerH = 82
  const priceH = 92
  const footerH = 54
  const valueX = cardX + 142
  const valueMaxW = cardX + cardW - 28 - valueX
  const lineH = 20

  const measureCanvas = document.createElement('canvas')
  const mCtx = measureCanvas.getContext('2d')
  mCtx.font = '500 14px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  const measuredRows = rows.map(([label, val]) => {
    const lines = wrapCanvasText(mCtx, val, valueMaxW)
    const rowH = Math.max(40, lines.length * lineH + 20)
    return { label, lines, rowH }
  })
  const rowsTotalH = measuredRows.reduce((sum, item) => sum + item.rowH, 0)
  const cardH = headerH + priceH + rowsTotalH + footerH + 20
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

  // 深墨青圆角底 + 白色与青绿色双斜切 // 几何徽标（与主工作台品牌标一致）
  const logoX = cardX + 28
  const logoY = cardY + 24
  const logoSize = 34
  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 9)
  const logoGrad = ctx.createLinearGradient(logoX, logoY, logoX + logoSize * 0.4, logoY + logoSize)
  logoGrad.addColorStop(0, '#13303A')
  logoGrad.addColorStop(1, '#0D222A')
  ctx.fillStyle = logoGrad
  ctx.fill()
  ctx.strokeStyle = 'rgba(27, 77, 92, 0.25)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.save()
  ctx.translate(logoX + 5, logoY + 5)
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.moveTo(5, 18)
  ctx.lineTo(11.5, 6)
  ctx.lineTo(14.5, 6)
  ctx.lineTo(8, 18)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#5EEAD4'
  ctx.beginPath()
  ctx.moveTo(11, 18)
  ctx.lineTo(17.5, 6)
  ctx.lineTo(20, 6)
  ctx.lineTo(13.5, 18)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // 标题与日期
  ctx.fillStyle = '#141C21'
  ctx.font = '700 20px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('算力资源配置与报价方案', cardX + 74, cardY + 40)
  ctx.fillStyle = '#7A8B94'
  ctx.font = '400 12px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`${customerTitle ? `致 ${customerTitle} · ` : ''}生成日期 ${formatLocalDate()}`, cardX + 74, cardY + 59)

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

  // 虚线参数行（支持自动换行）
  let y = priceTop + priceH + 22
  measuredRows.forEach(({ label, lines, rowH }, idx) => {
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
    lines.forEach((line, lineIdx) => {
      ctx.fillText(line, valueX, y + 12 + lineIdx * lineH)
    })
    y += rowH
  })

  // 底部有效期
  ctx.fillStyle = '#7A8B94'
  ctx.font = '400 12px Inter, "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`报价有效期：${form.validUntil || '7 日内有效（以正式书面盖章为准）'}`, cardX + 28, cardY + cardH - 22)

  return canvas
}

const previewImageUrl = ref('')
function refreshPreview() {
  try {
    previewImageUrl.value = renderQuoteCardCanvas().toDataURL('image/png')
  } catch {
    previewImageUrl.value = ''
  }
}
watch(
  [() => ({ ...form }), () => props.resource, () => props.demand],
  refreshPreview,
  { deep: true }
)

function triggerDownloadCanvas(canvas) {
  const url = canvas.toDataURL('image/png')
  const a = document.createElement('a')
  a.href = url
  a.download = `算力报价方案-${formatLocalDate()}.png`
  a.click()
}

function downloadQuoteImage() {
  const logged = logDispatch('下载报价图')
  const canvas = renderQuoteCardCanvas()
  triggerDownloadCanvas(canvas)
  emit('notify', logged ? '报价方案图已下载并记入防串价日志' : '报价方案图已下载（短时内已记入日志，未重复写入）')
}

async function copyQuoteImage() {
  const logged = logDispatch('微信报价图')
  const canvas = renderQuoteCardCanvas()
  try {
    const blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob failed')), 'image/png'))
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      emit('notify', logged ? '高清报价图已复制到剪贴板，可在微信/QQ 直接 Ctrl+V 发送' : '高清报价图已复制到剪贴板（短时内已记入日志）')
      return
    }
  } catch {}
  triggerDownloadCanvas(canvas)
  emit('notify', '当前环境不支持直接写图片到剪贴板，已自动下载报价图')
}

function printPdf() {
  logDispatch('PDF打印')
  const win = window.open('', '_blank', 'width=820,height=900')
  if (!win) { emit('notify', '浏览器拦截了弹窗，请允许弹窗后重试'); return }
  const cardDataUrl = renderQuoteCardCanvas().toDataURL('image/png')
  const customerTitle = String(form.customerName || props.demand?.customerName || '').trim()
  const titleText = customerTitle ? `算力方案报价单 - ${customerTitle}` : '算力方案报价单'
  const escapedTitle = titleText.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapedTitle}</title><style>@page{margin:12mm;size:auto}body{margin:0;padding:24px;background:#F4F7F8;font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif;display:flex;justify-content:center;align-items:flex-start}img{max-width:760px;width:100%;height:auto;display:block;border-radius:14px;box-shadow:0 8px 24px rgba(20,28,33,.08)}@media print{body{background:#fff;padding:0}img{box-shadow:none;max-width:100%}}</style></head><body><img src="${cardDataUrl}" alt="算力方案报价单" onload="window.focus();window.print();" /></body></html>`)
  win.document.close()
}
function onModalEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopImmediatePropagation()
  emit('close')
}
onMounted(() => {
  refreshPreview()
  window.addEventListener('keydown', onModalEsc, true)
})
onUnmounted(() => window.removeEventListener('keydown', onModalEsc, true))
</script>

<style scoped>
.quote-modal { width: min(720px, calc(100% - 32px)); max-height: 90vh; overflow: auto; }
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
.unit-mismatch-warn {
  padding: 6px 10px;
  border-radius: var(--r-sm);
  background: rgba(214, 69, 58, 0.08);
  border: 1px solid rgba(214, 69, 58, 0.25);
  color: #b42318;
  font-size: 0.8rem;
  line-height: 1.45;
}
.quote-preview-box {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: #f4f7f8;
  border: 1px solid var(--line-soft);
  display: grid;
  gap: 8px;
}
.quote-preview-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.84rem;
  color: var(--ink-2);
  font-weight: 600;
}
.quote-preview-img {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 10px;
  border: 1px solid #dce4e7;
}
</style>
