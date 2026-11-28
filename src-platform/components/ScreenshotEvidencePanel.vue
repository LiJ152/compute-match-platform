<template>
  <div class="shot-panel">
    <div
      class="paste-zone"
      tabindex="0"
      @paste="onPaste"
    >
      <div class="paste-copy">
        <b>微信 / QQ 截图直接 Ctrl+V 粘贴留档</b>
        <small class="muted">点击此处后按 Ctrl+V 粘贴聊天或报价截图（自动压缩保存为书面凭据）</small>
      </div>
      <div class="paste-actions">
        <input v-model="noteInput" class="input note-input" placeholder="截图备注（如：上游确认现货）" />
        <label class="btn btn-sm">
          选择图片
          <input type="file" accept="image/*" hidden @change="onFileSelect" />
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
          <div class="shot-note">{{ item.evidence.note || '微信截图留档' }}</div>
          <small class="muted">{{ formatTime(item.evidence.createdAt) }}</small>
        </div>
        <button class="link-button danger shot-del" type="button" @click="removeShot(item.evidence.id)">删除</button>
      </article>
    </div>
    <div v-else class="muted small" style="padding:6px 0">暂无截图留档，粘贴微信确认截图可防口头改价扯皮。</div>

    <div v-if="previewItem" class="modal-backdrop" @click.self="previewItem = null">
      <section class="modal-card preview-modal" role="dialog" aria-modal="true" aria-label="截图大图预览">
        <div class="card-h" style="padding:0 0 10px;margin-bottom:12px">
          <b>{{ previewItem.evidence.note || '截图留档' }}</b>
          <button class="link-button" type="button" @click="previewItem = null">关闭</button>
        </div>
        <img :src="previewItem.src" class="shot-full" alt="截图预览" />
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  entityType: { type: String, required: true },
  entityId: { type: String, required: true },
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['notify'])

const noteInput = ref('')
const previewItem = ref(null)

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

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片解析失败'))
      img.onload = () => {
        const maxW = 1200
        const scale = img.width > maxW ? maxW / img.width : 1
        const w = Math.round(img.width * scale)
        const h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

async function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return
  try {
    const dataUrl = await compressImageFile(file)
    const saver = props.api.uploadScreenshotEvidence || props.api.saveScreenshotEvidence
    await saver(props.entityType, props.entityId, {
      dataUrl,
      note: noteInput.value.trim() || '微信截图留档',
      fileName: file.name || ''
    })
    noteInput.value = ''
    emit('notify', '截图已压缩并留档')
  } catch (error) {
    emit('notify', error.message || '截图留档失败')
  }
}

async function onPaste(event) {
  const itemsList = event.clipboardData?.items || []
  for (const item of itemsList) {
    if (item.type.startsWith('image/')) {
      event.preventDefault()
      const file = item.getAsFile()
      if (file) await handleImageFile(file)
      return
    }
  }
}

async function onFileSelect(event) {
  const file = event.target.files?.[0]
  if (file) await handleImageFile(file)
  event.target.value = ''
}

function removeShot(evidenceId) {
  props.api.deleteEvidence(evidenceId)
  emit('notify', '已移除该截图留档')
}

function formatTime(at) {
  return at ? String(at).replace('T', ' ').slice(0, 16) : ''
}
</script>

<style scoped>
.shot-panel { display: grid; gap: 10px; }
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
.shot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
.shot-card {
  display: grid; gap: 6px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-sm);
  background: var(--surface-soft);
}
.shot-thumb { width: 100%; height: 105px; object-fit: cover; border-radius: 6px; cursor: zoom-in; border: 1px solid var(--line-soft); }
.shot-meta { display: grid; gap: 2px; }
.shot-note { font-size: 0.78rem; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shot-del { justify-self: start; font-size: 0.74rem; }
.preview-modal { width: min(860px, calc(100% - 32px)); max-height: 90vh; overflow: auto; }
.shot-full { width: 100%; height: auto; border-radius: 6px; }
</style>
