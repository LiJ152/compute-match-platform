<template>
  <section class="page">
    <div class="page-head">
      <div><h1>供需匹配</h1><p>先按硬条件筛选，再逐维比较并保存人工结论</p></div>
      <button class="btn" @click="$emit('navigate', 'demands')">返回需求库</button>
    </div>
    <div class="banner demo-banner"><b>匹配参考</b><span>系统只呈现字段对照与排除原因，不生成无依据的综合分数。库存待确认的资源只能作为候选。</span></div>
    <div class="match-layout">
      <aside class="card demand-panel">
        <div class="card-h"><b>选择需求</b><span>{{ visibleDemands.length }} 项</span></div>
        <div class="card-body">
          <label class="field">需求记录
            <select v-model="demandId" class="select">
              <option value="">选择需求</option>
              <option v-for="item in visibleDemands" :key="item.id" :value="item.id">{{ item.customerName }} · {{ item.customerBrand || item.brand || '' }} {{ item.modelText || item.model || item.serviceType }}</option>
            </select>
          </label>
          <template v-if="demand">
            <div class="selected-demand">
              <span class="tag blue">需求字段</span>
              <b>{{ demand.customerName }}</b>
              <small>{{ demand.serviceType }} · {{ demand.customerBrand || demand.brand || '' }} {{ demand.modelText || demand.model || '规格待补' }}</small>
              <small>数量 {{ demand.machineCount || demand.totalCards || '待补' }} · 租期 {{ demand.rentMonths || '待补' }} 个月</small>
              <small>地域 {{ regionSummary(demand) }} · 发票 {{ demand.invoiceRequirement || '待补' }}</small>
              <span v-if="demand.isDemo" class="demo-pill">演示数据</span>
            </div>
            <div class="section-title"><h2>硬条件</h2><span>直接影响候选资格</span></div>
            <label class="checkline"><input v-model="hard.model" type="checkbox" />要求型号或替代型号匹配</label>
            <label class="checkline"><input v-model="hard.quantity" type="checkbox" />要求资源数量覆盖需求</label>
            <label class="checkline"><input v-model="hard.region" type="checkbox" />排除地域明确拒绝项</label>
            <label class="checkline"><input v-model="hard.invoice" type="checkbox" />排除已知发票能力不符项</label>
            <div class="section-title"><h2>比较维度</h2><span>用于解释差异</span></div>
            <div class="dimension-options">
              <label v-for="dimension in dimensions" :key="dimension.key" class="checkline">
                <input v-model="soft[dimension.key]" type="checkbox" />{{ dimension.label }}
              </label>
            </div>
            <label class="checkline"><input v-model="widened" type="checkbox" />显示全部资源并查看硬条件排除原因</label>
          </template>
        </div>
      </aside>
      <div class="match-results">
        <section class="card">
          <div class="card-h">
            <b>候选资源逐维对照</b>
            <span>{{ eligibleResources.length }} 项符合硬条件 · {{ excludedResources.length }} 项已排除</span>
          </div>
          <div v-if="!demand" class="empty"><strong>先选择一条需求</strong>系统会对照资源字段并显示差异原因。</div>
          <template v-else-if="visibleResources.length">
            <div class="table-wrap">
              <table class="dims match-table">
                <thead>
                  <tr>
                    <th>资源 / 供应方</th>
                    <th v-if="soft.model">型号</th>
                    <th v-if="soft.quantity">数量覆盖</th>
                    <th v-if="soft.machine">单机卡数</th>
                    <th v-if="soft.term">租期</th>
                    <th v-if="soft.region">地域</th>
                    <th v-if="soft.delivery">交付</th>
                    <th v-if="soft.price">报价状态</th>
                    <th v-if="soft.invoice">发票税率</th>
                    <th v-if="soft.stock">库存</th>
                    <th v-if="soft.evidence">证据</th>
                    <th>结论 / 操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in visibleResources" :key="item.resource.id" :class="{ excluded: item.hardReasons.length }">
                    <td>
                      <button class="resource-link" @click="selectedResourceId = item.resource.id">{{ item.resource.supplierName || '供应方待补' }}</button>
                      <small>{{ item.resource.serviceType || '服务类型待补' }}</small>
                      <small v-if="item.hardReasons.length" class="text-red">排除：{{ item.hardReasons.join('、') }}</small>
                      <span v-if="item.resource.isDemo" class="tag amber">演示</span>
                    </td>
                    <td v-if="soft.model">{{ dimensionLabel(item.dimensions, '型号') }}</td>
                    <td v-if="soft.quantity">{{ dimensionLabel(item.dimensions, '数量') }}</td>
                    <td v-if="soft.machine">{{ dimensionLabel(item.dimensions, '单机卡数') }}</td>
                    <td v-if="soft.term">{{ dimensionLabel(item.dimensions, '租期') }}</td>
                    <td v-if="soft.region">{{ dimensionLabel(item.dimensions, '地域') }}</td>
                    <td v-if="soft.delivery">{{ dimensionLabel(item.dimensions, '交付') }}</td>
                    <td v-if="soft.price">{{ item.resource.quoteStatus || item.resource.quotes?.[0]?.status || '待报价' }}</td>
                    <td v-if="soft.invoice">{{ item.resource.quotes?.[0]?.invoiceType || item.resource.contractAndInvoice?.invoiceType || '待补' }}<template v-if="state.role==='boss'"> · {{ item.resource.quotes?.[0]?.taxRate ?? item.resource.contractAndInvoice?.taxRate ?? '待补' }}</template></td>
                    <td v-if="soft.stock">{{ item.resource.stockStatus || item.resource.stock?.status || '待确认' }}<small>{{ item.resource.stock?.confirmedAt || '确认时间待补' }}</small></td>
                    <td v-if="soft.evidence">{{ evidenceStatus(item.resource) }}</td>
                    <td>
                      <span class="tag" :class="tone(item.conclusion)">{{ item.conclusion }}</span>
                      <small>{{ item.diffReasons.join('；') || '未见已知差异' }}</small>
                      <div v-if="!item.hardReasons.length" class="row compact-actions">
                        <button class="link-button" @click="saveEvaluation(item)">保存评估</button>
                        <button class="link-button" @click="createDeal(item)">加入撮合单</button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <div v-else class="empty">
            <strong>没有符合条件的资源</strong>
            <span>可以先放宽硬条件，或补齐需求 / 资源资料后重新匹配。</span>
            <div class="row empty-actions">
              <button class="btn btn-sm" @click="widened = true">查看硬条件排除原因</button>
              <button class="btn btn-sm" @click="$emit('navigate', 'resources')">补充资源</button>
            </div>
          </div>
        </section>

        <section v-if="selectedResource" class="card selected-comparison">
          <div class="card-h"><b>{{ selectedResource.supplierName }} · 逐项差异</b><span v-if="selectedResource.isDemo" class="demo-pill">演示数据</span></div>
          <div class="card-body comparison-summary">
            <div v-for="row in selectedComparison.dimensions" :key="row.dimension" class="comparison-row">
              <b>{{ row.dimension }}</b><span>{{ row.conclusion }}</span><small>{{ row.note }}</small>
            </div>
            <div class="callout">库存确认时间与报价有效期分别核对。口头或公开来源仅列待核验，不能标记为已书面核验。</div>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])
const demandId = ref('')
const selectedResourceId = ref('')
const widened = ref(false)
const hard = reactive({ model: true, quantity: true, region: true, invoice: true })
const dimensions = [
  { key: 'model', label: '型号' }, { key: 'quantity', label: '数量' }, { key: 'machine', label: '单机卡数' },
  { key: 'term', label: '租期' }, { key: 'region', label: '地域' }, { key: 'delivery', label: '交付' },
  { key: 'price', label: '价格' }, { key: 'invoice', label: '发票税率' }, { key: 'stock', label: '库存' }, { key: 'evidence', label: '证据' }
]
const soft = reactive(Object.fromEntries(dimensions.map(item => [item.key, true])))
const visibleDemands = computed(() => props.state.demands.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const visibleResourcePool = computed(() => props.state.resources.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const demand = computed(() => props.state.demands.find(item => item.id === demandId.value))
const evaluatedResources = computed(() => demand.value ? visibleResourcePool.value.map(resource => evaluateResource(demand.value, resource)) : [])
const eligibleResources = computed(() => evaluatedResources.value.filter(item => !item.hardReasons.length))
const excludedResources = computed(() => evaluatedResources.value.filter(item => item.hardReasons.length))
const visibleResources = computed(() => widened.value ? evaluatedResources.value : eligibleResources.value)
const selectedResource = computed(() => props.state.resources.find(item => item.id === selectedResourceId.value))
const selectedComparison = computed(() => selectedResource.value && demand.value ? evaluateResource(demand.value, selectedResource.value) : { dimensions: [] })

watch(() => props.state.demands, rows => {
  if (!demandId.value && rows.length) demandId.value = rows[0].id
}, { immediate: true })
watch(demandId, () => { selectedResourceId.value = '' })

function normalizedRegion(value) {
  if (typeof value === 'string') return value
  return [value?.province, value?.city, value?.label].filter(Boolean).join(' ')
}
function regionSummary(item) {
  const region = item.regionAcceptance
  if (!region || region.mode === '未询问') return '待询问'
  if (region.mode === '接受全国') return '接受全国'
  const rules = region.rules || []
  return rules.map(rule => (rule.region || rule.city || rule.province || '地域') + ' ' + (rule.attitude || '')).join('、') || '按规则'
}
function evaluateResource(demandItem, resource) {
  const hardReasons = []
  const dimensionsResult = []
  const diffReasons = []
  const add = (dimension, conclusion, note) => {
    dimensionsResult.push({ dimension, conclusion, note })
    if (conclusion === '部分符合' || conclusion === '待补') diffReasons.push(dimension + '：' + note)
  }
  // 客户口径匹配：品牌比对 + 型号原话模糊匹配（芯片精确型号仍可选精化）
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '')
  const resourceModel = resource.model === '其他' ? (resource.customModel || '') : (resource.model || '')
  const demandBrandName = demandItem.customerBrand === '其他' ? (demandItem.customerBrandCustom || '') : (demandItem.customerBrand || demandItem.brand || '')
  const brandMatches = !demandBrandName || demandBrandName === resource.brand || demandBrandName === resource.machineBrand || norm(resource.machineBrandCustom).includes(norm(demandBrandName)) || norm(resource.brand).includes(norm(demandBrandName))
  const exactMatches = Boolean(demandItem.model) && (demandItem.model === resource.model || (demandItem.modelSubstitutable || []).includes(resource.model))
  const specText = demandItem.modelText || (demandItem.model === '其他' ? demandItem.customModel : '') || ''
  const resourceSpecText = [resource.modelText, resourceModel, resource.customModel, resource.machineBrand, resource.machineBrandCustom, resource.vram].filter(Boolean).join(' ')
  const tokens = norm(specText).match(/[a-z0-9]+/g) || []
  const textMatches = Boolean(specText) && (norm(resourceSpecText).includes(norm(specText)) || norm(specText).includes(norm(resourceModel)) || (tokens.length > 0 && tokens.every(t => norm(resourceSpecText).includes(t))))
  const hasSpec = Boolean(demandItem.model || specText)
  const modelMatches = brandMatches && (!hasSpec || exactMatches || textMatches)
  if (!modelMatches && hard.model) hardReasons.push(!brandMatches ? '品牌不匹配' : '型号不匹配')
  const demandLabel = [demandBrandName, specText || demandItem.model].filter(Boolean).join(' ')
  const resourceLabel = [resource.modelText || resourceModel || '待补', resource.machineBrand].filter(Boolean).join(' · ')
  add('型号', !hasSpec && !demandBrandName ? '待补资料' : modelMatches ? '符合' : '不符合', !hasSpec && !demandBrandName ? '需求品牌/型号待补' : modelMatches ? resourceLabel : '需求 ' + demandLabel + '，资源 ' + resourceLabel)

  const requiredQty = Number(demandItem.machineCount || demandItem.totalCards)
  const availableQty = Number(resource.rentableMachines || resource.rentableCards || resource.stock?.qty)
  const quantityMatches = !requiredQty || !availableQty || availableQty >= requiredQty
  if (requiredQty && availableQty && availableQty < requiredQty && hard.quantity) hardReasons.push('数量不足')
  add('数量', !requiredQty || !availableQty ? '待补' : quantityMatches ? '符合' : '不符合', !requiredQty ? '需求数量待补' : !availableQty ? '资源数量或库存待确认' : '需求 ' + requiredQty + '，资源 ' + availableQty)

  const cardMatch = !demandItem.cardsPerMachine || !resource.cardsPerMachine || Number(demandItem.cardsPerMachine) === Number(resource.cardsPerMachine)
  add('单机卡数', demandItem.cardsPerMachine == null || resource.cardsPerMachine == null ? '待补' : cardMatch ? '符合' : '部分符合', demandItem.cardsPerMachine == null || resource.cardsPerMachine == null ? '资料待补' : cardMatch ? String(resource.cardsPerMachine) + ' 卡/台' : '需求 ' + demandItem.cardsPerMachine + '，资源 ' + resource.cardsPerMachine)

  const termMatch = !demandItem.rentMonths || !resource.rentTerm || Number(demandItem.rentMonths) <= Number(resource.rentTerm)
  add('租期', !demandItem.rentMonths || !resource.rentTerm ? '待补' : termMatch ? '符合' : '部分符合', !demandItem.rentMonths || !resource.rentTerm ? '租期范围待补' : termMatch ? '需求租期在资源可租期内' : '租期范围需要确认')

  const resourceRegion = normalizedRegion(resource.region)
  const rules = demandItem.regionAcceptance?.rules || []
  const matchingRule = rules.find(rule => {
    const place = String(rule.region || rule.city || rule.province || '')
    return place && resourceRegion.includes(place)
  })
  const regionRejected = Boolean(matchingRule?.attitude === '拒绝')
  if (regionRejected && hard.region) hardReasons.push('客户拒绝该地域')
  add('地域', regionRejected ? '不符合' : matchingRule?.attitude === '有条件' ? '部分符合' : !resourceRegion ? '待补' : '符合', regionRejected ? (matchingRule.reason || matchingRule.quote || '客户规则为拒绝') : matchingRule?.attitude === '有条件' ? (matchingRule.reason || matchingRule.quote || '需满足地域条件') : resourceRegion || '地域待补')

  const delivery = resource.availableFrom || resource.stock?.confirmedAt
  add('交付', delivery ? '部分符合' : '待补', delivery ? '可根据时间字段进一步确认交付' : '交付时间待确认')

  const quote = (resource.quotes || []).find(item => item.status === '有效' && !item.supersededAt) || resource.quotes?.[0]
  add('价格', quote?.amount != null ? '部分符合' : '待补', quote?.amount != null ? String(quote.amount) + ' ' + (quote.unit || '') + ' · ' + (quote.status || '状态待核验') : '报价待补')

  const invoiceType = resource.contractAndInvoice?.invoiceType || quote?.invoiceType
  const invoiceMismatch = demandItem.invoiceRequirement === '专票' && invoiceType && invoiceType !== '专票'
  if (invoiceMismatch && hard.invoice) hardReasons.push('发票能力不符')
  add('发票税率', !invoiceType ? '待补' : invoiceMismatch ? '不符合' : '符合', !invoiceType ? '发票能力待补' : invoiceMismatch ? '需求专票，资源为' + invoiceType : invoiceType + ' · 税率待财务确认')

  const stock = resource.stockStatus || resource.stock?.status || '待确认'
  add('库存', stock === '可租' ? '符合' : '待补', stock + ' · 最近确认 ' + (resource.stock?.confirmedAt || '待补'))
  const proof = resource.verifiedStatus || '待核验'
  add('证据', proof === '已书面核验' ? '符合' : '待补', proof + ' · 库存与报价凭据分别确认')

  let conclusion = hardReasons.length ? '不符合' : diffReasons.some(item => item.includes('不符合')) ? '部分符合' : dimensionsResult.some(item => item.conclusion === '待补') ? '待补资料' : dimensionsResult.some(item => item.conclusion === '部分符合') ? '部分符合' : '符合'
  if (hardReasons.length) conclusion = '不符合'
  return { resource, hardReasons, dimensions: dimensionsResult, diffReasons, conclusion }
}
function dimensionLabel(rows, dimension) {
  const row = rows.find(item => item.dimension === dimension)
  return row ? row.conclusion + ' · ' + row.note : '不参与比较'
}
function evidenceStatus(resource) { return resource.verifiedStatus || '待核验' }
function tone(conclusion) { return conclusion === '符合' ? 'teal' : conclusion === '不符合' ? 'red' : conclusion === '部分符合' ? 'amber' : 'gray' }
function saveEvaluation(item) {
  try {
    props.api.saveMatch({ demandId: demand.value.id, resourceId: item.resource.id, hardFilterResult: item.hardReasons.length ? '不符合' : '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: item.dimensions.filter(row => row.conclusion === '待补').map(row => row.dimension), evaluatedAt: new Date().toISOString(), isDemo: item.resource.isDemo || demand.value.isDemo })
    emit('notify', '匹配评估已保存')
  } catch (error) { emit('notify', error.message) }
}
function createDeal(item) {
  try {
    const match = props.api.saveMatch({ demandId: demand.value.id, resourceId: item.resource.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: item.dimensions.filter(row => row.conclusion === '待补').map(row => row.dimension), isDemo: item.resource.isDemo || demand.value.isDemo })
    const deal = props.api.createDealFromMatch(match.id, { title: demand.value.customerName + ' · ' + (demand.value.modelText || demand.value.model || '算力需求'), primaryResourceId: item.resource.id, candidateResourceIds: [item.resource.id], isDemo: match.isDemo })
    emit('notify', '撮合单已创建并留下建单跟进')
    emit('navigate', 'deal-detail', deal.id)
  } catch (error) { emit('notify', error.message) }
}
</script>

<style scoped>
.demo-banner { display: flex; gap: 8px; margin-bottom: 12px; }
.match-layout { display: grid; grid-template-columns: 286px minmax(0,1fr); gap: 12px; align-items: start; }
.demand-panel { position: sticky; top: 70px; }
.selected-demand { display: grid; gap: 5px; margin-top: 12px; padding: 10px; border-radius: 7px; background: #f7f8fb; font-size: 10px; }
.selected-demand small { color: var(--ink-2); font-size: 9px; }
.section-title { margin: 12px 0 7px; }
.dimension-options { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 5px; }
.match-results { display: grid; gap: 12px; min-width: 0; }
.match-table { min-width: 1120px; }
.match-table td { font-size: 9px; white-space: normal; }
.match-table td small { display: block; margin-top: 4px; font-size: 9px; color: var(--ink-3); }
.match-table tr.excluded td { background: #fff8f7; }
.resource-link { padding: 0; border: 0; background: none; color: var(--brand); font-size: 10px; font-weight: 600; text-align: left; }
.compact-actions { gap: 8px; margin-top: 5px; }
.selected-comparison { min-height: 150px; }
.comparison-summary { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
.comparison-row { display: grid; grid-template-columns: 80px auto; gap: 4px 7px; padding: 7px; border-radius: 5px; background: #f8f9fb; font-size: 9px; }
.comparison-row small { grid-column: 1 / -1; color: var(--ink-2); }
.comparison-row b { color: var(--ink-2); }
.comparison-row span { color: var(--brand-ink); }
.comparison-summary .callout { grid-column: 1 / -1; }
.empty-actions { justify-content: center; margin-top: 10px; }
@media(max-width: 1399px) { .match-layout { grid-template-columns: 250px minmax(0,1fr); } .demand-panel { position: static; } }
</style>
