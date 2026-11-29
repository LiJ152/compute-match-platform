<template>
  <div class="record-modal-backdrop" @click.self="$emit('close')">
    <aside class="record-modal" role="dialog" aria-modal="true" aria-labelledby="record-title">
      <!-- 顶部极简 Header -->
      <header class="record-header">
        <div class="record-header-title">
          <h2 id="record-title">粘贴录单</h2>
          <span class="muted small">左侧粘贴微信聊天或配置表，右侧实时对照核对入库</span>
        </div>
        <div class="record-header-actions">
          <div class="mode-tabs" role="tablist" aria-label="导入目标">
            <button :class="['mode-tab', { active: targetMode === 'new' }]" type="button" @click="targetMode = 'new'">新建入库</button>
            <button :class="['mode-tab', { active: targetMode === 'resource' }]" type="button" @click="targetMode = 'resource'">回填已有货源</button>
            <button :class="['mode-tab', { active: targetMode === 'demand' }]" type="button" @click="targetMode = 'demand'">回填已有需求</button>
          </div>
          <button
            class="btn btn-sm"
            :class="{ 'btn-pri-soft': showConverter }"
            type="button"
            @click="showConverter = !showConverter"
          >{{ showConverter ? '收起换算' : '单价换算' }}</button>
          <button class="drawer-close" aria-label="关闭" @click="$emit('close')">×</button>
        </div>
      </header>

      <!-- 主体双栏工作台 -->
      <div class="record-workspace">
        <!-- 左栏：原文常驻不折叠 -->
        <section class="record-pane-left" aria-label="原文输入区">
          <div class="pane-head">
            <span class="pane-title">原文内容</span>
            <div class="source-quick-links">
              <button class="link-button" type="button" @click="pasteAndPrepare">读剪贴板</button>
              <span class="muted">·</span>
              <button class="link-button" type="button" @click="sourceText = DEMO">聊天示例</button>
              <span class="muted">·</span>
              <button class="link-button" type="button" @click="sourceText = SPEC_DEMO">参数示例</button>
              <template v-if="sourceText">
                <span class="muted">·</span>
                <button class="link-button" type="button" @click="sourceText = ''">清空</button>
              </template>
            </div>
          </div>

          <textarea
            ref="textareaRef"
            v-model="sourceText"
            class="textarea source-textarea"
            placeholder="粘贴微信聊天记录或机房参数配置单（品牌、型号、CPU、内存、存储、IB/RoCE、付款方式、报价等）&#10;&#10;按 Ctrl+Enter 直接智能拆单"
            @keydown.ctrl.enter.prevent="smartParse"
            @keydown.meta.enter.prevent="smartParse"
          ></textarea>

          <div class="pane-left-foot">
            <div class="deal-link-box" v-if="targetMode === 'new'">
              <button v-if="!showDealLink" class="link-button" type="button" @click="showDealLink = true">
                ＋ 同步写入在谈商机
              </button>
              <div v-else class="deal-link-inline">
                <select v-model="dealId" class="select select-sm">
                  <option value="">不关联在谈商机</option>
                  <option v-for="deal in state.deals" :key="deal.id" :value="deal.id">{{ deal.title }}</option>
                </select>
                <button class="link-button" type="button" @click="dealId = ''; showDealLink = false">取消</button>
              </div>
            </div>
            <div class="parse-actions">
              <button class="link-button muted-link" type="button" :disabled="aiParsing" @click="prepare()">本地秒拆</button>
              <button class="btn btn-pri" type="button" :disabled="aiParsing" @click="smartParse">
                {{ aiParsing ? '智能拆单中…' : '智能拆单' }}
              </button>
            </div>
          </div>
        </section>

        <!-- 右栏：草稿核对区 -->
        <section class="record-pane-right" aria-label="草稿核对区">
          <PriceUnitConverter v-if="showConverter" :open-by-default="true" style="margin-bottom:12px" @notify="$emit('notify', $event)" />

          <!-- 未拆单空态 -->
          <div v-if="!draft" class="right-empty-state">
            <div class="empty-badge">对照录单</div>
            <strong>等待拆单</strong>
            <p class="muted small">在左侧粘贴微信聊天或配置表后点击「智能拆单」，提取结果将直接显示在这里供你对照核对。</p>
          </div>

          <!-- 已拆单核对区 -->
          <template v-else>
            <div class="draft-status-bar">
              <span class="tag" :class="parseSource === 'ai' ? 'blue' : 'muted'">
                {{ parseSource === 'ai' ? `DeepSeek AI · ${parseLatencyMs}ms` : '本地规则' }}
              </span>
              <span class="muted small">口述与文本信息默认按「待确认 / 待书面」入库，不会标为已核验</span>
            </div>

            <!-- 回填已有货源 -->
            <template v-if="targetMode === 'resource'">
              <label class="field" style="margin-bottom:10px">
                <span>回填目标货源</span>
                <select v-model="targetResourceId" class="select">
                  <option value="">请选择货源</option>
                  <option v-for="r in state.resources" :key="r.id" :value="r.id">{{ r.supplierName }} · {{ r.modelText || r.model || '待补型号' }}</option>
                </select>
              </label>
              <div class="section-title"><h2>将增量回填的货源字段</h2><span class="muted small">仅非空新值会更新</span></div>
              <div v-if="draft.resource" class="draft-card resource-card">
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
              <div v-else class="empty compact-empty">未从左侧原文中识别出货源规格，可修改原文后重新点击「智能拆单」或切换「新建入库」。</div>
            </template>

            <!-- 回填已有需求 -->
            <template v-else-if="targetMode === 'demand'">
              <label class="field" style="margin-bottom:10px">
                <span>回填目标需求</span>
                <select v-model="targetDemandId" class="select">
                  <option value="">请选择需求</option>
                  <option v-for="d in state.demands" :key="d.id" :value="d.id">{{ d.customerName }} · {{ d.modelText || d.model || '待补型号' }}</option>
                </select>
              </label>
              <div class="section-title"><h2>将增量回填的需求字段</h2><span class="muted small">仅非空新值会更新</span></div>
              <div v-if="draft.demand" class="draft-card demand-card">
                <div class="form-grid">
                  <label class="field"><span>用途</span><input v-model="draft.demand.purpose" class="input" /></label>
                  <label class="field"><span>组网需求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                  <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                  <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input" /></label>
                  <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" /></label>
                  <label class="field"><span>预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input" /></label>
                </div>
              </div>
              <div v-else class="empty compact-empty">未从左侧原文中识别出需求字段，可修改原文后重新点击「智能拆单」或切换「新建入库」。</div>
            </template>

            <!-- 新建入库 -->
            <template v-else>
              <div v-if="!draft.demand && !draft.resource && !dealId" class="empty compact-empty">
                未从左侧原文中识别到算力需求或货源信息，可调整左侧内容后重试。
              </div>

              <!-- 客户需求草稿 -->
              <div class="draft-card demand-card" v-if="draft.demand">
                <div class="draft-card-head">
                  <label class="checkline">
                    <input v-model="selected.demand" type="checkbox" />
                    <strong>客户需求</strong>
                  </label>
                  <span class="tag blue">需求入库</span>
                </div>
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
                <div class="form-grid" style="margin-top:10px">
                  <label class="field"><span>客户名称（必填）</span><input v-model="draft.demand.customerName" class="input" placeholder="如：深圳智语科技" /></label>
                  <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.demand.modelText" class="input" placeholder="如：H200 8卡整机" /></label>
                  <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input" /></label>
                  <label class="field"><span>卡数</span><input v-model.number="draft.demand.totalCards" type="number" min="0" class="input" /></label>
                  <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" /></label>
                  <label class="field"><span>预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input" /></label>
                </div>
                <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.demand.region" /></div>
                <details class="more-fields">
                  <summary>更多需求条件（品牌 / 用途 / 组网 / 付款）<span class="muted"> · 已识别 {{ demandExtraCount }} 项</span></summary>
                  <div class="form-grid" style="margin-top:8px">
                    <label class="field"><span>客户说的品牌</span><select v-model="draft.demand.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
                    <label class="field"><span>用途</span><input v-model="draft.demand.purpose" class="input" placeholder="预训练 / 推理" /></label>
                    <label class="field"><span>组网需求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                    <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                  </div>
                </details>
              </div>

              <!-- 机房货源草稿 -->
              <div class="draft-card resource-card" v-if="draft.resource">
                <div class="draft-card-head">
                  <label class="checkline">
                    <input v-model="selected.resource" type="checkbox" />
                    <strong>机房货源</strong>
                  </label>
                  <span class="tag green">货源入库</span>
                </div>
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
                <div class="form-grid" style="margin-top:10px">
                  <label class="field"><span>供应方名称（必填）</span><input v-model="draft.resource.supplierName" class="input" placeholder="如：克拉玛依智算中心" /></label>
                  <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.resource.modelText" class="input" placeholder="如：H200 8卡整机" /></label>
                  <label class="field"><span>可租台数</span><input v-model.number="draft.resource.rentableMachines" type="number" min="0" class="input" /></label>
                  <label class="field"><span>报价金额（元）</span><input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input" /></label>
                  <label class="field"><span>报价单位</span><input v-model="draft.resource.quoteUnit" class="input" /></label>
                  <label class="field"><span>交付状态</span><select v-model="draft.resource.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
                </div>
                <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.resource.region" /></div>
                <details class="more-fields">
                  <summary>硬件配置与商务条款<span class="muted"> · 已识别 {{ resourceExtraCount }} 项</span></summary>
                  <div class="form-grid" style="margin-top:8px">
                    <label class="field"><span>精确型号</span><input v-model="draft.resource.model" class="input" placeholder="自动映射" /></label>
                    <label class="field"><span>品牌</span><select v-model="draft.resource.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
                    <label class="field"><span>付款方式</span><select v-model="draft.resource.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
                    <label class="field"><span>跨节点组网</span><select v-model="draft.resource.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
                    <label class="field"><span>CPU</span><input v-model="draft.resource.machineSpec.cpu" class="input" /></label>
                    <label class="field"><span>内存</span><input v-model="draft.resource.machineSpec.memory" class="input" /></label>
                    <label class="field"><span>存储</span><input v-model="draft.resource.machineSpec.storage" class="input" /></label>
                    <label class="field"><span>网络带宽</span><input v-model="draft.resource.machineSpec.bandwidth" class="input" /></label>
                  </div>
                </details>
              </div>

              <!-- 关联商机同步项 -->
              <template v-if="dealId">
                <div class="section-title"><h2>同步到商机：{{ activeDeal?.title }}</h2><span class="tag blue">需确认</span></div>
                <div class="draft-card"><textarea v-model="draft.summary" class="textarea"></textarea><label class="checkline"><input v-model="selected.summary" type="checkbox" />保存为跟进记录</label></div>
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
          </template>
        </section>
      </div>

      <!-- 底部全局保存栏 -->
      <footer class="record-footer">
        <span class="drawer-save-meta">{{ draft ? saveSummaryText : '拆单后即可在右侧核对并入库' }}</span>
        <div class="drawer-save-actions">
          <button v-if="draft || sourceText" class="btn" type="button" @click="resetToInput">清空重来</button>
          <button class="btn" type="button" @click="$emit('close')">取消</button>
          <button class="btn btn-pri" type="button" :disabled="!draft" @click="save">确认入库</button>
        </div>
      </footer>
    </aside>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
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
const sourceText = ref(props.initialText || '')
const dealId = ref(props.dealId)
const draft = ref(null)
const aiParsing = ref(false)
const parseSource = ref('')
const parseLatencyMs = ref(0)
const showDealLink = ref(Boolean(props.dealId))
const showConverter = ref(false)
const textareaRef = ref(null)

const selected = ref({ summary: true, next: true, stock: true, quote: true, intent: true, demand: true, resource: true })
const activeDeal = computed(() => props.state.deals.find(d => d.id === dealId.value))
const resourcesForDeal = computed(() => { const deal = activeDeal.value; const ids = new Set([deal?.primaryResourceId, ...(deal?.candidateResourceIds || [])].filter(Boolean)); return props.state.resources.filter(r => !ids.size || ids.has(r.id)) })
const duplicateDemandDrafts = computed(() => (targetMode.value === 'new' && draft.value?.demand && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('demand', draft.value.demand, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
const duplicateResourceDrafts = computed(() => (targetMode.value === 'new' && draft.value?.resource && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('resource', draft.value.resource, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])

const demandExtraCount = computed(() => {
  const d = draft.value?.demand
  if (!d) return 0
  return [
    d.customerBrand,
    d.purpose,
    d.networkNeed && d.networkNeed !== '待确认' ? d.networkNeed : '',
    d.paymentPreference && d.paymentPreference !== '待确认' ? d.paymentPreference : ''
  ].filter(Boolean).length
})

const resourceExtraCount = computed(() => {
  const r = draft.value?.resource
  if (!r) return 0
  return [
    r.model,
    r.machineBrand,
    r.paymentMethod && r.paymentMethod !== '待确认' ? r.paymentMethod : '',
    r.clusterNetwork && r.clusterNetwork !== '待确认' ? r.clusterNetwork : '',
    r.machineSpec?.cpu,
    r.machineSpec?.memory,
    r.machineSpec?.storage,
    r.machineSpec?.bandwidth
  ].filter(Boolean).length
})

const saveSummaryText = computed(() => {
  if (targetMode.value === 'resource') return '将增量回填到已有货源'
  if (targetMode.value === 'demand') return '将增量回填到已有需求'
  const parts = []
  if (selected.value.demand && draft.value?.demand) parts.push('客户需求')
  if (selected.value.resource && draft.value?.resource) parts.push('机房货源')
  if (dealId.value) parts.push('商机同步')
  return parts.length ? `将入库：${parts.join(' + ')}` : '未勾选入库项'
})

function switchToBackfill(mode, id) {
  targetMode.value = mode
  if (mode === 'demand') targetDemandId.value = id
  else targetResourceId.value = id
  emit('notify', '已切换为回填已有记录，可核对后直接保存')
}

function resetToInput() {
  sourceText.value = ''
  draft.value = null
  parseSource.value = ''
  parseLatencyMs.value = 0
  nextTick(() => textareaRef.value?.focus())
}

watch(() => props.dealId, value => {
  dealId.value = value || ''
  if (value) showDealLink.value = true
})
watch(() => props.initialText, value => {
  if (value) {
    sourceText.value = value
    if (props.autoParse) smartParse()
  }
})
onMounted(() => {
  if (props.initialText && props.autoParse) smartParse()
  else nextTick(() => textareaRef.value?.focus())
})

async function pasteAndPrepare() {
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (!text.trim()) {
      emit('notify', '剪贴板里暂时没有文本，请先复制后再试')
      return
    }
    sourceText.value = text
    smartParse()
  } catch {
    emit('notify', '浏览器未授权读取剪贴板，请直接 Ctrl+V 粘贴到文本框')
  }
}

function prepare(isFallback = false) {
  if (!sourceText.value.trim()) { emit('notify', '请先在左侧粘贴沟通内容或参数表'); return }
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
  parseSource.value = 'local'
  parseLatencyMs.value = 0
  if (!isFallback && !parsed.demandDraft && !parsed.resourceDraft && !dealId.value) {
    emit('notify', '未识别到明显算力参数，可调整原文后重试')
  }
}

async function smartParse() {
  if (!sourceText.value.trim()) { emit('notify', '请先在左侧粘贴沟通内容或参数表'); return }
  aiParsing.value = true
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'parse', input: sourceText.value.trim() })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      prepare(true)
      emit('notify', res.status === 400 ? '未配置 AI Key，已自动使用本地规则拆单' : (payload.error || 'AI 暂不可用，已自动切换本地规则拆单'))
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
    parseSource.value = 'ai'
    parseLatencyMs.value = Number(payload.latencyMs) || 0
    emit('notify', `DeepSeek AI 拆单完成（${payload.latencyMs || 0}ms），请在右侧对照核对`)
  } catch {
    prepare(true)
    emit('notify', '网络暂不可用，已自动切换本地规则拆单')
  } finally {
    aiParsing.value = false
  }
}

function mergeIntoResource() {
  if (!targetResourceId.value) { alert('请先选择要回填的已有货源'); return false }
  if (!draft.value?.resource) { alert('没有可回填的货源字段'); return false }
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
      if (mergeIntoResource()) emit('saved', '已将解析字段回填到已有货源')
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
.record-modal-backdrop {
  position: fixed; inset: 0; z-index: 90;
  background: rgba(15, 31, 38, 0.45);
  backdrop-filter: blur(2px);
  display: flex; align-items: center; justify-content: center;
  padding: 16px;
}
.record-modal {
  width: min(1040px, 96vw);
  height: min(760px, 88vh);
  background: #FFFFFF;
  border-radius: 14px;
  border: 1px solid var(--line);
  box-shadow: 0 24px 60px rgba(10, 28, 36, 0.24);
  display: flex; flex-direction: column;
  overflow: hidden;
}
.record-header {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 14px 20px; border-bottom: 1px solid var(--line); background: #FFFFFF;
  flex-shrink: 0; flex-wrap: wrap;
}
.record-header-title { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.record-header-title h2 { margin: 0; font-size: 1.08rem; font-weight: 700; color: var(--ink); }
.record-header-actions { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.btn-pri-soft { background: var(--surface-tint); color: var(--brand); border-color: #BDD7DF; }
.mode-tabs { display: inline-flex; gap: 3px; padding: 3px; border-radius: var(--r-sm); background: var(--surface-tint); }
.mode-tab { border: 0; border-radius: 6px; background: transparent; padding: 5px 10px; font-size: 0.82rem; color: var(--ink-2); white-space: nowrap; }
.mode-tab.active { background: var(--card); color: var(--brand-ink); font-weight: 600; box-shadow: 0 1px 4px rgba(20, 38, 48, 0.08); }

.record-workspace {
  flex: 1; min-height: 0;
  display: grid; grid-template-columns: minmax(300px, 38%) minmax(0, 62%);
}
.record-pane-left {
  display: flex; flex-direction: column; gap: 10px;
  padding: 16px 18px;
  background: #F8FAFB;
  border-right: 1px solid var(--line);
  min-height: 0;
}
.pane-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.pane-title { font-size: 0.86rem; font-weight: 600; color: var(--ink); }
.source-quick-links { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8rem; }
.source-textarea {
  flex: 1; min-height: 220px; resize: none;
  background: #FFFFFF; line-height: 1.55; font-size: 0.88rem;
}
.pane-left-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  flex-wrap: wrap; padding-top: 2px;
}
.deal-link-box { flex: 1; min-width: 140px; }
.deal-link-inline { display: flex; align-items: center; gap: 6px; }
.select-sm { min-height: 30px; padding: 4px 8px; font-size: 0.8rem; max-width: 210px; }
.parse-actions { display: inline-flex; align-items: center; gap: 12px; margin-left: auto; }
.muted-link { color: var(--ink-3); font-size: 0.82rem; }
.muted-link:hover { color: var(--brand); }

.record-pane-right {
  padding: 16px 20px;
  overflow-y: auto;
  background: #FFFFFF;
  min-height: 0;
}
.right-empty-state {
  height: 100%; min-height: 260px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; gap: 8px; padding: 24px;
}
.empty-badge {
  padding: 3px 10px; border-radius: 999px; font-size: 0.76rem; font-weight: 600;
  background: var(--surface-tint); color: var(--brand);
}
.right-empty-state strong { font-size: 0.98rem; color: var(--ink); }
.right-empty-state p { max-width: 340px; margin: 0; line-height: 1.55; }

.draft-status-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  flex-wrap: wrap; margin-bottom: 10px;
}
.draft-card { margin: 10px 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--card); }
.draft-card.demand-card { border-left: 3px solid #2563EB; }
.draft-card.resource-card { border-left: 3px solid #059669; }
.draft-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.draft-card > .textarea { margin: 0 0 8px; }
.more-fields {
  margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--line-soft);
}
.more-fields summary {
  cursor: pointer; font-size: 0.82rem; font-weight: 500; color: var(--ink-2);
}

.record-footer {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 20px; border-top: 1px solid var(--line); background: #FFFFFF;
  flex-shrink: 0;
}
.drawer-save-meta { font-size: 0.82rem; color: var(--ink-3); }
.drawer-save-actions { display: inline-flex; align-items: center; gap: 8px; }
.static-field { min-height: 32px; display: flex; align-items: center; gap: 8px; color: var(--ink-3); font-size: 0.85rem; }

@media (max-width: 880px) {
  .record-modal { height: 92vh; }
  .record-workspace { grid-template-columns: 1fr; overflow-y: auto; }
  .record-pane-left { border-right: 0; border-bottom: 1px solid var(--line); }
  .source-textarea { min-height: 150px; }
  .record-pane-right { overflow-y: visible; }
}
</style>
