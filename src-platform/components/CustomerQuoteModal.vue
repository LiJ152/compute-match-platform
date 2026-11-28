<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <section class="modal-card quote-modal" role="dialog" aria-modal="true" aria-label="生成脱敏对客报价单">
      <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
        <b>脱敏对客报价方案卡</b>
        <span class="tag teal">已隐藏上游名称与底价</span>
        <button class="link-button" type="button" @click="$emit('close')">关闭</button>
      </div>
      <div class="form-grid cols-3" style="margin-bottom:12px">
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
        <label class="field">补充说明<input v-model="form.note" class="input" placeholder="如：含远程测试窗口" /></label>
      </div>
      <label class="field">
        <span>对外报价文本预览（可直接发微信或打印 PDF）</span>
        <textarea :value="quoteText" class="textarea" style="min-height:190px;font-family:var(--font-mono)" readonly></textarea>
      </label>
      <div class="modal-actions">
        <button class="btn" type="button" @click="printPdf">打印 / 另存为 PDF</button>
        <button class="btn btn-pri" type="button" @click="copyQuote">复制微信报价版</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { QUOTE_UNITS, buildCustomerQuoteText } from '../data.js'

const props = defineProps({
  resource: { type: Object, default: () => ({}) },
  deal: { type: Object, default: () => ({}) },
  demand: { type: Object, default: () => ({}) },
  initialPrice: { type: [Number, String], default: '' },
  initialUnit: { type: String, default: '元 / 台 / 月' },
  initialInvoice: { type: String, default: '专票' },
  initialValidUntil: { type: String, default: '' }
})
const emit = defineEmits(['close', 'notify'])

const form = reactive({
  customerPrice: props.initialPrice === '' ? null : Number(props.initialPrice),
  customerUnit: props.initialUnit || '元 / 台 / 月',
  priceMode: '含税',
  invoiceType: props.initialInvoice || '专票',
  validUntil: props.initialValidUntil || '',
  note: ''
})

const quoteText = computed(() => buildCustomerQuoteText({
  resource: props.resource,
  deal: props.deal,
  demand: props.demand,
  customerPrice: form.customerPrice,
  customerUnit: form.customerUnit,
  priceMode: form.priceMode,
  invoiceType: form.invoiceType,
  validUntil: form.validUntil,
  note: form.note
}))

async function copyQuote() {
  try {
    await navigator.clipboard?.writeText(quoteText.value)
    emit('notify', '脱敏对客报价单已复制到剪贴板')
  } catch {
    emit('notify', '请手动全选文本框内容复制')
  }
}

function printPdf() {
  const win = window.open('', '_blank', 'width=760,height=820')
  if (!win) { emit('notify', '浏览器拦截了弹窗，请允许弹窗后重试'); return }
  const escaped = quoteText.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br/>')
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>算力方案报价单</title><style>body{font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif;padding:42px;color:#111827;line-height:1.8;font-size:14px}h1{font-size:20px;border-bottom:1px solid #e5e7eb;padding-bottom:10px;margin-bottom:20px}.box{background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:20px}</style></head><body><h1>算力资源配置与报价方案</h1><div class="box">${escaped}</div><script>window.print()<\/script></body></html>`)
  win.document.close()
}
</script>

<style scoped>
.quote-modal { width: min(680px, calc(100% - 32px)); max-height: 88vh; overflow: auto; }
</style>
