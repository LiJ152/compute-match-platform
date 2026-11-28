<template>
  <div class="model-cascade">
    <div class="cascade-row">
      <label class="field"><span>类别</span>
        <select class="select" :value="value.category" @change="patch({ category: $event.target.value, brand: '', productLine: '', model: '', customModel: '' })">
          <option value="GPU">GPU</option><option value="NPU">NPU</option>
        </select>
      </label>
      <label class="field"><span>品牌</span>
        <select class="select" :value="value.brand" @change="patch({ brand: $event.target.value, productLine: '', model: '', customModel: '' })">
          <option value="">选择品牌</option>
          <option v-for="b in brands" :key="b">{{ b }}</option>
        </select>
      </label>
      <label class="field"><span>系列 / 产品线</span>
        <select class="select" :value="value.productLine" @change="patch({ productLine: $event.target.value, model: '', customModel: '' })">
          <option value="">选择系列</option>
          <option v-for="l in lines" :key="l">{{ l }}</option>
        </select>
      </label>
      <label class="field"><span>具体型号</span>
        <select class="select" :value="value.model" @change="patch({ model: $event.target.value, customModel: '' })">
          <option value="">选择型号</option>
          <option v-for="m in models" :key="m">{{ m }}</option>
          <option value="其他">其他（自定义）</option>
        </select>
      </label>
    </div>
    <label v-if="value.model === '其他'" class="field"><span>自定义型号</span>
      <input class="input" :value="value.customModel" placeholder="填写型号并标注规格" @input="patch({ customModel: $event.target.value })">
    </label>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { DEFAULT_MODEL_CATALOG } from '../data.js'
const props = defineProps({
  modelValue: { type: Object, required: true },
  catalog: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue'])
const value = computed(() => props.modelValue)
const dict = computed(() => props.catalog || DEFAULT_MODEL_CATALOG)
const brands = computed(() => Object.keys(dict.value[value.value.category] || {}))
const lines = computed(() => Object.keys(dict.value[value.value.category]?.[value.value.brand] || {}))
const models = computed(() => dict.value[value.value.category]?.[value.value.brand]?.[value.value.productLine] || [])
function patch(part) { emit('update:modelValue', { ...value.value, ...part }) }
</script>
<style scoped>
.cascade-row{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.model-cascade{display:grid;gap:8px}
</style>