<template>
  <div
    ref="wrapRef"
    class="dp-wrap"
    :class="{ compact, disabled, open: isOpen }"
  >
    <input
      ref="inputRef"
      :value="draftText"
      type="text"
      class="input dp-input"
      :class="{ 'has-clear': Boolean(modelValue) && !disabled }"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-label="ariaLabel || placeholder"
      autocomplete="off"
      spellcheck="false"
      @focus="onInputFocus"
      @click="onInputClick"
      @input="onRawInput($event.target.value)"
      @keydown.enter.prevent="commitDraft(true)"
      @keydown.esc="onInputEsc"
      @blur="onInputBlur"
    />
    <button
      v-if="modelValue && !disabled"
      type="button"
      class="dp-clear-btn"
      title="清空日期"
      aria-label="清空日期"
      @mousedown.prevent
      @click.prevent.stop="clearValue"
    >×</button>
    <button
      type="button"
      class="dp-icon-btn"
      :disabled="disabled"
      title="打开日历选择日期"
      aria-label="打开日历选择日期"
      @mousedown.prevent
      @click.prevent.stop="togglePopup"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    </button>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="popupRef"
        class="dp-popup"
        :style="popupStyle"
        role="dialog"
        aria-label="日期选择"
        @mousedown.stop
        @click.stop
      >
        <div class="dp-presets">
          <button
            v-for="p in presets"
            :key="p.label"
            type="button"
            class="dp-preset-btn"
            :class="{ active: modelValue === p.iso }"
            @click="pickIso(p.iso)"
          >{{ p.label }}</button>
        </div>

        <div class="dp-nav">
          <div class="dp-nav-arrows">
            <button type="button" class="dp-nav-btn" title="上一年" @click="shiftMonth(-12)">«</button>
            <button type="button" class="dp-nav-btn" title="上一月" @click="shiftMonth(-1)">‹</button>
          </div>
          <div class="dp-nav-selects">
            <select v-model.number="viewYear" class="dp-ym-select" aria-label="选择年份">
              <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}年</option>
            </select>
            <select v-model.number="viewMonth" class="dp-ym-select" aria-label="选择月份">
              <option v-for="m in 12" :key="m" :value="m">{{ m }}月</option>
            </select>
          </div>
          <div class="dp-nav-arrows">
            <button type="button" class="dp-nav-btn" title="下一月" @click="shiftMonth(1)">›</button>
            <button type="button" class="dp-nav-btn" title="下一年" @click="shiftMonth(12)">»</button>
          </div>
        </div>

        <div class="dp-weekdays">
          <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
        </div>

        <div class="dp-grid">
          <button
            v-for="cell in calendarCells"
            :key="cell.iso"
            type="button"
            class="dp-cell"
            :class="{
              'out-month': !cell.inMonth,
              'is-today': cell.isToday,
              'is-selected': modelValue === cell.iso
            }"
            @click="pickIso(cell.iso)"
          >{{ cell.day }}</button>
        </div>

        <div class="dp-foot">
          <span class="dp-hint">支持手打 12.5 / 20261205 / 明天</span>
          <div class="dp-foot-actions">
            <button type="button" class="dp-foot-link" @click="pickIso(todayIso)">今天</button>
            <button v-if="modelValue" type="button" class="dp-foot-link danger" @click="clearValue">清空</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { buildCalendarCells, formatIsoDate, getDatePresets, parseFlexibleDateInput, parseIsoDate } from '../date-input.js'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '选择或输入日期' },
  disabled: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  preset: { type: String, default: 'followup' },
  ariaLabel: { type: String, default: '' }
})

const emit = defineEmits(['update:modelValue', 'change'])

const wrapRef = ref(null)
const inputRef = ref(null)
const popupRef = ref(null)
const isOpen = ref(false)
const draftText = ref(props.modelValue || '')
const popupStyle = ref({})

const now = new Date()
const todayIso = computed(() => formatIsoDate(new Date()))
const initialDate = parseIsoDate(props.modelValue) || now
const viewYear = ref(initialDate.getFullYear())
const viewMonth = ref(initialDate.getMonth() + 1)

watch(() => props.modelValue, (val) => {
  draftText.value = val || ''
  const parsed = parseIsoDate(val)
  if (parsed) {
    viewYear.value = parsed.getFullYear()
    viewMonth.value = parsed.getMonth() + 1
  }
})

const yearOptions = computed(() => {
  const cur = new Date().getFullYear()
  const list = []
  for (let y = cur - 3; y <= cur + 6; y++) list.push(y)
  if (!list.includes(viewYear.value)) list.push(viewYear.value)
  return list.sort((a, b) => a - b)
})

const presets = computed(() => getDatePresets(props.preset, new Date()))
const calendarCells = computed(() => buildCalendarCells(viewYear.value, viewMonth.value, todayIso.value))

function syncViewToCurrent() {
  const parsed = parseIsoDate(props.modelValue) || new Date()
  viewYear.value = parsed.getFullYear()
  viewMonth.value = parsed.getMonth() + 1
}

function updatePopupPosition() {
  const el = wrapRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const popW = 296
  const popH = 336
  const vw = window.innerWidth
  const vh = window.innerHeight
  let left = rect.left
  if (left + popW > vw - 12) left = Math.max(12, vw - popW - 12)
  let top = rect.bottom + 6
  if (top + popH > vh - 12 && rect.top - popH - 6 >= 12) {
    top = rect.top - popH - 6
  }
  popupStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, width: `${popW}px` }
}

function openPopup() {
  if (props.disabled) return
  syncViewToCurrent()
  isOpen.value = true
  nextTick(updatePopupPosition)
}

function closePopup() {
  isOpen.value = false
}

function togglePopup() {
  if (props.disabled) return
  if (isOpen.value) closePopup()
  else {
    openPopup()
    inputRef.value?.focus()
  }
}

function onInputFocus() {
  if (!isOpen.value) openPopup()
}

function onInputClick() {
  if (!isOpen.value) openPopup()
}

function onRawInput(val) {
  draftText.value = val
}

function emitValue(nextIso) {
  const prev = props.modelValue || ''
  draftText.value = nextIso
  if (nextIso !== prev) {
    emit('update:modelValue', nextIso)
    emit('change', nextIso)
  }
}

function commitDraft(closeAfter = false) {
  const parsed = parseFlexibleDateInput(draftText.value, new Date())
  if (parsed === null) {
    draftText.value = props.modelValue || ''
  } else {
    emitValue(parsed)
    const dt = parseIsoDate(parsed)
    if (dt) {
      viewYear.value = dt.getFullYear()
      viewMonth.value = dt.getMonth() + 1
    }
  }
  if (closeAfter) closePopup()
}

function onInputBlur() {
  setTimeout(() => {
    if (!isOpen.value) commitDraft(false)
    else if (document.activeElement && !popupRef.value?.contains(document.activeElement) && !wrapRef.value?.contains(document.activeElement)) {
      commitDraft(true)
    }
  }, 120)
}

function onInputEsc(e) {
  if (!isOpen.value) return
  e.preventDefault()
  e.stopImmediatePropagation()
  closePopup()
}

function pickIso(iso) {
  emitValue(iso)
  closePopup()
}

function clearValue() {
  emitValue('')
  closePopup()
}

function shiftMonth(delta) {
  const dt = new Date(viewYear.value, viewMonth.value - 1 + delta, 1)
  viewYear.value = dt.getFullYear()
  viewMonth.value = dt.getMonth() + 1
}

function onDocMouseDown(e) {
  if (!isOpen.value) return
  if (wrapRef.value?.contains(e.target) || popupRef.value?.contains(e.target)) return
  commitDraft(true)
}

function onWindowKeydown(e) {
  if (e.key === 'Escape' && isOpen.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    closePopup()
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
.dp-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
}
.dp-input {
  padding-right: 32px;
  font-variant-numeric: tabular-nums;
}
.dp-input.has-clear {
  padding-right: 52px;
}
.dp-wrap.compact .dp-input {
  min-height: 30px;
  padding: 4px 28px 4px 8px;
  font-size: 0.86rem;
}
.dp-wrap.compact .dp-input.has-clear {
  padding-right: 46px;
}
.dp-clear-btn,
.dp-icon-btn {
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
.dp-clear-btn {
  right: 26px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 0.95rem;
  line-height: 1;
}
.dp-clear-btn:hover {
  background: var(--surface-tint);
  color: var(--ink);
}
.dp-icon-btn {
  right: 5px;
  width: 22px;
  height: 22px;
  border-radius: 5px;
}
.dp-icon-btn:hover:not(:disabled) {
  background: var(--surface-soft);
  color: var(--brand);
}
.dp-icon-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>

<style>
.dp-popup {
  position: fixed;
  z-index: 220;
  padding: 10px 11px;
  border-radius: 12px;
  background: #FFFFFF;
  border: 1px solid #C8D6E2;
  box-shadow: 0 12px 32px rgba(16, 38, 46, 0.16);
  display: grid;
  gap: 8px;
  color: var(--ink);
}
.dp-presets {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line-soft);
}
.dp-preset-btn {
  border: 1px solid #D3DFE8;
  background: #F6F9FC;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
}
.dp-preset-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
  background: #EDF5F7;
}
.dp-preset-btn.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
  font-weight: 600;
}
.dp-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.dp-nav-arrows {
  display: inline-flex;
  gap: 2px;
}
.dp-nav-btn {
  width: 26px;
  height: 26px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-2);
  font-size: 0.92rem;
  cursor: pointer;
}
.dp-nav-btn:hover {
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--ink);
}
.dp-nav-selects {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dp-ym-select {
  border: 1px solid #D5E0E9;
  border-radius: 6px;
  background: #FFFFFF;
  color: var(--ink);
  font-size: 0.84rem;
  font-weight: 600;
  padding: 2px 6px;
  cursor: pointer;
}
.dp-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  text-align: center;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-3);
}
.dp-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}
.dp-cell {
  height: 30px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--ink);
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dp-cell:hover {
  background: #EDF5F7;
  color: var(--brand-ink);
}
.dp-cell.out-month {
  color: #A0B0BA;
}
.dp-cell.is-today {
  border-color: var(--brand);
  color: var(--brand);
  font-weight: 700;
}
.dp-cell.is-selected {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
  font-weight: 700;
}
.dp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--line-soft);
}
.dp-hint {
  font-size: 0.74rem;
  color: var(--ink-3);
}
.dp-foot-actions {
  display: inline-flex;
  gap: 8px;
}
.dp-foot-link {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--brand);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.dp-foot-link:hover {
  text-decoration: underline;
}
.dp-foot-link.danger {
  color: var(--red);
}
</style>
