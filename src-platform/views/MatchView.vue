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
            <div class="actions">
              <button v-if="excludedResources.length && !widened" class="link-button" type="button" @click="widened = true">查看被过滤的货源</button>
              <button v-if="selectedCompareIds.length >= 2" class="btn btn-sm btn-orange" type="button" @click="openCompareModal">生成 {{ selectedCompareIds.length }} 节点对比文案</button>
              <button v-if="selectedCompareIds.length" class="btn btn-sm" type="button" @click="selectedCompareIds = []">清空勾选</button>
            </div>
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
                  <label class="checkline" style="margin:0;gap:5px" title="勾选 2~5 个节点生成横向对比发客文案" @click.stop>
                    <input type="checkbox" :checked="selectedCompareIds.includes(item.resource.id)" @change="toggleCompare(item.resource.id)" />
                    <span class="small muted">对比</span>
                  </label>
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
                <strong class="num" :style="latestQuote(item.resource)?.status === '已过期' ? 'opacity:0.55;text-decoration:line-through' : ''">{{ latestQuote(item.resource)?.amount ? money(latestQuote(item.resource).amount) + ' ' + latestQuote(item.resource).unit : '待报价' }}</strong>
                <span v-if="latestQuote(item.resource)?.status === '已过期'" class="tag red">需重新核价</span>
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

    <div v-if="showCompareModal" class="modal-backdrop" @click.self="showCompareModal = false">
      <section class="modal-card" style="width:min(680px,calc(100% - 32px));max-height:90vh;overflow:auto" role="dialog" aria-modal="true" aria-label="多节点横向对比发客文案">
        <div class="card-h" style="padding:0 0 12px;border-bottom:1px dashed var(--line)">
          <b>多节点横向对比发客文案（已自动脱敏）</b>
          <button class="link-button" type="button" @click="showCompareModal = false">关闭</button>
        </div>
        <div style="display:grid;gap:8px;margin:12px 0">
          <div v-for="(res, idx) in compareResources" :key="res.id" style="display:grid;grid-template-columns:1fr 160px;gap:10px;align-items:center;padding:8px 10px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px solid var(--line-soft)">
            <div>
              <strong>节点 {{ String.fromCharCode(65 + idx) }} · {{ regionText(res.region) }}</strong>
              <div class="small muted">上游：{{ res.supplierName }} · 底价 {{ latestQuote(res)?.amount ? money(latestQuote(res).amount) + ' ' + latestQuote(res).unit : '待报价' }}</div>
            </div>
            <label class="field" style="margin:0">
              <span>对外报价（元）</span>
              <input v-model="comparePrices[res.id]" type="number" min="0" class="input" placeholder="一单一议" />
            </label>
          </div>
        </div>
        <label class="field">
          <span>脱敏对比文案预览（已隐藏所有上游名称、同行与底价）</span>
          <textarea :value="compareTextPreview" readonly class="textarea" style="min-height:190px"></textarea>
        </label>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showCompareModal = false">关闭</button>
          <button class="btn btn-pri" type="button" @click="copyCompareText">一键复制发微信</button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { computeSpreadHint } from '../data.js'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])

const demandId = ref('')
const widened = ref(false)
const quoteTarget = ref(null)
const selectedCompareIds = ref([])
const showCompareModal = ref(false)
const comparePrices = reactive({})
const hard = reactive({ model: true, quantity: true, region: true, invoice: true })

watch(demandId, () => { selectedCompareIds.value = [] })
const compareResources = computed(() => selectedCompareIds.value.map(id => props.state.resources.find(r => r.id === id)).filter(Boolean))
const compareTextPreview = computed(() => props.api.buildMultiNodeCompareText(compareResources.value, {
  demand: demand.value || {},
  customPrices: comparePrices,
  includeSpec: true
}))
function toggleCompare(id) {
  const idx = selectedCompareIds.value.indexOf(id)
  if (idx >= 0) {
    selectedCompareIds.value.splice(idx, 1)
  } else {
    if (selectedCompareIds.value.length >= 5) return emit('notify', '最多勾选 5 个节点进行对比')
    selectedCompareIds.value.push(id)
  }
}
function openCompareModal() {
  compareResources.value.forEach(r => {
    if (comparePrices[r.id] === undefined || comparePrices[r.id] === '') {
      comparePrices[r.id] = suggestedCustomerPrice(r)
    }
  })
  showCompareModal.value = true
}
async function copyCompareText() {
  const text = compareTextPreview.value
  if (!text) return
  try {
    await navigator.clipboard?.writeText(text)
    compareResources.value.forEach(r => {
      props.api.recordQuoteDispatch?.({
        customerName: demand.value?.customerName || '未指定客户',
        resourceName: r.supplierName || '',
        spec: r.modelText || r.model || '',
        price: comparePrices[r.id] === '' ? null : comparePrices[r.id],
        unit: latestQuote(r)?.unit || '元 / 台 / 月',
        invoiceType: latestQuote(r)?.invoiceType || r.invoiceType || '专票',
        channel: '多节点对比文案',
        isDemo: Boolean(r.isDemo || demand.value?.isDemo)
      })
    })
    emit('notify', '已复制脱敏多节点对比文案，并写入报价防串价日志')
    showCompareModal.value = false
  } catch {
    emit('notify', '复制失败，请在文本框手动复制')
  }
}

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
  else if ((!demandId.value || !rows.some(r => r.id === demandId.value)) && rows.length) demandId.value = rows[0].id
  else if (!rows.length) demandId.value = ''
}, { immediate: true })

function keyDimensions(rows) {
  const keep = new Set(['型号', '数量', '组网', '地域', '租期', '发票税率'])
  return (rows || []).filter(r => keep.has(r.dimension))
}
function latestQuote(resource) {
  return [...(resource?.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代') || null
}
function spreadHint(resource) {
  return computeSpreadHint(demand.value, resource)
}
function suggestedCustomerPrice(resource) {
  const q = latestQuote(resource)
  if (!q?.amount) return ''
  if (demand.value?.budget && demand.value?.machineCount && String(q.unit || '').replace(/\s+/g, '').includes('台/月')) {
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
.selected-demand small { color: var(--ink-2); font-size: .86rem; }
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
.dim-chip { padding: 3px 9px; border-radius: 999px; font-size: .86rem; border: 1px solid transparent; }
.dim-chip.ok { background: var(--teal-soft); color: var(--teal); }
.dim-chip.warn { background: var(--amber-soft); color: var(--amber); }
.dim-chip.bad { background: var(--red-soft); color: var(--red); }
.match-card-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 8px; border-top: 1px dashed var(--line-soft); flex-wrap: wrap; }
.empty-actions { display: flex; justify-content: center; gap: 8px; margin-top: 10px; }
@media (max-width: 960px) { .match-layout { grid-template-columns: 1fr; } .demand-panel { position: static; } .match-price-col { text-align: left; } }
</style>
