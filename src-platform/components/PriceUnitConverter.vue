<template>
  <component
    :is="flat ? 'div' : 'details'"
    class="unit-conv-box"
    :class="{ 'unit-conv-flat': flat }"
    :open="flat ? undefined : (openByDefault || undefined)"
  >
    <summary v-if="!flat">单价口径快速换算（台/月 ↔ 卡/月 ↔ 卡/时，仅聊单辅助参考）</summary>
    <div class="unit-conv-grid">
      <label class="field">
        <span>输入报价数值</span>
        <input v-model.number="amount" type="number" min="0" step="any" class="input" placeholder="如 144000 或 25" />
      </label>
      <label class="field">
        <span>当前口径</span>
        <select v-model="fromUnit" class="select">
          <option value="machine_month">元 / 台 / 月</option>
          <option value="card_month">元 / 卡 / 月</option>
          <option value="card_hour">元 / 卡 / 时</option>
        </select>
      </label>
      <label class="field">
        <span>单台卡数（按 720h/月）</span>
        <input v-model.number="cardsPerMachine" type="number" min="1" class="input" />
      </label>
    </div>
    <div v-if="converted.machineMonth !== null" class="unit-conv-res">
      <span>折整机：<b class="num">¥{{ fmt(converted.machineMonth) }}</b> / 台 / 月</span>
      <span>折单卡：<b class="num">¥{{ fmt(converted.cardMonth) }}</b> / 卡 / 月</span>
      <span>折卡时：<b class="num">¥{{ fmt(converted.cardHour) }}</b> / 卡 / 时</span>
      <span>折整年：<b class="num">¥{{ fmt(converted.machineYear) }}</b> / 台 / 年</span>
      <button class="btn btn-sm" type="button" @click="copySummary">复制换算</button>
    </div>
  </component>
</template>

<script setup>
import { computed, ref } from 'vue'
import { convertComputeUnitPrices } from '../data.js'

const props = defineProps({
  openByDefault: { type: Boolean, default: false },
  flat: { type: Boolean, default: false }
})
const emit = defineEmits(['notify'])
const amount = ref(null)
const fromUnit = ref('machine_month')
const cardsPerMachine = ref(8)

const converted = computed(() => convertComputeUnitPrices({
  value: amount.value,
  fromUnit: fromUnit.value,
  cardsPerMachine: cardsPerMachine.value,
  hoursPerMonth: 720
}))

function fmt(n) {
  return Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

async function copySummary() {
  if (converted.value.machineMonth === null) return
  const text = `【口径换算（${cardsPerMachine.value || 8}卡/台 · 按720h/月）】¥${fmt(converted.value.machineMonth)}/台/月 ≈ ¥${fmt(converted.value.cardMonth)}/卡/月 ≈ ¥${fmt(converted.value.cardHour)}/卡/时`
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制单价口径换算结果')
  } catch {
    emit('notify', text)
  }
}
</script>

<style scoped>
.unit-conv-box {
  margin-top: 8px;
  padding: 8px 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-sm);
  background: var(--surface-soft);
}
.unit-conv-flat {
  margin-top: 0;
  padding: 0;
  border: 0;
  background: transparent;
}
.unit-conv-flat .unit-conv-grid {
  margin-top: 0;
}
.unit-conv-box summary {
  cursor: pointer;
  font-size: 0.86rem;
  font-weight: 500;
  color: var(--brand);
}
.unit-conv-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.unit-conv-res {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
  padding: 7px 10px;
  border-radius: var(--r-sm);
  background: var(--card);
  border: 1px solid var(--line-soft);
  font-size: 0.86rem;
  color: var(--ink-2);
}
@media (max-width: 640px) { .unit-conv-grid { grid-template-columns: 1fr; } }
</style>
