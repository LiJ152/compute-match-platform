<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="record-title">
      <div class="drawer-head">
        <div>
          <h2 id="record-title">智能解析 · 参数表 / 聊天导入</h2>
          <span class="muted small">自动识别硬件规格、商务条件、报价与地域，可新建或回填已有档案</span>
        </div>
        <button class="drawer-close" aria-label="关闭" @click="$emit('close')">×</button>
      </div>
      <div class="drawer-body">
        <div class="mode-tabs" role="tablist" aria-label="导入目标">
          <button :class="['mode-tab', { active: targetMode === 'new' }]" type="button" @click="targetMode = 'new'">新建需求 / 资源</button>
          <button :class="['mode-tab', { active: targetMode === 'resource' }]" type="button" @click="targetMode = 'resource'">回填已有资源</button>
          <button :class="['mode-tab', { active: targetMode === 'demand' }]" type="button" @click="targetMode = 'demand'">回填已有需求</button>
        </div>

        <PriceUnitConverter @notify="$emit('notify', $event)" />

        <label v-if="targetMode === 'resource'" class="field" style="margin-top:10px">
          <span>选择要回填的已有资源</span>
          <select v-model="targetResourceId" class="select">
            <option value="">请选择资源</option>
            <option v-for="r in state.resources" :key="r.id" :value="r.id">{{ r.supplierName }} · {{ r.modelText || r.model || '待补型号' }}</option>
          </select>
        </label>
        <label v-else-if="targetMode === 'demand'" class="field" style="margin-top:10px">
          <span>选择要回填的已有需求</span>
          <select v-model="targetDemandId" class="select">
            <option value="">请选择需求</option>
            <option v-for="d in state.demands" :key="d.id" :value="d.id">{{ d.customerName }} · {{ d.modelText || d.model || '待补型号' }}</option>
          </select>
        </label>
        <label v-else class="field" style="margin-top:10px">
          <span>关联撮合单（可选，用于同步记录跟进 / 库存 / 报价）</span>
          <select v-model="dealId" class="select">
            <option value="">不关联，仅导入需求 / 资源</option>
            <option v-for="deal in state.deals" :key="deal.id" :value="deal.id">{{ deal.title }}</option>
          </select>
        </label>

        <div class="field" style="margin-top:12px">
          <span>粘贴聊天记录或详细设备参数表</span>
          <textarea v-model="sourceText" class="textarea chat-area" placeholder="支持微信聊天记录，或上游/下游发来的服务器参数配置单（品牌、型号、CPU、内存、存储、IB/RoCE、付款方式、报价等）"></textarea>
        </div>
        <div class="drawer-actions">
          <button class="btn" type="button" @click="pasteAndPrepare">读取剪贴板并解析</button>
          <button class="btn" type="button" @click="sourceText = DEMO">聊天示例</button>
          <button class="btn" type="button" @click="sourceText = SPEC_DEMO">参数表示例</button>
          <button class="btn" type="button" @click="prepare">本地规则解析</button>
          <button class="btn btn-pri" type="button" :disabled="aiParsing" @click="prepareWithAi">{{ aiParsing ? 'AI 解析中…' : 'DeepSeek AI 拆单' }}</button>
        </div>

        <div v-if="draft" class="draft-section">
          <div class="banner blue"><strong>草稿待人工确认</strong><span>自动解析来自本地规则；口头或文本信息按「待确认 / 待书面」入库。</span></div>

          <template v-if="targetMode === 'resource'">
            <div class="section-title"><h2>将回填到已有资源的字段</h2><span class="muted small">仅非空新值会增量更新</span></div>
            <div v-if="draft.resource" class="draft-card">
              <div class="form-grid">
                <label class="field"><span>精确型号</span><input v-model="draft.resource.model" class="input" placeholder="未识别则保持原值" /></label>
                <label class="field"><span>显存</span><input v-model="draft.resource.vram" class="input" placeholder="如 141G" /></label>
                <label class="field"><span>付款方式</span><select v-model="draft.resource.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
                <label class="field"><span>交付状态</span><select v-model="draft.resource.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
                <label class="field"><span>跨节点组网</span><select v-model="draft.resource.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
                <label class="field"><span>最小起租 / 租期</span><input v-model="draft.resource.rentTerm" class="input" placeholder="如 6个月起" /></label>
                <label class="field"><span>CPU</span><input v-model="draft.resource.machineSpec.cpu" class="input" /></label>
                <label class="field"><span>内存</span><input v-model="draft.resource.machineSpec.memory" class="input" /></label>
                <label class="field"><span>存储</span><input v-model="draft.resource.machineSpec.storage" class="input" /></label>
                <label class="field"><span>网络带宽</span><input v-model="draft.resource.machineSpec.bandwidth" class="input" /></label>
                <label class="field"><span>新报价（元）</span><input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input" /></label>
                <label class="field"><span>报价单位</span><input v-model="draft.resource.quoteUnit" class="input" /></label>
              </div>
              <div class="form-grid cols-3" style="margin-top:8px">
                <label class="checkline"><input v-model="draft.resource.feeInclusions.electricityIncluded" type="checkbox" />含电费</label>
                <label class="checkline"><input v-model="draft.resource.feeInclusions.bandwidthIncluded" type="checkbox" />含基础带宽</label>
                <label class="checkline"><input v-model="draft.resource.trialSupported" type="checkbox" />支持试机</label>
              </div>
            </div>
            <div v-else class="empty compact-empty">未从文本中识别出资源规格，请检查文本或切换新建模式。</div>
          </template>

          <template v-else-if="targetMode === 'demand'">
            <div class="section-title"><h2>将回填到已有需求的字段</h2><span class="muted small">仅非空新值会增量更新</span></div>
            <div v-if="draft.demand" class="draft-card">
              <div class="form-grid">
                <label class="field"><span>用途</span><input v-model="draft.demand.purpose" class="input" /></label>
                <label class="field"><span>组网需求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input" /></label>
                <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" /></label>
                <label class="field"><span>预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input" /></label>
              </div>
            </div>
            <div v-else class="empty compact-empty">未从文本中识别出需求字段，可切换其他模式或直接粘贴客户需求。</div>
          </template>

          <template v-else>
            <div class="section-title"><h2>新建登记项</h2><span class="muted small">仅勾选的项目会入库</span></div>
            <div class="draft-card" v-if="draft.demand">
              <label class="checkline"><input v-model="selected.demand" type="checkbox" /><strong>新建需求 · 来源聊天文本</strong></label>
              <div v-if="duplicateDemandDrafts.length" class="banner" style="margin-top:8px">
                <div>
                  <strong>防重提醒：库中已有相似客户需求</strong>
                  <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                    <button v-for="dup in duplicateDemandDrafts" :key="dup.id" type="button" class="link-button" @click="switchToBackfill('demand', dup.id)">
                      改为回填：{{ dup.title }}（{{ dup.subtitle }}）
                    </button>
                  </div>
                </div>
              </div>
              <div class="form-grid" style="margin-top:8px">
                <label class="field"><span>客户名称（必填）</span><input v-model="draft.demand.customerName" class="input" placeholder="聊天对应的客户" /></label>
                <label class="field"><span>客户说的品牌</span><select v-model="draft.demand.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
                <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.demand.modelText" class="input" /></label>
                <label class="field"><span>用途</span><input v-model="draft.demand.purpose" class="input" placeholder="预训练/推理" /></label>
                <label class="field"><span>组网需求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input" /></label>
                <label class="field"><span>卡数</span><input v-model.number="draft.demand.totalCards" type="number" min="0" class="input" /></label>
                <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" /></label>
                <label class="field"><span>预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input" /></label>
              </div>
              <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.demand.region" /></div>
            </div>
            <div class="draft-card" v-if="draft.resource">
              <label class="checkline"><input v-model="selected.resource" type="checkbox" /><strong>新建资源 · 自动提取硬件与商务参数</strong></label>
              <div v-if="duplicateResourceDrafts.length" class="banner" style="margin-top:8px">
                <div>
                  <strong>防重提醒：库中已有相似供应方货源</strong>
                  <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                    <button v-for="dup in duplicateResourceDrafts" :key="dup.id" type="button" class="link-button" @click="switchToBackfill('resource', dup.id)">
                      改为回填：{{ dup.title }}（{{ dup.subtitle }}）
                    </button>
                  </div>
                </div>
              </div>
              <div class="form-grid" style="margin-top:8px">
                <label class="field"><span>供应方名称（必填）</span><input v-model="draft.resource.supplierName" class="input" placeholder="聊天对应的供应方" /></label>
                <label class="field"><span>品牌</span><select v-model="draft.resource.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
                <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.resource.modelText" class="input" /></label>
                <label class="field"><span>精确型号</span><input v-model="draft.resource.model" class="input" placeholder="自动映射" /></label>
                <label class="field"><span>可租台数</span><input v-model.number="draft.resource.rentableMachines" type="number" min="0" class="input" /></label>
                <label class="field"><span>报价金额（元）</span><input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input" /></label>
                <label class="field"><span>报价单位</span><input v-model="draft.resource.quoteUnit" class="input" /></label>
                <label class="field"><span>付款方式</span><select v-model="draft.resource.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
                <label class="field"><span>交付状态</span><select v-model="draft.resource.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
                <label class="field"><span>跨节点组网</span><select v-model="draft.resource.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
                <label class="field"><span>CPU</span><input v-model="draft.resource.machineSpec.cpu" class="input" /></label>
                <label class="field"><span>内存 / 存储</span><input :value="[draft.resource.machineSpec.memory, draft.resource.machineSpec.storage].filter(Boolean).join(' / ')" class="input" readonly /></label>
              </div>
              <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.resource.region" /></div>
              <div class="muted small" style="margin-top:6px">聊天口述库存与报价按「待确认 / 待书面」入库，不会标为已核验。</div>
            </div>
            <template v-if="dealId">
              <div class="section-title"><h2>跟进内容</h2><span class="tag blue">需确认</span></div>
              <div class="draft-card"><textarea v-model="draft.summary" class="textarea"></textarea><label class="checkline"><input v-model="selected.summary" type="checkbox" />保存为跟进记录</label></div>
              <div class="section-title"><h2>撮合单提取项</h2><span class="muted small">仅勾选的项目会入库</span></div>
              <div class="draft-card">
                <label class="checkline"><input v-model="selected.next" type="checkbox" /><strong>下一步</strong></label>
                <div class="form-grid" style="margin-top:8px"><label class="field"><span>下一步内容</span><input v-model="draft.next" class="input" /></label><label class="field"><span>下次跟进日期</span><input v-model="draft.due" type="date" class="input" /></label></div>
              </div>
              <div class="draft-card" v-if="draft.stockQty!==null">
                <label class="checkline"><input v-model="selected.stock" type="checkbox" /><strong>库存变动 · 待书面确认</strong></label>
                <label class="field" style="margin-top:8px"><span>登记到资源</span><select v-model="draft.resourceId" class="select"><option value="">选择关联资源</option><option v-for="resource in resourcesForDeal" :key="resource.id" :value="resource.id">{{ resource.supplierName }} · {{ resource.modelText || resource.model }}</option></select></label>
                <div class="form-grid" style="margin-top:8px"><label class="field"><span>聊天中提及的剩余数量</span><input v-model.number="draft.stockQty" type="number" min="0" class="input" /></label><label class="field"><span>状态</span><div class="static-field"><span class="tag amber">待确认</span>未提供有效书面材料</div></label></div>
              </div>
              <div class="draft-card" v-if="draft.quoteAmount!==null">
                <label class="checkline"><input v-model="selected.quote" type="checkbox" /><strong>报价记录 · 待书面确认</strong></label>
                <div class="form-grid" style="margin-top:8px"><label class="field"><span>报价方向</span><select v-model="draft.quoteSide" class="select"><option value="upstream">上游报价</option><option value="customer">对客报价</option></select></label><label class="field"><span>报价金额（元）</span><input v-model.number="draft.quoteAmount" type="number" min="0" class="input" /></label><label class="field"><span>单位</span><input v-model="draft.quoteUnit" class="input" /></label></div>
              </div>
              <div class="draft-card" v-if="draft.intent">
                <label class="checkline"><input v-model="selected.intent" type="checkbox" /><strong>意向事件</strong></label>
                <div class="form-grid" style="margin-top:8px"><label class="field"><span>事项</span><select v-model="draft.intentType" class="select"><option>要报价</option><option>看机房</option><option>试机</option></select></label><label class="field"><span>状态</span><select v-model="draft.intentStatus" class="select"><option>提出</option><option>预约</option><option>已完成</option><option>已取消</option><option>客户取消</option></select></label></div>
              </div>
            </template>
          </template>
          <div class="drawer-save"><button class="btn" @click="draft=null">重新粘贴</button><button class="btn" @click="$emit('close')">取消</button><button class="btn btn-pri" @click="save">确认并保存</button></div>
        </div>
        <div v-else class="empty note-empty"><strong>等待分析</strong>粘贴聊天记录或设备参数表后生成可编辑草稿。</div>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { DEMO, SPEC_DEMO, analyzeChat } from '../chatparse.js'
import { CUSTOMER_BRANDS, SERVER_BRANDS, PAYMENT_METHODS, DELIVERY_MODES, CLUSTER_NETWORK_TYPES, DEMAND_NETWORK_NEEDS, DEMAND_PAYMENT_PREFS } from '../data.js'
import RegionPicker from './RegionPicker.vue'
import PriceUnitConverter from './PriceUnitConverter.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  dealId: { type: String, default: '' },
  initialText: { type: String, default: '' },
  autoParse: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'saved', 'notify'])
const targetMode = ref('new')
const targetResourceId = ref('')
const targetDemandId = ref('')
const sourceText = ref(props.initialText || ''), dealId = ref(props.dealId), draft = ref(null), aiParsing = ref(false)
const selected = ref({ summary: true, next: true, stock: true, quote: true, intent: true, demand: true, resource: true })
const activeDeal = computed(() => props.state.deals.find(d => d.id === dealId.value))
const resourcesForDeal = computed(() => { const deal = activeDeal.value; const ids = new Set([deal?.primaryResourceId, ...(deal?.candidateResourceIds || [])].filter(Boolean)); return props.state.resources.filter(r => !ids.size || ids.has(r.id)) })
const duplicateDemandDrafts = computed(() => (targetMode.value === 'new' && draft.value?.demand && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('demand', draft.value.demand, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
const duplicateResourceDrafts = computed(() => (targetMode.value === 'new' && draft.value?.resource && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('resource', draft.value.resource, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
function switchToBackfill(mode, id) {
  targetMode.value = mode
  if (mode === 'demand') targetDemandId.value = id
  else targetResourceId.value = id
  emit('notify', '已切换为回填已有记录，可核对后直接保存')
}
watch(() => props.dealId, value => { dealId.value = value || '' })
watch(() => props.initialText, value => {
  if (value) {
    sourceText.value = value
    if (props.autoParse) prepare()
  }
})
onMounted(() => {
  if (props.initialText && props.autoParse) prepare()
})

async function pasteAndPrepare() {
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (!text.trim()) {
      emit('notify', '剪贴板里暂时没有文本，请先复制后再试')
      return
    }
    sourceText.value = text
    prepare()
  } catch {
    emit('notify', '浏览器未授权读取剪贴板，请直接 Ctrl+V 粘贴到文本框')
  }
}

function prepare() {
  if (!sourceText.value.trim()) { emit('notify', '请先粘贴沟通内容或参数表'); return }
  const parsed = analyzeChat(sourceText.value)
  draft.value = {
    ...parsed,
    demand: parsed.demandDraft ? cloneJson(parsed.demandDraft) : null,
    resource: parsed.resourceDraft ? cloneJson(parsed.resourceDraft) : null,
    resourceId: resourcesForDeal.value[0]?.id || '',
    quoteSide: 'upstream',
    intentStatus: '提出'
  }
  selected.value = { summary: true, next: Boolean(parsed.next || parsed.due), stock: Boolean(parsed.stockQty), quote: Boolean(parsed.quoteAmount), intent: parsed.intent, demand: Boolean(parsed.demandDraft), resource: Boolean(parsed.resourceDraft) }
}

async function prepareWithAi() {
  if (!sourceText.value.trim()) { emit('notify', '请先粘贴沟通内容或参数表'); return }
  aiParsing.value = true
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'parse', input: sourceText.value.trim() })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      emit('notify', payload.error || 'AI 解析失败，已保留本地规则结果')
      prepare()
      return
    }
    const base = analyzeChat(sourceText.value)
    const aiData = payload.data || {}
    let demandObj = base.demandDraft ? cloneJson(base.demandDraft) : null
    if (aiData.demand && typeof aiData.demand === 'object') {
      const d = aiData.demand
      const contacts = (d.contactName || d.contactPhone || d.contactWechat)
        ? [{ name: d.contactName || '客户联系人', phone: d.contactPhone || '', wechat: d.contactWechat || '', preferredChannel: '微信' }]
        : (demandObj?.contacts || [])
      demandObj = {
        customerName: d.customerName || demandObj?.customerName || '',
        source: 'AI解析',
        customerBrand: d.customerBrand || demandObj?.customerBrand || '',
        modelText: d.modelText || d.model || demandObj?.modelText || '',
        model: d.model || demandObj?.model || '',
        machineCount: d.machineCount ?? demandObj?.machineCount ?? null,
        totalCards: d.totalCards ?? demandObj?.totalCards ?? null,
        rentMonths: d.rentMonths ?? demandObj?.rentMonths ?? null,
        budget: d.budget ?? demandObj?.budget ?? null,
        budgetPeriod: d.budgetPeriod || demandObj?.budgetPeriod || '月',
        budgetTaxIncluded: d.budgetTaxIncluded ?? demandObj?.budgetTaxIncluded ?? true,
        region: d.region || demandObj?.region || '',
        networkNeed: d.networkNeed || demandObj?.networkNeed || '待确认',
        invoiceRequirement: d.invoiceRequirement || demandObj?.invoiceRequirement || '不限',
        paymentPreference: d.paymentPreference || demandObj?.paymentPreference || '待确认',
        purpose: d.purpose || demandObj?.purpose || '',
        contacts,
        status: '待核验'
      }
    }
    let resourceObj = base.resourceDraft ? cloneJson(base.resourceDraft) : null
    if (aiData.resource && typeof aiData.resource === 'object') {
      const r = aiData.resource
      const contacts = (r.contactName || r.contactPhone || r.contactWechat)
        ? [{ name: r.contactName || '供应方联系人', phone: r.contactPhone || '', wechat: r.contactWechat || '' }]
        : (resourceObj?.contacts || [])
      resourceObj = {
        supplierName: r.supplierName || resourceObj?.supplierName || '',
        machineBrand: r.machineBrand || resourceObj?.machineBrand || '',
        modelText: r.modelText || r.model || resourceObj?.modelText || '',
        model: r.model || resourceObj?.model || '',
        vram: r.vram || resourceObj?.vram || '',
        cardsPerMachine: r.cardsPerMachine ?? resourceObj?.cardsPerMachine ?? 8,
        rentableMachines: r.rentableMachines ?? resourceObj?.rentableMachines ?? null,
        region: r.region || resourceObj?.region || '',
        quoteAmount: r.quoteAmount ?? resourceObj?.quoteAmount ?? null,
        quoteUnit: r.quoteUnit || resourceObj?.quoteUnit || '元 / 台 / 月',
        priceMode: r.priceMode || resourceObj?.priceMode || '含税',
        invoiceType: r.invoiceType || resourceObj?.invoiceType || '专票',
        deliveryMode: r.deliveryMode || resourceObj?.deliveryMode || '待确认',
        clusterNetwork: r.clusterNetwork || resourceObj?.clusterNetwork || '待确认',
        paymentMethod: r.paymentMethod || resourceObj?.paymentMethod || '待确认',
        rentTerm: r.rentTerm || resourceObj?.rentTerm || '',
        trialSupported: Boolean(r.trialSupported ?? resourceObj?.trialSupported),
        feeInclusions: {
          electricityIncluded: Boolean(r.electricityIncluded ?? resourceObj?.feeInclusions?.electricityIncluded),
          bandwidthIncluded: Boolean(r.bandwidthIncluded ?? resourceObj?.feeInclusions?.bandwidthIncluded)
        },
        machineSpec: {
          cpu: r.cpu || resourceObj?.machineSpec?.cpu || '',
          memory: r.memory || resourceObj?.machineSpec?.memory || '',
          storage: r.storage || resourceObj?.machineSpec?.storage || '',
          bandwidth: r.bandwidth || resourceObj?.machineSpec?.bandwidth || ''
        },
        contacts
      }
    }
    draft.value = {
      ...base,
      demand: demandObj,
      resource: resourceObj,
      resourceId: resourcesForDeal.value[0]?.id || '',
      quoteSide: 'upstream',
      intentStatus: '提出'
    }
    selected.value = {
      summary: true,
      next: Boolean(base.next || base.due),
      stock: Boolean(base.stockQty),
      quote: Boolean(base.quoteAmount || resourceObj?.quoteAmount),
      intent: base.intent,
      demand: Boolean(demandObj),
      resource: Boolean(resourceObj)
    }
    emit('notify', `DeepSeek AI 解析完成（${payload.latencyMs || 0}ms），请核对草稿后保存`)
  } catch {
    emit('notify', '网络错误，已切换本地规则解析')
    prepare()
  } finally {
    aiParsing.value = false
  }
}

function mergeIntoResource() {
  if (!targetResourceId.value) { alert('请先选择要回填的已有资源'); return false }
  if (!draft.value?.resource) { alert('没有可回填的资源字段'); return false }
  const old = props.state.resources.find(r => r.id === targetResourceId.value)
  if (!old) return false
  const patch = cloneJson(draft.value.resource)
  const merged = cloneJson(old)
  if (patch.model) merged.model = patch.model
  if (patch.category) merged.category = patch.category
  if (patch.brand) merged.brand = patch.brand
  if (patch.productLine) merged.productLine = patch.productLine
  if (patch.vram) merged.vram = patch.vram
  if (patch.paymentMethod && patch.paymentMethod !== '待确认') merged.paymentMethod = patch.paymentMethod
  if (patch.deliveryMode && patch.deliveryMode !== '待确认') merged.deliveryMode = patch.deliveryMode
  if (patch.clusterNetwork && patch.clusterNetwork !== '待确认') merged.clusterNetwork = patch.clusterNetwork
  if (patch.minRentalUnit) merged.minRentalUnit = patch.minRentalUnit
  if (patch.rentTerm) merged.rentTerm = patch.rentTerm
  if (patch.trialSupported) merged.trialSupported = true
  if (patch.siteVisitAllowed) merged.siteVisitAllowed = true
  merged.machineSpec = { ...(merged.machineSpec || {}) }
  Object.entries(patch.machineSpec || {}).forEach(([k, v]) => { if (v) merged.machineSpec[k] = v })
  merged.feeInclusions = { ...(merged.feeInclusions || {}) }
  if (patch.feeInclusions?.electricityIncluded) merged.feeInclusions.electricityIncluded = true
  if (patch.feeInclusions?.bandwidthIncluded) merged.feeInclusions.bandwidthIncluded = true
  if (patch.feeInclusions?.idleNoCharge) merged.feeInclusions.idleNoCharge = true
  if (patch.feeInclusions?.note) merged.feeInclusions.note = patch.feeInclusions.note
  if (patch.quoteAmount > 0) {
    const nowIso = new Date().toISOString()
    merged.quotes = cloneJson(merged.quotes || [])
    merged.quotes.forEach(q => { if (!q.supersededAt && q.status !== '已过期') { q.status = '已被新版本取代'; q.supersededAt = nowIso } })
    const maxVer = merged.quotes.reduce((m, q) => Math.max(m, Number(q.version) || 0), 0)
    merged.quotes.push({
      id: props.api.makeId('quote_'),
      amount: Number(patch.quoteAmount),
      unit: patch.quoteUnit || '元 / 台 / 月',
      priceMode: patch.priceMode || '含税',
      taxRate: patch.taxRate ?? (props.state.taxConfig.defaults.serverRental ?? 13),
      invoiceType: patch.invoiceType || '待补',
      sourceType: '人工确认',
      validUntil: patch.validUntil || '',
      version: maxVer + 1,
      createdAt: nowIso
    })
  }
  props.api.saveResource(merged)
  return true
}

function mergeIntoDemand() {
  if (!targetDemandId.value) { alert('请先选择要回填的已有需求'); return false }
  if (!draft.value?.demand) { alert('没有可回填的需求字段'); return false }
  const old = props.state.demands.find(d => d.id === targetDemandId.value)
  if (!old) return false
  const patch = cloneJson(draft.value.demand)
  const merged = cloneJson(old)
  if (patch.purpose) merged.purpose = patch.purpose
  if (patch.networkNeed && patch.networkNeed !== '待确认') merged.networkNeed = patch.networkNeed
  if (patch.paymentPreference && patch.paymentPreference !== '待确认') merged.paymentPreference = patch.paymentPreference
  if (patch.machineCount) merged.machineCount = patch.machineCount
  if (patch.totalCards) merged.totalCards = patch.totalCards
  if (patch.rentMonths) merged.rentMonths = patch.rentMonths
  if (patch.budget) merged.budget = patch.budget
  if (patch.invoiceRequirement && patch.invoiceRequirement !== '不限') merged.invoiceRequirement = patch.invoiceRequirement
  props.api.saveDemand(merged)
  return true
}

function save() {
  const changes = []
  try {
    if (targetMode.value === 'resource') {
      if (mergeIntoResource()) emit('saved', '已将解析字段回填到已有资源')
      return
    }
    if (targetMode.value === 'demand') {
      if (mergeIntoDemand()) emit('saved', '已将解析字段回填到已有需求')
      return
    }
    if (selected.value.demand && draft.value.demand) {
      if (!draft.value.demand.customerName.trim()) { alert('请填写需求客户名称'); return }
      props.api.saveDemand({ ...cloneJson(draft.value.demand), isDemo: false, status: '待核验' })
      changes.push('新需求')
    }
    if (selected.value.resource && draft.value.resource) {
      if (!draft.value.resource.supplierName.trim()) { alert('请填写供应方名称'); return }
      const r = cloneJson(draft.value.resource)
      const quotes = r.quoteAmount ? [{ id: props.api.makeId('quote_'), amount: r.quoteAmount, unit: r.quoteUnit, priceMode: r.priceMode || '含税', taxRate: r.taxRate ?? (props.state.taxConfig.defaults.serverRental ?? 13), invoiceType: r.invoiceType || '待补', sourceType: '人工确认', validUntil: r.validUntil || '', version: 1, status: '草稿', createdAt: new Date().toISOString() }] : []
      const stockQty = r.stockQty
      delete r.quoteAmount; delete r.quoteUnit; delete r.stockQty; delete r.priceMode; delete r.taxRate; delete r.validUntil
      props.api.saveResource({ ...r, stock: { qty: Number(stockQty) || 0, confirmedAt: '', validUntil: '', note: '参数/聊天导入，待书面确认', status: '' }, stockConfirmMethod: '待确认', quotes, isDemo: false })
      changes.push('新资源')
    }
    const entityId = dealId.value
    if (entityId) {
      if (selected.value.summary && draft.value.summary.trim()) {
        props.api.addFollowUp('deal', entityId, { content: draft.value.summary, channel: '聊天整理', nextFollowUpAt: selected.value.next ? draft.value.due : '', by: activeDeal.value?.owner || '', origin: 'chat整理·已确认' })
        changes.push('跟进')
      }
      if (selected.value.next && (draft.value.next || draft.value.due)) props.api.saveDeal({ ...cloneJson(activeDeal.value), nextStep: draft.value.next || activeDeal.value.nextStep, nextStepDue: draft.value.due || activeDeal.value.nextStepDue })
      if (selected.value.stock && draft.value.stockQty !== null && draft.value.resourceId) {
        const resource = props.state.resources.find(r => r.id === draft.value.resourceId)
        props.api.saveResource({ ...cloneJson(resource), stock: { ...resource.stock, qty: Number(draft.value.stockQty), confirmedAt: '', sourceType: '人工确认', note: '聊天口述库存，待书面确认' }, stockConfirmMethod: '口头确认' })
        changes.push('库存待确认')
      }
      if (selected.value.quote && draft.value.quoteAmount) {
        props.api.saveQuote(entityId, draft.value.quoteSide, { amount: Number(draft.value.quoteAmount), unit: draft.value.quoteUnit || '待补', priceMode: '含税', sourceType: '人工确认', taxRate: null, invoiceType: '待补', validUntil: '', changeReason: '聊天整理，待补书面依据' })
        changes.push('报价待书面')
      }
      if (selected.value.intent && draft.value.intent) {
        const event = { id: props.api.makeId('intent_'), type: draft.value.intentType, status: draft.value.intentStatus, createdAt: new Date().toISOString(), origin: 'chat整理·已确认', note: '聊天整理草稿，经人工确认' }
        props.api.saveDeal({ ...cloneJson(activeDeal.value), intentEvents: [...(activeDeal.value.intentEvents || []), event] })
        changes.push('意向事件')
      }
    }
    emit('saved', changes.length ? '已保存：' + changes.join('、') : '没有勾选要保存的内容')
  } catch (error) { alert(error.message || '保存失败，可检查必填项后重试') }
}
function cloneJson(value) { return JSON.parse(JSON.stringify(value)) }
</script>

<style scoped>
.mode-tabs { display: flex; gap: 4px; padding: 3px; border-radius: var(--r-sm); background: var(--surface-tint); }
.mode-tab { flex: 1; border: 0; border-radius: 6px; background: transparent; padding: 6px 8px; font-size: 0.85rem; color: var(--ink-2); }
.mode-tab.active { background: var(--card); color: var(--brand-ink); font-weight: 600; box-shadow: 0 1px 4px rgba(20, 38, 48, 0.08); }
.chat-area { min-height: 150px; }
.drawer-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 9px; flex-wrap: wrap; }
.draft-section { margin-top: 16px; }
.draft-card { margin: 9px 0; padding: 12px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--card); }
.draft-card > .textarea { margin: 0 0 8px; }
.drawer-save { position: sticky; bottom: -17px; display: flex; justify-content: flex-end; gap: 7px; margin: 12px -18px -17px; padding: 11px 18px; border-top: 1px solid var(--line); background: #fff; }
.note-empty { padding: 38px 15px; }
.static-field { min-height: 32px; display: flex; align-items: center; gap: 8px; color: var(--ink-3); font-size: 0.85rem; }
</style>
