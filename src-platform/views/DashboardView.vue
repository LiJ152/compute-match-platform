<template>
  <section class="page">
    <!-- 1. 顶部一行轻量数字摘要 + 战报/对账快捷操作 -->
    <div class="today-summary-bar card">
      <div class="today-summary-nums">
        <span>在谈 <b class="num">{{ activeDeals.length }}</b> 单</span>
        <span class="sep">·</span>
        <span>待配需求 <b class="num">{{ pendingDemandCount }}</b> 条</span>
        <span class="sep">·</span>
        <span>上架货源 <b class="num">{{ listedResourcesCount }}</b> 批</span>
        <span class="sep">·</span>
        <span>预计税后净利 <b class="num text-teal">{{ canSeeNetIncome ? money(netIncome) : '已隐藏' }}</b></span>
      </div>
      <div class="actions">
        <button class="link-button" type="button" @click="copyDailyBrief">复制今日战报</button>
        <span class="muted">·</span>
        <button class="link-button" type="button" @click="exportCsv">导出对账单 (.csv)</button>
      </div>
    </div>

    <!-- 2. 三个大白话主入口按钮 -->
    <div class="today-cta-grid">
      <button class="card today-cta-btn" type="button" @click="$emit('navigate', 'match', '__new_demand__')">
        <span class="cta-badge">①</span>
        <div class="cta-copy">
          <strong>来了新客户</strong>
          <small>登记客户要什么卡、多少台、预算与地域要求</small>
        </div>
        <span class="cta-arrow">→</span>
      </button>

      <button class="card today-cta-btn" type="button" @click="$emit('navigate', 'match', '__new_resource__')">
        <span class="cta-badge">②</span>
        <div class="cta-copy">
          <strong>来了新机房</strong>
          <small>录入上游/同行新货盘，记清楚底价与现货状态</small>
        </div>
        <span class="cta-arrow">→</span>
      </button>

      <button class="card today-cta-btn primary" type="button" @click="$emit('record', '')">
        <span class="cta-badge">③</span>
        <div class="cta-copy">
          <strong>贴一段微信自动记</strong>
          <small>粘贴微信聊天或配置表，自动拆成需求或货源草稿</small>
        </div>
        <span class="cta-arrow">→</span>
      </button>
    </div>

    <!-- 3. 唯一行动清单：「今天要干的事」 -->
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
          点击上方「来了新客户」或「贴一段微信自动记」即可开始跑单。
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
            <button
              v-if="item.quickType === 'record'"
              class="btn btn-sm"
              type="button"
              @click="$emit('record', item.id)"
            >记一笔</button>
            <button
              v-else-if="item.quickType === 'renew'"
              class="btn btn-sm"
              type="button"
              @click="renew7Days(item.id)"
            >有效 +7天</button>
            <button
              v-else-if="item.quickType === 'match'"
              class="btn btn-sm"
              type="button"
              @click="$emit('navigate', 'match', item.id)"
            >去配货</button>
          </div>
        </div>

        <button v-if="onlineQueueCount" class="online-hint link-button" type="button" @click="$emit('navigate', 'demands')">
          <span class="small muted">另有 {{ onlineQueueCount }} 条低预算（&lt; {{ money(lowBudgetThreshold) }}）线索建议线上触达 · 点击查看 →</span>
        </button>
      </div>
    </section>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { formatLocalDate, STAGES } from '../data.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true } })
const emit = defineEmits(['navigate', 'record', 'notify'])

const todayStr = formatLocalDate()
const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const visibleDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
const visibleResources = computed(() => props.state.resources.filter(r => !hideDemo.value || !r.isDemo))
const visibleDeals = computed(() => props.state.deals.filter(d => !hideDemo.value || !d.isDemo))
const activeDeals = computed(() => visibleDeals.value.filter(d => d.status !== '已关闭'))

const pendingDemandCount = computed(() => visibleDemands.value.filter(d => ['待核验', '需求确认中'].includes(d.status)).length)
const listedResourcesCount = computed(() => visibleResources.value.filter(r => (r.listingStatus || '上架') === '上架').length)

const canSeeNetIncome = computed(() => props.state.role === 'boss')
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

  // 1. 进行中商机（超期 / 今日 / 沉睡 / 试机催结论 / 7天内）
  activeDeals.value.forEach(deal => {
    if (Number(deal.stage) >= 8) return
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
      quickType: 'record'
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
      sub: `${q?.amount ? money(q.amount) + ' ' + q.unit : '待报价'} · 联系上游确认最新底价与可租台数`,
      quickType: 'renew'
    })
  })

  return items.sort((a, b) => a.priority - b.priority)
})

const urgentCount = computed(() => actionList.value.filter(i => i.priority <= 25).length)

function renew7Days(resourceId) {
  try {
    props.api.renewResourceValidity(resourceId, 7)
    emit('notify', '已将该货源报价与库存有效期顺延 7 天')
  } catch (e) { emit('notify', e.message) }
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
</script>

<style scoped>
.today-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 11px 18px;
  margin-bottom: 14px;
}
.today-summary-nums {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 0.92rem;
  color: var(--ink-2);
}
.today-summary-nums b { font-size: 1rem; color: var(--ink); }
.today-summary-nums .sep { color: var(--line); }

.today-cta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.today-cta-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 18px;
  text-align: left;
  transition: border-color 0.14s, transform 0.14s;
}
.today-cta-btn:hover { border-color: var(--brand); transform: translateY(-1px); }
.today-cta-btn.primary { border-color: rgba(27, 77, 92, 0.25); background: linear-gradient(135deg, #FFFFFF 0%, #F2F8F9 100%); }
.cta-badge {
  width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0;
  display: grid; place-items: center;
  background: var(--brand-soft); color: var(--brand-ink); font-weight: 700; font-size: 0.9rem;
}
.today-cta-btn.primary .cta-badge { background: var(--brand); color: #FFFFFF; }
.cta-copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
.cta-copy strong { font-size: 0.98rem; color: var(--ink); }
.cta-copy small { font-size: 0.84rem; color: var(--ink-3); }
.cta-arrow { color: var(--brand); font-size: 1.1rem; font-weight: 600; }

.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 6px;
  border-bottom: 1px dashed var(--line-soft);
  cursor: pointer;
}
.action-row:last-child { border-bottom: 0; }
.action-row:hover { background: var(--surface-soft); margin: 0 -8px; padding-left: 14px; padding-right: 14px; border-radius: var(--r-sm); }
.action-main { flex: 1; min-width: 0; display: grid; gap: 4px; }
.action-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.action-title-line strong { font-size: 0.94rem; color: var(--ink); }
.action-main small { font-size: 0.84rem; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.online-hint { display: block; width: 100%; padding: 10px 4px 2px; text-align: left; }

@media (max-width: 960px) {
  .today-cta-grid { grid-template-columns: 1fr; }
}
</style>
