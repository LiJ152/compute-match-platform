<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop fm-clean-backdrop" @click.self="$emit('close')">
      <section class="modal-card fm-modal" role="dialog" aria-modal="true" aria-label="AI 冷邮件外联与盯回信中心">
        <div class="card-h fm-head">
          <div>
            <b>AI 冷邮件外联中心 & 24h 自动盯回信</b>
            <div class="small muted" style="margin-top:2px">
              已配发件箱 <b>{{ mailStats.configuredMailboxes || 0 }}</b> 个 ·
              今日已发 <b>{{ mailStats.todaySentTotal || 0 }}</b> 封 ·
              待审批 <b>{{ mailStats.pendingCount || 0 }}</b> 封 ·
              追客中 <b>{{ mailStats.activeFollowCount || 0 }}</b> 位 ·
              高意向热复 <b style="color:#B91C1C">{{ mailStats.hotReplyCount || 0 }}</b> 位
            </div>
          </div>
          <div class="fm-head-ops">
            <button type="button" class="btn btn-sm" :disabled="polling" @click="pollInboxNow">
              {{ polling ? '检查收件箱中…' : '立即盯一次回信' }}
            </button>
            <button type="button" class="btn btn-sm btn-pri" :disabled="sending || !canSendNow" @click="sendOneDueNow">
              {{ sending ? '发信中…' : '立即发 1 封已放行' }}
            </button>
            <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
          </div>
        </div>

        <!-- 3 视图切换槽 -->
        <div class="fm-tabs" role="tablist">
          <button type="button" :class="['fm-tab', { active: subTab === 'approval' }]" @click="subTab = 'approval'">
            待审批发信队列 ({{ pendingList.length }})
          </button>
          <button type="button" :class="['fm-tab', { active: subTab === 'replies' }]" @click="subTab = 'replies'">
            回信分拣与热复接招 ({{ replies.length }})
            <span v-if="mailStats.unreadHotCount" class="tag red" style="margin-left:4px">{{ mailStats.unreadHotCount }} 未读热复</span>
          </button>
          <button type="button" :class="['fm-tab', { active: subTab === 'progress' }]" @click="subTab = 'progress'">
            3 轮追客进度 / ROI 战报 / 免打扰 ({{ optOutEmails.length }})
          </button>
        </div>

        <div class="fm-body">
          <!-- 未配置发件箱温馨提示 -->
          <div v-if="!(mailStats.configuredMailboxes > 0)" class="fm-warn-strip small">
            <span>尚未配置发件箱：点击右上角「系统设置 → 拓客邮箱与口吻」选择腾讯/阿里/飞书/QQ/163 邮箱并一键测通，即可自动按 3~8 分钟随机节奏发信并每 10 分钟盯回信。</span>
          </div>

          <!-- ==================== 视图 1：待审批队列（半自动默认 + 支持全自动切换） ==================== -->
          <div v-if="subTab === 'approval'" class="fm-pane">
            <div class="fm-toolbar">
              <div class="small muted">
                默认半自动审批（勾完点放行，后台在工作日白天单箱每日上限 {{ mailStats.dailyCapPerMailbox || 25 }} 封自动发出）；也可直接批量给有邮箱新客生成一客一信。
              </div>
              <div class="fm-toolbar-ops">
                <button
                  v-if="eligibleEmailLeads.length"
                  type="button"
                  class="btn btn-sm"
                  :disabled="generating"
                  @click="generateBatchFromFishpond('semi_auto')"
                >{{ generating ? 'AI 克隆口吻写信中…' : `为 ${Math.min(15, eligibleEmailLeads.length)} 位有邮箱新客写信` }}</button>
                <button
                  v-if="pendingList.length"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="approveSelectedOrAll"
                >{{ selectedIds.length ? `放行已选 (${selectedIds.length})` : `一键全部放行 (${pendingList.length})` }}</button>
              </div>
            </div>

            <div v-if="pendingList.length" class="fm-list">
              <article v-for="item in pendingList" :key="item.id" class="fm-card">
                <div class="fm-card-top">
                  <label class="fm-check-title">
                    <input v-model="selectedIds" type="checkbox" :value="item.id" />
                    <strong>{{ item.company }}</strong>
                    <span class="tag blue">{{ item.toEmail }}</span>
                    <span v-if="item.contactRole" class="tag teal">{{ item.contactRole }}</span>
                    <span v-if="item.status === 'failed'" class="tag red">上次发送失败</span>
                  </label>
                  <div class="fm-card-ops">
                    <button type="button" class="btn btn-sm" @click="saveDraftEdit(item)">保存修改</button>
                    <button type="button" class="btn btn-sm btn-pri" @click="approveSingle(item)">勾选放行</button>
                    <button type="button" class="link-button small muted" @click="removeItem(item.id)">移除</button>
                  </div>
                </div>
                <div v-if="item.whyNowHook" class="small muted">破冰依据：{{ item.whyNowHook }}</div>
                <div class="fm-draft-edit">
                  <input v-model="item.subject" class="input fm-subj-input" placeholder="邮件标题" />
                  <textarea v-model="item.text" class="textarea fm-text-input" rows="3" maxlength="200"></textarea>
                  <div class="small muted" style="display:flex;justify-content:space-between">
                    <span>纯文本真人短邮件（建议 ≤120 字，已脱敏零机房真名与底价）</span>
                    <span>{{ (item.text || '').length }} / 120 字</span>
                  </div>
                </div>
                <div v-if="item.lastError" class="small" style="color:#B91C1C">错误详情：{{ item.lastError }}</div>
              </article>
            </div>
            <div v-else class="fm-empty small muted">
              当前没有待审批邮件。点击上方「为有邮箱新客写信」，或在刷客台选中任意带邮箱买家点「生成冷邮件」即可进入审批队列。
            </div>
          </div>

          <!-- ==================== 视图 2：回信分拣与热复接招 + 3 秒脱敏机房对比图 ==================== -->
          <div v-else-if="subTab === 'replies'" class="fm-pane">
            <div v-if="replies.length" class="fm-replies-grid">
              <div class="fm-list">
                <article
                  v-for="rep in replies"
                  :key="rep.id"
                  :class="['fm-card', { hot: rep.category === 'hot_reply', active: selectedReply?.id === rep.id }]"
                  @click="selectReply(rep)"
                >
                  <div class="fm-card-top">
                    <div class="fm-check-title">
                      <span :class="['tag', replyCatColor(rep.category)]">{{ rep.categoryLabel || rep.category }}</span>
                      <strong>{{ rep.company }}</strong>
                      <span class="small muted">{{ rep.fromEmail }}</span>
                      <span v-if="rep.unread" class="tag red">新回信</span>
                    </div>
                    <span class="small muted">{{ formatShortTime(rep.receivedAt) }}</span>
                  </div>
                  <div class="small" style="font-weight:600">{{ rep.subject }}</div>
                  <p class="fm-reply-body">{{ rep.text || rep.snippet }}</p>
                  <div class="small muted">AI 分拣说明：{{ rep.aiReason }}</div>
                </article>
              </div>

              <!-- 右侧：热复接招草稿 + 3 秒生成《买家专属脱敏机房对比图》 -->
              <div v-if="selectedReply" class="fm-reply-action-col">
                <div class="fm-card">
                  <div class="fm-card-top">
                    <strong>给「{{ selectedReply.company }}」快速接招</strong>
                    <button v-if="selectedReply.unread" type="button" class="link-button small" @click="markReplyRead(selectedReply.id)">标为已处理</button>
                  </div>
                  <textarea v-model="replyDraftText" class="textarea" rows="4" placeholder="AI 已按老板口吻备好接招草稿，可直接修改后一键回邮或复制发微信"></textarea>
                  <div class="fm-card-ops" style="justify-content:flex-end">
                    <button type="button" class="btn btn-sm" @click="$emit('copy-text', replyDraftText, '已复制接招回复草稿')">复制文本</button>
                    <button type="button" class="btn btn-sm btn-pri" :disabled="sendingReply || !replyDraftText.trim()" @click="sendReplyBack">
                      {{ sendingReply ? '回复中…' : '直接同线程回邮' }}
                    </button>
                  </div>
                </div>

                <div class="fm-card">
                  <div class="fm-card-top">
                    <strong>3 秒生成《买家专属脱敏机房对比图》</strong>
                    <div class="fm-card-ops">
                      <button type="button" class="btn btn-sm btn-pri" @click="copyCompareImage">复制对比图</button>
                      <button type="button" class="btn btn-sm" @click="downloadCompareImage">存 PNG</button>
                    </div>
                  </div>
                  <div class="small muted">自动隐藏所有机房真名与内部底价，只展示脱敏节点、互联、含税专票包电与参考区间价</div>
                  <canvas ref="compareCanvasRef" width="1080" height="920" class="fm-compare-canvas"></canvas>
                </div>
              </div>
            </div>
            <div v-else class="fm-empty small muted">
              暂未收到新回信。配置好 IMAP 后系统每 10 分钟自动盯收件箱，收到客户问价/要配置/留微信会自动标红置顶提醒。
            </div>
          </div>

          <!-- ==================== 视图 3：3 轮追客进度 + 30 天各水源 ROI 战报 + 免打扰库 ==================== -->
          <div v-else class="fm-pane">
            <!-- 各水源近 30 天真实 ROI 战报 -->
            <div class="fm-section-title">近 30 天各水源真实转化 ROI 战报</div>
            <div v-if="channelRoiRows.length" class="fm-roi-table-wrap">
              <table class="table fm-roi-table">
                <thead>
                  <tr>
                    <th>获客水源</th>
                    <th>近 30 天入库</th>
                    <th>已有效联系</th>
                    <th>转正式需求</th>
                    <th>已签约成交</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in channelRoiRows" :key="row.channel">
                    <td><b>{{ row.channel }}</b></td>
                    <td class="num">{{ row.total }}</td>
                    <td class="num">{{ row.contacted }}</td>
                    <td class="num" style="color:#0F6E51;font-weight:700">{{ row.converted }}</td>
                    <td class="num" style="color:#9A4B16;font-weight:700">{{ row.won }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 3 轮追客进度列表 -->
            <div class="fm-section-title" style="margin-top:8px">3 轮自动追客进度（第 0 天首封 → 第 3 天同线程轻追 → 第 7 天礼貌收口）</div>
            <div v-if="trackingList.length" class="fm-list">
              <div v-for="q in trackingList" :key="q.id" class="fm-track-row">
                <div style="min-width:0">
                  <div class="fm-check-title">
                    <strong>{{ q.company }}</strong>
                    <span class="small muted">{{ q.toEmail }}</span>
                    <span :class="['tag', queueStatusMeta(q.status).color]">{{ queueStatusMeta(q.status).label }}</span>
                  </div>
                  <div class="small muted">
                    已发第 {{ q.round || 0 }} 轮
                    <template v-if="q.lastSentAt"> · 上次发信 {{ formatShortTime(q.lastSentAt) }}</template>
                    <template v-if="q.nextSendAt"> · 下轮计划 {{ formatShortTime(q.nextSendAt) }}</template>
                  </div>
                </div>
                <button type="button" class="link-button small muted" @click="removeItem(q.id)">移除</button>
              </div>
            </div>
            <div v-else class="small muted">当前没有正在追客的外联记录。</div>

            <!-- 全局永久免打扰黑名单 (Opt-out) -->
            <div class="fm-section-title" style="margin-top:8px">全局永久免打扰黑名单（对方回复拒绝/退订秒入库，永不再发）</div>
            <div v-if="optOutEmails.length" class="fm-list">
              <div v-for="o in optOutEmails" :key="o.email" class="fm-track-row">
                <div>
                  <b>{{ o.email }}</b>
                  <span v-if="o.company" class="small muted" style="margin-left:6px">{{ o.company }}</span>
                  <div class="small muted">{{ o.reason }}</div>
                </div>
                <button type="button" class="btn btn-sm" @click="removeOptOut(o.email)">解除免打扰</button>
              </div>
            </div>
            <div v-else class="small muted">暂无免打扰邮箱。</div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { formatRangeLivePrice, dateToday } from '../data.js'
import { renderBuyerCompareCardCanvas } from '../store/xhs-canvas.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialTab: { type: String, default: 'approval' },
  leads: { type: Array, default: () => [] },
  resources: { type: Array, default: () => [] },
  deals: { type: Array, default: () => [] }
})

const emit = defineEmits(['close', 'notify', 'copy-text', 'updated'])

const subTab = ref('approval')
const queue = ref([])
const replies = ref([])
const optOutEmails = ref([])
const mailStats = ref({})
const selectedIds = ref([])
const selectedReply = ref(null)
const replyDraftText = ref('')
const compareCanvasRef = ref(null)

const generating = ref(false)
const sending = ref(false)
const polling = ref(false)
const sendingReply = ref(false)

const pendingList = computed(() =>
  queue.value.filter((q) => q.status === 'pending_approval' || q.status === 'failed')
)
const trackingList = computed(() =>
  queue.value.filter((q) => q.status !== 'pending_approval' && q.status !== 'failed')
)
const canSendNow = computed(() =>
  queue.value.some((q) => q.status === 'approved' || q.status === 'sent_1' || q.status === 'sent_2')
)
const eligibleEmailLeads = computed(() => {
  const existingSet = new Set(queue.value.map((q) => String(q.toEmail || '').toLowerCase()))
  const optSet = new Set(optOutEmails.value.map((o) => String(o.email || '').toLowerCase()))
  return (props.leads || []).filter((l) => {
    if (!l || l.isDemo || l.status === 'archived' || l.status === 'converted') return false
    const em = String(l.email || l.contactEmail || '').trim().toLowerCase()
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) && !existingSet.has(em) && !optSet.has(em)
  })
})

const channelRoiRows = computed(() => {
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  const wonDemandIds = new Set(
    (props.deals || []).filter((d) => d && !d.isDemo && d.stage === '已签约/成交').map((d) => d.demandId)
  )
  const map = new Map()
  for (const l of (props.leads || [])) {
    if (!l || l.isDemo) continue;
    const cap = String(l.capturedDate || l.createdAt || '').slice(0, 10)
    if (cap && cap < cutoff) continue;
    const ch = String(l.platform || '其他来源').trim()
    if (!map.has(ch)) map.set(ch, { channel: ch, total: 0, contacted: 0, converted: 0, won: 0 })
    const row = map.get(ch)
    row.total += 1
    if (l.status === 'contacted' || l.status === 'converted') row.contacted += 1
    if (l.status === 'converted') {
      row.converted += 1
      if (l.convertedDemandId && wonDemandIds.has(l.convertedDemandId)) row.won += 1
    }
  }
  return [...map.values()].sort((a, b) => b.converted - a.converted || b.total - a.total)
})

function formatShortTime(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    const pad = (n) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return String(iso).slice(5, 16)
  }
}

function replyCatColor(cat) {
  if (cat === 'hot_reply') return 'red'
  if (cat === 'deferred') return 'amber'
  if (cat === 'opt_out') return 'gray'
  return 'blue'
}

function queueStatusMeta(st) {
  const map = {
    approved: { label: '已放行待发', color: 'blue' },
    sent_1: { label: '已发首封（待第3天轻追）', color: 'teal' },
    sent_2: { label: '已发二轮（待第7天收口）', color: 'teal' },
    replied_hot: { label: '高意向热复（已停追）', color: 'red' },
    replied_deferred: { label: '暂缓（已停追）', color: 'amber' },
    replied_optout: { label: '拒绝退订（已免打扰）', color: 'gray' },
    dormant: { label: '已礼貌收口休眠', color: 'gray' }
  }
  return map[st] || { label: st, color: 'gray' }
}

async function loadMailQueue() {
  try {
    const res = await fetch('/api/mail/queue')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (!data.ok) return
    queue.value = Array.isArray(data.queue) ? data.queue : []
    replies.value = Array.isArray(data.replies) ? data.replies : []
    optOutEmails.value = Array.isArray(data.optOutEmails) ? data.optOutEmails : []
    mailStats.value = data.stats || {}
    emit('updated', mailStats.value)
    if (!selectedReply.value && replies.value.length) {
      selectReply(replies.value[0])
    }
  } catch {}
}

function selectReply(rep) {
  selectedReply.value = rep
  replyDraftText.value = rep?.suggestedReply || ''
  nextTick(drawCompareCard)
}

function drawCompareCard() {
  const rep = selectedReply.value
  if (!rep || !compareCanvasRef.value) return
  const activeRes = (props.resources || [])
    .filter((r) => r && !r.isDemo && !['下架', '已下架', '已租出'].includes(r.listingStatus || '') && Number(r.rentableMachines ?? 0) > 0)
    .slice(0, 3)
  const maskRegion = (reg) => {
    const txt = typeof reg === 'string' ? reg : [reg?.province, reg?.city].filter(Boolean).join('')
    if (/新疆|宁夏|甘肃|青海/.test(txt)) return '西北一线智算节点'
    if (/内蒙|北京|河北|天津/.test(txt)) return '华北直连节点'
    if (/江苏|浙江|上海|安徽/.test(txt)) return '华东低延迟节点'
    if (/广东|深圳|广州/.test(txt)) return '华南算力节点'
    return '一线合规节点'
  }
  const options = activeRes.map((r) => {
    const q = [...(r.quotes || [])].reverse().find((x) => !x.supersededAt && Number(x.amount) > 0)
    return {
      regionNode: maskRegion(r.region),
      model: r.modelText || r.model || rep.modelText || 'GPU 整机',
      network: r.clusterNetwork && r.clusterNetwork !== '待确认' ? r.clusterNetwork.split('（')[0] : '高速多卡互联',
      invoicePower: `${r.invoiceType || '专票'} · ${r.feeInclusions?.electricityIncluded ? '包电' : '电费透明'}`,
      trialText: r.trialSupported !== false ? '支持远程实测' : '参数可验',
      rangePrice: q ? formatRangeLivePrice(q.amount, { unit: q.unit }) : '按租期一单一议'
    }
  })
  renderBuyerCompareCardCanvas(compareCanvasRef.value, {
    buyerName: rep.company || rep.fromName || '贵团队',
    modelText: rep.modelText || 'GPU 八卡整机',
    options,
    today: dateToday()
  })
}

async function copyCompareImage() {
  const canvas = compareCanvasRef.value
  if (!canvas) return
  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob || typeof navigator.clipboard?.write !== 'function' || typeof window.ClipboardItem === 'undefined') {
      downloadCompareImage()
      return
    }
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })])
    emit('notify', '已复制《买家专属脱敏机房对比图》，可直接 Ctrl+V 发给客户')
  } catch {
    downloadCompareImage()
  }
}

function downloadCompareImage() {
  const canvas = compareCanvasRef.value
  if (!canvas) return
  const a = document.createElement('a')
  a.download = `脱敏机房对比图-${dateToday()}.png`
  a.href = canvas.toDataURL('image/png')
  a.click()
  emit('notify', '已下载脱敏机房对比图 PNG')
}

async function generateBatchFromFishpond(mode = 'semi_auto') {
  const targets = eligibleEmailLeads.value.slice(0, 15)
  if (!targets.length) {
    emit('notify', '当前没有尚未入队的有邮箱新客')
    return
  }
  generating.value = true
  try {
    const res = await fetch('/api/mail/drafts/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leads: targets, mode })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) { emit('notify', data.error || '生成冷邮件失败'); return }
    await loadMailQueue()
    emit('notify', `已为 ${data.createdCount} 位买家写好真人短开发信${data.skippedOptOut ? `（自动跳过 ${data.skippedOptOut} 个免打扰邮箱）` : ''}`)
  } finally {
    generating.value = false
  }
}

async function saveDraftEdit(item) {
  const res = await fetch('/api/mail/queue/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'edit', id: item.id, subject: item.subject, text: item.text })
  })
  if (res.ok) emit('notify', `已保存「${item.company}」的邮件修改`)
}

async function approveSingle(item) {
  const res = await fetch('/api/mail/queue/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'approve', id: item.id, subject: item.subject, text: item.text })
  })
  if (res.ok) {
    selectedIds.value = selectedIds.value.filter((id) => id !== item.id)
    await loadMailQueue()
    emit('notify', `已放行给「${item.company}」的开发信，后台将按防封节奏发出`)
  }
}

async function approveSelectedOrAll() {
  const ids = selectedIds.value.length ? [...selectedIds.value] : pendingList.value.map((q) => q.id)
  if (!ids.length) return
  const res = await fetch('/api/mail/queue/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'approve', ids })
  })
  if (res.ok) {
    selectedIds.value = []
    await loadMailQueue()
    emit('notify', `已放行 ${ids.length} 封开发信，后台将在工作日白天按 3~8 分钟随机间隔发出`)
  }
}

async function removeItem(id) {
  const res = await fetch('/api/mail/queue/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'remove', id })
  })
  if (res.ok) {
    await loadMailQueue()
    emit('notify', '已从外联队列移出')
  }
}

async function sendOneDueNow() {
  sending.value = true
  try {
    const res = await fetch('/api/mail/queue/send-due', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bypassWindow: true, bypassInterval: true, maxToSend: 1 })
    })
    const data = await res.json().catch(() => ({}))
    await loadMailQueue()
    if (data.sentCount > 0) {
      emit('notify', `已成功发出 ${data.sentCount} 封开发信，并自动排好第 3 天同线程轻追计划`)
    } else if (data.skippedReason === 'no_mailbox') {
      emit('notify', '请先到「系统设置 → 拓客邮箱与口吻」配置发件箱')
    } else if (data.skippedReason === 'daily_cap_reached') {
      emit('notify', '今日已达单箱防封发信上限，明日自动继续')
    } else {
      emit('notify', '当前暂无已放行且到期的待发邮件')
    }
  } finally {
    sending.value = false
  }
}

async function pollInboxNow() {
  polling.value = true
  try {
    const res = await fetch('/api/mail/inbox/poll', { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    await loadMailQueue()
    if (data.newRepliesCount > 0) {
      subTab.value = 'replies'
      emit('notify', `发现 ${data.newRepliesCount} 封新回信${data.hotCount ? `（含 ${data.hotCount} 封高意向热复！）` : ''}`)
    } else if (data.skippedReason === 'no_imap_mailbox') {
      emit('notify', '请先在「系统设置 → 拓客邮箱与口吻」配置 IMAP 收信服务器')
    } else {
      emit('notify', '已检查全部收件箱，暂时没有新的客户回信')
    }
  } finally {
    polling.value = false
  }
}

async function markReplyRead(id) {
  const res = await fetch('/api/mail/replies/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  })
  if (res.ok) await loadMailQueue()
}

async function sendReplyBack() {
  if (!selectedReply.value || !replyDraftText.value.trim()) return
  sendingReply.value = true
  try {
    const res = await fetch('/api/mail/replies/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ replyId: selectedReply.value.id, text: replyDraftText.value.trim() })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) { emit('notify', data.error || '发送回复失败'); return }
    await loadMailQueue()
    emit('notify', `已同线程回邮给「${selectedReply.value.company}」`)
  } finally {
    sendingReply.value = false
  }
}

async function removeOptOut(email) {
  const res = await fetch(`/api/mail/optout?email=${encodeURIComponent(email)}`, { method: 'DELETE' })
  if (res.ok) {
    await loadMailQueue()
    emit('notify', `已将 ${email} 移出免打扰黑名单`)
  }
}

watch(() => props.open, (val) => {
  if (val) {
    subTab.value = props.initialTab || 'approval'
    loadMailQueue()
  }
})
watch(() => subTab.value, (t) => {
  if (t === 'replies' && selectedReply.value) nextTick(drawCompareCard)
})

defineExpose({ loadMailQueue })
</script>

<style scoped>
.fm-clean-backdrop {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.fm-modal {
  width: min(1040px, calc(100% - 32px));
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  transform: none;
}
.fm-head {
  padding: 0 0 10px;
  background: transparent;
  flex-wrap: wrap;
  gap: 8px;
}
.fm-head-ops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fm-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.fm-tab {
  border: 1px solid #D3E0E8;
  background: #F4F8FB;
  color: var(--ink-2);
  border-radius: 9px;
  padding: 6px 13px;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
.fm-tab.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
}
.fm-body {
  overflow-y: auto;
  display: grid;
  gap: 10px;
  padding-right: 2px;
}
.fm-warn-strip {
  padding: 9px 12px;
  border-radius: 9px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  color: #92400E;
}
.fm-pane {
  display: grid;
  gap: 10px;
}
.fm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fm-toolbar-ops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fm-list {
  display: grid;
  gap: 8px;
}
.fm-card {
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid #DCE5EE;
  background: #FFFFFF;
  display: grid;
  gap: 8px;
}
.fm-card.hot {
  border-color: #FCA5A5;
  background: #FFF9F9;
}
.fm-card.active {
  border-color: var(--brand);
  box-shadow: 0 2px 10px rgba(21, 64, 78, 0.10);
}
.fm-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fm-check-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.fm-card-ops {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.fm-draft-edit {
  display: grid;
  gap: 6px;
}
.fm-subj-input {
  font-weight: 600;
}
.fm-text-input {
  line-height: 1.5;
}
.fm-replies-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.fm-reply-action-col {
  display: grid;
  gap: 10px;
}
.fm-reply-body {
  margin: 0;
  font-size: 0.86rem;
  color: var(--ink-2);
  line-height: 1.5;
  white-space: pre-wrap;
}
.fm-compare-canvas {
  width: 100%;
  height: auto;
  border-radius: 10px;
  border: 1px solid #DCE5EE;
  background: #F4F7FA;
}
.fm-section-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink);
}
.fm-roi-table-wrap {
  overflow-x: auto;
}
.fm-roi-table {
  width: 100%;
  font-size: 0.84rem;
}
.fm-track-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F8FAFC;
  border: 1px solid #E2E8F0;
}
.fm-empty {
  padding: 26px 12px;
  text-align: center;
  border-radius: 10px;
  border: 1px dashed #CBD5E1;
  background: #F8FAFC;
}
@media (max-width: 860px) {
  .fm-replies-grid {
    grid-template-columns: 1fr;
  }
}
</style>
