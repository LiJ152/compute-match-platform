<template>
  <section class="page">
    <div class="page-head">
      <div>
        <h1>快速配货</h1>
        <p>左边选客户，右边按卡型 / 数量 / 组网自动排好合适货源，一键出报价图或锁定建商机单。</p>
      </div>
      <button class="btn" type="button" @click="$emit('navigate', 'demands')">返回需求库</button>
    </div>

    <div class="match-layout">
      <aside class="card demand-panel">
        <div class="card-h"><b>选择要配货的客户</b><span>{{ visibleDemands.length }} 条</span></div>
        <div class="card-body">
          <label class="field">
            <span>客户需求</span>
            <select v-model="demandId" class="select">
              <option value="">选择客户需求</option>
              <option v-for="item in visibleDemands" :key="item.id" :value="item.id">
                {{ item.customerName }} · {{ item.modelText || item.model || item.serviceType }}
              </option>
            </select>
          </label>

          <template v-if="demand">
            <div class="selected-demand">
              <span class="tag blue">客户要什么</span>
              <b>{{ demand.customerName }}</b>
              <small>型号：{{ demand.modelText || demand.model || '规格待补' }}</small>
              <small>规模：{{ demand.machineCount ? demand.machineCount + ' 台' : '' }} {{ demand.totalCards ? `(${demand.totalCards} 卡)` : '' }}</small>
              <small>租期：{{ demand.rentMonths || '待补' }} 个月 · 预算 {{ demand.budget ? money(demand.budget) + '/' + (demand.budgetPeriod || '月') : '待补' }}</small>
              <small>组网：{{ demand.networkNeed || '待确认' }} · 发票：{{ demand.invoiceRequirement || '不限' }}</small>
            </div>

            <div class="section-title"><h2>筛选条件</h2></div>
            <label class="checkline"><input v-model="hard.model" type="checkbox" />卡型或替代型号匹配</label>
            <label class="checkline"><input v-model="hard.quantity" type="checkbox" />货源数量够覆盖客户需求</label>
            <label class="checkline"><input v-model="hard.region" type="checkbox" />排除客户明确拒绝的地域</label>
            <label class="checkline"><input v-model="hard.invoice" type="checkbox" />排除开票不符</label>
            <div class="divider"></div>
            <label class="checkline"><input v-model="widened" type="checkbox" />同时显示已排除的货源及原因</label>
          </template>
        </div>
      </aside>

      <div class="match-results">
        <div v-if="!demand" class="card empty">
          <strong>请先在左侧选择一条客户需求</strong>
          系统会自动对比全库货源，标出匹配度与参考价差空间。
        </div>

        <template v-else>
          <div class="match-summary-bar">
            <span>共找到 <b class="num text-teal">{{ eligibleResources.length }}</b> 批可配货源<template v-if="excludedResources.length">（已自动过滤 {{ excludedResources.length }} 批不符货源）</template></span>
            <button v-if="excludedResources.length && !widened" class="link-button" type="button" @click="widened = true">查看被过滤的货源</button>
          </div>

          <div v-if="!displayResources.length" class="card empty">
            <strong>暂无符合当前筛选条件的货源</strong>
            <span>可以放宽左侧筛选条件，或去货源库补充新货源。</span>
            <div class="row empty-actions">
              <button class="btn btn-sm" type="button" @click="widened = true">显示全部货源</button>
              <button class="btn btn-sm btn-pri" type="button" @click="$emit('navigate', 'resources')">去货源库</button>
            </div>
          </div>

          <article
            v-for="item in displayResources"
            :key="item.resource.id"
            class="card match-card"
            :class="{ excluded: item.hardReasons.length }"
          >
            <div class="match-card-head">
              <div>
                <div class="match-title-row">
                  <b>{{ item.resource.supplierName || '未命名机房' }}</b>
                  <span class="tag" :class="item.resource.sourceTier === '同行转介' ? 'purple' : 'gray'">
                    {{ sourceTierText(item.resource) }}
                  </span>
                  <span class="tag" :class="tone(item.conclusion)">{{ item.conclusion }}</span>
                </div>
                <div class="match-sub">
                  {{ item.resource.modelText || item.resource.model || '型号待补' }}
                  · 可租 {{ item.resource.rentableMachines || 0 }} 台（{{ item.resource.cardsPerMachine || 8 }} 卡/台）
                  · {{ regionText(item.resource.region) }}
                </div>
              </div>
              <div class="match-price-col">
                <span class="muted small">上游底价</span>
                <strong class="num">{{ latestQuote(item.resource)?.amount ? money(latestQuote(item.resource).amount) + ' ' + latestQuote(item.resource).unit : '待报价' }}</strong>
                <small v-if="spreadHint(item.resource)" class="text-teal">{{ spreadHint(item.resource) }}</small>
              </div>
            </div>

            <div v-if="item.hardReasons.length" class="banner red" style="padding:7px 10px;font-size:.8rem">
              已排除原因：{{ item.hardReasons.join('、') }}
            </div>

            <div class="dim-chips">
              <span
                v-for="d in keyDimensions(item.dimensions)"
                :key="d.dimension"
                class="dim-chip"
                :class="d.conclusion === '符合' ? 'ok' : d.conclusion === '不符合' ? 'bad' : 'warn'"
                :title="d.note"
              >
                {{ d.dimension }}：{{ d.conclusion }}
              </span>
            </div>

            <div class="match-card-foot">
              <small class="muted">{{ item.diffReasons.join('；') || '核心条件均满足，可直接报客或安排试机' }}</small>
              <div class="actions">
                <button class="btn btn-sm" type="button" @click="openQuoteModal(item.resource)">先发报价图</button>
                <button v-if="existingDealsForDemand.length" class="btn btn-sm" type="button" @click="attachToExistingDeal(item)">并入已有商机</button>
                <button class="btn btn-sm btn-orange" type="button" @click="createDeal(item)">锁定推进 → 建商机单</button>
              </div>
            </div>
          </article>
        </template>
      </div>
    </div>

    <CustomerQuoteModal
      v-if="quoteTarget"
      :resource="quoteTarget"
      :demand="demand || {}"
      :initial-price="suggestedCustomerPrice(quoteTarget)"
      :initial-unit="latestQuote(quoteTarget)?.unit || '元 / 台 / 月'"
      :initial-invoice="latestQuote(quoteTarget)?.invoiceType || quoteTarget.invoiceType || '专票'"
      :initial-valid-until="latestQuote(quoteTarget)?.validUntil || ''"
      @close="quoteTarget = null"
      @notify="$emit('notify', $event)"
    />
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])

const demandId = ref('')
const widened = ref(false)
const quoteTarget = ref(null)
const hard = reactive({ model: true, quantity: true, region: true, invoice: true })

const visibleDemands = computed(() => props.state.demands.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const visibleResourcePool = computed(() => props.state.resources.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const demand = computed(() => props.state.demands.find(item => item.id === demandId.value))

const evaluatedResources = computed(() => {
  if (!demand.value) return []
  const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }
  return visibleResourcePool.value
    .map(resource => props.api.evaluateMatch(demand.value, resource, hard, props.state.role))
    .sort((a, b) => (a.hardReasons.length - b.hardReasons.length) || ((rank[a.conclusion] ?? 9) - (rank[b.conclusion] ?? 9)))
})
const eligibleResources = computed(() => evaluatedResources.value.filter(item => !item.hardReasons.length))
const excludedResources = computed(() => evaluatedResources.value.filter(item => item.hardReasons.length))
const displayResources = computed(() => widened.value ? evaluatedResources.value : eligibleResources.value)
const existingDealsForDemand = computed(() => demand.value ? props.state.deals.filter(d => d.demandId === demand.value.id && d.status !== '已关闭') : [])

watch([() => props.selectedId, visibleDemands], ([sid, rows]) => {
  if (sid && rows.some(r => r.id === sid)) demandId.value = sid
  else if (!demandId.value && rows.length) demandId.value = rows[0].id
}, { immediate: true })

function keyDimensions(rows) {
  const keep = new Set(['型号', '数量', '组网', '地域', '租期', '发票税率'])
  return (rows || []).filter(r => keep.has(r.dimension))
}
function latestQuote(resource) {
  return [...(resource?.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代') || resource?.quotes?.[resource.quotes.length - 1]
}
function spreadHint(resource) {
  const q = latestQuote(resource)
  if (!q?.amount || !demand.value?.budget) return ''
  const machines = Number(demand.value.machineCount) || (Number(demand.value.totalCards) && resource.cardsPerMachine ? Math.ceil(demand.value.totalCards / resource.cardsPerMachine) : 1)
  if (q.unit?.includes('台 / 月') && demand.value.budgetPeriod !== '总额') {
    const upTotal = Number(q.amount) * Math.max(1, machines)
    const diff = Number(demand.value.budget) - upTotal
    if (diff > 0) return `参考月毛利空间约 ${money(diff)}（按客户月预算粗算）`
    if (diff < 0) return `超出客户月预算约 ${money(Math.abs(diff))}`
  }
  return ''
}
function suggestedCustomerPrice(resource) {
  const q = latestQuote(resource)
  if (!q?.amount) return ''
  if (demand.value?.budget && demand.value?.machineCount && q.unit?.includes('台 / 月')) {
    return Math.round(Number(demand.value.budget) / Math.max(1, Number(demand.value.machineCount)))
  }
  return q.amount
}
function openQuoteModal(resource) { quoteTarget.value = resource }
function sourceTierText(r) {
  if (r.sourceTier === '同行转介' && r.intermediaryId) {
    const name = props.state.intermediaries.find(i => i.id === r.intermediaryId)?.name
    if (name) return `同行 · ${name}`
  }
  return r.sourceTier || '一手直签'
}
function regionText(r) {
  if (!r) return '地域待补'
  if (typeof r === 'string') return r
  return [r.province, r.city].filter(Boolean).join(' ') || '地域待补'
}
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) }
function tone(conclusion) { return conclusion === '符合' ? 'teal' : conclusion === '不符合' ? 'red' : conclusion === '部分符合' ? 'amber' : 'gray' }

function attachToExistingDeal(item) {
  const target = existingDealsForDemand.value[0]
  if (!target) return createDeal(item)
  try {
    const match = props.api.saveMatch({ demandId: demand.value.id, resourceId: item.resource.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(item.resource.isDemo || demand.value.isDemo) })
    props.api.attachResourceToDeal(target.id, item.resource.id, match.id)
    emit('notify', `已将 ${item.resource.supplierName} 并入商机单：${target.title}`)
  } catch (error) { emit('notify', error.message) }
}
function createDeal(item) {
  try {
    const match = props.api.saveMatch({ demandId: demand.value.id, resourceId: item.resource.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(item.resource.isDemo || demand.value.isDemo) })
    const deal = props.api.createDealFromMatch(match.id, { title: demand.value.customerName + ' · ' + (demand.value.modelText || demand.value.model || '算力需求'), primaryResourceId: item.resource.id, candidateResourceIds: [item.resource.id], isDemo: Boolean(match.isDemo) })
    emit('notify', '已锁定货源并创建商机单')
    emit('navigate', 'deal-detail', deal.id)
  } catch (error) { emit('notify', error.message) }
}
</script>

<style scoped>
.match-layout { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 14px; align-items: start; }
.demand-panel { position: sticky; top: 80px; }
.selected-demand { display: grid; gap: 5px; margin-top: 12px; padding: 10px 12px; border: 1px dashed var(--line); border-radius: var(--r-sm); background: var(--surface-soft); font-size: .8rem; }
.selected-demand small { color: var(--ink-2); font-size: .76rem; }
.match-results { display: grid; gap: 12px; min-width: 0; }
.match-summary-bar { display: flex; align-items: center; justify-content: space-between; font-size: .85rem; color: var(--ink-2); }
.match-card { display: grid; gap: 10px; padding: 16px; }
.match-card.excluded { opacity: 0.78; background: var(--surface-soft); }
.match-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.match-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.match-title-row b { font-size: .98rem; color: var(--ink); }
.match-sub { margin-top: 4px; font-size: .82rem; color: var(--ink-2); }
.match-price-col { display: grid; gap: 2px; text-align: right; }
.match-price-col strong { font-size: 1.08rem; color: var(--brand-ink); }
.dim-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.dim-chip { padding: 3px 9px; border-radius: 999px; font-size: .75rem; border: 1px solid transparent; }
.dim-chip.ok { background: var(--teal-soft); color: var(--teal); }
.dim-chip.warn { background: var(--amber-soft); color: var(--amber); }
.dim-chip.bad { background: var(--red-soft); color: var(--red); }
.match-card-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 8px; border-top: 1px dashed var(--line-soft); flex-wrap: wrap; }
.empty-actions { display: flex; justify-content: center; gap: 8px; margin-top: 10px; }
@media (max-width: 960px) { .match-layout { grid-template-columns: 1fr; } .demand-panel { position: static; } .match-price-col { text-align: left; } }
</style>
