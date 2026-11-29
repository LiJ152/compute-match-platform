<template>
  <section class="page">
    <!-- 1. 首屏 Hero 浮岛大卡：左暗墨 LCD 数显窗 + 右 4 格 LED 漏斗计数 -->
    <section class="card hero-card">
      <div class="hero-split">
        <div class="lcd-screen">
          <div class="lcd-top">
            <span class="lcd-badge">预计税后净收入</span>
            <span class="lcd-date num">{{ todayStr }}</span>
          </div>
          <div class="lcd-val num">{{ canSeeNetIncome ? money(netIncome) : '已隐藏' }}</div>
          <div class="lcd-dot-bar" aria-hidden="true">
            <i v-for="idx in 20" :key="idx" :class="{ on: idx <= filledDots }"></i>
          </div>
          <div class="lcd-foot">
            <span>待收服务费 <b class="num">{{ canSeeMoney ? money(receivable) : '—' }}</b></span>
            <span>待付返佣 <b class="num">{{ canSeeMoney ? money(payable) : '—' }}</b></span>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="lcd-csv-btn" type="button" @click="copyDailyBrief">复制今日战报</button>
              <button class="lcd-csv-btn" type="button" @click="exportCsv">导出对账单 (.csv)</button>
            </div>
          </div>
        </div>

        <div class="pipe-grid">
          <button class="pipe-tile" type="button" @click="$emit('navigate', 'demands')">
            <div class="pipe-head">
              <span class="pipe-title"><b class="num">01</b> 客户需求</span>
              <i class="led-dot green"></i>
            </div>
            <strong class="num">{{ visibleDemands.length }}</strong>
            <small>待配货 {{ pendingDemandCount }} · 上架货源 {{ listedResourcesCount }}</small>
          </button>

          <button class="pipe-tile" type="button" @click="$emit('navigate', 'deals')">
            <div class="pipe-head">
              <span class="pipe-title"><b class="num">02</b> 配货报价</span>
              <i class="led-dot" :class="stageCounts.quoting ? 'blue' : 'gray'"></i>
            </div>
            <strong class="num">{{ stageCounts.quoting }}</strong>
            <small>找货与报客中</small>
          </button>

          <button class="pipe-tile" type="button" @click="$emit('navigate', 'deals')">
            <div class="pipe-head">
              <span class="pipe-title"><b class="num">03</b> 试机谈判</span>
              <i class="led-dot" :class="stageCounts.testing ? 'amber' : 'gray'"></i>
            </div>
            <strong class="num">{{ stageCounts.testing }}</strong>
            <small>明确意向 {{ intentStats.totalCustomers }} 家</small>
          </button>

          <button class="pipe-tile" type="button" @click="$emit('navigate', 'deals')">
            <div class="pipe-head">
              <span class="pipe-title"><b class="num">04</b> 签约结佣</span>
              <i class="led-dot" :class="stageCounts.closing ? 'green' : 'gray'"></i>
            </div>
            <strong class="num">{{ stageCounts.closing }}</strong>
            <small>合作同行 {{ visibleIntermediaries.length }} 家</small>
          </button>
        </div>
      </div>
    </section>

    <!-- 2. 下方双栏：左「今日推进与急办」 + 右「微信 / QQ 伴随发单卡」 -->
    <div class="two-col" style="margin-top:16px">
      <section class="card">
        <div class="card-h queue-header">
          <div class="queue-tabs" role="tablist" aria-label="今日推进与急办">
            <button :class="['q-tab', { active: queueTab === 'todo' }]" type="button" @click="queueTab = 'todo'">
              今日推进与急办
              <span v-if="regularTasks.length" class="q-badge" :class="{ red: overdueCount }">{{ regularTasks.length }}</span>
            </button>
            <button :class="['q-tab', { active: queueTab === 'deals' }]" type="button" @click="queueTab = 'deals'">
              推进中商机
              <span v-if="activeDeals.length" class="q-badge">{{ activeDeals.length }}</span>
            </button>
            <button :class="['q-tab', { active: queueTab === 'expiring' }]" type="button" @click="queueTab = 'expiring'">
              预警、试机与续租
              <span v-if="alertBadgeCount" class="q-badge amber">{{ alertBadgeCount }}</span>
            </button>
          </div>
          <button class="link-button" type="button" @click="$emit('navigate', 'deals')">进入商机看板 →</button>
        </div>

        <!-- Tab 1: 今日急办与待办 -->
        <div v-show="queueTab === 'todo'" class="card-body">
          <div v-if="!todoGroups.length" class="empty"><strong>今日暂无紧急待办</strong>新增需求截止日或商机下一步后会显示在这里。</div>
          <div v-for="group in todoGroups" :key="group.title" class="todo-group">
            <div class="section-title" style="margin:0 0 6px"><h2>{{ group.title }}</h2><span>{{ group.items.length }} 项</span></div>
            <button v-for="task in group.items" :key="task.key" class="todo-row" @click="$emit('navigate', task.route, task.id)">
              <i class="led-dot" :class="group.title === '超期' ? 'red' : group.title === '今日' ? 'amber' : 'blue'"></i>
              <span class="todo-main">
                <strong>{{ task.title }}</strong>
                <small>{{ task.action }}{{ task.budget ? ' · 预算 ' + money(task.budget) : '' }}</small>
              </span>
              <span class="actions" @click.stop>
                <button v-if="task.route === 'deal-detail'" class="btn btn-sm" type="button" @click="$emit('record', task.id)">记一笔</button>
                <span :class="['tag', group.tone]">{{ task.dueLabel }}</span>
              </span>
            </button>
          </div>
          <button v-if="onlineQueue.length" class="online-hint link-button" type="button" @click="$emit('navigate','demands')">
            <span class="small muted">另有 {{ onlineQueue.length }} 条低预算（&lt; {{ money(lowBudgetThreshold) }}）线索建议仅线上触达 · 点击查看 →</span>
          </button>
        </div>

        <!-- Tab 2: 推进中商机 -->
        <div v-show="queueTab === 'deals'" class="card-body opp-list">
          <div v-if="!activeDeals.length" class="empty"><strong>暂无推进中商机</strong>可从「快速配货」挑好货源后一键建单。</div>
          <button v-for="deal in activeDeals.slice(0, 6)" :key="deal.id" class="opp-card" @click="$emit('navigate', 'deal-detail', deal.id)">
            <div class="opp-top">
              <strong>{{ deal.title }}</strong>
              <span class="tag blue">{{ stageName(deal.stage) }}</span>
            </div>
            <div class="opp-mid">
              <span>货源：{{ resourceName(deal) }}</span>
              <span v-if="canSeeNetIncome" class="tag teal num">净赚 {{ money(dealNetProfit(deal)) }}</span>
            </div>
            <div class="opp-bot">
              <small>{{ deal.nextStep || '待补下一步行动' }}</small>
              <span :class="['tag', isLateDeal(deal) ? 'red' : 'gray']">{{ deal.nextStepDue || '无截止' }}</span>
            </div>
          </button>
        </div>

        <!-- Tab 3: 预警、试机与续租 -->
        <div v-show="queueTab === 'expiring'" class="card-body">
          <div v-if="!alertBadgeCount" class="empty compact-empty">暂无沉睡商机、试机提醒、续租机会或临期预警</div>
          <div v-for="s in staleDealAlerts" :key="'stale-' + s.deal.id" class="review-row" @click="$emit('navigate', 'deal-detail', s.deal.id)">
            <i class="led-dot amber"></i>
            <span class="review-copy"><strong>沉睡商机（{{ s.staleDays }}天未更新）：{{ s.deal.title }}</strong><small>{{ stageName(s.deal.stage) }} · {{ s.deal.nextStep || '建议联系客户或上游确认进度' }}</small></span>
            <div class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="$emit('record', s.deal.id)">记一笔</button>
              <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', 'deal-detail', s.deal.id)">去跟进</button>
            </div>
          </div>
          <div v-for="r in expiredQuoteResources" :key="'reprice-' + r.id" class="review-row" @click="$emit('navigate', 'resources', r.id)">
            <i class="led-dot red"></i>
            <span class="review-copy"><strong>待重新核价：{{ r.supplierName }}</strong><small>{{ r.modelText || r.model || '算力资源' }} · 报价已过期，建议向供应商复核</small></span>
            <div class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="renew7Days(r.id)">续期7天</button>
              <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', 'resources', r.id)">去核价</button>
            </div>
          </div>
          <div v-for="p in pocAlerts" :key="'poc-' + p.id" class="review-row" @click="$emit('navigate', 'deal-detail', p.id)">
            <i class="led-dot" :class="p.daysLeft <= 0 ? 'red' : 'amber'"></i>
            <span class="review-copy"><strong>试机催结论：{{ p.title }}</strong><small>试机截止 {{ p.endAt }} · {{ p.opsContact || '点击查看试机小卡' }}</small></span>
            <div class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="$emit('record', p.id)">记一笔</button>
              <span :class="['tag', p.daysLeft <= 0 ? 'red' : 'amber']">{{ p.daysLeft <= 0 ? '今日/已到期' : p.daysLeft + '天后到期' }}</span>
            </div>
          </div>
          <div v-for="r in renewalAlerts" :key="'ren-' + r.id" class="review-row" @click="$emit('navigate', 'deal-detail', r.id)">
            <i class="led-dot green"></i>
            <span class="review-copy"><strong>老客续租机会：{{ r.title }}</strong><small>合同到期 {{ r.endAt }} · 提前锁续约或扩卡</small></span>
            <div class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="$emit('record', r.id)">记一笔</button>
              <span class="tag teal">{{ r.daysLeft }}天后到期</span>
            </div>
          </div>
          <div v-for="w in expiringWarnings" :key="w.key" class="review-row" @click="$emit('navigate', w.route, w.id)">
            <i class="led-dot" :class="w.expired ? 'red' : 'amber'"></i>
            <span class="review-copy"><strong>{{ w.title }}</strong><small>{{ w.detail }}</small></span>
            <div v-if="w.resourceId" class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="renew7Days(w.resourceId)">续期7天</button>
              <button class="btn btn-sm" type="button" @click="unlistResource(w.resourceId)">下架</button>
            </div>
            <span v-else :class="['tag', w.expired ? 'red' : 'amber']">{{ w.expired ? '已过期' : w.daysLeft + '天后' }}</span>
          </div>
          <div v-for="resource in reviewItems.slice(0, 4)" :key="'rev-' + resource.id" class="review-row" @click="$emit('navigate', 'resources', resource.id)">
            <i class="led-dot amber"></i>
            <span class="review-copy">
              <strong>{{ resource.supplierName || '待补供应方' }} · {{ resource.modelText || resource.model || '型号待补' }}</strong>
              <small>{{ resource.verifiedStatus || '待核验' }} · {{ regionShort(resource.region) }}</small>
            </span>
            <div class="actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="copyResourceFollowUp(resource)">复制追问</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 右栏：微信 / QQ 伴随发单卡 -->
      <aside class="card wx-card">
        <div class="card-h">
          <b>微信 / QQ 伴随发单卡</b>
          <span class="tag teal">已自动脱敏</span>
        </div>
        <div class="card-body wx-card-body">
          <label class="field">
            <span>选择要报价的货源</span>
            <select v-model="quoteResourceId" class="select" aria-label="选择货源生成报价图">
              <option value="">请选择货源...</option>
              <option v-for="r in visibleResources" :key="r.id" :value="r.id">
                {{ r.modelText || r.model || '算力机器' }} · {{ r.rentableMachines || 0 }}台（{{ regionShort(r.region) }}）
              </option>
            </select>
          </label>

          <div v-if="selectedQuoteResource" class="wx-quote-preview">
            <div class="wx-q-title">【算力方案报价单】{{ selectedQuoteResource.modelText || selectedQuoteResource.model || '算力服务器' }}</div>
            <div class="wx-q-line">规模地域：{{ selectedQuoteResource.rentableMachines || 0 }} 台 · {{ regionShort(selectedQuoteResource.region) }}</div>
            <div class="wx-q-line">组网交付：{{ selectedQuoteResource.clusterNetwork || '待确认' }} · {{ selectedQuoteResource.deliveryMode || '待确认' }}</div>
            <div class="wx-q-price num">
              参考报价：{{ latestQuoteOf(selectedQuoteResource)?.amount ? money(latestQuoteOf(selectedQuoteResource).amount) + ' ' + latestQuoteOf(selectedQuoteResource).unit : '待报价' }}
            </div>
          </div>

          <div class="wx-btn-pair">
            <button class="btn btn-orange" type="button" :disabled="!selectedQuoteResource" @click="showQuoteModal = true">
              <span class="num">F2</span> 复制高清报价图
            </button>
            <button class="btn" type="button" :disabled="!currentFollowUpTarget" @click="copyCurrentFollowUp">
              <span class="num">F3</span> 复制追问话术
            </button>
          </div>
          <div v-if="currentFollowUpTarget" class="wx-followup-hint">
            <small class="muted">当前追问：{{ currentFollowUpTarget.label }}</small>
            <button v-if="followUpTargets.length > 1" class="link-button" type="button" @click="nextFollowUpTarget">换一条</button>
          </div>

          <div class="divider" style="margin:4px 0"></div>

          <div class="wx-quick-parse">
            <input
              v-model="quickText"
              class="input"
              placeholder="F1 // Ctrl+V 粘贴聊天或参数表，回车解析..."
              @keydown.enter.prevent="parseQuickText"
              @paste="onQuickPaste"
            />
            <button class="btn btn-sm" type="button" @click="readClipboardAndParse">读取剪贴板</button>
          </div>

          <div v-if="quickPhrases.length" style="margin-top:6px">
            <div class="small muted" style="margin-bottom:4px">常用微信快捷话术（点击复制）</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button v-for="qp in quickPhrases" :key="qp.id || qp.title" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="copyQuickPhrase(qp)">
                {{ qp.title }}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <CustomerQuoteModal
      v-if="showQuoteModal && selectedQuoteResource"
      :resource="selectedQuoteResource"
      :initial-price="latestQuoteOf(selectedQuoteResource)?.amount || ''"
      :initial-unit="latestQuoteOf(selectedQuoteResource)?.unit || '元 / 台 / 月'"
      :initial-invoice="latestQuoteOf(selectedQuoteResource)?.invoiceType || selectedQuoteResource.invoiceType || '专票'"
      :initial-valid-until="latestQuoteOf(selectedQuoteResource)?.validUntil || ''"
      @close="showQuoteModal = false"
      @notify="$emit('notify', $event)"
    />
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { formatLocalDate, STAGES } from '../data.js'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true } })
const emit = defineEmits(['navigate', 'record', 'notify'])

const quickText = ref('')
const queueTab = ref('todo')
const showQuoteModal = ref(false)
const quoteResourceId = ref('')
const followUpIndex = ref(0)

const todayStr = formatLocalDate()
const dayOffset = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return formatLocalDate(d)
}
const weekEndStr = dayOffset(7)

const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const visibleDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
const visibleResources = computed(() => props.state.resources.filter(r => !hideDemo.value || !r.isDemo))
const visibleDeals = computed(() => props.state.deals.filter(d => !hideDemo.value || !d.isDemo))
const activeDeals = computed(() => visibleDeals.value.filter(d => d.status !== '已关闭'))
const visibleIntermediaries = computed(() => props.state.intermediaries.filter(i => !hideDemo.value || !i.isDemo))

watch(visibleResources, (list) => {
  if (!quoteResourceId.value || !list.some(r => r.id === quoteResourceId.value)) {
    quoteResourceId.value = list[0]?.id || ''
  }
}, { immediate: true })
const selectedQuoteResource = computed(() => visibleResources.value.find(r => r.id === quoteResourceId.value) || null)

const pendingDemandCount = computed(() => visibleDemands.value.filter(d => ['待核验', '需求确认中'].includes(d.status)).length)
const stageCounts = computed(() => ({
  quoting: activeDeals.value.filter(d => Number(d.stage) <= 3).length,
  testing: activeDeals.value.filter(d => Number(d.stage) >= 4 && Number(d.stage) <= 6).length,
  closing: activeDeals.value.filter(d => Number(d.stage) >= 7).length
}))

const followUpTargets = computed(() => {
  const list = []
  visibleResources.value
    .filter(r => !['已书面核验', '书面已确认'].includes(r.verifiedStatus))
    .forEach(r => list.push({
      id: r.id, kind: 'resource',
      label: `问上游：${r.supplierName || '未命名机房'}`,
      raw: r
    }))
  visibleDemands.value
    .filter(d => ['待核验', '需求确认中'].includes(d.status))
    .forEach(d => list.push({
      id: d.id, kind: 'demand',
      label: `问客户：${d.customerName || '未命名客户'}`,
      raw: d
    }))
  return list
})
const currentFollowUpTarget = computed(() => {
  if (!followUpTargets.value.length) return null
  return followUpTargets.value[followUpIndex.value % followUpTargets.value.length]
})
function nextFollowUpTarget() {
  if (!followUpTargets.value.length) return
  followUpIndex.value = (followUpIndex.value + 1) % followUpTargets.value.length
}
async function copyCurrentFollowUp() {
  const target = currentFollowUpTarget.value
  if (!target) return
  const text = target.kind === 'resource'
    ? props.api.buildResourceFollowUpText(target.raw)
    : props.api.buildDemandFollowUpText(target.raw)
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', `已复制「${target.label}」的微信追问话术`)
  } catch {
    emit('notify', '复制失败，请点进详情手动复制')
  }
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

const quickPhrases = computed(() => props.state.settings?.quickPhrases?.length ? props.state.settings.quickPhrases : (props.api.DEFAULT_QUICK_PHRASES || []))
async function copyQuickPhrase(qp) {
  try {
    await navigator.clipboard?.writeText(qp.content)
    emit('notify', `已复制话术「${qp.title}」`)
  } catch {
    emit('notify', '复制失败，请检查浏览器剪贴板权限')
  }
}

function renew7Days(resourceId) {
  try {
    props.api.renewResourceValidity(resourceId, 7)
    emit('notify', '已将该货源报价与库存有效期顺延 7 天')
  } catch (e) { emit('notify', e.message) }
}
function unlistResource(resourceId) {
  try {
    props.api.setResourceListingStatus(resourceId, '下架')
    emit('notify', '该货源已下架')
  } catch (e) { emit('notify', e.message) }
}

const lowBudgetThreshold = computed(() => Number(props.state.settings?.lowBudgetThreshold ?? 100000))
const lowBudgetBasis = computed(() => props.state.settings?.lowBudgetBasis || 'monthly')

function parseQuickText() {
  const text = quickText.value.trim()
  if (!text) { emit('record', ''); return }
  emit('record', { text, autoParse: true })
  quickText.value = ''
}
function onQuickPaste(event) {
  const pasted = event.clipboardData?.getData('text') || ''
  if (pasted.includes('\n') && pasted.trim().length > 16) {
    event.preventDefault()
    quickText.value = ''
    emit('record', { text: pasted, autoParse: true })
  }
}
async function readClipboardAndParse() {
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (!text.trim()) { emit('notify', '剪贴板里暂时没有文本，请先复制后再试'); return }
    emit('record', { text, autoParse: true })
  } catch {
    emit('notify', '浏览器未允许自动读取剪贴板，请在输入框直接 Ctrl+V')
  }
}
async function copyResourceFollowUp(resource) {
  const text = props.api.buildResourceFollowUpText(resource)
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', `已复制「${resource.supplierName || '该货源'}」的微信追问清单`)
  } catch {
    emit('notify', '复制失败，请点进货源详情手动复制')
  }
}

function normalizedBudget(demand) {
  if (!demand || demand.budget == null || demand.budget === '') return null
  const amt = Number(demand.budget)
  if (!Number.isFinite(amt) || amt <= 0) return null
  const months = Math.max(1, Number(demand.rentMonths) || 1)
  if (lowBudgetBasis.value === 'monthly') {
    if (demand.budgetPeriod === '总额') return amt / months
    if (demand.budgetPeriod === '年') return amt / 12
    return amt
  }
  if (demand.budgetPeriod === '月') return amt * months
  if (demand.budgetPeriod === '年') return amt * Math.max(1, months / 12)
  return amt
}
function isLowBudgetDemand(demand) {
  const nb = normalizedBudget(demand)
  return nb !== null && nb < lowBudgetThreshold.value
}

const allTodoTasks = computed(() => {
  const tasks = []
  visibleDeals.value.forEach(deal => {
    if (Number(deal.stage) >= 8 || deal.status === '已关闭') return
    const demand = props.state.demands.find(d => d.id === deal.demandId)
    const nb = normalizedBudget(demand)
    const due = deal.nextStepDue || ''
    tasks.push({
      key: 'deal-' + deal.id, route: 'deal-detail', id: deal.id, title: deal.title,
      action: due ? (deal.nextStep || '推进商机下一步') : '先确认截止时间',
      due, dueLabel: !due ? '无截止' : due < todayStr ? '超期' : due === todayStr ? '今天' : due.slice(5).replace('-', '/'),
      budget: Number(demand?.budget) || 0, normalizedBudget: nb ?? Number(demand?.budget) ?? 0, lowBudget: isLowBudgetDemand(demand)
    })
  })
  visibleDemands.value.forEach(demand => {
    if (!['待核验', '需求确认中'].includes(demand.status)) return
    const due = demand.bidDeadline || ''
    const nb = normalizedBudget(demand)
    tasks.push({
      key: 'demand-' + demand.id, route: 'demand-detail', id: demand.id, title: `${demand.customerName}（线索）`,
      action: due ? `核验需求并去配货（${demand.status}）` : '先确认截止时间',
      due, dueLabel: !due ? '无截止' : due < todayStr ? '超期' : due === todayStr ? '今天' : due.slice(5).replace('-', '/'),
      budget: Number(demand.budget) || 0, normalizedBudget: nb ?? Number(demand?.budget) ?? 0, lowBudget: isLowBudgetDemand(demand)
    })
  })
  return tasks
})

const onlineQueue = computed(() => allTodoTasks.value.filter(t => t.lowBudget))
const regularTasks = computed(() => allTodoTasks.value.filter(t => !t.lowBudget))
const byBudgetDesc = (a, b) => (b.budget || 0) - (a.budget || 0)

const todoGroups = computed(() => [
  { title: '超期', tone: 'red', items: regularTasks.value.filter(t => t.due && t.due < todayStr).sort(byBudgetDesc) },
  { title: '今日', tone: 'amber', items: regularTasks.value.filter(t => t.due === todayStr).sort(byBudgetDesc) },
  { title: '7 天内', tone: 'blue', items: regularTasks.value.filter(t => t.due > todayStr && t.due <= weekEndStr).sort(byBudgetDesc) },
  { title: '待确认截止时间', tone: 'gray', items: regularTasks.value.filter(t => !t.due).sort(byBudgetDesc) }
].filter(g => g.items.length))

const overdueCount = computed(() => regularTasks.value.filter(t => t.due && t.due < todayStr).length)
const reviewItems = computed(() => visibleResources.value.filter(r => !['已书面核验', '书面已确认'].includes(r.verifiedStatus)))
const listedResourcesCount = computed(() => visibleResources.value.filter(r => (r.listingStatus || '上架') === '上架').length)

const expiringWarnings = computed(() => {
  const list = []
  const todayMs = new Date(todayStr).getTime()
  const checkDate = (dateStr, base) => {
    if (!dateStr) return
    const diff = Math.floor((new Date(dateStr).getTime() - todayMs) / 86_400_000)
    if (diff <= 7) list.push({ ...base, expired: diff < 0, daysLeft: diff })
  }
  visibleResources.value.forEach(r => {
    if (r.listingStatus === '下架') return
    const q = latestQuoteOf(r)
    if (q?.validUntil) checkDate(q.validUntil, { key: 'rq-' + r.id, route: 'resources', id: r.id, resourceId: r.id, title: `${r.supplierName} · 报价有效期`, detail: `有效至 ${q.validUntil} · ¥${q.amount || 0} ${q.unit || ''}` })
    if (r.stock?.validUntil) checkDate(r.stock.validUntil, { key: 'rs-' + r.id, route: 'resources', id: r.id, resourceId: r.id, title: `${r.supplierName} · 库存有效期`, detail: `有效至 ${r.stock.validUntil}` })
  })
  visibleDeals.value.forEach(d => {
    if (d.status === '已关闭') return
    ;(d.quotes || []).filter(q => !q.supersededAt && q.status !== '已被新版本取代').forEach(q => {
      if (q.validUntil) checkDate(q.validUntil, { key: 'dq-' + q.id, route: 'deal-detail', id: d.id, title: `${d.title} · ${q.side === 'upstream' ? '上游' : '对客'}报价`, detail: `有效至 ${q.validUntil}` })
    })
  })
  return list.sort((a, b) => a.daysLeft - b.daysLeft)
})

const pocAlerts = computed(() => {
  const todayMs = new Date(todayStr).getTime()
  return activeDeals.value
    .filter(d => d.poc && ['预约中', '试机中'].includes(d.poc.status) && d.poc.endAt)
    .map(d => ({
      id: d.id, title: d.title, endAt: d.poc.endAt, opsContact: d.poc.opsContact,
      daysLeft: Math.floor((new Date(d.poc.endAt).getTime() - todayMs) / 86_400_000)
    }))
    .filter(x => x.daysLeft <= 2)
    .sort((a, b) => a.daysLeft - b.daysLeft)
})
const renewalAlerts = computed(() => {
  const todayMs = new Date(todayStr).getTime()
  return activeDeals.value
    .map(d => {
      const endAt = d.contract?.leaseEndAt || props.api.computeLeaseEndDate?.(d.contract?.leaseStartAt, d.contract?.leaseMonths || d.contract?.rentMonths)
      if (!endAt) return null
      const daysLeft = Math.floor((new Date(endAt).getTime() - todayMs) / 86_400_000)
      return { id: d.id, title: d.title, endAt, daysLeft }
    })
    .filter(x => x && x.daysLeft >= 0 && x.daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft)
})
const staleDealAlerts = computed(() => props.api.getStaleDeals ? props.api.getStaleDeals(props.state.deals, { days: 3, hideDemo: hideDemo.value, followups: props.state.followups }) : [])
const expiredQuoteResources = computed(() => visibleResources.value.filter(r => r.listingStatus !== '下架' && latestQuoteOf(r)?.status === '已过期'))
const alertBadgeCount = computed(() => staleDealAlerts.value.length + pocAlerts.value.length + renewalAlerts.value.length + expiringWarnings.value.length + reviewItems.value.length + expiredQuoteResources.value.length)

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

const intentStats = computed(() => {
  const allCustomers = new Set()
  const recordCustomer = (customerKey, ev) => {
    if (!ev || ['已取消', '客户取消'].includes(ev.status)) return
    allCustomers.add(customerKey)
  }
  visibleDemands.value.forEach(d => { ;(d.intentEvents || []).forEach(ev => recordCustomer(d.customerName || d.id, ev)) })
  visibleDeals.value.forEach(deal => {
    const d = props.state.demands.find(x => x.id === deal.demandId)
    ;(deal.intentEvents || []).forEach(ev => recordCustomer(d?.customerName || deal.demandId || deal.id, ev))
  })
  return { totalCustomers: allCustomers.size }
})

const SETTLED_STATUSES = new Set(['已收付', '已收款', '已付清', '已支付', '已结清'])
const canSeeMoney = computed(() => ['me', 'boss'].includes(props.state.role))
const receivable = computed(() => visibleDeals.value.filter(d => d.status !== '已关闭').reduce((sum, d) => {
  const nodes = d.fee?.nodes || []
  if (nodes.length) return sum + nodes.filter(n => !SETTLED_STATUSES.has(n.status)).reduce((s, n) => s + (Number(n.amount) || 0), 0)
  return SETTLED_STATUSES.has(d.fee?.status) ? sum : sum + (Number(d.fee?.amount) || 0)
}, 0))
const payable = computed(() => visibleDeals.value.filter(d => d.status !== '已关闭').reduce((sum, d) => {
  return sum + (d.intermediaryFees || []).reduce((s, entry) => {
    const nodes = entry.nodes || entry.fee?.nodes || []
    if (nodes.length) return s + nodes.filter(n => !SETTLED_STATUSES.has(n.status)).reduce((ns, n) => ns + (Number(n.amount) || 0), 0)
    return SETTLED_STATUSES.has(entry.status || entry.fee?.status) ? s : s + (Number(entry.fee?.amount ?? entry.amount) || 0)
  }, 0)
}, 0))

const target = computed(() => Number(props.state.settings?.netIncomeTarget || 1000000))
const canSeeNetIncome = computed(() => props.state.role === 'boss')
function dealNetProfit(deal) {
  try {
    return Number(props.api.calculateProfit({ fee: deal.fee, intermediaryFees: deal.intermediaryFees, taxConfig: deal.taxConfigSnapshot || props.state.taxConfig, role: props.state.role }).netIncome || 0)
  } catch {
    return Number(deal.profit?.netIncome || 0)
  }
}
const netIncome = computed(() => canSeeNetIncome.value ? visibleDeals.value.filter(d => d.status !== '已关闭').reduce((sum, deal) => sum + dealNetProfit(deal), 0) : 0)
const progress = computed(() => Math.min(100, Math.round(netIncome.value / target.value * 100)))
const filledDots = computed(() => canSeeNetIncome.value ? Math.max(netIncome.value > 0 ? 1 : 0, Math.round(progress.value / 5)) : 0)

function latestQuoteOf(resource) {
  return [...(resource?.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代') || resource?.quotes?.[resource.quotes.length - 1]
}
function money(value) { return Number.isFinite(Number(value)) ? '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '待测算' }
function stageName(stage) { return STAGES?.[stage] || '阶段 ' + (Number(stage) + 1) }
function isLateDeal(d) { return d.stage < 8 && d.status !== '已关闭' && d.nextStepDue && d.nextStepDue < todayStr }
function resourceName(d) {
  const r = props.state.resources.find(x => x.id === d.primaryResourceId)
  return r ? `${r.supplierName} · ${r.modelText || r.model}` : '货源待配'
}
function regionShort(region) {
  if (!region) return '地域待补'
  if (typeof region === 'string') return region
  return [region.city || region.province, region.customTag].filter(Boolean).join(' ') || '地域待补'
}
</script>

<style scoped>
.hero-card { padding: 20px 22px; }
.hero-split { display: grid; grid-template-columns: minmax(280px, 1.05fr) minmax(0, 1.35fr); gap: 22px; align-items: stretch; }
.lcd-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.lcd-badge { padding: 2px 9px; border-radius: 999px; background: rgba(116, 227, 160, 0.14); color: #74E3A0; font-size: .86rem; font-weight: 600; }
.lcd-date { font-size: .86rem; color: #9DB5A6; }
.lcd-val { font-size: 2.15rem; font-weight: 700; color: #8EF0B5; margin: 10px 0 12px; letter-spacing: -0.02em; line-height: 1.1; }
.lcd-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 14px; font-size: .86rem; color: #B4C8BC; }
.lcd-foot b { color: #E2F5E9; font-weight: 600; }
.lcd-csv-btn { border: 1px solid #3A4D40; border-radius: 999px; background: rgba(255,255,255,0.06); color: #8EF0B5; padding: 3px 11px; font-size: .84rem; }
.lcd-csv-btn:hover { background: rgba(142, 240, 181, 0.14); }

.pipe-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.pipe-tile {
  display: grid; gap: 4px; padding: 14px 16px; border: 1px solid var(--line-soft); border-radius: 10px;
  background: var(--surface-soft); text-align: left; transition: all 0.14s ease;
}
.pipe-tile:hover { background: #FFFFFF; border-color: var(--brand); box-shadow: 0 4px 14px rgba(27, 77, 92, 0.08); }
.pipe-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.92rem; color: var(--ink); font-weight: 600; }
.pipe-title { display: inline-flex; align-items: center; gap: 6px; letter-spacing: 0.01em; }
.pipe-title b { font-weight: 700; color: var(--brand-ink); }
.pipe-tile strong { font-size: 1.65rem; font-weight: 700; color: var(--ink); line-height: 1.15; }
.pipe-tile small { font-size: .86rem; color: var(--ink-3); }

.queue-header { height: auto; min-height: 46px; padding: 8px 16px; flex-wrap: wrap; }
.queue-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.q-tab { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 999px; background: transparent; padding: 5px 12px; font-size: .84rem; color: var(--ink-2); font-weight: 500; }
.q-tab:hover { background: var(--surface-soft); color: var(--ink); }
.q-tab.active { background: var(--brand-soft); color: var(--brand-ink); font-weight: 600; }
.q-badge { padding: 1px 7px; border-radius: 999px; background: var(--surface-tint); color: var(--ink-2); font-size: .84rem; font-family: var(--font-mono); }
.q-badge.red { background: var(--red-soft); color: var(--red); }
.q-badge.amber { background: var(--amber-soft); color: var(--amber); }

.todo-group { margin-bottom: 12px; }
.todo-group:last-child { margin-bottom: 0; }
.todo-row { display: flex; width: 100%; align-items: center; gap: 10px; padding: 10px 4px; border: 0; border-bottom: 1px dashed var(--line-soft); background: transparent; text-align: left; }
.todo-row:last-child { border-bottom: 0; }
.todo-main { display: grid; gap: 3px; flex: 1; min-width: 0; }
.todo-main strong { color: var(--ink); font-size: .88rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.todo-main small { color: var(--ink-3); font-size: .86rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.online-hint { margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--line-soft); }

.opp-list { display: grid; gap: 10px; }
.opp-card { display: grid; gap: 6px; width: 100%; padding: 12px 14px; border: 1px solid var(--line-soft); border-radius: var(--r-sm); background: var(--surface-soft); text-align: left; }
.opp-card:hover { border-color: var(--brand); background: #FFFFFF; }
.opp-top, .opp-mid, .opp-bot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.opp-top strong { font-size: .9rem; color: var(--ink); }
.opp-mid { font-size: .8rem; color: var(--ink-2); }
.opp-bot small { font-size: .86rem; color: var(--ink-3); }

.review-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px dashed var(--line-soft); cursor: pointer; }
.review-row:last-of-type { border-bottom: 0; }
.review-copy { display: grid; gap: 3px; flex: 1; min-width: 0; }
.review-copy strong { font-size: .85rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.review-copy small { color: var(--ink-3); font-size: .86rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.wx-card-body { display: grid; gap: 12px; }
.wx-quote-preview {
  display: grid; gap: 5px; padding: 12px 14px; border-radius: var(--r-sm);
  background: var(--brand-soft); border: 1px dashed #B7CBD6; font-size: .8rem; color: var(--ink-2);
}
.wx-q-title { font-weight: 600; color: var(--ink); }
.wx-q-price { margin-top: 4px; padding-top: 6px; border-top: 1px dashed #C7D8E0; font-weight: 700; color: var(--brand-ink); font-size: .92rem; }
.wx-btn-pair { display: grid; grid-template-columns: 1.15fr 1fr; gap: 8px; }
.wx-followup-hint { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.wx-quick-parse { display: flex; gap: 6px; align-items: center; }
.wx-quick-parse .input { flex: 1; min-width: 0; font-size: .82rem; }
.compact-empty { padding: 16px; }

@media (max-width: 1024px) { .hero-split { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .pipe-grid, .wx-btn-pair { grid-template-columns: 1fr; } }
</style>
