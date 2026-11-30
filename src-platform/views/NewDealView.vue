<template>
  <section class="page">
    <div class="page-head">
      <div><button class="link-button" @click="$emit('navigate', 'deals')">‹ 返回商机看板</button><h1>新建商机</h1><p>需求 → 候选货源 → 基本信息 → 报价 → 服务费 → 同行返佣</p></div>
      <div class="page-head-actions"><span v-if="savedAt" class="small muted">草稿已保存 {{ savedAt }}</span><span v-if="missing.length" class="tag amber">{{ missing.length }} 项待补</span><span v-if="selectedDemand?.isDemo" class="demo-pill">演示数据</span></div>
    </div>
    <div class="wizard-grid">
      <div class="wizard-main">
        <div class="steps6 card">
          <button v-for="(step, index) in steps" :key="step" class="wizard-step" :class="{ active: currentStep === index, done: currentStep > index }" @click="currentStep = index">
            <b>{{ index + 1 }}</b><span>{{ step }}</span>
          </button>
        </div>

        <section v-if="currentStep === 0" class="card">
          <div class="card-h"><b>1. 选择需求</b><span>{{ visibleDemands.length }} 条需求记录</span></div>
          <div class="card-body">
            <input v-model="demandSearch" class="input search-input" placeholder="搜索客户或型号" />
            <div class="choice-list">
              <label v-for="item in filteredDemands" :key="item.id" class="choice-card" :class="{ selected: draft.demandId === item.id }">
                <input v-model="draft.demandId" type="radio" :value="item.id" />
                <span class="choice-main"><b>{{ item.customerName }}</b><small>{{ modelText(item) }} · {{ regionLabel(item.region) || '地域待询问' }}</small></span>
                <span class="choice-meta"><span>预算 {{ formatBudget(item.budget, item.budgetPeriod) }}</span><small>{{ item.bidDeadline || '无截止时间' }}</small></span>
                <span class="tag" :class="item.status === '需求确认中' ? 'teal' : 'amber'">{{ item.status }}</span>
                <span v-if="item.isDemo" class="tag amber">演示</span>
              </label>
              <div v-if="!filteredDemands.length" class="empty"><strong>没有可选需求</strong><button class="btn btn-sm" @click="$emit('navigate','demands')">先录入需求</button></div>
            </div>
          </div>
        </section>

        <section v-else-if="currentStep === 1" class="card">
          <div class="card-h"><b>2. 选择候选货源</b><span>允许多选，不表示库存已确认（{{ sortedResources.length }} 条可选）</span></div>
          <div class="card-body">
            <input v-model="resourceSearch" class="input search-input" style="margin-bottom:10px" placeholder="搜索供应商、型号、地域或服务类型" />
            <div v-for="resource in sortedResources" :key="resource.id" class="choice-card resource-choice">
              <label class="choice-check">
                <input v-model="draft.candidateResourceIds" type="checkbox" :value="resource.id" />
                <span class="choice-main"><b>{{ resource.supplierName || '供应方待补' }} · {{ modelText(resource) }}</b><small>{{ resource.serviceType }} · {{ regionLabel(resource.region) || '地域待补' }}</small></span>
              </label>
              <span class="tag" :class="resource.verifiedStatus === '已书面核验' ? 'teal' : 'amber'">{{ resource.verifiedStatus || '待核验' }}</span>
              <span class="tag amber">{{ resource.stockStatus || '待确认' }}</span>
              <small>可租 {{ resource.rentableMachines ?? '待补' }} 台 · 报价 {{ resource.quoteStatus || resource.quotes?.[0]?.status || '待报价' }}</small>
            </div>
            <div class="callout">库存待确认的货源可以作为候选，需要书面确认后再判断可交付状态。</div>
          </div>
        </section>

        <section v-else-if="currentStep === 2" class="card">
          <div class="card-h"><b>3. 撮合单基本信息</b><span>缺项可先保存草稿</span></div>
          <div class="card-body">
            <div class="form-grid">
              <label class="field span-2">撮合单标题<input v-model="draft.title" class="input" placeholder="例如：某客户 · H200 整机租赁" /></label>
              <label class="field">需求方<input :value="selectedDemand?.customerName || '请先选择需求'" class="input" disabled /></label>
              <label class="field">资源规模<input v-model="draft.scale" class="input" placeholder="2 台 × 36 个月" /></label>
              <label class="field">合同数量（台/份）<input v-model="draft.quantity" class="input" type="number" min="1" step="1" placeholder="按需求自动折算" /></label>
              <label class="field">当前阶段<select v-model.number="draft.stage" class="select"><option v-for="(stage,index) in stages" :key="stage" :value="index">{{ stage }}</option></select></label>
              <label class="field">负责人<input v-model="draft.owner" class="input" placeholder="当前商务负责人" /></label>
              <label class="field">下一步期限<input v-model="draft.nextStepDue" class="input" type="date" /></label>
              <label class="field span-2">下一步行动<input v-model="draft.nextStep" class="input" placeholder="明确下一项需要完成的跟进" /></label>
              <label class="field">直签需求方主体<input v-model="draft.customerEntity" class="input" placeholder="待补" /></label>
              <label class="field">直签供给方主体<input v-model="draft.supplierEntity" class="input" placeholder="待补" /></label>
            </div>
          </div>
        </section>

        <section v-else-if="currentStep === 3" class="card">
          <div class="card-h"><b>4. 分别记录供给报价与对客报价</b><span>每次保存都会新增版本</span></div>
          <div class="card-body">
            <div class="quote-edit">
              <h3>上游报价</h3>
              <QuoteFormFields v-model="draft.upstream" :can-see-tax="state.role === 'boss'" />
            </div>
            <div class="divider"></div>
            <div class="quote-edit">
              <h3>对客报价</h3>
              <QuoteFormFields v-model="draft.customer" :can-see-tax="state.role === 'boss'" />
            </div>
            <div v-if="isPriceInverted" class="banner red">对客报价低于上游报价，请重新核对金额或计价单位。</div>
          </div>
        </section>

        <section v-else-if="currentStep === 4" class="card">
          <div class="card-h"><b>5. 平台服务费</b><span>平台另签服务合同并单列居间服务费</span></div>
          <div class="card-body">
            <div class="form-grid cols-3">
              <label class="field">服务费金额<input v-model="draft.fee.amount" class="input" type="number" min="0" step="0.01" /></label>
              <label class="field">单位<select v-model="draft.fee.unit" class="select"><option value="">待补</option><option v-for="u in FEE_UNITS" :key="u">{{ u }}</option></select></label>
              <label class="field">付款方<select v-model="draft.fee.payer" class="select"><option>客户</option><option>上游</option><option>双方</option></select></label>
              <label class="field">价格模式<select v-model="draft.fee.priceMode" class="select"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
              <label v-if="state.role === 'boss'" class="field">税率 %（待财务确认）<input v-model="draft.fee.taxRate" class="input" type="number" min="0" step="0.01" /></label>
              <label class="field">发票类型<select v-model="draft.fee.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>对方无需</option></select></label>
              <label class="field">服务费状态<select v-model="draft.fee.status" class="select"><option>未约定</option><option>已约定·待结算</option><option>部分结算</option><option>已结清</option><option>异常·争议</option></select></label>
            </div>
            <div class="section-title"><h2>结算节点</h2><button class="btn btn-sm" @click="addFeeNode">添加节点</button></div>
            <div v-for="(node, index) in draft.fee.nodes" :key="node.id" class="node-row">
              <b>节点 {{ index + 1 }}</b>
              <input v-model="node.name" class="input" placeholder="款项名称" />
              <input v-model="node.plannedAt" class="input" type="date" />
              <input v-model="node.amount" class="input" type="number" min="0" step="0.01" placeholder="含税金额" />
              <button class="link-button" @click="draft.fee.nodes.splice(index,1)">移除</button>
            </div>
            <div v-if="!draft.fee.nodes.length" class="callout">还没有结算节点。可按约定增加收款日期、金额和开票状态。</div>
          </div>
        </section>

        <section v-else class="card">
          <div class="card-h"><b>6. 同行返佣</b><span>一单可登记 0..n 家</span></div>
          <div class="card-body">
            <label class="checkline"><input v-model="draft.skipIntermediaries" type="checkbox" />本单暂不登记同行返佣</label>
            <template v-if="!draft.skipIntermediaries">
              <div v-for="(entry, index) in draft.intermediaryFees" :key="entry.key" class="intermediary-edit">
                <div class="between"><b>同行 {{ index + 1 }}</b><button class="link-button red" @click="draft.intermediaryFees.splice(index,1)">移除</button></div>
                <div class="form-grid cols-3">
                  <label class="field">合作同行<select v-model="entry.intermediaryId" class="select"><option value="">选择合作同行</option><option v-for="item in visibleIntermediaries" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
                  <label class="field">角色<select v-model="entry.role" class="select"><option>渠道</option><option>居间</option><option>介绍</option></select></label>
                  <label class="field">金额<input v-model="entry.amount" class="input" type="number" min="0" step="0.01" /></label>
                  <label class="field">计费方式<select v-model="entry.method" class="select"><option>固定</option><option>比例</option><option>阶梯</option></select></label>
                  <label class="field">票种<select v-model="entry.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
                  <label class="field">付款方<select v-model="entry.payer" class="select"><option>平台</option><option>上游</option><option>客户</option></select></label>
                  <label class="field">税点承担方<select v-model="entry.taxBearer" class="select"><option value="中介">同行</option><option value="平台">平台</option></select></label>
                  <label v-if="state.role === 'boss'" class="field">同行税点 %（待确认）<input v-model="entry.pointRate" class="input" type="number" min="0" step="0.01" /></label>
                  <label class="field">报备日期<input v-model="entry.reportAt" class="input" type="date" /></label>
                  <label class="field">保护期（天）<input v-model="entry.protectionDays" class="input" type="number" min="0" /></label>
                </div>
              </div>
              <button class="btn btn-sm" @click="addIntermediary">添加同行返佣</button>
            </template>
            <div class="section-title"><h2>建单前检查</h2></div>
            <div v-for="item in checklist" :key="item.label" class="check-item">
              <span class="tag" :class="item.ok ? 'teal' : 'amber'">{{ item.ok ? '已填写' : '待补' }}</span>{{ item.label }}
            </div>
          </div>
        </section>

        <div class="sticky-actions">
          <span class="small muted">保存后会创建建单跟进和下一步待办。演示数据将保持醒目标记。</span>
          <div class="actions">
            <button class="btn" @click="$emit('navigate', 'deals')">取消</button>
            <button v-if="currentStep > 0" class="btn" @click="currentStep--">上一步</button>
            <button v-if="currentStep < steps.length - 1" class="btn btn-pri" @click="currentStep++">下一步</button>
            <button class="btn" @click="save(false)">保存草稿</button>
            <button class="btn btn-pri" style="white-space:nowrap" @click="save(true)">保存并进入详情</button>
          </div>
        </div>
      </div>

      <aside class="card calc-panel">
        <div class="card-h"><b>收益测算</b><span class="tag amber">待财务确认参数</span></div>
        <div class="card-body">
          <div class="calc-row"><span>合同额（估算）</span><b>{{ money(profit.contractGrossAmount) }}</b></div>
          <div class="calc-row"><span>服务费（含税）</span><b>{{ money(draft.fee.amount) }}</b></div>
          <div class="calc-row"><span>服务费不含税</span><b>{{ money(profit.serviceFeeNetAmount) }}</b></div>
          <div class="calc-row"><span>同行净成本</span><b>{{ money(profit.intermediaryCostsAmount) }}</b></div>
          <div v-if="state.role === 'boss'" class="calc-row"><span>预计税后净收入</span><b class="text-teal">{{ money(profit.netIncome) }}</b></div>
          <div class="small muted">金额按定点数计算，报价与服务费税率随单据留存快照。</div>
          <div v-if="draft.intermediaryFees.length && (feeRatio * 100) > intermediaryLimitPercent" class="banner red">同行返佣占服务费比例超过 {{ intermediaryLimitPercent }}% 默认阈值，请复核。</div>
          <div v-if="isPriceInverted" class="banner red">对客报价低于上游报价</div>
          <div v-if="state.role === 'boss'" class="divider"></div>
          <div v-if="state.role === 'boss'" style="display:grid;gap:6px">
            <b style="font-size:.82rem">谈单利润反推</b>
            <label class="field">客户还价单价（元）<input v-model.number="reverseForm.targetCustomerPrice" class="input" type="number" min="0" step="100" /></label>
            <label class="field">保底税后净利（元）<input v-model.number="reverseForm.minNetIncome" class="input" type="number" min="0" step="100" /></label>
            <template v-if="reverseResult">
              <div class="calc-row"><span>最低服务费</span><b>{{ money(reverseResult.requiredServiceFeeGrossAmount) }}</b></div>
              <div class="calc-row"><span>上游最高可接</span><b class="text-teal">{{ money(reverseResult.maxAcceptableUpstreamPrice) }}</b></div>
            </template>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { deriveContractQuantity, FEE_UNITS } from '../data.js'
import QuoteFormFields from '../components/QuoteFormFields.vue'
function regionLabel(value){if(typeof value==='string')return value;if(!value||typeof value!=='object')return'';return [value.province,value.city,value.customTag,value.label].filter(Boolean).join(' / ')}
function modelText(item){const brand=item?.customerBrand==='其他'?(item?.customerBrandCustom||''):(item?.customerBrand||item?.machineBrand||item?.brand||'');const spec=item?.modelText||(item?.model==='其他'?(item?.customModel||'其他型号'):item?.model);return [brand,spec].filter(Boolean).join(' ')||item?.serviceType||'规格待补'}

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])
const route = useRoute()
const steps = ['需求', '候选货源', '基本信息', '报价', '服务费', '同行返佣']
const stages = ['有需求', '找货源', '上游报价', '报给下游', '试机/看机房', '谈判', '签约', '交付', '服务费结算']
const currentStep = ref(0)
const demandSearch = ref('')
const resourceSearch = ref('')
const savedAt = ref('')
const demandTaxRate = computed(() => {
  if (/卡时|卡月|智算/.test(selectedDemand.value?.serviceType || '')) return props.state.taxConfig.defaults.computeService
  if (/机柜/.test(selectedDemand.value?.serviceType || '')) return props.state.taxConfig.defaults.cabinetRental
  return props.state.taxConfig.defaults.serverRental
})
const draft = reactive({
  dealId: '', followUpSaved: false, upstreamSavedSignature: '', customerSavedSignature: '',
  demandId: '', candidateResourceIds: [], title: '', scale: '', quantity: '', owner: '当前用户', stage: 0, nextStep: '', nextStepDue: '',
  customerEntity: '', supplierEntity: '', skipIntermediaries: false,
  upstream: { amount: '', unit: '', priceMode: '含税', taxRate: 13, invoiceType: '待补', validUntil: '', sourceType: '人工确认', changeReason: '' },
  customer: { amount: '', unit: '', priceMode: '含税', taxRate: 13, invoiceType: '待补', validUntil: '', sourceType: '人工确认', changeReason: '' },
  fee: { amount: '', unit: '', payer: '客户', priceMode: '含税', taxRate: 6, invoiceType: '待补', status: '未约定', nodes: [] },
  intermediaryFees: []
})
const selectedDemand = computed(() => props.state.demands.find(item => item.id === draft.demandId))
const visibleDemands = computed(() => props.state.demands.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const visibleIntermediaries = computed(() => (props.state.intermediaries || []).filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const visibleResources = computed(() => props.state.resources.filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const sortedResources = computed(() => {
  const kw = resourceSearch.value.trim().toLowerCase()
  const list = visibleResources.value.filter(r => !kw || [r.supplierName, modelText(r), regionLabel(r.region), r.serviceType].join(' ').toLowerCase().includes(kw))
  const dem = selectedDemand.value
  const evalFn = props.api.evaluateMatch
  return list.slice().sort((a, b) => {
    const aSel = draft.candidateResourceIds.includes(a.id) ? 1 : 0
    const bSel = draft.candidateResourceIds.includes(b.id) ? 1 : 0
    if (aSel !== bSel) return bSel - aSel
    if (dem && typeof evalFn === 'function') {
      const sa = Number(evalFn(dem, a)?.score || 0)
      const sb = Number(evalFn(dem, b)?.score || 0)
      if (sa !== sb) return sb - sa
    }
    return 0
  })
})
const filteredDemands = computed(() => visibleDemands.value.filter(item => !demandSearch.value || [item.customerName, item.modelText, item.model, item.region?.city].join(' ').toLowerCase().includes(demandSearch.value.trim().toLowerCase())))
const missing = computed(() => [
  ['需求', Boolean(draft.demandId)], ['标题', Boolean(draft.title.trim())], ['资源规模', Boolean(draft.scale.trim())],
  ['下一步期限', Boolean(draft.nextStepDue)], ['下一步行动', Boolean(draft.nextStep.trim())]
].filter(item => !item[1]).map(item => item[0]))
const resolvedQuantity = computed(() => deriveContractQuantity(selectedDemand.value, draft.quantity))
const reverseForm = reactive({ targetCustomerPrice: 0, minNetIncome: 0 })
const reverseResult = computed(() => {
  if (!(Number(reverseForm.targetCustomerPrice) > 0) && !(Number(reverseForm.minNetIncome) > 0)) return null
  try {
    return props.api.reverseCalculateDeal?.({
      targetCustomerPrice: Number(reverseForm.targetCustomerPrice) || 0,
      minNetIncome: Number(reverseForm.minNetIncome) || 0,
      unitCount: resolvedQuantity.value,
      rentMonths: selectedDemand.value?.rentMonths || 1,
      serviceFeeTaxRate: Number(draft.fee.taxRate) || props.state.taxConfig.defaults.brokerage || 6,
      intermediaries: draft.skipIntermediaries ? [] : draft.intermediaryFees.map(entry => ({
        payer: entry.payer,
        taxBearer: entry.taxBearer,
        invoiceType: entry.invoiceType,
        pointRate: Math.max(0, Number(entry.pointRate) || 0),
        fee: { amount: Math.max(0, Number(entry.amount) || 0), method: entry.method, priceMode: '含税', invoiceType: entry.invoiceType, taxBearer: entry.taxBearer }
      })),
      taxConfig: props.state.taxConfig
    }) || null
  } catch {
    return null
  }
})
const profit = computed(() => {
  const rawFeeTaxRate = draft.fee.taxRate === '' || draft.fee.taxRate == null ? props.state.taxConfig.defaults.brokerage : Number(draft.fee.taxRate)
  const feeTaxRate = Number.isFinite(rawFeeTaxRate) && rawFeeTaxRate >= 0 ? rawFeeTaxRate : props.state.taxConfig.defaults.brokerage
  return props.api.calculateProfit({
    serviceFee: { ...draft.fee, amount: Math.max(0, Number(draft.fee.amount) || 0), taxRate: feeTaxRate },
    intermediaries: draft.skipIntermediaries ? [] : draft.intermediaryFees.map(entry => ({
      payer: entry.payer,
      taxBearer: entry.taxBearer,
      invoiceType: entry.invoiceType,
      pointRate: Math.max(0, Number(entry.pointRate) || 0),
      fee: { amount: Math.max(0, Number(entry.amount) || 0), method: entry.method, priceMode: '含税', taxRate: props.state.intermediaries.find(item => item.id === entry.intermediaryId)?.defaultTaxRate ?? undefined, invoiceType: entry.invoiceType, taxBearer: entry.taxBearer }
    })),
    taxConfig: props.state.taxConfig,
    contract: { unitPrice: Math.max(0, Number(draft.customer.amount) || 0), quantity: resolvedQuantity.value, rentMonths: selectedDemand.value?.rentMonths || 1 }
  })
})
const intermediaryLimitPercent = computed(() => {
  const raw = Number(props.state.taxConfig?.intermediaryLimitRatio ?? 60)
  return raw > 1 ? raw : raw * 100
})
const isPriceInverted = computed(() => {
  const custAmt = Number(draft.customer.amount)
  const upAmt = Number(draft.upstream.amount)
  if (!custAmt || !upAmt) return false
  const custUnit = draft.customer.unit || ''
  const upUnit = draft.upstream.unit || ''
  if (custUnit && upUnit && custUnit !== upUnit) return false
  return custAmt < upAmt
})
const feeRatio = computed(() => Number(draft.fee.amount) ? draft.intermediaryFees.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) / Number(draft.fee.amount) : 0)
const checklist = computed(() => [
  { label: '选择需求', ok: Boolean(draft.demandId) },
  { label: '至少选择一个候选货源', ok: draft.candidateResourceIds.length > 0 },
  { label: '撮合标题与资源规模', ok: Boolean(draft.title.trim() && draft.scale.trim()) },
  { label: '下一步期限与行动', ok: Boolean(draft.nextStepDue && draft.nextStep.trim()) },
  { label: '报价与服务费按确认情况填写', ok: Boolean(draft.upstream.amount || draft.customer.amount || draft.fee.amount) }
])

watch(selectedDemand, item => {
  if (!item) return
  if (!draft.title) draft.title = item.customerName + ' · ' + modelText(item)
  if (!draft.scale) draft.scale = [item.machineCount ? item.machineCount + ' 台' : '', item.rentMonths ? item.rentMonths + ' 个月' : ''].filter(Boolean).join(' × ')
  if (!draft.quantity) draft.quantity = deriveContractQuantity(item)
  if (!draft.customerEntity) draft.customerEntity = item.customerName || ''
  draft.upstream.taxRate = demandTaxRate.value
  draft.customer.taxRate = demandTaxRate.value
})
watch(() => draft.candidateResourceIds[0], (resId) => {
  if (!resId) return
  const res = props.state.resources.find(r => r.id === resId)
  if (!res) return
  if (!draft.supplierEntity) draft.supplierEntity = res.supplierName || ''
  if (draft.upstream.amount === '' || draft.upstream.amount == null) {
    const q = [...(res.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代' && Number(x.amount) > 0)
    if (q) {
      draft.upstream.amount = Number(q.amount)
      draft.upstream.unit = q.unit || '元 / 台 / 月'
      draft.upstream.priceMode = q.priceMode || '含税'
      draft.upstream.invoiceType = q.invoiceType || res.invoiceType || '待补'
      draft.upstream.validUntil = q.validUntil || ''
    }
  }
})
watch(draft, value => {
  try { localStorage.setItem('算力整合平台-v2.2:new-deal-draft', JSON.stringify(value)) } catch {}
  savedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}, { deep: true })
try {
  const saved = JSON.parse(localStorage.getItem('算力整合平台-v2.2:new-deal-draft') || 'null')
  if (saved && typeof saved === 'object') Object.assign(draft, saved)
} catch {}

watch(() => String(route?.query?.demandId || props.selectedId || '').trim(), (incomingId) => {
  if (!incomingId) return
  if (props.state.demands.some(item => item.id === incomingId)) {
    draft.demandId = incomingId
  }
}, { immediate: true })

function formatBudget(amount, period) { return amount == null ? '待补' : Number(amount).toLocaleString('zh-CN') + ' / ' + (period || '期') }
function money(amount) { return amount == null ? '—' : '¥' + Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function addFeeNode() { draft.fee.nodes.push({ id: props.api.makeId('node'), name: '收款节点', plannedAt: '', amount: '', status: '未到期', invoiceStatus: '未开' }) }
function addIntermediary() {
  draft.intermediaryFees.push({ key: props.api.makeId('row'), intermediaryId: '', role: '渠道', amount: '', method: '固定', invoiceType: '待补', payer: '平台', taxBearer: '中介', pointRate: 3, reportAt: new Date().toISOString().slice(0,10), protectionDays: 30 })
}
function saveQuoteIfPresent(dealId, side, form) {
  if (form.amount === '' || form.amount == null) return
  const parsedAmount = Number(form.amount)
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    if (parsedAmount < 0) throw new Error('报价金额不能为负数。')
    return
  }
  const signature = JSON.stringify({ amount: parsedAmount, unit: form.unit, priceMode: form.priceMode, invoiceType: form.invoiceType, validUntil: form.validUntil, changeReason: form.changeReason })
  const signatureKey = side === 'upstream' ? 'upstreamSavedSignature' : 'customerSavedSignature'
  if (draft[signatureKey] === signature) return
  const quote = { ...form, amount: parsedAmount, validUntil: form.validUntil || '', isDemo: Boolean(selectedDemand.value?.isDemo) }
  if (props.state.role !== 'boss' || form.taxRate === '' || form.taxRate == null) {
    delete quote.taxRate
  } else {
    const rate = Number(form.taxRate)
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('报价税率须在 0 至 100 之间。')
    quote.taxRate = rate
  }
  props.api.saveQuote(dealId, side, quote)
  draft[signatureKey] = signature
}
function save(goToDetail) {
  if (goToDetail && missing.value.length) {
    emit('notify', '请补齐：' + missing.value.join('、'))
    currentStep.value = missing.value.includes('需求') ? 0 : 2
    return
  }
  try {
    if (draft.fee.amount !== '' && draft.fee.amount != null) {
      const feeAmount = Number(draft.fee.amount)
      if (!Number.isFinite(feeAmount) || feeAmount < 0) throw new Error('服务费金额不能为负数或非法数值。')
    }
    if (props.state.role === 'boss' && draft.fee.taxRate !== '' && draft.fee.taxRate != null) {
      const feeRate = Number(draft.fee.taxRate)
      if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 100) throw new Error('服务费税率须在 0 至 100 之间。')
    }
    if (!draft.skipIntermediaries) {
      for (const entry of draft.intermediaryFees) {
        if (!entry.intermediaryId) throw new Error('请为每条中介费用选择档案，或勾选本单暂不登记中介。')
        if (entry.amount === '' || entry.amount == null) throw new Error('请为每条中介费用填写金额。')
        const intAmount = Number(entry.amount)
        if (!Number.isFinite(intAmount) || intAmount < 0) throw new Error('中介费用金额不能为负数或非法数值。')
        if (props.state.role === 'boss' && entry.pointRate !== '' && entry.pointRate != null) {
          const pRate = Number(entry.pointRate)
          if (!Number.isFinite(pRate) || pRate < 0 || pRate > 100) throw new Error('中介税点须在 0 至 100 之间。')
        }
      }
    }
    const isDemoDeal = Boolean(selectedDemand.value?.isDemo)
    const initialStage = Number(draft.stage) || (draft.candidateResourceIds.length > 0 ? 1 : 0)
    const deal = props.api.saveDeal({
      id: draft.dealId || undefined,
      title: draft.title || '待补撮合单',
      demandId: draft.demandId,
      scale: draft.scale,
      candidateResourceIds: draft.candidateResourceIds.slice(),
      primaryResourceId: draft.candidateResourceIds[0] || '',
      owner: draft.owner,
      stage: initialStage,
      nextStep: draft.nextStep,
      nextStepDue: draft.nextStepDue,
      nextFollowUpAt: draft.nextStepDue,
      contract: { customerEntity: draft.customerEntity, supplierEntity: draft.supplierEntity, rentMonths: selectedDemand.value?.rentMonths || 1, unitPrice: Number(draft.customer.amount) || 0, quantity: resolvedQuantity.value },
      fee: {},
      intermediaryFees: [],
      logs: [],
      isDemo: isDemoDeal
    })
    if (selectedDemand.value && selectedDemand.value.status !== '无效·暂停' && selectedDemand.value.status !== '已转撮合单') {
      selectedDemand.value.status = '已转撮合单'
      selectedDemand.value.updatedAt = new Date().toISOString()
    }
    draft.dealId = deal.id
    saveQuoteIfPresent(deal.id, 'upstream', draft.upstream)
    saveQuoteIfPresent(deal.id, 'customer', draft.customer)
    if (draft.fee.amount !== '' && draft.fee.amount != null) {
      const feeTaxRate = props.state.role === 'boss' && draft.fee.taxRate !== '' && draft.fee.taxRate != null ? Number(draft.fee.taxRate) : undefined
      const fee = { ...draft.fee, amount: Number(draft.fee.amount), taxRate: feeTaxRate, nodes: JSON.parse(JSON.stringify(draft.fee.nodes)) }
      props.api.saveFee(deal.id, fee)
    }
    if (!draft.skipIntermediaries) {
      for (const entry of draft.intermediaryFees) {
        entry.id = entry.id || props.api.makeId('intermediary-fee')
        const pointRate = props.state.role === 'boss' && entry.pointRate !== '' && entry.pointRate != null ? Number(entry.pointRate) : 0
        props.api.saveIntermediaryFee(deal.id, {
          id: entry.id,
          intermediaryId: entry.intermediaryId, role: entry.role, payer: entry.payer, reportAt: entry.reportAt,
          protectionDays: Number(entry.protectionDays) || 0, status: '未约定',
          fee: { amount: Number(entry.amount), method: entry.method, priceMode: '含税', invoiceType: entry.invoiceType, taxBearer: entry.taxBearer, pointRate, taxRate: props.state.intermediaries.find(item => item.id === entry.intermediaryId)?.defaultTaxRate ?? undefined },
          isDemo: isDemoDeal
        })
      }
    }
    if (!draft.followUpSaved) {
      props.api.addFollowUp('deal', deal.id, { channel: '系统', content: '建单', origin: '建单', nextFollowUpAt: draft.nextStepDue, nextFollowUpNote: draft.nextStep, isDemo: isDemoDeal })
      draft.followUpSaved = true
    }
    try { localStorage.removeItem('算力整合平台-v2.2:new-deal-draft') } catch {}
    emit('notify', goToDetail ? '撮合单已保存并生成下一步待办' : '撮合单草稿已保存')
    if (goToDetail) emit('navigate', 'deal-detail', deal.id)
  } catch (error) { emit('notify', error.message) }
}
</script>

<style scoped>
.wizard-grid { display: grid; grid-template-columns: minmax(0,1fr) 310px; gap: 12px; align-items: start; }
.wizard-main { min-width: 0; display: grid; gap: 11px; padding-bottom: 45px; }
.steps6 { display: flex; justify-content: space-between; align-items: center; gap: 4px; padding: 7px; flex-wrap: nowrap; overflow-x: auto; }
.wizard-step { display: flex; align-items: center; gap: 5px; padding: 6px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--ink-2); font-size:.86rem; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.wizard-step b { display: grid; width: 21px; height: 21px; place-items: center; border: 1px solid var(--line); border-radius: 50%; background: #fff; }
.wizard-step.active { color: var(--brand); font-weight: 600; }
.wizard-step.active b { border-color: var(--brand); background: var(--brand); color: #fff; }
.wizard-step.done b { border-color: var(--teal); background: var(--teal); color: #fff; }
.choice-list { display: grid; gap: 7px; margin-top: 10px; }
.choice-card { display: flex; align-items: center; gap: 10px; padding: 10px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--card); }
.choice-card.selected { border-color: var(--brand); background: var(--brand-soft); }
.choice-main { flex: 1; display: grid; gap: 4px; min-width: 0; }
.choice-main b { font-size:.86rem; }
.choice-main small,.choice-meta small { color: var(--ink-3); font-size:.86rem; }
.choice-meta { display: grid; gap: 4px; min-width: 110px; color: var(--ink-2); font-size:.86rem; }
.choice-check { display: flex; align-items: center; gap: 10px; flex: 1; }
.resource-choice { display: grid; grid-template-columns: minmax(0,1fr) auto auto; gap: 6px; }
.resource-choice>small { grid-column: 1 / -1; margin-left: 27px; color: var(--ink-3); font-size:.86rem; }
.search-input { max-width: 280px; }
.quote-edit h3 { margin: 0 0 9px; font-size:.86rem; }
.node-row { display: grid; grid-template-columns: 70px 1fr 140px 130px auto; gap: 7px; align-items: center; margin: 7px 0; }
.intermediary-edit { display: grid; gap: 7px; margin: 10px 0; padding: 10px; border: 1px solid var(--line-soft); border-radius: var(--r-sm); background: var(--surface-soft); }
.check-item { display: flex; align-items: center; gap: 7px; margin: 5px 0; color: var(--ink-2); font-size:.88rem; }
.wizard-main .sticky-actions { margin-bottom: -30px; }
.wizard-main .sticky-actions .actions .btn { white-space: nowrap; }
.calc-panel { position: sticky; top: 70px; }
.calc-row { display: flex; justify-content: space-between; gap: 9px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); color: var(--ink-2); font-size:.88rem; }
.calc-row b { color: var(--ink); }
.calc-panel .banner { margin-top: 10px; }
@media(max-width: 1399px) { .wizard-grid { grid-template-columns: minmax(0,1fr) 280px; } }
</style>
