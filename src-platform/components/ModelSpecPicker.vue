<template>
  <div ref="wrapRef" class="msp-wrap">
    <div class="msp-input-row">
      <div class="msp-input-box" :class="{ open: isOpen }">
        <input
          ref="inputRef"
          :value="modelValue"
          type="text"
          class="input msp-input"
          :class="{ 'has-clear': Boolean(modelValue) }"
          :placeholder="placeholder"
          autocomplete="off"
          spellcheck="false"
          @focus="onFocus"
          @input="onTextInput($event.target.value)"
          @keydown.down.prevent="moveActive(1)"
          @keydown.up.prevent="moveActive(-1)"
          @keydown.enter="onEnter"
          @keydown.esc="onEsc"
        />
        <button
          v-if="modelValue"
          type="button"
          class="msp-clear-btn"
          title="清空型号"
          aria-label="清空型号"
          @mousedown.prevent
          @click.prevent.stop="clearModel"
        >×</button>
        <button
          type="button"
          class="msp-drop-btn"
          title="展开全部 38 款标准机型"
          aria-label="展开全部 38 款标准机型"
          @mousedown.prevent
          @click.prevent.stop="toggleDropdown(true)"
        >▾</button>
      </div>

      <div v-if="showCardToggle" class="msp-cards-seg" role="group" aria-label="单机卡数">
        <button
          v-for="opt in CARD_COUNT_OPTIONS"
          :key="opt.cards"
          type="button"
          class="msp-card-btn"
          :class="{ active: activeCards === opt.cards }"
          @click="pickCardCount(opt.cards)"
        >{{ opt.label }}</button>
      </div>
    </div>

    <div class="msp-hot-row">
      <button
        v-for="chip in chipList"
        :key="chip"
        type="button"
        class="msp-hot-chip"
        :class="{ active: isChipActive(chip) }"
        @click="pickHotChip(chip)"
      >{{ chip }}</button>
      <button
        type="button"
        class="msp-all-btn"
        :class="{ active: isOpen && browsingAll }"
        @mousedown.prevent
        @click.prevent.stop="toggleDropdown(true)"
      >全部 {{ benchmarks.length }} 款 ▾</button>
    </div>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="popupRef"
        class="msp-popup"
        :style="popupStyle"
        role="listbox"
        aria-label="显卡型号列表"
        @mousedown.stop
        @click.stop
      >
        <div class="msp-brand-bar">
          <button
            v-for="g in MODEL_BRAND_GROUPS"
            :key="g"
            type="button"
            class="msp-brand-pill"
            :class="{ active: brandGroup === g }"
            @click="brandGroup = g; activeIndex = 0"
          >{{ g }}</button>
        </div>

        <div v-if="filteredSpecs.length" class="msp-list">
          <button
            v-for="(spec, idx) in filteredSpecs"
            :key="spec.key"
            type="button"
            class="msp-item"
            :class="{ active: idx === activeIndex }"
            @mouseenter="activeIndex = idx"
            @click="selectSpec(spec)"
          >
            <div class="msp-item-main">
              <strong class="msp-item-name">{{ spec.brand }} · {{ spec.model }}</strong>
              <span class="msp-item-meta">
                {{ spec.vramGb }}GB {{ spec.vramType || '显存' }} · {{ spec.interconnect || 'PCIe' }}
                <template v-if="spec.coolingType && spec.coolingType.includes('液')"> · {{ spec.coolingType }}</template>
              </span>
            </div>
            <span class="msp-item-price num">参考 ¥{{ Number(spec.baseMonthly8Card || 0).toLocaleString('zh-CN') }}/台/月</span>
          </button>
        </div>
        <div v-else class="msp-empty">
          没有匹配「{{ modelValue }}」的标准机型，可直接按当前输入自由保存。
        </div>

        <div class="msp-foot">
          <span>共 {{ filteredSpecs.length }} 款标准参考机型 · 也支持框内自由填写非标型号</span>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { DEFAULT_SPEC_BENCHMARKS } from '../data.js'
import {
  CARD_COUNT_OPTIONS,
  HOT_MODEL_CHIPS,
  MODEL_BRAND_GROUPS,
  applyCardCountToModelText,
  formatSpecModelText,
  inferCardsFromModelText,
  searchSpecModels
} from '../model-picker.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  benchmarks: { type: Array, default: () => DEFAULT_SPEC_BENCHMARKS },
  cardsPerMachine: { type: Number, default: null },
  showCardToggle: { type: Boolean, default: true },
  placeholder: { type: String, default: '搜型号或直接输入，如：H200 / 5090 / 910B' },
  hotChips: { type: Array, default: () => HOT_MODEL_CHIPS }
})

const emit = defineEmits(['update:modelValue', 'select'])

const wrapRef = ref(null)
const inputRef = ref(null)
const popupRef = ref(null)
const isOpen = ref(false)
const browsingAll = ref(false)
const brandGroup = ref('全部')
const activeIndex = ref(0)
const popupStyle = ref({})

const chipList = computed(() => (props.hotChips?.length ? props.hotChips : HOT_MODEL_CHIPS))

const activeCards = computed(() => {
  if (props.modelValue) return inferCardsFromModelText(props.modelValue)
  if (props.cardsPerMachine && [1, 4, 8].includes(Number(props.cardsPerMachine))) return Number(props.cardsPerMachine)
  return 8
})

const effectiveQuery = computed(() => (browsingAll.value ? '' : props.modelValue))

const filteredSpecs = computed(() => searchSpecModels(props.benchmarks, effectiveQuery.value, brandGroup.value))

function updatePopupPosition() {
  const el = wrapRef.value?.querySelector('.msp-input-box') || wrapRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const popW = Math.min(540, Math.max(rect.width, 360))
  const popH = 340
  const vw = window.innerWidth
  const vh = window.innerHeight
  let left = rect.left
  if (left + popW > vw - 12) left = Math.max(12, vw - popW - 12)
  let top = rect.bottom + 5
  if (top + popH > vh - 12 && rect.top - popH - 5 >= 12) {
    top = rect.top - popH - 5
  }
  popupStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, width: `${Math.round(popW)}px` }
}

function openDropdown(showAll = false) {
  browsingAll.value = showAll
  activeIndex.value = 0
  isOpen.value = true
  nextTick(updatePopupPosition)
}

function closeDropdown() {
  isOpen.value = false
  browsingAll.value = false
}

function toggleDropdown(showAll = false) {
  if (isOpen.value && (!showAll || browsingAll.value)) {
    closeDropdown()
  } else {
    openDropdown(showAll)
    inputRef.value?.focus()
  }
}

function onFocus() {
  if (!isOpen.value) openDropdown(!String(props.modelValue || '').trim())
}

function onTextInput(val) {
  browsingAll.value = false
  activeIndex.value = 0
  emit('update:modelValue', val)
  if (!isOpen.value) openDropdown(false)
}

function clearModel() {
  emit('update:modelValue', '')
  emit('select', { modelText: '', spec: null, cardsPerMachine: activeCards.value })
  openDropdown(true)
  inputRef.value?.focus()
}

function isChipActive(chip) {
  const cur = String(props.modelValue || '').trim().toLowerCase()
  const target = String(chip || '').trim().toLowerCase()
  return Boolean(cur && (cur === target || cur.startsWith(target.replace(/\s*\d+卡$/, ''))))
}

function pickHotChip(chip) {
  const cards = inferCardsFromModelText(chip)
  const cleanKey = String(chip || '').replace(/\s*(?:8卡|4卡|单卡|1卡)$/i, '').trim()
  const matched = searchSpecModels(props.benchmarks, cleanKey, '全部')[0] || null
  emit('update:modelValue', chip)
  emit('select', { modelText: chip, spec: matched, cardsPerMachine: cards })
  closeDropdown()
}

function pickCardCount(cards) {
  const base = props.modelValue ? applyCardCountToModelText(props.modelValue, cards) : ''
  if (base) emit('update:modelValue', base)
  emit('select', { modelText: base || props.modelValue, spec: null, cardsPerMachine: cards })
}

function selectSpec(spec) {
  const cards = activeCards.value || Number(spec.defaultCards) || 8
  const text = formatSpecModelText(spec, cards)
  emit('update:modelValue', text)
  emit('select', { modelText: text, spec, cardsPerMachine: cards })
  closeDropdown()
}

function moveActive(step) {
  if (!isOpen.value) {
    openDropdown(false)
    return
  }
  const len = filteredSpecs.value.length
  if (!len) return
  activeIndex.value = (activeIndex.value + step + len) % len
}

function onEnter(e) {
  if (isOpen.value && filteredSpecs.value[activeIndex.value]) {
    e.preventDefault()
    selectSpec(filteredSpecs.value[activeIndex.value])
  }
}

function onEsc(e) {
  if (!isOpen.value) return
  e.preventDefault()
  e.stopImmediatePropagation()
  closeDropdown()
}

function onDocMouseDown(e) {
  if (!isOpen.value) return
  if (wrapRef.value?.contains(e.target) || popupRef.value?.contains(e.target)) return
  closeDropdown()
}

function onWindowKeydown(e) {
  if (e.key === 'Escape' && isOpen.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    closeDropdown()
  }
}

function onViewportChange() {
  if (isOpen.value) updatePopupPosition()
}

onMounted(() => {
  window.addEventListener('mousedown', onDocMouseDown, true)
  window.addEventListener('keydown', onWindowKeydown, true)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
})

onUnmounted(() => {
  window.removeEventListener('mousedown', onDocMouseDown, true)
  window.removeEventListener('keydown', onWindowKeydown, true)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
})
</script>

<style scoped>
.msp-wrap {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.msp-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.msp-input-box {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}
.msp-input {
  padding-right: 32px;
}
.msp-input.has-clear {
  padding-right: 52px;
}
.msp-clear-btn,
.msp-drop-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: transparent;
  padding: 0;
  display: inline-grid;
  place-items: center;
  color: var(--ink-3);
  cursor: pointer;
}
.msp-clear-btn {
  right: 26px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 0.95rem;
}
.msp-clear-btn:hover {
  background: var(--surface-tint);
  color: var(--ink);
}
.msp-drop-btn {
  right: 5px;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  font-size: 0.85rem;
}
.msp-drop-btn:hover {
  background: var(--surface-soft);
  color: var(--brand);
}
.msp-cards-seg {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: #EEF2F5;
  flex-shrink: 0;
}
.msp-card-btn {
  border: 0;
  background: transparent;
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
}
.msp-card-btn.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 38, 46, 0.1);
}
.msp-hot-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.msp-hot-chip,
.msp-all-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #DCE5EC;
  background: #F4F7FA;
  color: var(--ink-2);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s, background 0.14s, color 0.14s;
}
.msp-hot-chip:hover,
.msp-all-btn:hover {
  border-color: var(--brand);
  color: var(--brand-ink);
  background: #EBF4F7;
}
.msp-hot-chip.active,
.msp-all-btn.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
  font-weight: 600;
}
.msp-all-btn {
  background: #FFFFFF;
  color: var(--brand);
  border-color: #C7DAE2;
}
</style>

<style>
.msp-popup {
  position: fixed;
  z-index: 220;
  background: #FFFFFF;
  border: 1px solid #C8D6E2;
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(16, 38, 46, 0.18);
  padding: 10px;
  display: grid;
  gap: 8px;
  color: var(--ink);
}
.msp-brand-bar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line-soft);
}
.msp-brand-pill {
  border: 1px solid #D5E0E9;
  background: #F7FAFC;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
}
.msp-brand-pill:hover {
  border-color: var(--brand);
  color: var(--brand);
}
.msp-brand-pill.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
  font-weight: 600;
}
.msp-list {
  max-height: 246px;
  overflow-y: auto;
  display: grid;
  gap: 3px;
  scrollbar-width: thin;
}
.msp-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.msp-item:hover,
.msp-item.active {
  background: #EDF5F7;
}
.msp-item-main {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.msp-item-name {
  font-size: 0.9rem;
  color: var(--ink);
  font-weight: 600;
}
.msp-item-meta {
  font-size: 0.8rem;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.msp-item-price {
  flex-shrink: 0;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--teal);
  white-space: nowrap;
}
.msp-empty {
  padding: 18px 12px;
  text-align: center;
  font-size: 0.86rem;
  color: var(--ink-3);
}
.msp-foot {
  padding-top: 6px;
  border-top: 1px solid var(--line-soft);
  font-size: 0.78rem;
  color: var(--ink-3);
}
</style>
