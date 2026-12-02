<template>
  <Teleport to="body">
    <div v-if="open && spec" class="modal-backdrop" @click.self="$emit('close')">
      <section class="modal-card cp-modal" role="dialog" aria-modal="true" :aria-label="spec.title || '微信高清对比长图'">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <div>
            <b>{{ spec.title || '微信高清对比长图' }}</b>
            <div class="small muted" style="margin-top:2px">
              已严格脱敏（零机房真名、零拿货底价、零违禁词），可直接复制粘贴发客户微信
            </div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
        </div>

        <div class="cp-preview-wrap">
          <canvas ref="canvasRef" class="cp-canvas"></canvas>
        </div>

        <div class="cp-actions">
          <span class="small muted">高清 1080px 宽 PNG · 手机微信打开清晰锐利</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" type="button" @click="downloadPng">保存高清 PNG</button>
            <button class="btn btn-pri" type="button" :disabled="copying" @click="copyImageToClipboard">
              {{ copying ? '复制中…' : '一键复制图片（直接粘微信）' }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { renderComparePosterCanvas } from '../store/compare-canvas.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  spec: { type: Object, default: null },
  filenamePrefix: { type: String, default: '算力方案对比' }
})
const emit = defineEmits(['close', 'notify'])

const canvasRef = ref(null)
const copying = ref(false)

function redraw() {
  if (!props.open || !props.spec || !canvasRef.value) return
  renderComparePosterCanvas(canvasRef.value, props.spec)
}

watch(() => [props.open, props.spec], async () => {
  if (!props.open) return
  await nextTick()
  redraw()
}, { deep: true, immediate: true })

function onKeydown(e) {
  if (e.key === 'Escape' && props.open) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

async function copyImageToClipboard() {
  if (!canvasRef.value) return
  copying.value = true
  try {
    const blob = await new Promise((resolve) => canvasRef.value.toBlob(resolve, 'image/png'))
    if (blob && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      emit('notify', '已复制高清对比长图，切到微信直接 Ctrl+V 粘贴发送即可')
    } else {
      downloadPng()
      emit('notify', '当前浏览器不支持直接复制图片，已为你自动下载高清 PNG')
    }
  } catch {
    downloadPng()
    emit('notify', '剪贴板受限，已自动保存为高清 PNG 文件')
  } finally {
    copying.value = false
  }
}

function downloadPng() {
  if (!canvasRef.value) return
  const link = document.createElement('a')
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  link.download = `${props.filenamePrefix}-${today}.png`
  link.href = canvasRef.value.toDataURL('image/png')
  link.click()
  emit('notify', '已保存高清对比长图 (.png)')
}
</script>

<style scoped>
.cp-modal {
  width: min(760px, calc(100vw - 32px));
  max-height: 90vh;
  display: grid;
  grid-template-rows: auto 1fr auto;
}
.cp-preview-wrap {
  overflow: auto;
  max-height: 64vh;
  padding: 12px;
  border-radius: var(--r-md);
  background: var(--surface-soft);
  border: 1px solid var(--line);
  display: flex;
  justify-content: center;
  align-items: flex-start;
}
.cp-canvas {
  width: min(640px, 100%);
  height: auto;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
}
.cp-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--line);
}
</style>
