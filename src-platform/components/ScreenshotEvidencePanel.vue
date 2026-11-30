<template>
  <div
    class="shot-panel"
    :class="{ dragging: isDragging }"
    tabindex="-1"
    @paste="onPaste"
    @dragover.prevent="onDragOver"
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="paste-zone" tabindex="0">
      <div class="paste-copy">
        <b>微信 / QQ 截图直接 Ctrl+V 粘贴或拖拽图片到此面板</b>
        <small class="muted">支持多图粘贴、多图拖拽与多选上传（文字截图自适应高清压缩，超 2MB 自动降质重试）</small>
      </div>
      <div class="paste-actions">
        <input v-model="noteInput" class="input note-input" placeholder="截图备注（如：上游确认现货）" />
        <label class="btn btn-sm">
          选择图片
          <input type="file" accept="image/*" multiple hidden @change="onFileSelect" />
        </label>
      </div>
    </div>

    <div v-if="items.length" class="shot-grid">
      <article v-for="item in items" :key="item.evidence.id" class="shot-card">
        <img
          v-if="item.src"
          :src="item.src"
          :alt="item.evidence.note || '截图留档'"
          class="shot-thumb"
          @click="previewItem = item"
        />
        <div class="shot-meta">
          <div v-if="editingNoteId === item.evidence.id" class="note-edit-row">
            <input
              v-model="editingNoteText"
              class="input note-edit-input"
              placeholder="输入截图备注"
              @keyup.enter="saveNote(item.evidence)"
              @keyup.esc="cancelEditNote"
            />
            <button class="link-button" type="button" @click="saveNote(item.evidence)">保存</button>
            <button class="link-button muted" type="button" @click="cancelEditNote">取消</button>
          </div>
          <div v-else class="shot-note" :title="item.evidence.note || '微信截图留档'">
            {{ item.evidence.note || '微信截图留档' }}
          </div>
          <small class="muted">{{ formatTime(item.evidence.createdAt) }}</small>
        </div>
        <div class="shot-actions">
          <template v-if="pendingDeleteId === item.evidence.id">
            <span class="confirm-tip">确认删除？</span>
            <button class="link-button danger" type="button" @click="confirmRemoveShot(item.evidence.id)">确认</button>
            <button class="link-button muted" type="button" @click="pendingDeleteId = null">取消</button>
          </template>
          <template v-else>
            <button class="link-button" type="button" @click="startEditNote(item.evidence)">改备注</button>
            <button class="link-button" type="button" @click="downloadShot(item)">下载原图</button>
            <button class="link-button danger" type="button" @click="pendingDeleteId = item.evidence.id">删除</button>
          </template>
        </div>
      </article>
    </div>
    <div v-else class="muted small" style="padding:6px 0">暂无截图留档，粘贴或拖拽微信确认截图可防口头改价扯皮。</div>

    <div v-if="previewItem" class="modal-backdrop" @click.self="previewItem = null">
      <section class="modal-card preview-modal" role="dialog" aria-modal="true" aria-label="截图大图预览">
        <div class="card-h" style="padding:0 0 10px;margin-bottom:12px">
          <b>{{ previewItem.evidence.note || '截图留档' }}</b>
          <div style="display:flex;align-items:center;gap:10px">
            <button class="btn btn-sm" type="button" @click="downloadShot(previewItem)">下载原图</button>
            <button class="link-button" type="button" title="关闭 (Esc)" @click="previewItem = null">关闭</button>
          </div>
        </div>
        <img :src="previewItem.src" class="shot-full" alt="截图预览" />
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

const props = defineProps({
  entityType: { type: String, required: true },
  entityId: { type: String, required: true },
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['notify'])

const noteInput = ref('')
const previewItem = ref(null)
const pendingDeleteId = ref(null)
const editingNoteId = ref(null)
const editingNoteText = ref('')
const isDragging = ref(false)

const MAX_DATAURL_BYTES = 1.95 * 1024 * 1024

const items = computed(() => {
  return (props.state.evidence || [])
    .filter(e => e.entityType === props.entityType && e.entityId === props.entityId && (e.fileIds || []).length)
    .map(e => {
      const attachment = props.state.attachments.find(a => a.id === e.fileIds[0]) || null
      const src = attachment?.url || (attachment?.contentDataUrl?.startsWith('data:image/') ? attachment.contentDataUrl : '')
      return { evidence: e, attachment, src }
    })
    .filter(x => Boolean(x.src))
})

function encodeCanvasUnderLimit(img, initialMaxW, initialQuality) {
  let maxW = initialMaxW
  for (let scaleStep = 0; scaleStep < 4; scaleStep++) {
    const scale = img.width > maxW ? maxW / img.width : 1
    const w = Math.max(1, Math.round(img.width * scale))
    const h = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)

    const qualities = scaleStep === 0 ? [initialQuality, 0.82, 0.72, 0.6, 0.5] : [0.75, 0.62, 0.5]
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q)
      if (dataUrl.length <= MAX_DATAURL_BYTES) {
        return dataUrl
      }
    }
    maxW = Math.round(maxW * 0.78)
  }
  const fallbackScale = img.width > 800 ? 800 / img.width : 1
  const fw = Math.max(1, Math.round(img.width * fallbackScale))
  const fh = Math.max(1, Math.round(img.height * fallbackScale))
  const fCanvas = document.createElement('canvas')
  fCanvas.width = fw
  fCanvas.height = fh
  const fCtx = fCanvas.getContext('2d')
  fCtx.fillStyle = '#FFFFFF'
  fCtx.fillRect(0, 0, fw, fh)
  fCtx.drawImage(img, 0, 0, fw, fh)
  return fCanvas.toDataURL('image/jpeg', 0.45)
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.onload = () => {
      const rawResult = String(reader.result || '')
      const img = new Image()
      img.onerror = () => reject(new Error('图片解析失败'))
      img.onload = () => {
        // 文字/长截图优先保留更高宽度与清晰度；若原始 PNG/图片已足够小且是标准图，仍统一转清晰 JPEG/PNG 保证可控
        const isTallTextShot = img.height / Math.max(1, img.width) >= 1.6 || file.type === 'image/png'
        if (isTallTextShot && rawResult.startsWith('data:image/') && rawResult.length <= MAX_DATAURL_BYTES && img.width <= 1600) {
          resolve(rawResult)
          return
        }
        const initialMaxW = isTallTextShot ? 1600 : 1400
        const initialQuality = isTallTextShot ? 0.9 : 0.85
        resolve(encodeCanvasUnderLimit(img, initialMaxW, initialQuality))
      }
      img.src = rawResult
    }
    reader.readAsDataURL(file)
  })
}

async function handleImageFiles(files) {
  const imageFiles = Array.from(files || []).filter(f => f && f.type && f.type.startsWith('image/'))
  if (!imageFiles.length) return
  let okCount = 0
  let lastErr = ''
  const baseNote = noteInput.value.trim() || '微信截图留档'
  const saver = props.api.uploadScreenshotEvidence || props.api.saveScreenshotEvidence
  for (let i = 0; i < imageFiles.length; i++) {
    const file = imageFiles[i]
    try {
      const dataUrl = await compressImageFile(file)
      const note = imageFiles.length > 1 && noteInput.value.trim() ? `${baseNote} (${i + 1})` : baseNote
      await saver(props.entityType, props.entityId, {
        dataUrl,
        note,
        fileName: file.name || ''
      })
      okCount++
    } catch (error) {
      lastErr = error.message || '截图留档失败'
    }
  }
  if (okCount > 0) {
    noteInput.value = ''
    emit('notify', okCount > 1 ? `已压缩并留档 ${okCount} 张截图` : '截图已压缩并留档')
  } else if (lastErr) {
    emit('notify', lastErr)
  }
}

async function onPaste(event) {
  const itemsList = Array.from(event.clipboardData?.items || [])
  const files = itemsList
    .filter(item => item.type && item.type.startsWith('image/'))
    .map(item => item.getAsFile())
    .filter(Boolean)
  if (!files.length) return
  event.preventDefault()
  await handleImageFiles(files)
}

function onDragOver(event) {
  if (event.dataTransfer?.types?.includes('Files')) {
    isDragging.value = true
  }
}

function onDragLeave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    isDragging.value = false
  }
}

async function onDrop(event) {
  isDragging.value = false
  const files = event.dataTransfer?.files
  if (files?.length) {
    await handleImageFiles(files)
  }
}

async function onFileSelect(event) {
  const files = event.target.files
  if (files?.length) await handleImageFiles(files)
  event.target.value = ''
}

function startEditNote(evidence) {
  pendingDeleteId.value = null
  editingNoteId.value = evidence.id
  editingNoteText.value = evidence.note || ''
}

function cancelEditNote() {
  editingNoteId.value = null
  editingNoteText.value = ''
}

function saveNote(evidence) {
  const nextNote = editingNoteText.value.trim() || '微信截图留档'
  evidence.note = nextNote
  props.api.saveSettings?.({})
  cancelEditNote()
  emit('notify', '截图备注已更新')
}

function downloadShot(item) {
  if (!item?.src) return
  const rawName = item.attachment?.name || `${item.evidence?.note || '截图留档'}.jpg`
  const a = document.createElement('a')
  a.href = item.src
  a.download = rawName
  a.target = '_blank'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function confirmRemoveShot(evidenceId) {
  pendingDeleteId.value = null
  props.api.deleteEvidence(evidenceId)
  if (previewItem.value?.evidence?.id === evidenceId) {
    previewItem.value = null
  }
  emit('notify', '已移除该截图留档')
}

function formatTime(at) {
  return at ? String(at).replace('T', ' ').slice(0, 16) : ''
}

function onPreviewEsc(e) {
  if (e.key !== 'Escape' || !previewItem.value || e.defaultPrevented) return
  e.preventDefault()
  e.stopImmediatePropagation()
  previewItem.value = null
}

onMounted(() => window.addEventListener('keydown', onPreviewEsc, true))
onUnmounted(() => window.removeEventListener('keydown', onPreviewEsc, true))
</script>

<style scoped>
.shot-panel { display: grid; gap: 10px; outline: none; border-radius: var(--r-sm); transition: box-shadow 0.15s, background 0.15s; }
.shot-panel.dragging { box-shadow: 0 0 0 2px var(--brand); background: rgba(27, 77, 92, 0.04); }
.paste-zone {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 11px 13px; border: 1.5px dashed var(--brand); border-radius: var(--r-sm);
  background: var(--brand-soft); outline: none; transition: box-shadow 0.15s;
}
.paste-zone:focus { box-shadow: 0 0 0 3px rgba(27, 77, 92, 0.16); background: #FFFFFF; }
.paste-copy { display: grid; gap: 2px; }
.paste-copy b { font-size: 0.84rem; color: var(--brand-ink); }
.paste-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.note-input { width: 190px; min-height: 30px; font-size: 0.8rem; }
.shot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 10px; }
.shot-card {
  display: grid; gap: 6px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-sm);
  background: var(--surface-soft);
}
.shot-thumb { width: 100%; height: 105px; object-fit: cover; border-radius: 6px; cursor: zoom-in; border: 1px solid var(--line-soft); }
.shot-meta { display: grid; gap: 2px; }
.shot-note { font-size: 0.86rem; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-edit-row { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.note-edit-input { flex: 1; min-width: 90px; min-height: 26px; padding: 2px 6px; font-size: 0.8rem; }
.shot-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.82rem; }
.confirm-tip { font-size: 0.8rem; color: var(--danger, #b42318); font-weight: 600; }
.preview-modal { width: min(860px, calc(100% - 32px)); max-height: 90vh; overflow: auto; }
.shot-full { width: 100%; height: auto; border-radius: 6px; }
</style>
