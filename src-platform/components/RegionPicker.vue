<template>
  <div class="region-picker">
    <select class="select" :value="province" @change="onProvince($event.target.value)" aria-label="省份">
      <option value="">选择省份</option>
      <option v-for="p in provinces" :key="p">{{ p }}</option>
    </select>
    <select class="select" :value="city" :disabled="!province" @change="onCity($event.target.value)" aria-label="城市">
      <option value="">选择城市</option>
      <option v-for="c in cities" :key="c">{{ c }}</option>
    </select>
    <input class="input" :value="customTag" placeholder="自定义标签（如 园区名）" @input="onTag($event.target.value)" aria-label="地域自定义标签">
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { REGION_CATALOG } from '../data.js'
const props = defineProps({ modelValue: { type: [Object, String], default: '' } })
const emit = defineEmits(['update:modelValue'])
const provinces = Object.keys(REGION_CATALOG)
const normalized = computed(() => {
  const v = props.modelValue
  if (!v) return { province: '', city: '', customTag: '' }
  if (typeof v === 'string') return { province: '', city: '', customTag: v }
  return { province: v.province || '', city: v.city || '', customTag: v.customTag || '' }
})
const province = computed(() => normalized.value.province)
const city = computed(() => normalized.value.city)
const customTag = computed(() => normalized.value.customTag)
const cities = computed(() => REGION_CATALOG[province.value] || [])
function emitValue(next) { emit('update:modelValue', next) }
function onProvince(value) { emitValue({ province: value, city: '', customTag: customTag.value }) }
function onCity(value) { emitValue({ province: province.value, city: value, customTag: customTag.value }) }
function onTag(value) { emitValue({ province: province.value, city: city.value, customTag: value }) }
</script>
<style scoped>
.region-picker{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
</style>