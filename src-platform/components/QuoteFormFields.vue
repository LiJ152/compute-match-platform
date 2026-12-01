<template>
  <div class="form-grid cols-3">
    <label class="field">金额<input v-model="modelValue.amount" class="input" type="number" min="0" step="0.01" placeholder="可待补" /></label>
    <label class="field">单位
      <select v-model="modelValue.unit" class="select">
        <option value="">待补</option>
        <option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option>
      </select>
    </label>
    <label class="field">价格模式
      <select v-model="modelValue.priceMode" class="select">
        <option>含税</option><option>未税</option><option>未税+加点</option>
      </select>
    </label>
    <label v-if="canSeeTax" class="field">税率 %（待财务确认）<input v-model="modelValue.taxRate" class="input" type="number" min="0" step="0.01" /></label>
    <label class="field">发票类型
      <select v-model="modelValue.invoiceType" class="select">
        <option>待补</option><option>专票</option><option>普票</option><option>无票</option>
      </select>
    </label>
    <div class="field"><span>报价有效期</span><DatePicker v-model="modelValue.validUntil" preset="validity" aria-label="报价有效期" /></div>
    <label v-if="showSourceType" class="field">确认来源
      <select v-model="modelValue.sourceType" class="select">
        <option value="书面证明">书面证明</option>
        <option value="人工确认">人工确认（待书面）</option>
        <option value="公开来源">公开来源（待核验）</option>
      </select>
    </label>
    <label v-if="evidenceOptions && evidenceOptions.length" class="field">关联凭据
      <select v-model="modelValue.evidenceId" class="select">
        <option value="">待书面</option>
        <option v-for="item in evidenceOptions" :key="item.id" :value="item.id">{{ item.sourceType }} · {{ item.note || item.kind }}</option>
      </select>
    </label>
    <label class="field span-2">变更原因<input v-model="modelValue.changeReason" class="input" placeholder="记录报价来源与价格变化原因" /></label>
  </div>
</template>

<script setup>
import { QUOTE_UNITS } from '../data.js'
import DatePicker from './DatePicker.vue'

defineProps({
  modelValue: { type: Object, required: true },
  canSeeTax: { type: Boolean, default: false },
  showSourceType: { type: Boolean, default: true },
  evidenceOptions: { type: Array, default: () => [] }
})
</script>
