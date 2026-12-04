<template>
  <Teleport to="body">
    <div v-if="open && resource" class="modal-backdrop" @click.self="$emit('close')">
      <section class="modal-card renew-confirm-card" role="dialog" aria-modal="true" aria-label="确认货源续期依据">
        <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
          <div>
            <b>续期 7 天 · 确认核实依据</b>
            <div class="small muted" style="margin-top:2px">
              {{ resource.supplierName || '未命名机房' }}
              <template v-if="resource.renewCount"> · 历史已续 {{ resource.renewCount }} 次</template>
            </div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
        </div>

        <p class="small muted" style="margin:0 0 12px;line-height:1.55">
          为防止把过期或已停租的货源误标成「可租」，请选择本次顺延 7 天有效期的真实依据：
        </p>

        <div class="renew-basis-grid">
          <button type="button" class="renew-basis-btn is-written" @click="$emit('confirm', '书面材料')">
            <strong>已拿书面确认（推荐）</strong>
            <span class="small muted">机房在微信/邮件刚发了最新空机与报价，可恢复「可租」状态</span>
          </button>
          <button type="button" class="renew-basis-btn" @click="$emit('confirm', '口头确认')">
            <strong>仅口头核实过</strong>
            <span class="small muted">只顺延 7 天观察期，不把「暂不可用」洗白成可租</span>
          </button>
        </div>

        <div class="modal-actions" style="margin-top:12px">
          <button type="button" class="btn btn-sm" @click="$emit('close')">暂不续期</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
defineProps({
  open: { type: Boolean, default: false },
  resource: { type: Object, default: null }
})
defineEmits(['close', 'confirm'])
</script>

<style scoped>
.renew-confirm-card {
  width: min(440px, calc(100% - 32px));
  padding: 18px 20px;
}
.renew-basis-grid {
  display: grid;
  gap: 10px;
}
.renew-basis-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.renew-basis-btn:hover {
  border-color: var(--brand);
  background: var(--surface-soft);
}
.renew-basis-btn.is-written {
  border-color: rgba(21, 128, 91, 0.35);
  background: rgba(21, 128, 91, 0.05);
}
.renew-basis-btn.is-written:hover {
  border-color: #15805B;
  background: rgba(21, 128, 91, 0.1);
}
</style>
