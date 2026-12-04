<template>
  <section class="page">
    <PageHeader title="工作台">
      <template #subtitle>{{ greetingSummary }}</template>
      <template #actions>
        <button class="btn ai-jump-btn" type="button" @click="jumpToAiCopilot">AI 微信回话</button>
        <button class="btn" type="button" @click="copyDailyBrief">复制今日战报</button>
        <button v-if="canSeeNetIncome" class="btn" type="button" @click="exportCsv">导出对账单 (.csv)</button>
      </template>
    </PageHeader>

    <!-- 1. 4 张等宽 KPI 数据卡 -->
    <div class="dash-kpi-grid">
      <button class="card dash-kpi-card" type="button" @click="$emit('navigate', 'deals')">
        <div class="dash-kpi-top">
          <span>在谈商机</span>
          <span class="tag" :class="lateDealCount ? 'red' : 'blue'">{{ lateDealCount ? `${lateDealCount} 笔超期` : '推进中' }}</span>
        </div>
        <div class="dash-kpi-val num"><RollingNumber :value="activeDeals.length" /> <small>单</small></div>
        <div class="dash-kpi-sub">点击进入商机看板与 4 页签详情</div>
      </button>

      <button class="card dash-kpi-card" type="button" @click="$emit('navigate', 'match')">
        <div class="dash-kpi-top">
          <span>待配需求</span>
          <span class="tag amber">待撮合</span>
        </div>
        <div class="dash-kpi-val num"><RollingNumber :value="pendingDemandCount" /> <small>条</small></div>
        <div class="dash-kpi-sub">待核验与需求确认中客户线索</div>
      </button>

      <button class="card dash-kpi-card" type="button" @click="$emit('navigate', 'resources')">
        <div class="dash-kpi-top">
          <span>上架货源</span>
          <span class="tag" :class="pendingVerifyCount ? 'amber' : 'teal'">{{ pendingVerifyCount ? `${pendingVerifyCount} 批待核验` : '全部已核验' }}</span>
        </div>
        <div class="dash-kpi-val num"><RollingNumber :value="listedResourcesCount" /> <small>批</small></div>
        <div class="dash-kpi-sub">当前上架可用的机房算力货盘</div>
      </button>

      <div class="card dash-kpi-card profit-card">
        <div class="dash-kpi-top">
          <span>预计税后净利</span>
          <span class="tag teal">{{ canSeeNetIncome ? '实时测算' : '隐私隐藏' }}</span>
        </div>
        <div class="dash-kpi-val num text-teal">
          <RollingNumber v-if="canSeeNetIncome" :value="netIncome" format="money2" />
          <template v-else>已隐藏</template>
        </div>
        <div class="dash-kpi-sub">{{ canSeeNetIncome ? `共 ${activeDeals.length} 笔在谈商机（按单笔 25% 所得税预估，以季度汇算为准）` : '仅老板视角可见' }}</div>
      </div>
    </div>

    <!-- 3. 双栏工作台：左侧主行动区 + 右侧盘面与高频话术 -->
    <div class="dash-two-col">
      <div class="dash-col-main">
        <!-- 三个大白话主入口 -->
        <div class="today-cta-grid">
          <button class="card today-cta-btn" type="button" @click="$emit('record', { mode: 'manual', manualTab: 'demand' })">
            <span class="cta-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/></svg>
            </span>
            <div class="cta-copy">
              <strong>来了新客户</strong>
              <small>手工录需求配货</small>
            </div>
            <span class="cta-arrow">→</span>
          </button>

          <button class="card today-cta-btn" type="button" @click="$emit('record', { mode: 'manual', manualTab: 'resource' })">
            <span class="cta-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="1.5"/><rect x="2" y="14" width="20" height="7" rx="1.5"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>
            </span>
            <div class="cta-copy">
              <strong>来了新机房</strong>
              <small>手工录底价找客</small>
            </div>
            <span class="cta-arrow">→</span>
          </button>

          <button class="card today-cta-btn primary" type="button" @click="$emit('record', { mode: 'paste' })">
            <span class="cta-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>
            </span>
            <div class="cta-copy">
              <strong>微信粘贴录单</strong>
              <small>粘贴聊天秒拆单</small>
            </div>
            <span class="cta-arrow">→</span>
          </button>
        </div>

        <!-- 唯一行动清单：「今天要干的事」 -->
        <section class="card">
          <div class="card-h">
            <div style="display:flex;align-items:center;gap:8px">
              <b>今天要干的事</b>
              <span class="tag" :class="urgentCount ? 'amber' : 'teal'">{{ actionList.length }} 项</span>
            </div>
            <div class="actions">
              <button class="link-button" type="button" @click="$emit('navigate', 'match')">去快速配货 →</button>
              <button class="link-button" type="button" @click="$emit('navigate', 'deals')">看全部商机 →</button>
            </div>
          </div>

          <div class="card-body" style="padding:6px 18px 14px">
            <div v-if="!actionList.length" class="empty">
              <strong>今天暂无待办事项</strong>
              点击上方「来了新客户」或「微信粘贴录单」即可开始跑单。
            </div>

            <div
              v-for="item in actionList"
              :key="item.key"
              class="action-row"
              @click="$emit('navigate', item.route, item.id)"
            >
              <i class="led-dot" :class="item.dot"></i>
              <div class="action-main">
                <div class="action-title-line">
                  <span class="tag" :class="item.tagTone">{{ item.kindLabel }}</span>
                  <strong>{{ item.title }}</strong>
                </div>
                <small>{{ item.sub }}</small>
              </div>
              <div class="actions" @click.stop>
                <template v-if="item.quickType === 'fee-collect'">
                  <button class="btn btn-sm" type="button" @click="copyFeeChaseText(item)">复制催款话术</button>
                  <button class="btn btn-sm btn-pri" type="button" @click="markDashboardFeeNodePaid(item)">标记到账</button>
                </template>
                <template v-else-if="item.quickType === 'lease-renew'">
                  <button class="btn btn-sm" type="button" @click="copyLeaseRenewText(item)">复制续租话术</button>
                  <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', 'leases', item.id)">在租台账 →</button>
                </template>
                <template v-else-if="item.quickType === 'renew'">
                  <button class="btn btn-sm" type="button" @click="copyResourceCheckText(item)">复制问价话术</button>
                  <button class="btn btn-sm" type="button" @click="renew7Days(item.id)">有效 +7天</button>
                </template>
                <template v-else-if="item.quickType === 'record'">
                  <button v-if="item.canChase" class="btn btn-sm" type="button" @click="copyDealFollowUpText(item)">复制催复话术</button>
                  <button class="btn btn-sm" type="button" @click="openQuickFollowup(item)">记跟进</button>
                </template>
                <button v-else-if="item.quickType === 'match'" class="btn btn-sm" type="button" @click="$emit('navigate', 'match', item.id)">去配货</button>
                <template v-else-if="item.quickType === 'fishpond-follow'">
                  <button class="btn btn-sm" type="button" @click="snoozeFishpondFollow(item.id)">延后 2 天</button>
                  <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', 'fishpond', item.id)">去联系 →</button>
                </template>
              </div>
            </div>

            <button v-if="onlineQueueCount" class="online-hint link-button" type="button" @click="$emit('navigate', 'demands')">
              <span class="small muted">另有 {{ onlineQueueCount }} 条低预算（&lt; {{ money(lowBudgetThreshold) }}）线索建议线上触达 · 点击查看 →</span>
            </button>
          </div>
        </section>
      </div>

      <!-- 右栏：阶段分布 + 微信快捷话术 -->
      <aside class="dash-col-side">
        <section class="card">
          <div class="card-h">
            <b>在谈商机阶段分布</b>
            <button class="link-button" type="button" @click="$emit('navigate', 'deals')">看板 →</button>
          </div>
          <div class="card-body" style="display:grid;gap:12px">
            <div v-for="bucket in stageBuckets" :key="bucket.label" class="stage-bucket-row" @click="$emit('navigate', 'deals')">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem">
                <span style="color:var(--ink-2);font-weight:500">{{ bucket.label }}</span>
                <b class="num" style="color:var(--ink)">{{ bucket.count }} 单</b>
              </div>
              <div class="progress"><span :style="{ width: bucket.percent + '%', background: bucket.color }"></span></div>
            </div>
          </div>
        </section>

        <section ref="aiCopilotRef" class="card">
          <div class="card-h">
            <b>AI 副驾驶</b>
            <button class="link-button" type="button" @click="$emit('open-settings', 'ai')">API 设置</button>
          </div>
          <div class="card-body" style="display:grid;gap:12px">
            <div class="ai-seg" role="tablist" aria-label="AI 副驾驶模式">
              <button
                type="button"
                role="tab"
                :aria-selected="aiTab === 'reply'"
                class="ai-seg-btn"
                :class="{ active: aiTab === 'reply' }"
                @click="switchAiTab('reply')"
              >微信回话</button>
              <button
                type="button"
                role="tab"
                :aria-selected="aiTab === 'brief'"
                class="ai-seg-btn"
                :class="{ active: aiTab === 'brief' }"
                @click="switchAiTab('brief')"
              >今日策略</button>
            </div>

            <template v-if="aiTab === 'reply'">
              <select v-model="replyDealId" class="select reply-deal-select" aria-label="关联商机">
                <option value="">不关联商机（通用回复）</option>
                <option v-for="d in replyDealOptions" :key="d.id" :value="d.id">{{ d.label }}</option>
              </select>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button
                  v-for="preset in aiReplyPresets"
                  :key="preset.label"
                  type="button"
                  class="qv-pill"
                  style="padding:3px 10px;font-size:12px"
                  @click="aiPrompt = preset.prompt"
                >{{ preset.label }}</button>
              </div>
              <textarea
                v-model="counterpartMessage"
                class="textarea reply-counterpart"
                rows="2"
                placeholder="粘贴对方原话（可选），如：友商报 13.8 万，你们能不能再降点？"
              ></textarea>
              <div style="display:flex;gap:6px">
                <input
                  ref="aiInputRef"
                  v-model="aiPrompt"
                  class="input"
                  style="flex:1;min-height:34px"
                  placeholder="我想怎么回（可选），回车生成"
                  @keydown.enter.prevent="runAiReply"
                />
                <button class="btn btn-sm btn-pri" type="button" :disabled="aiReplyLoading" @click="runAiReply">{{ aiReplyLoading ? '生成中…' : '生成' }}</button>
              </div>
              <div v-if="replyDealId" class="small muted" style="margin-top:-4px">已带入这单的报价与配置，回复不会透露底价和机房名称</div>
              <div v-if="aiReplies.length" style="display:grid;gap:8px">
                <button
                  v-for="(rep, idx) in aiReplies"
                  :key="idx"
                  type="button"
                  class="phrase-quick-item"
                  @click="copyAiReply(rep)"
                >
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <strong>{{ rep.style || `建议 ${idx + 1}` }}</strong>
                    <span class="small text-brand">点击复制</span>
                  </div>
                  <small style="-webkit-line-clamp:4">{{ rep.text }}</small>
                </button>
              </div>
            </template>

            <template v-else>
              <div v-if="aiBriefLoading" class="small muted" style="padding:14px 4px">正在从盘面里挑今天最值钱的 3 件事…</div>
              <div v-else-if="briefCards.length" class="brief-card-list">
                <article v-for="card in briefCards" :key="card.ref" class="brief-card">
                  <div class="brief-card-top">
                    <span class="tag" :class="card.tone">{{ card.tag }}</span>
                  </div>
                  <strong class="brief-card-title" :title="card.title">{{ card.title }}</strong>
                  <p class="brief-card-reason">{{ card.reason }}</p>
                  <div class="brief-card-actions">
                    <button class="btn btn-sm" type="button" @click="copyBriefWechat(card)">复制开场微信</button>
                    <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', card.route, card.id)">直达 →</button>
                  </div>
                </article>
                <div v-if="briefNotice" class="small text-amber">{{ briefNotice }}</div>
                <div class="brief-foot">
                  <span class="small muted">{{ briefSourceLabel }}</span>
                  <button class="link-button" style="font-size:12px" type="button" @click="runAiBrief">重新分析</button>
                </div>
              </div>
              <div v-else-if="briefEmpty" class="empty" style="padding:14px 6px">
                <strong>今天盘面很干净</strong>
                没有超期、沉睡、待收款或可抢的配对，去录几条新线索吧。
              </div>
              <div v-else style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 2px">
                <span class="small muted">从盘面挑出今天最值钱的 3 件事，附开场微信</span>
                <button class="btn btn-sm" type="button" @click="runAiBrief">开始分析</button>
              </div>
            </template>
          </div>
        </section>
      </aside>
    </div>

    <!-- 极速记跟进小窗 -->
    <div v-if="quickFollowupItem" class="modal-backdrop" @click.self="quickFollowupItem = null">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="记跟进">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px;background:transparent">
          <b>记跟进 · {{ quickFollowupItem.title }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" @click="quickFollowupItem = null">×</button>
        </div>
        <div style="display:grid;gap:10px">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="small muted" style="align-self:center">快捷：</span>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '已发报价'; qfForm.nextDate = qfPresetDate('plus3')">已发报价</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '客户比价中'; qfForm.nextDate = qfPresetDate('plus3')">客户比价中</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '已约试机'; qfForm.nextDate = qfPresetDate('tomorrow')">已约试机</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '客户暂缓'; qfForm.nextDate = qfPresetDate('nextMonday')">客户暂缓</button>
          </div>
          <label class="field">
            <span>沟通结果（回车直接保存）</span>
            <input ref="qfInputRef" v-model="qfForm.content" class="input" placeholder="如：客户已收到报价，约明早试机" @keydown.enter.prevent="submitQuickFollowup" />
          </label>
          <label class="field">
            <span>下一步做什么（可选）</span>
            <input v-model="qfForm.nextNote" class="input" placeholder="如：跟进客户确认试机时间" @keydown.enter.prevent="submitQuickFollowup" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="small muted">下次跟进：</span>
            <DatePicker v-model="qfForm.nextDate" :compact="true" preset="followup" style="width:154px" aria-label="下次跟进日期" />
            <button v-for="p in qfPresets" :key="p.key" type="button" :class="['qv-pill', { active: qfForm.nextDate === qfPresetDate(p.key) }]" style="padding:3px 10px;font-size:12px" @click="qfForm.nextDate = qfPresetDate(p.key)">{{ p.label }}</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="quickFollowupItem = null">取消</button>
          <button class="btn" type="button" @click="$emit('record', quickFollowupItem.id); quickFollowupItem = null">粘贴聊天记录录入</button>
          <button class="btn btn-pri" type="button" @click="submitQuickFollowup">保存跟进</button>
        </div>
      </section>
    </div>
    <RenewConfirmModal
      :open="Boolean(renewTarget)"
      :resource="renewTarget"
      @close="renewTarget = null"
      @confirm="confirmRenew7Days"
    />
  </section>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { formatLocalDate, STAGES, getDueFishpondFollowups, addDaysIso } from '../data.js'
import { buildCopilotCandidates, buildReplyDealContext, mergeAiBriefCards, toAiCandidatePayload } from '../copilot.js'
import DatePicker from '../components/DatePicker.vue'
import PageHeader from '../components/PageHeader.vue'
import RollingNumber from '../components/RollingNumber.vue'
import RenewConfirmModal from '../components/RenewConfirmModal.vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true } })
const emit = defineEmits(['navigate', 'record', 'notify', 'open-settings'])

const todayStr = formatLocalDate()
const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const visibleDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
const visibleResources = computed(() => props.state.resources.filter(r => !hideDemo.value || !r.isDemo))
const visibleDeals = computed(() => props.state.deals.filter(d => !hideDemo.value || !d.isDemo))
function isDealFullySettled(deal) {
  if (deal?.fee?.status !== '已结清') return false
  const settled = new Set(['已付清', '已支付', '已收付', '已收款', '已结清'])
  return (deal.intermediaryFees || []).every(e => settled.has(e.status || e.fee?.status))
}
const activeDeals = computed(() => visibleDeals.value.filter(d =>
  d.status !== '已关闭'
  && d.leaseState !== 'retired'
  && d.leaseState !== 'renewed'
  && !((d.delivery?.status === '已验收' || Number(d.stage) >= 8) && isDealFullySettled(d))
))

const pendingDemandCount = computed(() => visibleDemands.value.filter(d => ['待核验', '需求确认中'].includes(d.status)).length)
const listedResourcesCount = computed(() => visibleResources.value.filter(r => (r.listingStatus || '上架') === '上架').length)

const canSeeNetIncome = computed(() => props.state.role === 'boss')
const lateDealCount = computed(() => activeDeals.value.filter(d => d.nextStepDue && d.nextStepDue < todayStr).length)
const pendingVerifyCount = computed(() => visibleResources.value.filter(r => !['已书面核验', '书面已确认'].includes(r.verifiedStatus)).length)
const stageBuckets = computed(() => {
  const total = Math.max(1, activeDeals.value.length)
  const specs = [
    { label: '寻源配货（阶段 0-2）', min: 0, max: 2, color: '#38BDF8' },
    { label: '报价试机（阶段 3-4）', min: 3, max: 4, color: '#1B4D5C' },
    { label: '谈判签约（阶段 5-6）', min: 5, max: 6, color: '#C47F17' },
    { label: '交付结算（阶段 7-8）', min: 7, max: 8, color: '#1F7A61' }
  ]
  return specs.map(s => {
    const count = activeDeals.value.filter(d => Number(d.stage) >= s.min && Number(d.stage) <= s.max).length
    return { ...s, count, percent: activeDeals.value.length ? Math.round((count / total) * 100) : 0 }
  })
})
const aiTab = ref('reply')
const aiPrompt = ref('')
const aiCopilotRef = ref(null)
const aiInputRef = ref(null)

async function jumpToAiCopilot() {
  aiTab.value = 'reply'
  await nextTick()
  aiCopilotRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  aiInputRef.value?.focus({ preventScroll: true })
}
const aiReplyLoading = ref(false)
const aiReplies = ref([])
const aiBriefLoading = ref(false)
const counterpartMessage = ref('')
const replyDealId = ref('')
const aiReplyPresets = [
  { label: '催底价', prompt: '下游客户已经在比价了，帮我用自然口语催一下机房老板今天给带有效期的含税书面底价' },
  { label: '嫌贵引导', prompt: '客户嫌上海/北京 H200 预算太高，帮我高情商引导他考虑新疆/内蒙高性价比节点或 4090/910B 替代方案' },
  { label: '温和报备', prompt: '要给机房发一条客源报备确认，语气自然客气但把 90 天保护期和客户特征立住' }
]
const todayDateLabel = computed(() => {
  const now = new Date()
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`
})
const greetingSummary = computed(() => {
  const hr = new Date().getHours()
  const greet = hr < 12 ? '早上好' : hr < 18 ? '下午好' : '晚上好'
  return `${greet}，当前 ${activeDeals.value.length} 笔在谈商机 · ${actionList.value.length} 项今日待办`
})

// ===== 今日策略：盘面作战卡（当天结果保存在本机，切页刷新不丢） =====
const BRIEF_CACHE_KEY = 'suanli-copilot-brief-v2'
const briefCards = ref([])
const briefSource = ref('')
const briefAt = ref('')
const briefNotice = ref('')
const briefEmpty = ref(false)
function loadBriefCache() {
  try {
    const raw = localStorage.getItem(BRIEF_CACHE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw)
    if (saved?.date !== todayStr || saved?.role !== props.state.role || !Array.isArray(saved.cards)) return
    briefCards.value = saved.cards
    briefSource.value = saved.source || 'local'
    briefAt.value = saved.at || ''
    briefNotice.value = saved.notice || ''
  } catch { /* 缓存损坏直接忽略 */ }
}
function saveBriefCache() {
  try {
    localStorage.setItem(BRIEF_CACHE_KEY, JSON.stringify({
      date: todayStr, role: props.state.role, cards: briefCards.value,
      source: briefSource.value, at: briefAt.value, notice: briefNotice.value
    }))
  } catch { /* 存储满或无权限时忽略 */ }
}
loadBriefCache()
const briefSourceLabel = computed(() => {
  const at = briefAt.value ? ` · ${briefAt.value}` : ''
  return briefSource.value === 'ai' ? `AI 分析${at}` : `本地规则排序${at}`
})
function nowHm() {
  const t = new Date()
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
}

function switchAiTab(tab) {
  aiTab.value = tab
}
function buildAiContext() {
  return {
    activeDeals: activeDeals.value.slice(0, 6).map(d => ({ title: d.title, stage: STAGES[d.stage] || '推进中', nextStep: d.nextStep || '', nextStepDue: d.nextStepDue || '' })),
    pendingDemands: pendingDemandCount.value,
    listedResources: listedResourcesCount.value,
    urgentCount: urgentCount.value
  }
}
const replyDealOptions = computed(() => {
  const rank = (d) => {
    if (d.nextStepDue && d.nextStepDue < todayStr) return 0
    if (d.nextStepDue === todayStr) return 1
    return 2
  }
  return activeDeals.value
    .slice()
    .sort((a, b) => rank(a) - rank(b) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map(d => ({ id: d.id, label: String(d.title || '未命名商机').slice(0, 26) }))
})
async function runAiReply() {
  const scene = aiPrompt.value.trim()
  const said = counterpartMessage.value.trim()
  if (!scene && !said) return emit('notify', '请粘贴对方原话，或输入 / 点选一个沟通场景')
  aiReplyLoading.value = true
  try {
    const context = buildAiContext()
    if (replyDealId.value) {
      const dealCtx = buildReplyDealContext(props.state, replyDealId.value, { role: props.state.role })
      if (dealCtx) context.deal = dealCtx
    }
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'reply', input: scene, counterpartMessage: said, context })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      emit('notify', data.error || 'AI 生成失败')
      if (res.status === 400 && String(data.error || '').includes('API Key')) emit('open-settings', 'ai')
      return
    }
    aiReplies.value = Array.isArray(data.replies) ? data.replies : []
    if (!aiReplies.value.length) emit('notify', 'AI 未返回可用回复，请重试')
  } catch {
    emit('notify', '网络错误，无法调用 AI 服务')
  } finally {
    aiReplyLoading.value = false
  }
}
async function runAiBrief() {
  if (aiBriefLoading.value) return
  const candidates = buildCopilotCandidates(props.state, { role: props.state.role, today: todayStr, hideDemo: hideDemo.value })
  briefNotice.value = ''
  briefEmpty.value = false
  if (!candidates.length) {
    briefCards.value = []
    briefEmpty.value = true
    return
  }
  aiBriefLoading.value = true
  let aiCards = []
  let aiOk = false
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'brief', context: { today: todayStr, candidates: toAiCandidatePayload(candidates) } })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && Array.isArray(data.cards)) {
      aiCards = data.cards
      aiOk = aiCards.length > 0
      if (!aiOk) briefNotice.value = 'AI 没给出有效结果，已按本地规则排序'
    } else {
      const err = String(data.error || '')
      briefNotice.value = err.includes('API Key')
        ? '还没配置 AI 密钥，已按本地规则排序（可在「API 设置」里填写）'
        : res.status === 401
          ? '登录已过期，已按本地规则排序'
          : `AI 暂不可用（${err || '服务异常'}），已按本地规则排序`
    }
  } catch {
    briefNotice.value = 'AI 连不上，已按本地规则排序'
  } finally {
    const cards = mergeAiBriefCards(aiCards, candidates, 3)
    briefCards.value = cards
    briefSource.value = aiOk && cards.some(c => c.source === 'ai') ? 'ai' : 'local'
    briefAt.value = nowHm()
    saveBriefCache()
    aiBriefLoading.value = false
  }
}
function copyBriefWechat(card) {
  copyTextHelper(card.wechat, '已复制开场微信，去微信粘贴发送即可')
}
async function copyAiReply(rep) {
  try {
    await navigator.clipboard?.writeText(rep.text)
    emit('notify', `已复制「${rep.style || 'AI 回复'}」到剪贴板`)
  } catch {
    emit('notify', '复制失败，请手动复制')
  }
}
function dealNetProfit(deal) {
  try {
    return Number(props.api.calculateProfit({ fee: deal.fee, intermediaryFees: deal.intermediaryFees, taxConfig: deal.taxConfigSnapshot || props.state.taxConfig, role: props.state.role }).netIncome || 0)
  } catch {
    return Number(deal.profit?.netIncome || 0)
  }
}
const netIncome = computed(() => canSeeNetIncome.value ? activeDeals.value.reduce((sum, deal) => sum + dealNetProfit(deal), 0) : 0)

const lowBudgetThreshold = computed(() => Number(props.state.settings?.lowBudgetThreshold ?? 100000))
const lowBudgetBasis = computed(() => props.state.settings?.lowBudgetBasis || 'monthly')

function normalizedMonthlyBudget(demand) {
  const b = Number(demand?.budget)
  if (!Number.isFinite(b) || b <= 0) return null
  if (lowBudgetBasis.value === 'total') {
    const m = Math.max(1, Number(demand?.rentMonths) || 1)
    return demand?.budgetPeriod === '月' ? b * m : demand?.budgetPeriod === '年' ? b * Math.max(1, m / 12) : b
  }
  if (demand?.budgetPeriod === '总额' && demand?.rentMonths > 0) return b / demand.rentMonths
  if (demand?.budgetPeriod === '年') return b / 12
  return b
}
function isLowBudgetDemand(demand) {
  const thr = lowBudgetThreshold.value
  if (!(thr > 0)) return false
  const nb = normalizedMonthlyBudget(demand)
  return nb !== null && nb < thr
}

function latestQuoteOf(resource) {
  return [...(resource?.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代') || resource?.quotes?.[resource.quotes.length - 1]
}
function stageName(stage) { return STAGES?.[stage] || '阶段 ' + (Number(stage) + 1) }

const onlineQueueCount = computed(() => {
  let count = 0
  visibleDemands.value.forEach(d => {
    if (['无效·暂停', '已转撮合单'].includes(d.status)) return
    const hasOpen = visibleDeals.value.some(dl => dl.demandId === d.id && dl.status !== '已关闭')
    if (!hasOpen && isLowBudgetDemand(d)) count++
  })
  return count
})

const actionList = computed(() => {
  const items = []
  const todayMs = new Date(todayStr).getTime()
  const staleMap = new Map()
  if (props.api.getStaleDeals) {
    props.api.getStaleDeals(props.state.deals, { days: 3, hideDemo: hideDemo.value, followups: props.state.followups })
      .forEach(s => staleMap.set(s.deal.id, s.staleDays))
  }

  // 1a. 服务费收款节点临期/逾期催收（扫描所有未关闭且未退租/转二期的单子）
  const openLeaseOrNegotiatingDeals = visibleDeals.value.filter(d => d.status !== '已关闭' && d.leaseState !== 'retired' && d.leaseState !== 'renewed')
  openLeaseOrNegotiatingDeals.forEach(deal => {
    ;(deal.fee?.nodes || []).forEach(node => {
      if (node.status === '已收付' || !node.plannedAt) return
      const diffDays = Math.floor((new Date(node.plannedAt).getTime() - todayMs) / 86_400_000)
      if (diffDays > 7) return
      const isLate = diffDays < 0
      const demand = props.state.demands.find(x => x.id === deal.demandId)
      items.push({
        key: `fee-${deal.id}-${node.id || node.name}`,
        priority: isLate ? 11 : 19,
        route: 'deal-detail',
        id: deal.id,
        nodeId: node.id || '',
        nodeName: node.name || '服务费节点',
        nodeAmount: node.amount || 0,
        customerName: deal.contract?.customerEntity || demand?.customerName || deal.title,
        kindLabel: isLate ? '服务费逾期' : diffDays === 0 ? '今日应收款' : `${diffDays}天后收款`,
        tagTone: isLate ? 'red' : 'amber',
        dot: isLate ? 'red' : 'amber',
        title: `${deal.title} · ${node.name || '服务费节点'}`,
        sub: `${props.state.role === 'boss' && node.amount ? money(node.amount) + ' · ' : ''}${node.invoiceStatus || '未开票'} · 计划 ${node.plannedAt}`,
        quickType: 'fee-collect'
      })
    })

    // 1b. 合同到期前 30 天内或已超期未退续租提醒（即使服务费已结清也照常提醒！）
    const leaseEnd = deal.contract?.leaseEndAt
    if (leaseEnd) {
      const leaseDiff = Math.floor((new Date(leaseEnd).getTime() - todayMs) / 86_400_000)
      if (leaseDiff <= 30) {
        const demand = props.state.demands.find(x => x.id === deal.demandId)
        const urgent = leaseDiff <= 7
        const mid = leaseDiff <= 15
        items.push({
          key: `lease-${deal.id}`,
          priority: leaseDiff < 0 ? 13 : urgent ? 16 : mid ? 26 : 36,
          route: 'leases',
          id: deal.id,
          leaseEnd,
          customerName: deal.contract?.customerEntity || demand?.customerName || deal.title,
          specText: demand?.modelText || demand?.model || deal.scale || '在租算力',
          kindLabel: leaseDiff < 0 ? `已到期${Math.abs(leaseDiff)}天` : leaseDiff === 0 ? '今日到期续租' : `${leaseDiff}天后到期`,
          tagTone: urgent ? 'red' : mid ? 'amber' : 'blue',
          dot: urgent ? 'red' : mid ? 'amber' : 'blue',
          title: `续租跟进：${deal.title}`,
          sub: `合同预计 ${leaseEnd} 到期 · 提前联系客户与机房沟通二期续租`,
          quickType: 'lease-renew'
        })
      }
    }
  })

  // 1c. 进行中在谈商机（超期 / 今日 / 沉睡 / 试机催结论）
  activeDeals.value.forEach(deal => {
    if (Number(deal.stage) >= 8 && deal.fee?.status === '已结清') return
    const due = deal.nextStepDue || ''
    const staleDays = staleMap.get(deal.id) || 0
    const pocDue = deal.poc && ['预约中', '试机中'].includes(deal.poc.status) && deal.poc.endAt
      ? Math.floor((new Date(deal.poc.endAt).getTime() - todayMs) / 86_400_000)
      : null

    let priority = 50
    let kindLabel = '商机推进'
    let tagTone = 'blue'
    let dot = 'blue'
    if (due && due < todayStr) {
      priority = 10; kindLabel = '已超期'; tagTone = 'red'; dot = 'red'
    } else if (pocDue !== null && pocDue <= 2) {
      priority = 15; kindLabel = pocDue <= 0 ? '试机到期' : `试机${pocDue}天`; tagTone = 'amber'; dot = 'amber'
    } else if (due === todayStr) {
      priority = 20; kindLabel = '今日跟进'; tagTone = 'amber'; dot = 'amber'
    } else if (staleDays >= 3) {
      priority = 25; kindLabel = `沉睡${staleDays}天`; tagTone = 'amber'; dot = 'amber'
    }
    items.push({
      key: 'deal-' + deal.id,
      priority,
      route: 'deal-detail',
      id: deal.id,
      kindLabel,
      tagTone,
      dot,
      title: deal.title,
      sub: `${stageName(deal.stage)} · ${deal.nextStep || '建议联系推进下一步'}${due ? ' · 截止 ' + due : ''}`,
      quickType: 'record',
      staleDays,
      canChase: priority <= 25
    })
  })

  // 2. 未转商机的常规需求
  visibleDemands.value.forEach(demand => {
    if (['无效·暂停', '已转撮合单'].includes(demand.status) || isLowBudgetDemand(demand)) return
    const hasOpen = visibleDeals.value.some(d => d.demandId === demand.id && d.status !== '已关闭')
    if (hasOpen) return
    const due = demand.bidDeadline || ''
    const isOverdue = Boolean(due && due < todayStr)
    const isToday = due === todayStr
    items.push({
      key: 'dem-' + demand.id,
      priority: isOverdue ? 12 : isToday ? 22 : 40,
      route: 'demand-detail',
      id: demand.id,
      kindLabel: isOverdue ? '需求超期' : isToday ? '今日截止' : '待配货',
      tagTone: isOverdue ? 'red' : isToday ? 'amber' : 'blue',
      dot: isOverdue ? 'red' : isToday ? 'amber' : 'blue',
      title: `${demand.customerName} · ${demand.modelText || demand.model || demand.serviceType}`,
      sub: `${demand.budget ? '预算 ' + money(demand.budget) + ' · ' : ''}${demand.status === '待核验' ? '待补齐需求并匹配' : '可直接配货出方案'}${due ? ' · 截止 ' + due : ''}`,
      quickType: 'match'
    })
  })

  // 3. 过期或临期报价的货源
  visibleResources.value.forEach(r => {
    if (r.listingStatus === '下架') return
    const q = latestQuoteOf(r)
    const expired = q?.status === '已过期'
    const validUntil = q?.validUntil || r.stock?.validUntil || ''
    const diff = validUntil ? Math.floor((new Date(validUntil).getTime() - todayMs) / 86_400_000) : null
    if (!expired && (diff === null || diff > 7)) return
    items.push({
      key: 'res-' + r.id,
      priority: expired || (diff !== null && diff < 0) ? 18 : 35,
      route: 'resources',
      id: r.id,
      kindLabel: expired || (diff !== null && diff < 0) ? '报价已过期' : `${diff}天后到期`,
      tagTone: expired || (diff !== null && diff < 0) ? 'red' : 'amber',
      dot: expired || (diff !== null && diff < 0) ? 'red' : 'amber',
      title: `核价：${r.supplierName || '未命名机房'} · ${r.modelText || r.model || '算力机器'}`,
      sub: `${props.state.role === 'boss' ? (q?.amount ? money(q.amount) + ' ' + q.unit : '待报价') : '底价已隐藏'} · 联系上游确认最新底价与可租台数`,
      quickType: 'renew'
    })
  })

  // 4. 鱼塘买家到期/超期回访提醒
  getDueFishpondFollowups(props.state.fishpondLeads, { today: todayStr, hideDemo: hideDemo.value }).forEach(({ lead, overdueDays }) => {
    const isOverdue = overdueDays > 0
    const summaryText = lead.note
      ? `上次备注：${lead.note}`
      : String(lead.summary || lead.rawText || '待继续跟进租卡意向').slice(0, 44)
    items.push({
      key: 'fp-' + lead.id,
      priority: isOverdue ? 14 : 24,
      route: 'fishpond',
      id: lead.id,
      kindLabel: isOverdue ? `鱼塘超期${overdueDays}天` : '今日回访鱼塘',
      tagTone: isOverdue ? 'red' : 'amber',
      dot: isOverdue ? 'red' : 'amber',
      title: `${lead.nickname} · ${lead.modelText || '找卡买家'}`,
      sub: `${summaryText} · 约定回访 ${lead.nextFollowAt}`,
      quickType: 'fishpond-follow'
    })
  })

  return items.sort((a, b) => a.priority - b.priority)
})

const urgentCount = computed(() => actionList.value.filter(i => i.priority <= 25).length)

function snoozeFishpondFollow(leadId) {
  try {
    props.api.addFishpondLeadNote(leadId, { nextFollowAt: addDaysIso(todayStr, 2) })
    emit('notify', '已将该鱼塘买家的回访提醒顺延 2 天')
  } catch (e) {
    emit('notify', e.message || '顺延回访失败')
  }
}

const renewTarget = ref(null)
function renew7Days(resourceId) {
  const found = props.state.resources.find(r => r.id === resourceId)
  if (!found) return
  renewTarget.value = found
}
function confirmRenew7Days(basis) {
  if (!renewTarget.value) return
  const r = renewTarget.value
  try {
    props.api.renewResourceValidity(r.id, 7, { basis })
    renewTarget.value = null
    emit('notify', `已按「${basis}」将该货源报价与库存有效期顺延 7 天`)
  } catch (e) { emit('notify', e.message) }
}
function markDashboardFeeNodePaid(item) {
  const deal = props.state.deals.find(d => d.id === item.id)
  if (!deal) return
  try {
    const fee = JSON.parse(JSON.stringify(deal.fee || {}))
    const target = (fee.nodes || []).find(n => (item.nodeId && n.id === item.nodeId) || n.name === item.nodeName)
    if (!target) return
    target.status = '已收付'
    target.paidAt = todayStr
    fee.status = (fee.nodes || []).every(n => n.status === '已收付') ? '已结清' : '部分结算'
    props.api.saveFee(deal.id, fee)
    emit('notify', `已标记「${target.name || '该笔服务费'}」到账`)
  } catch (e) { emit('notify', e.message || '操作失败') }
}
async function copyTextHelper(text, okMsg) {
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', okMsg)
  } catch {
    emit('notify', text)
  }
}
function copyFeeChaseText(item) {
  const amtText = item.nodeAmount ? `（金额 ¥${Number(item.nodeAmount).toLocaleString('zh-CN')}）` : ''
  copyTextHelper(`您好，${item.customerName} 这边的居间服务费「${item.nodeName}」${amtText}已到计划结算节点，麻烦财务这边协助安排对公打款，如果需要先开票请随时告知开票信息。`, '已复制催款提醒话术')
}
function copyLeaseRenewText(item) {
  copyTextHelper(`【续租排期沟通】${item.customerName} 您好，贵司当前在租的 ${item.specText} 预计 ${item.leaseEnd} 到期。麻烦这两天确认一下是否需要续租，我这边提前帮您和机房沟通下一期最优惠的续签价格和排期。`, '已复制微信续租询问话术')
}
function copyResourceCheckText(item) {
  copyTextHelper(`老板好，确认一下 ${item.title.replace(/^核价：/, '')} 这批机器目前最新可租台数和含税底价有没有变动？有的话麻烦同步我一下，我这边正往外推单。`, '已复制问机房最新价话术')
}
function copyDealFollowUpText(item) {
  const deal = props.state.deals.find(d => d.id === item.id)
  if (!deal) return
  const demand = props.state.demands.find(d => d.id === deal.demandId) || {}
  const resId = deal.primaryResourceId || deal.candidateResourceIds?.[0] || ''
  const resource = props.state.resources.find(r => r.id === resId) || {}
  const text = props.api.buildDealFollowUpText
    ? props.api.buildDealFollowUpText({ deal, demand, resource, staleDays: item.staleDays || 0 })
    : `您好，跟进一下「${deal.title}」这边最新进展，方便的话咱们这两天同步一下下一步安排。`
  copyTextHelper(text, '已复制微信催复话术')
}

// 极速记跟进：针对当前待办商机，不打开整页粘贴录单
const quickFollowupItem = ref(null)
const qfInputRef = ref(null)
const qfForm = ref({ content: '', nextNote: '', nextDate: '' })
const qfPresets = [
  { key: 'tomorrow', label: '明天' },
  { key: 'plus3', label: '3天后' },
  { key: 'nextMonday', label: '下周一' }
]
function qfPresetDate(key) { return props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate(key) : '' }
async function openQuickFollowup(item) {
  const deal = props.state.deals.find(d => d.id === item.id)
  quickFollowupItem.value = item
  qfForm.value = { content: '', nextNote: deal?.nextStep || '', nextDate: qfPresetDate('tomorrow') }
  await nextTick()
  qfInputRef.value?.focus()
}
function submitQuickFollowup() {
  const item = quickFollowupItem.value
  if (!item) return
  if (!qfForm.value.content.trim()) return emit('notify', '请先写一句沟通结果')
  try {
    props.api.addFollowUp('deal', item.id, {
      content: qfForm.value.content.trim(),
      channel: '微信',
      nextFollowUpAt: qfForm.value.nextDate,
      nextFollowUpNote: qfForm.value.nextNote
    })
    emit('notify', '跟进已记下，下次提醒已更新')
    quickFollowupItem.value = null
  } catch (e) { emit('notify', e.message || '保存失败') }
}

async function copyDailyBrief() {
  const text = props.api.buildDailyBriefText({
    hideDemo: props.state.settings?.hideDemo,
    includeMoney: canSeeNetIncome.value
  })
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制「今日算力撮合战报」到剪贴板')
  } catch {
    emit('notify', '复制失败，请检查浏览器剪贴板权限')
  }
}

function exportCsv() {
  const csv = props.api.buildFinancialCsv({ includeDemo: !hideDemo.value })
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `算力经纪财务对账单-${todayStr}.csv`
  a.click()
  URL.revokeObjectURL(url)
  emit('notify', '财务对账单 (.csv) 已导出')
}

function money(value) { return Number.isFinite(Number(value)) ? '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '待测算' }
function money2(value) { return Number.isFinite(Number(value)) ? '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '待测算' }
</script>

<style scoped>
.dash-head-bar {
  gap: 12px;
}
.dash-greeting {
  font-size: 1.08rem; font-weight: 700; color: var(--ink); letter-spacing: -0.015em; line-height: 1.35;
}
.ai-seg {
  display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
  padding: 4px; border-radius: 10px;
  background: #E2EAF1; border: 1px solid #CDD9E5;
}
.ai-seg-btn {
  padding: 6px 10px; border: 0; border-radius: 7px; background: transparent;
  color: var(--ink-2); font-size: 0.86rem; font-weight: 500;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}
.ai-seg-btn.active {
  background: #FFFFFF; color: var(--brand-ink); font-weight: 600;
  box-shadow: 0 1px 4px rgba(16, 38, 46, 0.12);
}
.ai-brief-list { display: grid; gap: 8px; }
.ai-brief-item {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 9px 11px; border-radius: var(--r-sm);
  background: var(--surface-soft); border: 1px solid var(--line);
}
.ai-brief-idx {
  font-family: var(--font-mono); font-size: 0.76rem; font-weight: 700;
  color: var(--brand); background: var(--surface-tint);
  padding: 2px 6px; border-radius: 5px; line-height: 1.3; flex-shrink: 0;
}
.ai-brief-text { font-size: 0.84rem; color: var(--ink-2); line-height: 1.5; }
.brief-card-list { display: grid; gap: 8px; }
.brief-card {
  display: grid; gap: 6px; padding: 10px 12px; border-radius: var(--r-sm);
  background: var(--surface-soft); border: 1px solid var(--line);
}
.brief-card-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.brief-card-top .tag { white-space: nowrap; }
.brief-card-title {
  font-size: 0.9rem; color: var(--ink); font-weight: 600;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.brief-card-reason { margin: 0; font-size: 0.83rem; color: var(--ink-2); line-height: 1.5; }
.brief-card-actions { display: flex; justify-content: flex-end; gap: 6px; }
.brief-card-actions .btn { white-space: nowrap; }
.brief-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px; }
.reply-deal-select { min-height: 32px; font-size: 0.84rem; }
.reply-counterpart { min-height: 54px; font-size: 0.86rem; resize: vertical; }
.dash-kpi-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px; margin-bottom: 18px;
}
.dash-kpi-card {
  display: flex; flex-direction: column; gap: 8px; padding: 20px 22px;
  text-align: left; transition: border-color 0.14s, transform 0.14s, box-shadow 0.14s;
}
button.dash-kpi-card:hover { border-color: var(--brand); transform: translateY(-1px); box-shadow: 0 4px 14px rgba(16, 38, 46, 0.06); }
.dash-kpi-card.profit-card {
  border-color: rgba(31, 122, 97, 0.22);
  background: linear-gradient(155deg, rgba(233, 247, 241, 0.85) 0%, rgba(255, 255, 255, 0.96) 58%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 2px 10px rgba(31, 122, 97, 0.06);
}
.dash-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.9rem; color: var(--ink-3); font-weight: 500; }
.dash-kpi-val { font-size: 1.88rem; font-weight: 700; color: var(--ink); line-height: 1.15; letter-spacing: -0.02em; }
.dash-kpi-val small { font-size: 0.92rem; font-weight: 500; color: var(--ink-3); font-family: var(--font-sans); }
.dash-kpi-sub { font-size: 0.85rem; color: var(--ink-3); margin-top: 2px; }

.dash-two-col {
  display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(310px, 1fr);
  gap: 18px; align-items: start;
}
.dash-col-main, .dash-col-side { display: grid; gap: 18px; align-content: start; }

.stage-bucket-row { display: grid; gap: 6px; cursor: pointer; padding: 2px 0; }
.stage-bucket-row:hover span:first-child { color: var(--brand) !important; }

.phrase-quick-item {
  display: grid; gap: 4px; padding: 10px 12px; width: 100%; text-align: left;
  border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface-soft);
  transition: border-color 0.12s, background 0.12s;
}
.phrase-quick-item:hover { border-color: var(--brand); background: var(--card); }
.phrase-quick-item strong { font-size: 0.88rem; color: var(--ink); }
.phrase-quick-item small {
  font-size: 0.8rem; color: var(--ink-3); line-height: 1.45;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}

.today-cta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.today-cta-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 14px;
  text-align: left;
  border-color: #D2DCE6;
  background: #FFFFFF;
  box-shadow: 0 1px 3px rgba(16, 38, 46, 0.05);
  transition: border-color 0.14s ease, transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
}
.today-cta-btn:hover {
  border-color: var(--brand);
  background: #F8FBFC;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(16, 38, 46, 0.08);
}
.today-cta-btn.primary {
  border-color: #B8D4DD;
  background: linear-gradient(180deg, #F5FAFB 0%, #EBF4F7 100%);
}
.cta-icon {
  width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0;
  display: grid; place-items: center;
  background: var(--surface-tint); color: var(--brand);
}
.today-cta-btn.primary .cta-icon { background: #D8ECF2; color: var(--brand-ink); }
.cta-copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
.cta-copy strong { font-size: 0.96rem; color: var(--ink); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cta-copy small { font-size: 0.82rem; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cta-arrow { color: var(--ink-3); font-size: 1rem; font-weight: 500; }
.today-cta-btn:hover .cta-arrow { color: var(--brand); }

.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 8px;
  border-bottom: 1px solid var(--line-soft);
  cursor: pointer;
}
.action-row:last-child { border-bottom: 0; }
.action-row:hover { background: var(--surface-soft); margin: 0 -8px; padding-left: 16px; padding-right: 16px; border-radius: var(--r-sm); }
.action-main { flex: 1; min-width: 0; display: grid; gap: 4px; }
.action-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; min-width: 0; }
.action-title-line .tag { flex-shrink: 0; }
.action-title-line strong { font-size: 0.98rem; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.action-row > .actions { flex-shrink: 0; flex-wrap: nowrap; }
.action-main small { font-size: 0.86rem; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.online-hint { display: block; width: 100%; padding: 10px 4px 2px; text-align: left; }

.ai-jump-btn { display: none; }

@media (max-width: 1120px) {
  .ai-jump-btn { display: inline-flex; }
  .dash-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash-two-col { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .today-cta-grid { grid-template-columns: 1fr; }
}
</style>
