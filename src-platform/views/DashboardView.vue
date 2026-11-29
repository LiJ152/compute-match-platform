<template>
  <section class="page">
    <!-- 1. 顶部一行平铺式指标条（1px 竖线分隔，点击直达对应列表） -->
    <section class="metric-strip" aria-label="核心经营指标">
      <button class="metric-cell" type="button" @click="$emit('navigate', 'deals')">
        <div class="metric-label">预计税后净收入</div>
        <div class="metric-val num">{{ canSeeNetIncome ? money(netIncome) : '已隐藏' }}</div>
        <div class="metric-sub">目标达成 <span class="num">{{ canSeeNetIncome ? progress + '%' : '—' }}</span></div>
      </button>

      <button class="metric-cell" type="button" @click="$emit('navigate', 'deals')">
        <div class="metric-label">待收服务费 / 待付返佣</div>
        <div class="metric-val num">{{ canSeeMoney ? money(receivable) : '—' }}</div>
        <div class="metric-sub">待付返佣 <span class="num">{{ canSeeMoney ? money(payable) : '—' }}</span></div>
      </button>

      <button class="metric-cell" type="button" @click="$emit('navigate', 'demands')">
        <div class="metric-label">客户需求 / 待配货</div>
        <div class="metric-val num">{{ visibleDemands.length }} <small>/ {{ pendingDemandCount }} 待配</small></div>
        <div class="metric-sub">上架货源 <span class="num">{{ listedResourcesCount }}</span> 批</div>
      </button>

      <button class="metric-cell" type="button" @click="$emit('navigate', 'deals')">
        <div class="metric-label">推进中商机</div>
        <div class="metric-val num">{{ activeDeals.length }}</div>
        <div class="metric-sub">试机/谈判 {{ stageCounts.testing }} · 意向 {{ intentStats.totalCustomers }} 家</div>
      </button>
    </section>

    <!-- 2. 下方 8:4 非对称双栏 -->
    <div class="dash-grid">
      <!-- 左 8 栏：待处理队列 -->
      <section class="card">
        <div class="card-h dash-queue-head">
          <div class="dash-tabs" role="tablist" aria-label="待办队列">
            <button :class="['dash-tab', { active: queueTab === 'todo' }]" type="button" @click="queueTab = 'todo'">
              今日急办
              <span v-if="regularTasks.length" class="dash-tab-num num" :class="{ 'text-red': overdueCount }">{{ regularTasks.length }}</span>
            </button>
            <button :class="['dash-tab', { active: queueTab === 'expiring' }]" type="button" @click="queueTab = 'expiring'">
              沉睡与预警
              <span v-if="alertBadgeCount" class="dash-tab-num num text-amber">{{ alertBadgeCount }}</span>
            </button>
            <button :class="['dash-tab', { active: queueTab === 'deals' }]" type="button" @click="queueTab = 'deals'">
              推进中商机
              <span v-if="activeDeals.length" class="dash-tab-num num">{{ activeDeals.length }}</span>
            </button>
          </div>
          <div class="actions">
            <button class="link-button" type="button" @click="copyDailyBrief">复制今日战报</button>
            <span class="muted">·</span>
            <button class="link-button" type="button" @click="exportCsv">导出对账单</button>
          </div>
        </div>

        <!-- Tab 1: 今日急办 -->
        <div v-show="queueTab === 'todo'" class="queue-body">
          <div v-if="!todoGroups.length" class="empty"><strong>今日暂无紧急待办</strong>新增需求截止日或商机下一步后会显示在这里。</div>
          <div v-for="group in todoGroups" :key="group.title" class="q-group">
            <div class="q-group-head">
              <span>{{ group.title }}</span>
              <span class="num">{{ group.items.length }}</span>
            </div>
            <div
              v-for="task in group.items"
              :key="task.key"
              class="q-row hover-row"
              @click="$emit('navigate', task.route, task.id)"
            >
              <i class="dot-sm" :class="group.title === '超期' ? 'danger' : group.title === '今日' ? 'warn' : 'info'"></i>
              <div class="q-row-main">
                <strong>{{ task.title }}</strong>
                <small>{{ task.action }}{{ task.budget ? ' · 预算 ' + money(task.budget) : '' }}</small>
              </div>
              <div class="q-row-right">
                <div class="row-hover-actions actions" @click.stop>
                  <button v-if="task.route === 'deal-detail'" class="btn btn-sm" type="button" @click="$emit('record', task.id)">记一笔</button>
                </div>
                <span class="q-due num" :class="group.title === '超期' ? 'text-red' : ''">{{ task.dueLabel }}</span>
              </div>
            </div>
          </div>
          <button v-if="onlineQueue.length" class="q-footer-link link-button" type="button" @click="$emit('navigate', 'demands')">
            另有 {{ onlineQueue.length }} 条低预算（&lt; {{ money(lowBudgetThreshold) }}）线索建议线上触达 →
          </button>
        </div>

        <!-- Tab 2: 沉睡与预警 -->
        <div v-show="queueTab === 'expiring'" class="queue-body">
          <div v-if="!alertBadgeCount" class="empty">暂无沉睡商机、试机提醒、续租机会或临期预警</div>
          <div v-for="s in staleDealAlerts" :key="'stale-' + s.deal.id" class="q-row hover-row" @click="$emit('navigate', 'deal-detail', s.deal.id)">
            <i class="dot-sm warn"></i>
            <div class="q-row-main">
              <strong>沉睡 {{ s.staleDays }} 天：{{ s.deal.title }}</strong>
              <small>{{ stageName(s.deal.stage) }} · {{ s.deal.nextStep || '建议联系客户或上游确认进度' }}</small>
            </div>
            <div class="q-row-right row-hover-actions actions" @click.stop>
              <button class="btn btn-sm" type="button" @click="$emit('record', s.deal.id)">记一笔</button>
              <button class="btn btn-sm" type="button" @click="$emit('navigate', 'deal-detail', s.deal.id)">跟进</button>
            </div>
          </div>

          <div v-for="p in pocAlerts" :key="'poc-' + p.id" class="q-row hover-row" @click="$emit('navigate', 'deal-detail', p.id)">
            <i class="dot-sm" :class="p.daysLeft <= 0 ? 'danger' : 'warn'"></i>
            <div class="q-row-main">
              <strong>试机催结论：{{ p.title }}</strong>
              <small>试机截止 {{ p.endAt }} · {{ p.opsContact || '点击查看试机小卡' }}</small>
            </div>
            <div class="q-row-right">
              <button class="btn btn-sm row-hover-actions" type="button" @click.stop="$emit('record', p.id)">记一笔</button>
              <span class="tag" :class="p.daysLeft <= 0 ? 'red' : 'amber'">{{ p.daysLeft <= 0 ? '今日/已到期' : p.daysLeft + '天后' }}</span>
            </div>
          </div>

          <div v-for="r in renewalAlerts" :key="'ren-' + r.id" class="q-row hover-row" @click="$emit('navigate', 'deal-detail', r.id)">
            <i class="dot-sm ok"></i>
            <div class="q-row-main">
              <strong>老客续租机会：{{ r.title }}</strong>
              <small>合同到期 {{ r.endAt }} · 提前锁续约或扩卡</small>
            </div>
            <div class="q-row-right">
              <button class="btn btn-sm row-hover-actions" type="button" @click.stop="$emit('record', r.id)">记一笔</button>
              <span class="tag teal">{{ r.daysLeft }}天后到期</span>
            </div>
          </div>

          <div v-for="w in expiringWarnings" :key="w.key" class="q-row hover-row" @click="$emit('navigate', w.route, w.id)">
            <i class="dot-sm" :class="w.expired ? 'danger' : 'warn'"></i>
            <div class="q-row-main">
              <strong>{{ w.title }}</strong>
              <small>{{ w.detail }}</small>
            </div>
            <div class="q-row-right">
              <div v-if="w.resourceId" class="row-hover-actions actions" @click.stop>
                <button class="btn btn-sm" type="button" @click="renew7Days(w.resourceId)">续期7天</button>
                <button class="btn btn-sm" type="button" @click="unlistResource(w.resourceId)">下架</button>
              </div>
              <span v-else class="tag" :class="w.expired ? 'red' : 'amber'">{{ w.expired ? '已过期' : w.daysLeft + '天后' }}</span>
            </div>
          </div>
        </div>

        <!-- Tab 3: 推进中商机 -->
        <div v-show="queueTab === 'deals'" class="queue-body">
          <div v-if="!activeDeals.length" class="empty"><strong>暂无推进中商机</strong>可从「智能匹配」挑好货源后一键建单。</div>
          <div
            v-for="deal in activeDeals.slice(0, 8)"
            :key="deal.id"
            class="q-row hover-row"
            @click="$emit('navigate', 'deal-detail', deal.id)"
          >
            <i class="dot-sm" :class="isLateDeal(deal) ? 'danger' : 'info'"></i>
            <div class="q-row-main">
              <strong>{{ deal.title }}</strong>
              <small>{{ resourceName(deal) }} · {{ deal.nextStep || '待补下一步行动' }}</small>
            </div>
            <div class="q-row-right">
              <button class="btn btn-sm row-hover-actions" type="button" @click.stop="$emit('record', deal.id)">记一笔</button>
              <span class="tag">{{ stageName(deal.stage) }}</span>
              <span v-if="canSeeNetIncome" class="num small text-teal">{{ money(dealNetProfit(deal)) }}</span>
              <span class="q-due num" :class="isLateDeal(deal) ? 'text-red' : ''">{{ deal.nextStepDue || '无截止' }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 右 4 栏：4px 极细商机阶段分布 + 待核价现货 + 伴随快捷发单 -->
      <aside class="stack">
        <section class="card">
          <div class="card-h">
            <b>商机阶段分布</b>
            <button class="link-button" type="button" @click="$emit('navigate', 'deals')">看板 →</button>
          </div>
          <div class="card-body">
            <div class="stage-bar-4px" aria-label="商机阶段分布条">
              <span class="sb-quoting" :style="{ flex: stageCounts.quoting || 0.2 }"></span>
              <span class="sb-testing" :style="{ flex: stageCounts.testing || 0.2 }"></span>
              <span class="sb-closing" :style="{ flex: stageCounts.closing || 0.2 }"></span>
            </div>
            <div class="stage-legend">
              <div><i class="dot-sm info"></i><span>配货报价</span><b class="num">{{ stageCounts.quoting }}</b></div>
              <div><i class="dot-sm warn"></i><span>试机谈判</span><b class="num">{{ stageCounts.testing }}</b></div>
              <div><i class="dot-sm ok"></i><span>签约结佣</span><b class="num">{{ stageCounts.closing }}</b></div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <b>待重新核价 / 待核验现货</b>
            <button class="link-button" type="button" @click="$emit('navigate', 'resources')">资源库 →</button>
          </div>
          <div class="queue-body">
            <div v-if="!expiredQuoteResources.length && !reviewItems.length" class="empty" style="padding:18px 12px">当前货源报价与核验均有效</div>
            <div v-for="r in expiredQuoteResources.slice(0, 3)" :key="'exp-' + r.id" class="q-row hover-row" @click="$emit('navigate', 'resources', r.id)">
              <i class="dot-sm danger"></i>
              <div class="q-row-main">
                <strong>{{ r.supplierName }}</strong>
                <small>{{ r.modelText || r.model || '算力资源' }} · 报价已过期</small>
              </div>
              <div class="row-hover-actions actions" @click.stop>
                <button class="btn btn-sm" type="button" @click="renew7Days(r.id)">续期7天</button>
              </div>
            </div>
            <div v-for="r in reviewItems.slice(0, 3)" :key="'rev-' + r.id" class="q-row hover-row" @click="$emit('navigate', 'resources', r.id)">
              <i class="dot-sm warn"></i>
              <div class="q-row-main">
                <strong>{{ r.supplierName || '待补供应方' }}</strong>
                <small>{{ r.modelText || r.model || '型号待补' }} · {{ r.verifiedStatus || '待核验' }}</small>
              </div>
              <div class="row-hover-actions actions" @click.stop>
                <button class="btn btn-sm" type="button" @click="copyResourceFollowUp(r)">追问</button>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <b>微信快捷发单与话术</b>
            <span class="tag">已脱敏</span>
          </div>
          <div class="card-body" style="display:grid;gap:10px">
            <label class="field">
              <span>选择货源出报价图</span>
              <select v-model="quoteResourceId" class="select" aria-label="选择货源生成报价图">
                <option value="">请选择货源...</option>
                <option v-for="r in visibleResources" :key="r.id" :value="r.id">
                  {{ r.modelText || r.model || '算力机器' }} · {{ r.rentableMachines || 0 }}台（{{ regionShort(r.region) }}）
                </option>
              </select>
            </label>

            <div class="actions">
              <button class="btn btn-pri" style="flex:1" type="button" :disabled="!selectedQuoteResource" @click="showQuoteModal = true">生成脱敏报价图</button>
              <button class="btn" type="button" :disabled="!currentFollowUpTarget" @click="copyCurrentFollowUp">复制追问</button>
            </div>
            <div v-if="currentFollowUpTarget" style="display:flex;justify-content:space-between;align-items:center">
              <small class="muted">追问对象：{{ currentFollowUpTarget.label }}</small>
              <button v-if="followUpTargets.length > 1" class="link-button" type="button" @click="nextFollowUpTarget">换一条</button>
            </div>

            <div class="divider" style="margin:2px 0"></div>

            <div style="display:flex;gap:6px">
              <input
                v-model="quickText"
                class="input"
                placeholder="Ctrl+V 粘贴聊天或参数表回车解析..."
                @keydown.enter.prevent="parseQuickText"
                @paste="onQuickPaste"
              />
              <button class="btn btn-sm" type="button" @click="readClipboardAndParse">粘贴</button>
            </div>

            <div v-if="quickPhrases.length" style="display:flex;gap:6px;flex-wrap:wrap">
              <button v-for="qp in quickPhrases" :key="qp.id || qp.title" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="copyQuickPhrase(qp)">
                {{ qp.title }}
              </button>
            </div>
          </div>
        </section>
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
    .forEach(r => list.push({ id: r.id, kind: 'resource', label: `问上游：${r.supplierName || '未命名机房'}`, raw: r }))
  visibleDemands.value
    .filter(d => ['待核验', '需求确认中'].includes(d.status))
    .forEach(d => list.push({ id: d.id, kind: 'demand', label: `问客户：${d.customerName || '未命名客户'}`, raw: d }))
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
    emit('record', '')
  }
}
async function copyResourceFollowUp(resource) {
  const text = props.api.buildResourceFollowUpText(resource)
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', `已复制「${resource.supplierName}」微信追问话术`)
  } catch {
    emit('notify', '复制失败，请点进货源详情手动复制')
  }
}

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

const allTodoTasks = computed(() => {
  const tasks = []
  visibleDeals.value.forEach(deal => {
    if (deal.status === '已关闭' || deal.stage >= 8) return
    const due = deal.nextStepDue || ''
    const demand = props.state.demands.find(d => d.id === deal.demandId)
    const nb = normalizedMonthlyBudget(demand)
    tasks.push({
      key: 'deal-' + deal.id, route: 'deal-detail', id: deal.id,
      title: deal.title, action: deal.nextStep || stageName(deal.stage),
      due, dueLabel: !due ? '无截止' : due < todayStr ? '超期' : due === todayStr ? '今天' : due.slice(5).replace('-', '/'),
      budget: Number(demand?.budget) || 0, normalizedBudget: nb ?? Number(demand?.budget) ?? 0, lowBudget: isLowBudgetDemand(demand)
    })
  })
  visibleDemands.value.forEach(demand => {
    if (['无效·暂停', '已转撮合单'].includes(demand.status)) return
    const hasOpenDeal = visibleDeals.value.some(d => d.demandId === demand.id && d.status !== '已关闭')
    if (hasOpenDeal) return
    const due = demand.bidDeadline || ''
    const nb = normalizedMonthlyBudget(demand)
    tasks.push({
      key: 'dem-' + demand.id, route: 'demand-detail', id: demand.id,
      title: demand.customerName + ' · ' + (demand.modelText || demand.model || demand.serviceType),
      action: demand.status === '待核验' ? '待补齐需求并匹配' : '去快速配货出方案',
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
const alertBadgeCount = computed(() => staleDealAlerts.value.length + pocAlerts.value.length + renewalAlerts.value.length + expiringWarnings.value.length)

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
.metric-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--border);
  border-radius: var(--r);
  background: var(--surface);
  margin-bottom: 16px;
  overflow: hidden;
}
.metric-cell {
  padding: 14px 18px;
  border: 0;
  border-right: 1px solid var(--border-subtle);
  background: transparent;
  text-align: left;
  display: grid;
  gap: 4px;
  transition: background 0.12s ease;
}
.metric-cell:last-child { border-right: 0; }
.metric-cell:hover { background: var(--surface-hover); }
.metric-label { font-size: 0.84rem; color: var(--ink-3); font-weight: 500; }
.metric-val { font-size: 1.48rem; font-weight: 600; color: var(--ink); line-height: 1.15; letter-spacing: -0.02em; }
.metric-val small { font-size: 0.86rem; font-weight: 400; color: var(--ink-3); }
.metric-sub { font-size: 0.82rem; color: var(--ink-3); }

.dash-grid {
  display: grid;
  grid-template-columns: minmax(0, 8fr) minmax(280px, 4fr);
  gap: 16px;
  align-items: start;
}

.dash-queue-head { min-height: 44px; padding: 0 16px; flex-wrap: wrap; }
.dash-tabs { display: flex; align-items: center; gap: 16px; }
.dash-tab {
  position: relative;
  height: 44px;
  padding: 0 2px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--ink-3);
  font-size: 0.9rem;
  font-weight: 500;
}
.dash-tab:hover { color: var(--ink); }
.dash-tab.active { color: var(--ink); font-weight: 600; border-bottom-color: var(--ink); }
.dash-tab-num { font-size: 0.8rem; color: var(--ink-3); }

.queue-body { padding: 4px 16px 12px; }
.q-group { margin-top: 8px; }
.q-group-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 0 4px; font-size: 0.8rem; font-weight: 600; color: var(--ink-3);
}
.q-row {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 4px;
  border-bottom: 1px solid var(--border-subtle);
  cursor: pointer;
}
.q-row:last-child { border-bottom: 0; }
.q-row:hover { background: var(--surface-hover); margin: 0 -8px; padding-left: 12px; padding-right: 12px; border-radius: var(--r-sm); }
.q-row-main { flex: 1; min-width: 0; display: grid; gap: 2px; }
.q-row-main strong { font-size: 0.9rem; font-weight: 500; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.q-row-main small { font-size: 0.82rem; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.q-row-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.q-due { font-size: 0.82rem; color: var(--ink-3); }
.q-footer-link { display: block; margin-top: 10px; font-size: 0.84rem; }

.stage-bar-4px {
  display: flex;
  gap: 2px;
  height: 4px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--surface-tint);
  margin-bottom: 12px;
}
.sb-quoting { background: var(--accent); }
.sb-testing { background: var(--warn); }
.sb-closing { background: var(--ok); }
.stage-legend { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.stage-legend > div { display: flex; align-items: center; gap: 6px; font-size: 0.84rem; color: var(--ink-2); }
.stage-legend b { margin-left: auto; color: var(--ink); }

@media (max-width: 960px) {
  .metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash-grid { grid-template-columns: 1fr; }
}
</style>
