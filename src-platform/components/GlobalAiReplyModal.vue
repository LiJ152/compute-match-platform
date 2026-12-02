<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
      <section class="modal-card gai-modal" role="dialog" aria-modal="true" aria-label="全局 AI 微信回话助手">
        <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
          <div>
            <b>AI 微信回话助手（随处可唤起）</b>
            <div class="small muted" style="margin-top:2px">
              关联在谈商机自动守底价，回复绝不透露上游机房真名、拿货底价与违禁词
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <button class="link-button small" type="button" @click="$emit('open-settings', 'ai')">API 设置</button>
            <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
          </div>
        </div>

        <div class="gai-body">
          <div class="gai-row">
            <label class="field" style="flex:1">
              <span>关联在谈商机（可选，在商机页打开时自动带入）</span>
              <select v-model="replyDealId" class="select">
                <option value="">不关联商机（通用算力微信回话）</option>
                <option v-for="d in dealOptions" :key="d.id" :value="d.id">{{ d.label }}</option>
              </select>
            </label>
          </div>

          <div class="gai-presets">
            <button
              v-for="preset in presets"
              :key="preset.label"
              type="button"
              class="qv-pill"
              style="padding:4px 11px;font-size:12px"
              @click="promptText = preset.prompt"
            >{{ preset.label }}</button>
          </div>

          <label class="field">
            <span>粘贴对方发来的微信原话（可选）</span>
            <textarea
              v-model="counterpartMsg"
              class="textarea"
              rows="2"
              placeholder="例如：友商报 13.8 万含税，你们能不能再让一点？或者：我们还在等领导审批，下周再看。"
            ></textarea>
          </label>

          <div class="gai-input-bar">
            <input
              ref="promptInputRef"
              v-model="promptText"
              class="input"
              style="flex:1"
              placeholder="你想表达的核心意思（回车生成 3 条不同风格微信回复）"
              @keydown.enter.prevent="generateReplies"
            />
            <button class="btn btn-pri" type="button" :disabled="loading" @click="generateReplies">
              {{ loading ? '生成中…' : '生成 3 条回话' }}
            </button>
          </div>

          <div v-if="replyDealId" class="small muted" style="margin-top:-4px">
            已带入该笔商机的型号与报价口径（{{ state.role === 'boss' ? '老板视角内部守底价' : '演示模式脱敏' }}），对外文本绝不泄密。
          </div>

          <div v-if="replies.length" class="gai-replies">
            <button
              v-for="(rep, idx) in replies"
              :key="idx"
              type="button"
              class="phrase-quick-item gai-reply-card"
              @click="copyReply(rep)"
            >
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
                <strong>{{ rep.style || `方案 ${idx + 1}` }}</strong>
                <span class="small text-brand">点击复制发微信</span>
              </div>
              <div class="gai-reply-text">{{ rep.text }}</div>
            </button>
          </div>
          <div v-else class="gai-empty small muted">
            点上方快捷场景或输入一句话按回车，3 秒出 3 版自然不生硬的微信回复。快捷键：全局按 <kbd>Alt+R</kbd> 随时唤起。
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { buildReplyDealContext } from '../copilot.js'

const FORBIDDEN_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/g

const props = defineProps({
  open: { type: Boolean, default: false },
  state: { type: Object, required: true },
  initialDealId: { type: String, default: '' }
})
const emit = defineEmits(['close', 'notify', 'open-settings'])

const replyDealId = ref('')
const counterpartMsg = ref('')
const promptText = ref('')
const loading = ref(false)
const replies = ref([])
const promptInputRef = ref(null)

const presets = [
  { label: '客户嫌贵还价', prompt: '温和守住价格底线，强调含税专票、包电与先测吞吐再签的价值' },
  { label: '催确认试机时间', prompt: '礼貌推进确认本周远程试机窗口，避免把客户催烦' },
  { label: '客户沉默探进展', prompt: '隔了几天轻推一下，自然问一句内部审批或项目节奏到哪了' },
  { label: '催收居间服务费', prompt: '语气客气有分寸地提醒按合同节点安排居间服务费结算' },
  { label: '发脱敏方案对比', prompt: '告诉对方已经按他们卡数整理好了两个大区节点对比，发过去参考' }
]

const dealOptions = computed(() => {
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  const demands = new Map((props.state.demands || []).map((d) => [d.id, d]))
  return (props.state.deals || [])
    .filter((d) => d && d.stage !== '关闭/流失' && (!hideDemo || !d.isDemo))
    .slice(0, 30)
    .map((d) => {
      const dm = demands.get(d.demandId) || {}
      const cust = d.customerName || dm.customerName || '未命名客户'
      const model = d.modelText || dm.modelText || dm.model || '算力需求'
      return { id: d.id, label: `${cust} · ${model}（${d.stage || '跟进中'}）` }
    })
})

watch(() => [props.open, props.initialDealId], async ([isOpen, initId]) => {
  if (!isOpen) return
  if (initId && dealOptions.value.some((d) => d.id === initId)) {
    replyDealId.value = initId
  }
  await nextTick()
  promptInputRef.value?.focus()
})

function onKeydown(e) {
  if (e.key === 'Escape' && props.open) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

function sanitizeReply(text = '') {
  return String(text || '').replace(FORBIDDEN_RE, '按排期核实').trim()
}

function buildLocalFallbackReplies(dealCtx) {
  const cust = dealCtx?.customerName ? `${dealCtx.customerName.slice(0, 8)}这边` : '咱们这边'
  const model = dealCtx?.modelText || '这批算力'
  const hint = counterpartMsg.value.trim()
  const isPricePush = /贵|降|便宜|友商|低|还价/.test(`${hint} ${promptText.value}`)
  const isFee = /服务费|结款|回款|开票/.test(`${hint} ${promptText.value}`)
  if (isFee) {
    return [
      { style: '客气提醒版', text: sanitizeReply(`哥们打扰一下，${cust}前期这单设备已经跑顺了，方便帮忙看下咱居间服务费这笔结算流程到哪一步了吗？有需要配合开票资料随时喊我。`) },
      { style: '极简微信版', text: sanitizeReply(`方便帮忙跟财务确认下咱那笔居间服务费的打款排期不？发票抬头和明细有变动提前告诉我。`) },
      { style: '顺带关怀版', text: sanitizeReply(`最近集群跑得还稳吧？顺便同步一下，按咱们之前约定的节点这周可以安排服务费对账结款了，我把对账单发你核对下。`) }
    ]
  }
  if (isPricePush) {
    return [
      { style: '价值守价版', text: sanitizeReply(`理解您那边也在多方比价，咱${model}报的都是含专票包电、无隐形增项的实价，而且支持先远程跑您业务脚本测实测吞吐。您看下友商那边电费和专票口径是不是一致，如果真差得不多，我尽量帮您向节点争取个更顺心的起租排期。`) },
      { style: '直接实在版', text: sanitizeReply(`实话实说，低于这个线大多是未税或者另算电费的口径。咱们不玩虚的，您要是这周能把卡数和租期定下来，我再帮您去磨一磨阶梯优惠，先测环境满意再签。`) },
      { style: '轻推试机版', text: sanitizeReply(`价格这块咱先按实盘摆桌面，建议这周先安排 1~2 天远程测下真实吞吐和网络延迟，跑出来数据硬的话您内部报批也更有底气，您看周几方便拉技术群？`) }
    ]
  }
  return [
    { style: '自然轻推版', text: sanitizeReply(`哥们顺口跟进一下，${cust}之前聊的 ${model} 方案这两天内部评审有进展没？要是节点或租期口径有调整，随时发我我帮您重新核一版实盘对比。`) },
    { style: '干脆务实版', text: sanitizeReply(`关于 ${model} 这块，当前合规节点排期还算稳，开正规专票、支持先跑脚本实测。您这边大概哪天要进场？我好提前帮您把测试窗口衔接好。`) },
    { style: '极简问候版', text: sanitizeReply(`这周项目节奏紧不紧？${model} 这边配置单和参考区间都备好了，有空瞄一眼，需要加测什么指标直接微信丢我就行。`) }
  ]
}

async function generateReplies() {
  if (loading.value) return
  loading.value = true
  const dealCtx = replyDealId.value
    ? buildReplyDealContext(props.state, replyDealId.value, { role: props.state.role })
    : null
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'wechat_reply',
        prompt: promptText.value.trim() || '自然礼貌地跟进当前算力租用进展',
        counterpartMessage: counterpartMsg.value.trim(),
        dealContext: dealCtx
      })
    })
    const data = await res.json().catch(() => ({}))
    const list = Array.isArray(data?.replies) ? data.replies : []
    if (res.ok && list.length) {
      replies.value = list.slice(0, 3).map((r, i) => ({
        style: r.style || `建议 ${i + 1}`,
        text: sanitizeReply(r.text || r)
      })).filter((r) => r.text)
    } else {
      replies.value = buildLocalFallbackReplies(dealCtx)
    }
  } catch {
    replies.value = buildLocalFallbackReplies(dealCtx)
  } finally {
    loading.value = false
  }
}

async function copyReply(rep) {
  const txt = sanitizeReply(rep?.text || '')
  if (!txt) return
  try {
    await navigator.clipboard.writeText(txt)
    emit('notify', `已复制「${rep.style || '微信回复'}」，切到微信直接粘贴即可`)
  } catch {
    emit('notify', '复制受限，请手动选中文本复制')
  }
}
</script>

<style scoped>
.gai-modal {
  width: min(640px, calc(100vw - 32px));
  max-height: 88vh;
  overflow: auto;
}
.gai-body {
  display: grid;
  gap: 11px;
}
.gai-row {
  display: flex;
  gap: 10px;
}
.gai-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.gai-input-bar {
  display: flex;
  gap: 8px;
  align-items: center;
}
.gai-replies {
  display: grid;
  gap: 8px;
}
.gai-reply-card {
  text-align: left;
  width: 100%;
  padding: 10px 12px;
}
.gai-reply-text {
  font-size: 13px;
  line-height: 1.55;
  color: var(--ink);
  white-space: pre-wrap;
}
.gai-empty {
  padding: 14px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px dashed var(--line);
  text-align: center;
}
</style>
