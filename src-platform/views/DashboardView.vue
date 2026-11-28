<template>
  <section class="page">
    <div class="page-head">
      <div><h1>工作台</h1><p>今日待办、资料复核、临期预警与拓客进度汇总 <span v-if="!state.settings?.hideDemo" class="demo-pill">含演示数据</span></p></div>
      <div class="page-head-actions"><button class="btn" @click="$emit('record')">聊天导入</button><button class="btn btn-pri" @click="$emit('navigate','new-deal')">新建撮合单</button></div>
    </div>
    <div class="kpis">
      <article class="card kpi"><i class="accent"></i><div class="l">预计税后净收入</div><div class="v num">{{ canSeeNetIncome ? money(netIncome) : '老板视角可见' }}</div><div class="hint">{{ canSeeNetIncome ? '按真实/当前筛选撮合单实时测算' : '商务视角不展示净收入与税率参数' }}</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--brand)"></i><div class="l">待收服务费</div><div class="v num">{{ canSeeMoney ? money(receivable) : '商务数据可见' }}</div><div class="hint">按未结清结算节点精算{{ overdueFeeNodes ? ` · ${overdueFeeNodes} 项逾期` : '' }}</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--purple)"></i><div class="l">待付中介费</div><div class="v num">{{ canSeeMoney ? money(payable) : '商务数据可见' }}</div><div class="hint">{{ visibleIntermediaries.length }} 家中介 · 扣除已付清款项</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--amber)"></i><div class="l">目标进度</div><div class="v num">{{ canSeeNetIncome ? progress+'%' : '老板视角可见' }}</div><div class="hint">{{ canSeeNetIncome ? money(netIncome)+' / '+money(target) : '商务视角不展示净收入与目标换算值' }}</div></article>
    </div>

    <div class="two-col">
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>今天要做</b><span class="tag red">{{ overdueCount }} 项超期</span></div>
          <div class="card-body">
            <div v-if="!todoGroups.length" class="empty"><strong>暂无常规待办</strong>新增需求截止日或撮合单下一步后会显示在这里。</div>
            <div v-for="group in todoGroups" :key="group.title" style="margin-bottom:12px">
              <div class="section-title" style="margin:0 0 6px"><h2>{{ group.title }}</h2><span>{{ group.items.length }} 项</span></div>
              <button v-for="task in group.items" :key="task.key" class="todo-row" @click="$emit('navigate', task.route, task.id)">
                <i :class="{late: group.title==='超期'}"></i>
                <span class="todo-main">
                  <strong>{{ task.title }}</strong>
                  <small>{{ task.action }}{{ task.budget ? ' · 预算 ' + money(task.budget) : '' }}</small>
                </span>
                <span :class="['tag', group.tone]">{{ task.dueLabel }}</span>
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>低预算 · 线上触达队列</b><span class="tag gray">{{ onlineQueue.length }} 项（&lt; {{ money(lowBudgetThreshold) }}）</span></div>
          <div class="card-body">
            <div v-if="!onlineQueue.length" class="empty compact-empty">暂无低于阈值（{{ lowBudgetBasisLabel }}）的线索，不触发低效电话任务。</div>
            <button v-for="task in onlineQueue" :key="task.key" class="todo-row" @click="$emit('navigate', task.route, task.id)">
              <i style="background:var(--ink-3)"></i>
              <span class="todo-main">
                <strong>{{ task.title }}</strong>
                <small>仅线上触达，不派电话任务 · 折算预算 {{ money(task.normalizedBudget) }}</small>
              </span>
              <span class="tag gray">{{ task.dueLabel }}</span>
            </button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>撮合单快照</b><button class="link-button" @click="$emit('navigate','deals')">查看全部 →</button></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th style="width:25%">撮合单</th><th style="width:17%">阶段</th><th style="width:18%">需求 / 资源</th><th style="width:24%">下一步</th><th style="width:16%">状态</th></tr></thead>
            <tbody><tr v-for="deal in visibleDeals.slice(0,5)" :key="deal.id" :class="{demo:deal.isDemo}" @click="$emit('navigate','deal-detail',deal.id)">
              <td><span class="row-title">{{ deal.title }}</span><span class="row-sub">{{ deal.id }}</span></td>
              <td><span class="tag blue">{{ stageName(deal.stage) }}</span></td>
              <td>{{ demandName(deal) }}<span class="row-sub">{{ resourceName(deal) }}</span></td>
              <td>{{ deal.nextStep || '待补下一步' }}<span class="row-sub">{{ deal.nextStepDue || '无截止日期' }}</span></td>
              <td><span :class="['tag', deal.status==='已关闭'?'gray':isLateDeal(deal)?'red':deal.stage>=7?'teal':'amber']">{{ deal.status==='已关闭'?'已关闭':isLateDeal(deal)?'超期':deal.stage>=7?'签约 / 交付':'跟进中' }}</span></td>
            </tr></tbody>
          </table></div>
        </section>
      </div>

      <div class="stack">
        <section class="card">
          <div class="card-h"><b>拓客与匹配验证进度</b><span class="tag blue">{{ intentStats.totalCustomers }} 家明确意向</span></div>
          <div class="card-body">
            <div class="mini-metrics">
              <button @click="$emit('navigate','demands')"><strong>{{ visibleDemands.length }}</strong><small>有效需求</small></button>
              <button @click="$emit('navigate','resources')"><strong>{{ listedResourcesCount }}</strong><small>上架资源</small></button>
              <button @click="$emit('navigate','match')"><strong>{{ visibleMatches.length }}</strong><small>已存匹配组</small></button>
            </div>
            <div class="callout" style="margin-top:9px">
              去重意向客户：<b>{{ intentStats.totalCustomers }}</b> 家（要报价 {{ intentStats.quoteCustomers }} 家 · 看机房/试机 {{ intentStats.visitOrTrialCustomers }} 家）
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>临期报价与库存预警（7 天内）</b><span class="tag" :class="expiringWarnings.length?'red':'teal'">{{ expiringWarnings.length }} 项</span></div>
          <div class="card-body">
            <div v-for="w in expiringWarnings.slice(0,6)" :key="w.key" class="review-row" @click="$emit('navigate', w.route, w.id)">
              <span class="review-icon" :style="w.expired ? 'background:var(--red-soft);color:var(--red)' : ''">!</span>
              <span><strong>{{ w.title }}</strong><small>{{ w.detail }}</small></span>
              <span class="tag" :class="w.expired?'red':'amber'">{{ w.expired ? '已过期' : w.daysLeft + '天后' }}</span>
            </div>
            <div v-if="!expiringWarnings.length" class="empty compact-empty">暂无 7 天内临期或已过期报价/库存</div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>待复核 / 待补资料</b><span class="tag amber">{{ reviewItems.length }} 项</span></div>
          <div class="card-body">
            <div v-for="resource in reviewItems.slice(0,5)" :key="resource.id" class="review-row" @click="$emit('navigate','resources',resource.id)">
              <span class="review-icon">!</span><span><strong>{{ resource.supplierName || '待补供应方' }} · {{ resource.modelText || resource.model || '型号待补' }}</strong><small>{{ resource.verifiedStatus || '待核验' }} · {{ regionText(resource.region) || '地域待补' }}</small></span><span class="review-arrow">›</span>
            </div>
            <div v-if="!reviewItems.length" class="empty compact-empty">当前没有待复核资源</div>
            <button class="link-button" @click="$emit('navigate','resources')">进入资源库复核 →</button>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { STAGES } from '../data.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true } })
defineEmits(['navigate', 'record'])

const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const visibleDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
const visibleResources = computed(() => props.state.resources.filter(r => !hideDemo.value || !r.isDemo))
const visibleDeals = computed(() => props.state.deals.filter(d => !hideDemo.value || !d.isDemo))
const visibleIntermediaries = computed(() => props.state.intermediaries.filter(i => !hideDemo.value || !i.isDemo))
const visibleMatches = computed(() => props.state.matches.filter(m => !hideDemo.value || !m.isDemo))

const todayStr = new Date().toISOString().slice(0, 10)
const dayOffset = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}
const weekEndStr = dayOffset(7)

const lowBudgetThreshold = computed(() => Number(props.state.settings?.lowBudgetThreshold ?? 100000))
const lowBudgetBasis = computed(() => props.state.settings?.lowBudgetBasis || 'monthly')
const lowBudgetBasisLabel = computed(() => lowBudgetBasis.value === 'total' ? '按合同总预算' : '按月折算预算')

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
      key: 'deal-' + deal.id,
      route: 'deal-detail',
      id: deal.id,
      title: deal.title,
      action: due ? (deal.nextStep || '推进撮合下一步') : '先确认截止时间（补充下一步期限）',
      due,
      dueLabel: !due ? '无截止' : due < todayStr ? '超期' : due === todayStr ? '今天' : due.slice(5).replace('-', '/'),
      budget: Number(demand?.budget) || 0,
      normalizedBudget: nb ?? Number(demand?.budget) ?? 0,
      lowBudget: isLowBudgetDemand(demand)
    })
  })
  visibleDemands.value.forEach(demand => {
    if (!['待核验', '需求确认中'].includes(demand.status)) return
    const due = demand.bidDeadline || ''
    const nb = normalizedBudget(demand)
    tasks.push({
      key: 'demand-' + demand.id,
      route: 'demand-detail',
      id: demand.id,
      title: `${demand.customerName}（线索）`,
      action: due ? `核验需求并推进匹配（${demand.status}）` : '先确认截止时间（领标/响应日待补）',
      due,
      dueLabel: !due ? '无截止' : due < todayStr ? '超期' : due === todayStr ? '今天' : due.slice(5).replace('-', '/'),
      budget: Number(demand.budget) || 0,
      normalizedBudget: nb ?? Number(demand.budget) ?? 0,
      lowBudget: isLowBudgetDemand(demand)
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
    const q = [...(r.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代')
    if (q?.validUntil) checkDate(q.validUntil, { key: 'rq-' + r.id, route: 'resources', id: r.id, title: `${r.supplierName} · 报价有效期`, detail: `有效至 ${q.validUntil} · ¥${q.amount || 0} ${q.unit || ''}` })
    if (r.stock?.validUntil) checkDate(r.stock.validUntil, { key: 'rs-' + r.id, route: 'resources', id: r.id, title: `${r.supplierName} · 库存确认有效期`, detail: `有效至 ${r.stock.validUntil}` })
  })
  visibleDeals.value.forEach(d => {
    if (d.status === '已关闭') return
    ;(d.quotes || []).filter(q => !q.supersededAt && q.status !== '已被新版本取代').forEach(q => {
      if (q.validUntil) checkDate(q.validUntil, { key: 'dq-' + q.id, route: 'deal-detail', id: d.id, title: `${d.title} · ${q.side === 'upstream' ? '上游' : '对客'}报价`, detail: `有效至 ${q.validUntil}` })
    })
  })
  return list.sort((a, b) => a.daysLeft - b.daysLeft)
})

const intentStats = computed(() => {
  const allCustomers = new Set()
  const quoteCustomers = new Set()
  const visitCustomers = new Set()
  const recordCustomer = (customerKey, ev) => {
    if (!ev || ['已取消', '客户取消'].includes(ev.status)) return
    allCustomers.add(customerKey)
    if (ev.type === '要报价') quoteCustomers.add(customerKey)
    if (ev.type === '看机房' || ev.type === '试机') visitCustomers.add(customerKey)
  }
  visibleDemands.value.forEach(d => {
    const key = d.customerName || d.id
    ;(d.intentEvents || []).forEach(ev => recordCustomer(key, ev))
  })
  visibleDeals.value.forEach(deal => {
    const d = props.state.demands.find(x => x.id === deal.demandId)
    const key = d?.customerName || deal.demandId || deal.id
    ;(deal.intentEvents || []).forEach(ev => recordCustomer(key, ev))
  })
  return { totalCustomers: allCustomers.size, quoteCustomers: quoteCustomers.size, visitOrTrialCustomers: visitCustomers.size }
})

const SETTLED_STATUSES = new Set(['已收付', '已收款', '已付清', '已支付', '已结清'])
const canSeeMoney = computed(() => ['me', 'boss'].includes(props.state.role))
const overdueFeeNodes = computed(() => visibleDeals.value.filter(d => d.status !== '已关闭').reduce((cnt, d) => {
  const nodes = d.fee?.nodes || []
  return cnt + nodes.filter(n => !SETTLED_STATUSES.has(n.status) && (n.status === '逾期' || (n.plannedAt && n.plannedAt < todayStr))).length
}, 0))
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
const netIncome = computed(() => canSeeNetIncome.value ? visibleDeals.value.filter(d => d.status !== '已关闭').reduce((sum, deal) => {
  try {
    return sum + Number(props.api.calculateProfit({ fee: deal.fee, intermediaryFees: deal.intermediaryFees, taxConfig: deal.taxConfigSnapshot || props.state.taxConfig, role: props.state.role }).netIncome || 0)
  } catch {
    return sum + Number(deal.profit?.netIncome || 0)
  }
}, 0) : 0)
const progress = computed(() => Math.min(100, Math.round(netIncome.value / target.value * 100)))

function money(value) { return Number.isFinite(Number(value)) ? '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '待测算' }
function stageName(stage) { return STAGES?.[stage] || '阶段 ' + (Number(stage) + 1) }
function isLateDeal(d) { return d.stage < 8 && d.status !== '已关闭' && d.nextStepDue && d.nextStepDue < todayStr }
function demandName(d) { return props.state.demands.find(x => x.id === d.demandId)?.customerName || '需求待关联' }
function resourceName(d) { return props.state.resources.find(x => x.id === d.primaryResourceId)?.modelText || props.state.resources.find(x => x.id === d.primaryResourceId)?.model || '资源待关联' }
function regionText(region) { if (!region) return ''; if (typeof region === 'string') return region; return [region.province, region.city, region.customTag].filter(Boolean).join(' / ') }
</script>

<style scoped>
.todo-row{display:flex;width:100%;align-items:center;gap:9px;padding:8px 2px;border:0;border-bottom:1px solid var(--line-soft);background:#fff;text-align:left}.todo-row>i{width:6px;height:6px;border-radius:50%;background:var(--amber)}.todo-row>i.late{background:var(--red)}
.todo-main{display:grid;gap:3px;flex:1}.todo-main strong{color:var(--ink);font-size:.88rem;font-weight:600}.todo-main small{color:var(--ink-3);font-size:.76rem}
.review-row{display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--line-soft);cursor:pointer}.review-icon{display:grid;width:20px;height:20px;place-items:center;border-radius:50%;background:var(--amber-soft);color:var(--amber);font-size:.76rem}.review-row>span:nth-child(2){display:grid;gap:3px;flex:1}.review-row strong{font-size:.85rem;font-weight:600}.review-row small{color:var(--ink-3);font-size:.75rem}.review-arrow{color:var(--ink-3)}
.mini-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.mini-metrics button{display:grid;gap:4px;padding:10px 8px;border:1px solid var(--line-soft);border-radius:6px;background:#F9FAFB;text-align:center}.mini-metrics strong{font-size:1.35rem;color:var(--ink);font-family:var(--font-mono)}.mini-metrics small{font-size:.75rem;color:var(--ink-3)}
.compact-empty{padding:16px}
tbody tr{cursor:pointer}
</style>
