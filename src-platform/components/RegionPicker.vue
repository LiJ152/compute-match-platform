<template>
  <div class="region-picker-wrap">
    <div class="region-picker">
      <select class="select" :value="province" :title="province || '选择省份'" @change="onProvince($event.target.value)" aria-label="省份">
        <option value="">选择省份</option>
        <option v-for="p in provinces" :key="p" :value="p">{{ p }}</option>
      </select>
      <select class="select" :value="city" :disabled="!province" :title="city || '选择地级市/州/兵团'" @change="onCity($event.target.value)" aria-label="地级/兵团">
        <option value="">选择地级市/州/兵团</option>
        <option v-for="c in cities" :key="c" :value="c">{{ c === '新疆兵团' ? '新疆兵团（师市）' : c }}</option>
      </select>
      <select class="select" :value="county" :disabled="!city || !counties.length" :title="county || '区县（可选）'" @change="onCounty($event.target.value)" aria-label="区县（可选）">
        <option value="">区县（可选）</option>
        <option v-for="co in counties" :key="co" :value="co">{{ co }}</option>
      </select>
      <input class="input" :value="customTag" :title="customTag || '自定义标签（如 园区名）'" placeholder="自定义标签（如 园区名）" @input="onTag($event.target.value)" aria-label="地域自定义标签" />
    </div>
    <div class="region-search-row">
      <input v-model="searchQuery" class="input region-search-input" placeholder="快速定位省/市/县/新疆兵团（如：昌吉、阿拉尔、昆玉）" aria-label="快速定位地区" />
      <div v-if="searchQuery.trim() && searchResults.length" class="region-search-results">
        <button
          v-for="item in searchResults"
          :key="item.label"
          type="button"
          class="region-hit"
          @click="pickSearchResult(item)"
        >
          <span>{{ item.label }}</span>
          <span v-if="item.isBingtuan" class="tag amber">兵团</span>
        </button>
      </div>
    </div>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { REGION_TREE, searchRegions } from '../data.js'

const props = defineProps({ modelValue: { type: [Object, String], default: '' } })
const emit = defineEmits(['update:modelValue'])

const searchQuery = ref('')
const provinces = Object.keys(REGION_TREE)

const normalized = computed(() => {
  const v = props.modelValue
  if (!v) return { province: '', city: '', county: '', customTag: '' }
  if (typeof v === 'string') return { province: '', city: '', county: '', customTag: v }
  return {
    province: v.province || '',
    city: v.city || '',
    county: v.county || '',
    customTag: v.customTag || ''
  }
})

const province = computed(() => normalized.value.province)
const city = computed(() => normalized.value.city)
const county = computed(() => normalized.value.county)
const customTag = computed(() => normalized.value.customTag)

const cities = computed(() => {
  const map = REGION_TREE[province.value]
  if (!map) return []
  const keys = Object.keys(map)
  if (keys.length === 1 && keys[0] === '市辖区') return [province.value]
  return keys
})

const counties = computed(() => {
  const map = REGION_TREE[province.value]
  if (!map || !city.value) return []
  if (map[city.value]) return map[city.value]
  if (city.value === province.value && map['市辖区']) return map['市辖区']
  return []
})

const searchResults = computed(() => searchRegions(searchQuery.value, 8))

function emitValue(next) { emit('update:modelValue', next) }
function onProvince(value) { emitValue({ province: value, city: '', county: '', customTag: customTag.value }) }
function onCity(value) { emitValue({ province: province.value, city: value, county: '', customTag: customTag.value }) }
function onCounty(value) { emitValue({ province: province.value, city: city.value, county: value, customTag: customTag.value }) }
function onTag(value) { emitValue({ province: province.value, city: city.value, county: county.value, customTag: value }) }
function pickSearchResult(item) {
  emitValue({ province: item.province, city: item.city, county: item.county, customTag: customTag.value })
  searchQuery.value = ''
}
</script>
<style scoped>
.region-picker-wrap { display: grid; gap: 8px; width: 100%; }
.region-picker { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; align-items: center; }
.region-picker .select,
.region-picker .input {
  height: 36px; min-height: 36px; font-size: 0.9rem; line-height: 1.4;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.region-search-row { position: relative; }
.region-search-input { height: 34px; min-height: 34px; font-size: 0.86rem; }
.region-search-results {
  position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; right: 0;
  display: grid; gap: 2px; padding: 6px; border: 1px solid var(--line);
  border-radius: var(--r-sm); background: var(--card); box-shadow: var(--shadow-float);
  max-height: 240px; overflow-y: auto;
}
.region-hit {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; padding: 7px 10px; border: 0; border-radius: 6px;
  background: transparent; text-align: left; font-size: 0.88rem; color: var(--ink);
}
.region-hit:hover { background: var(--surface-soft); }
</style>
