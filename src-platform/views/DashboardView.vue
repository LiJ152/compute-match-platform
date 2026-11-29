<template>
  <section class="page">
    <!-- 1. 顶部 4 格轻量数字指标带 + 战报/对账快捷操作 -->
    <div class="today-summary-bar card">
      <div class="summary-kpi-grid">
        <div class="summary-kpi">
          <span class="summary-label">在谈商机</span>
          <b class="num">{{ activeDeals.length }} <small>单</small></b>
        </div>
        <div class="summary-kpi">
          <span class="summary-label">待配需求</span>
          <b class="num">{{ pendingDemandCount }} <small>条</small></b>
        </div>
        <div class="summary-kpi">
          <span class="summary-label">上架货源</span>
          <b class="num">{{ listedResourcesCount }} <small>批</small></b>
        </div>
        <div class="summary-kpi">
          <span class="summary-label">预计税后净利</span>
          <b class="num text-teal">{{ canSeeNetIncome ? money(netIncome) : '已隐藏' }}</b>
        </div>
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
        <span class="cta-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/></svg>
        </span>
        <div class="cta-copy">
          <strong>来了新客户</strong>
          <small>登记客户要什么卡、多少台、预算与地域要求</small>
        </div>
        <span class="cta-arrow">→</span>
      </button>

      <button class="card today-cta-btn" type="button" @click="$emit('navigate', 'match', '__new_resource__')">
        <span class="cta-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="1.5"/><rect x="2" y="14" width="20" height="7" rx="1.5"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>
        </span>
        <div class="cta-copy">
          <strong>来了新机房</strong>
          <small>录入上游/同行新货盘，记清楚底价与现货状态</small>
        </div>
        <span class="cta-arrow">→</span>
      </button>

      <button class="card today-cta-btn primary" type="button" @click="$emit('record', '')">
        <span class="cta-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>
        </span>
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
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 20px;
  margin-bottom: 14px;
}
.summary-kpi-grid {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}
.summary-kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 24px;
  border-right: 1px solid var(--line-soft);
}
.summary-kpi:last-child { border-right: 0; padding-right: 0; }
.summary-label { font-size: 0.78rem; color: var(--ink-3); font-weight: 500; }
.summary-kpi b { font-size: 1.18rem; color: var(--ink); font-weight: 700; line-height: 1.2; }
.summary-kpi b small { font-size: 0.78rem; font-weight: 500; color: var(--ink-3); font-family: var(--font-sans); }

.today-cta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.today-cta-btn {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 15px 18px;
  text-align: left;
  transition: border-color 0.14s, transform 0.14s, box-shadow 0.14s;
}
.today-cta-btn:hover { border-color: var(--brand); transform: translateY(-1px); box-shadow: 0 4px 14px rgba(16, 38, 46, 0.07); }
.today-cta-btn.primary { border-color: #C3D9E0; background: #F1F7F8; }
.cta-icon {
  width: 36px; height: 36px; border-radius: 10px; flex-shrink: 0;
  display: grid; place-items: center;
  background: var(--surface-tint); color: var(--brand);
}
.today-cta-btn.primary .cta-icon { background: var(--brand); color: #FFFFFF; }
.cta-copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
.cta-copy strong { font-size: 0.96rem; color: var(--ink); font-weight: 600; }
.cta-copy small { font-size: 0.82rem; color: var(--ink-3); }
.cta-arrow { color: var(--ink-3); font-size: 1rem; font-weight: 500; }
.today-cta-btn:hover .cta-arrow { color: var(--brand); }

.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 6px;
  border-bottom: 1px solid var(--line-soft);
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
