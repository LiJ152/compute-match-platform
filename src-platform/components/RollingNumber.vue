<template>
  <data class="rolling-num num" :value="targetNum">{{ displayText }}</data>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { formatAnimatedNumber, interpolateNumber, prefersReducedMotion } from '../motion.js'

const props = defineProps({
  value: { type: [Number, String], default: 0 },
  duration: { type: Number, default: 320 },
  format: { type: String, default: 'int' },
  prefix: { type: String, default: '' },
  suffix: { type: String, default: '' },
  animateOnMount: { type: Boolean, default: true }
})

const targetNum = computed(() => {
  const n = Number(props.value)
  return Number.isFinite(n) ? n : 0
})

const currentVal = ref(props.animateOnMount && !prefersReducedMotion() ? 0 : targetNum.value)
let rafId = 0

function stopAnim() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

function animateTo(nextVal) {
  stopAnim()
  const from = currentVal.value
  const diff = nextVal - from
  if (prefersReducedMotion() || Math.abs(diff) < 0.005 || props.duration <= 0) {
    currentVal.value = nextVal
    return
  }
  const start = performance.now()
  const dur = Math.max(80, Number(props.duration) || 320)
  const step = (now) => {
    const progress = Math.min(1, (now - start) / dur)
    currentVal.value = interpolateNumber(from, nextVal, progress)
    if (progress < 1) {
      rafId = requestAnimationFrame(step)
    } else {
      currentVal.value = nextVal
      rafId = 0
    }
  }
  rafId = requestAnimationFrame(step)
}

watch(targetNum, (nextVal) => {
  animateTo(nextVal)
})

onMounted(() => {
  if (props.animateOnMount && targetNum.value !== 0) {
    animateTo(targetNum.value)
  } else {
    currentVal.value = targetNum.value
  }
})

onUnmounted(() => {
  stopAnim()
})

const displayText = computed(() => `${props.prefix}${formatAnimatedNumber(currentVal.value, props.format)}${props.suffix}`)
</script>

<style scoped>
.rolling-num {
  display: inline;
  font: inherit;
  color: inherit;
  letter-spacing: inherit;
  font-variant-numeric: tabular-nums;
}
</style>
