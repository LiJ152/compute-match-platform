<template>
  <section class="page">
    <TopbarPortal>
      <template #left>
        <button class="link-button" type="button" @click="$emit('navigate', 'deals')">‹ 返回商机看板</button>
      </template>
    </TopbarPortal>

    <PageHeader title="新建商机" subtitle="左选买方客户、右选机房货源，一屏立项开谈">
      <template #badge>
        <span v-if="selectedDemand?.isDemo" class="demo-pill">演示数据</span>
      </template>
    </PageHeader>

    <!-- 防串单草稿恢复提示条（默认不污染新单） -->
    <div v-if="pendingResumeDraft" class="banner blue" style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div>
        <strong>上次有一张未建完的商机草稿（「{{ pendingResumeDraft.title || '未命名商机' }}」），要继续吗？</strong>
      </div>
      <div class="actions">
        <button class="btn btn-sm" type="button" @click="discardResumeDraft">丢弃，开干净新单</button>
        <button class="btn btn-sm btn-pri" type="button" @click="applyResumeDraft">恢复草稿</button>
      </div>
    </div>

    <!-- 上半屏：左右供需选配栏 -->
    <div class="quick-deal-split">
      <!-- 1. 买方客户（必选） -->
      <section class="card pane-buyer">
        <div class="card-h">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="role-dot buyer"></span>
            <b>1. 选择买方客户（必选）</b>
          </div>
          <button class="btn btn-sm" type="button" @click="openInlineCreate('demand')">＋ 当场新建客户</button>
        </div>
        <div class="card-body" style="display:grid;gap:10px">
          <input v-model="demandSearch" class="input" placeholder="搜客户名称、型号或城市" />
          <div class="pick-list">
            <label
              v-for="item in filteredDemands"
              :key="item.id"
              class="pick-card"
              :class="{ selected: draft.demandId === item.id }"
            >
              <input v-model="draft.demandId" type="radio" :value="item.id" />
              <div class="pick-main">
                <div class="pick-top">
                  <strong>{{ item.customerName || '客户待补' }}</strong>
                  <span class="tag" :class="item.status === '已转撮合单' ? 'teal' : item.status === '需求确认中' ? 'blue' : 'amber'">{{ item.status || '待核验' }}</span>
                </div>
                <div class="pick-sub">
                  <span>{{ modelText(item) }}</span>
                  <span class="muted">·</span>
                  <span>{{ qtyText(item) }}</span>
                  <span v-if="regionLabel(item.region)" class="muted">· {{ regionLabel(item.region) }}</span>
                </div>
              </div>
              <div class="pick-right num">
                {{ item.budget ? `¥${Number(item.budget).toLocaleString('zh-CN')}/${item.budgetPeriod || '月'}` : '预算待补' }}
              </div>
            </label>
            <div v-if="!filteredDemands.length" class="empty">
              <strong>没有匹配的客户需求</strong>
              <button class="btn btn-sm btn-pri" type="button" style="margin-top:8px" @click="openInlineCreate('demand')">＋ 当场新建客户</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. 候选机房（可多选，也可暂不选） -->
      <section class="card pane-seller">
        <div class="card-h">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="role-dot seller"></span>
            <b>2. 选择候选机房（可多选，也可暂不选）</b>
          </div>
          <button class="btn btn-sm" type="button" @click="openInlineCreate('resource')">＋ 当场新建机房</button>
        </div>
        <div class="card-body" style="display:grid;gap:10px">
          <input v-model="resourceSearch" class="input" placeholder="搜机房名称、型号、地域" />
          <div class="pick-list">
            <label
              v-for="row in sortedResources"
              :key="row.resource.id"
              class="pick-card"
              :class="{ selected: draft.candidateResourceIds.includes(row.resource.id) }"
            >
              <input v-model="draft.candidateResourceIds" type="checkbox" :value="row.resource.id" />
              <div class="pick-main">
                <div class="pick-top">
                  <strong>{{ row.resource.supplierName || '供应方待补' }}</strong>
                  <span v-if="row.evalRes" class="tag" :class="row.evalRes.conclusion === '符合' ? 'teal' : row.evalRes.conclusion === '部分符合' ? 'amber' : 'gray'">{{ row.evalRes.conclusion }}</span>
                  <span class="tag" :class="row.resource.stockStatus === '可租' ? 'teal' : 'amber'">{{ row.resource.stockStatus || '待确认' }}</span>
                </div>
                <div class="pick-sub">
                  <span>{{ modelText(row.resource) }} · 可租 {{ row.resource.rentableMachines ?? '待补' }} 台</span>
                  <span v-if="state.role === 'boss' && row.spreadHint" :class="/超出/.test(row.spreadHint) ? 'text-red' : 'text-teal'">· {{ row.spreadHint }}</span>
                </div>
              </div>
              <div class="pick-right num" style="color:#15805B">
                <template v-if="state.role === 'boss'">
                  {{ row.quote?.amount ? `¥${Number(row.quote.amount).toLocaleString('zh-CN')} ${row.quote.unit}` : '待报价' }}
                </template>
                <span v-else class="small muted">底价已隐藏</span>
              </div>
            </label>
            <div v-if="!sortedResources.length" class="empty">
              <strong>没有匹配的机房货源</strong>
              <button class="btn btn-sm btn-pri" type="button" style="margin-top:8px" @click="openInlineCreate('resource')">＋ 当场新建机房</button>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- 下半屏：3. 商机预览与一键立项 -->
    <section class="card preview-card" style="margin-top:14px">
      <div class="card-h">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <b>3. 商机预览与一键立项</b>
          <span v-if="selectedDemand" class="tag blue">买方：{{ selectedDemand.customerName }}</span>
          <span v-if="primaryResource" class="tag teal">主选机房：{{ primaryResource.supplierName }}</span>
        </div>
        <span class="small muted">服务费、收款计划与同行分佣已整合至商机详情「签约算账三步走」，立项后按进度填写即可</span>
      </div>

      <div class="card-body" style="display:grid;gap:14px">
        <div class="form-grid cols-3">
          <label class="field span-2">
            <span>商机标题</span>
            <input v-model="draft.title" class="input" placeholder="选好客户后自动生成，如：深圳智语 · H200 8卡" />
          </label>
          <label class="field">
            <span>资源规模</span>
            <input v-model="draft.scale" class="input" placeholder="如：2 台 × 6 个月" />
          </label>
        </div>

        <!-- 价格联动预览 -->
        <div class="price-preview-box">
          <div class="form-grid cols-3" style="align-items:end">
            <div class="field">
              <span>上游参考底价</span>
              <div class="static-price num">
                <template v-if="state.role === 'boss'">
                  {{ upstreamQuote ? `¥${Number(upstreamQuote.amount).toLocaleString('zh-CN')} ${upstreamQuote.unit}` : '暂未选机房或待报价' }}
                </template>
                <span v-else class="small muted">底价已隐藏（演示模式）</span>
              </div>
            </div>
            <label class="field">
              <span>建议对客报价（元，可留空）</span>
              <input v-model.number="draft.customerAmount" type="number" min="0" step="100" class="input" placeholder="自动按偏好加价或留空" />
            </label>
            <div class="field">
              <span>计价单位</span>
              <select v-model="draft.customerUnit" class="select">
                <option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option>
              </select>
            </div>
          </div>

          <div v-if="state.role === 'boss' && upstreamQuote" class="markup-pill-row">
            <span class="small muted">快捷加价：</span>
            <button type="button" class="chip-btn" :class="{ active: markupPref === 'pct_3' }" @click="applyMarkupPreset('pct_3')">+3%</button>
            <button type="button" class="chip-btn" :class="{ active: markupPref === 'pct_5' }" @click="applyMarkupPreset('pct_5')">+5%</button>
            <button type="button" class="chip-btn" :class="{ active: markupPref === 'pct_8' }" @click="applyMarkupPreset('pct_8')">+8%</button>
            <button type="button" class="chip-btn" :class="{ active: markupPref === 'amt_5000' }" @click="applyMarkupPreset('amt_5000')">+5000元</button>
            <button v-if="customerTargetUnitPrice > 0" type="button" class="chip-btn" @click="applyCustomerBudgetPrice">按客户折合单价（¥{{ customerTargetUnitPrice.toLocaleString('zh-CN') }}）</button>
            <span v-if="spreadSummary" class="small num" :class="isPriceInverted ? 'text-red' : 'text-teal'" style="margin-left:auto;font-weight:600">
              {{ spreadSummary }}
            </span>
          </div>
          <div v-if="state.role === 'boss' && isPriceInverted" class="small text-red">⚠ 对客报价低于上游底价，请确认金额或单位</div>
        </div>

        <!-- 下一步行动与跟进日期 -->
        <div class="form-grid" style="align-items:end">
          <label class="field">
            <span>下一步行动</span>
            <input v-model="draft.nextStep" class="input" placeholder="如：向客户发送报价方案" />
          </label>
          <div class="field">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span>下次跟进日期</span>
              <div style="display:flex;gap:4px">
                <button type="button" class="chip-btn" @click="setFollowUpQuick('tomorrow')">明天</button>
                <button type="button" class="chip-btn" @click="setFollowUpQuick('3days')">3天后</button>
                <button type="button" class="chip-btn" @click="setFollowUpQuick('nextMonday')">下周一</button>
              </div>
            </div>
            <DatePicker v-model="draft.nextStepDue" preset="followup" aria-label="下次跟进日期" />
          </div>
        </div>

        <!-- 折叠选填区 -->
        <details class="more-details">
          <summary>展开补充负责人与签约主体（选填）</summary>
          <div class="form-grid cols-3" style="margin-top:10px">
            <label class="field"><span>商务负责人</span><input v-model="draft.owner" class="input" placeholder="当前用户" /></label>
            <label class="field"><span>直签客户主体</span><input v-model="draft.customerEntity" class="input" placeholder="待补" /></label>
            <label class="field"><span>直签机房主体</span><input v-model="draft.supplierEntity" class="input" placeholder="待补" /></label>
          </div>
        </details>

        <div class="quick-deal-actions">
          <button class="btn" type="button" @click="$emit('navigate', 'deals')">取消</button>
          <button class="btn" :class="{ 'btn-pri': !primaryResource }" type="button" :disabled="!draft.demandId" @click="submitDeal(false)">
            直接立项 →
          </button>
          <button
            v-if="primaryResource"
            class="btn btn-pri"
            type="button"
            :disabled="!draft.demandId"
            @click="submitDeal(true)"
          >立项并发报价图 →</button>
        </div>
      </div>
    </section>

    <!-- 当场新建客户 / 机房弹窗（复用万能录单窗） -->
    <RecordDrawer
      v-if="inlineCreateMode"
      :state="state"
      :api="api"
      initial-mode="manual"
      :initial-manual-tab="inlineCreateMode"
      :quick-pick-only="true"
      @close="inlineCreateMode = ''"
      @record-created="onInlineRecordCreated"
      @notify="$emit('notify', $event)"
    />
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { QUOTE_UNITS, deriveContractQuantity } from '../data.js'
import RecordDrawer from '../components/RecordDrawer.vue'
import TopbarPortal from '../components/TopbarPortal.vue'
import PageHeader from '../components/PageHeader.vue'
import DatePicker from '../components/DatePicker.vue'

const DRAFT_KEY = '算力整合平台-v2.3:quick-deal-draft'
const LEGACY_DRAFT_KEY = '算力整合平台-v2.2:new-deal-draft'
const MARKUP_PREF_KEY = 'suanli_quick_deal_markup_v1'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'open-deal', 'notify'])
const route = useRoute()

const demandSearch = ref('')
const resourceSearch = ref('')
const inlineCreateMode = ref('')
const pendingResumeDraft = ref(null)

function loadMarkupPref() {
  try {
    return localStorage.getItem(MARKUP_PREF_KEY) || 'pct_5'
  } catch {
    return 'pct_5'
  }
}
const markupPref = ref(loadMarkupPref())

function defaultTomorrow() {
  return props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate('tomorrow') : ''
}

const draft = reactive({
  demandId: '',
  candidateResourceIds: [],
  title: '',
  scale: '',
  owner: '当前用户',
  customerEntity: '',
  supplierEntity: '',
  customerAmount: null,
  customerUnit: '元 / 台 / 月',
  nextStep: '向客户发送报价方案',
  nextStepDue: defaultTomorrow()
})

function regionLabel(value) {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return ''
  return [value.province, value.city, value.customTag, value.label].filter(Boolean).join(' / ')
}
function modelText(item) {
  const brand = item?.customerBrand === '其他' ? (item?.customerBrandCustom || '') : (item?.customerBrand || item?.machineBrand || item?.brand || '')
  const spec = item?.modelText || (item?.model === '其他' ? (item?.customModel || '其他型号') : item?.model)
  return [brand, spec].filter(Boolean).join(' ') || item?.serviceType || '规格待补'
}
function qtyText(d) {
  if (d?.machineCount > 0 && d?.totalCards > 0) return `${d.machineCount} 台（${d.totalCards} 卡）`
  if (d?.machineCount > 0) return `${d.machineCount} 台`
  if (d?.totalCards > 0) return `${d.totalCards} 卡`
  return '数量待补'
}
function activeQuoteOf(r) {
  return [...(r?.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代' && Number(q.amount) > 0) || null
}

const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const visibleDemands = computed(() => props.state.demands.filter(d => (!hideDemo.value || !d.isDemo) && d.status !== '无效·暂停'))
const visibleResources = computed(() => props.state.resources.filter(r => (!hideDemo.value || !r.isDemo) && !['已下架', '下架', '已租出', '已售出'].includes(r.listingStatus || '')))

const filteredDemands = computed(() => {
  const kw = demandSearch.value.trim().toLowerCase()
  const list = visibleDemands.value.filter(d => !kw || [d.customerName, d.modelText, d.model, regionLabel(d.region)].join(' ').toLowerCase().includes(kw))
  return list.slice().sort((a, b) => {
    if (draft.demandId === a.id) return -1
    if (draft.demandId === b.id) return 1
    const aPending = a.status === '已转撮合单' ? 1 : 0
    const bPending = b.status === '已转撮合单' ? 1 : 0
    return aPending - bPending
  })
})

const selectedDemand = computed(() => props.state.demands.find(d => d.id === draft.demandId) || null)
const primaryResource = computed(() => props.state.resources.find(r => r.id === draft.candidateResourceIds[0]) || null)
const upstreamQuote = computed(() => activeQuoteOf(primaryResource.value))

const sortedResources = computed(() => {
  const kw = resourceSearch.value.trim().toLowerCase()
  const dem = selectedDemand.value
  const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }
  return visibleResources.value
    .filter(r => !kw || [r.supplierName, modelText(r), regionLabel(r.region), r.serviceType].join(' ').toLowerCase().includes(kw))
    .map(resource => {
      const evalRes = dem && props.api.evaluateMatch ? props.api.evaluateMatch(dem, resource, { model: true, quantity: true, region: true, invoice: true }, props.state.role) : null
      const spreadHint = dem && props.api.computeSpreadHint ? props.api.computeSpreadHint(dem, resource) : ''
      return { resource, quote: activeQuoteOf(resource), evalRes, spreadHint }
    })
    .sort((a, b) => {
      const aSel = draft.candidateResourceIds.includes(a.resource.id) ? 1 : 0
      const bSel = draft.candidateResourceIds.includes(b.resource.id) ? 1 : 0
      if (aSel !== bSel) return bSel - aSel
      if (a.evalRes && b.evalRes) {
        const hd = (a.evalRes.hardReasons?.length || 0) - (b.evalRes.hardReasons?.length || 0)
        if (hd) return hd
        const td = (rank[a.evalRes.conclusion] ?? 9) - (rank[b.evalRes.conclusion] ?? 9)
        if (td) return td
      }
      return 0
    })
})

const customerTargetUnitPrice = computed(() => {
  const d = selectedDemand.value
  const uq = upstreamQuote.value
  if (!d?.budget || !uq?.unit) return 0
  if (String(uq.unit).replace(/\s+/g, '').includes('台/月')) {
    return Math.round(Number(d.budget) / Math.max(1, Number(d.machineCount) || 1))
  }
  return 0
})

function calcMarkupAmount(baseAmount, pref) {
  const base = Number(baseAmount)
  if (!Number.isFinite(base) || base <= 0) return null
  if (pref === 'pct_3') return Math.round(base * 1.03)
  if (pref === 'pct_5') return Math.round(base * 1.05)
  if (pref === 'pct_8') return Math.round(base * 1.08)
  if (pref === 'amt_5000') return Math.round(base + 5000)
  return Math.round(base * 1.05)
}

function applyMarkupPreset(pref) {
  markupPref.value = pref
  try { localStorage.setItem(MARKUP_PREF_KEY, pref) } catch {}
  if (upstreamQuote.value?.amount) {
    draft.customerAmount = calcMarkupAmount(upstreamQuote.value.amount, pref)
    draft.customerUnit = upstreamQuote.value.unit || '元 / 台 / 月'
  }
}

function applyCustomerBudgetPrice() {
  if (customerTargetUnitPrice.value > 0) {
    draft.customerAmount = customerTargetUnitPrice.value
    draft.customerUnit = upstreamQuote.value?.unit || '元 / 台 / 月'
  }
}

const isPriceInverted = computed(() => {
  if (!upstreamQuote.value?.amount || !draft.customerAmount) return false
  if ((upstreamQuote.value.unit || '') !== (draft.customerUnit || '')) return false
  return Number(draft.customerAmount) < Number(upstreamQuote.value.amount)
})

const spreadSummary = computed(() => {
  if (!upstreamQuote.value?.amount || !draft.customerAmount) return ''
  if ((upstreamQuote.value.unit || '') !== (draft.customerUnit || '')) return '计价单位不同，请手动核对毛利'
  const diff = Number(draft.customerAmount) - Number(upstreamQuote.value.amount)
  const qty = Math.max(1, deriveContractQuantity(selectedDemand.value))
  const isPerMachine = String(draft.customerUnit || '').replace(/\s+/g, '').includes('台/')
  const totalHint = isPerMachine && qty > 1 ? ` · 整单月差价约 ¥${(diff * qty).toLocaleString('zh-CN')}` : ''
  return `单台差价 ${diff >= 0 ? '+' : ''}¥${diff.toLocaleString('zh-CN')}${totalHint}`
})

watch(selectedDemand, (item) => {
  if (!item) return
  draft.title = `${item.customerName || '客户'} · ${modelText(item)}`
  draft.scale = [item.machineCount ? `${item.machineCount} 台` : (item.totalCards ? `${item.totalCards} 卡` : ''), item.rentMonths ? `${item.rentMonths} 个月` : ''].filter(Boolean).join(' × ')
  draft.customerEntity = item.customerName || ''
})

watch(primaryResource, (res) => {
  if (!res) {
    if (!draft.nextStep || draft.nextStep === '向客户发送报价方案') {
      draft.nextStep = '寻找匹配机房货源'
    }
    return
  }
  draft.supplierEntity = res.supplierName || ''
  if (!draft.nextStep || draft.nextStep === '寻找匹配机房货源') {
    draft.nextStep = '向客户发送报价方案'
  }
  const q = activeQuoteOf(res)
  if (q) {
    draft.customerUnit = q.unit || '元 / 台 / 月'
    draft.customerAmount = calcMarkupAmount(q.amount, markupPref.value)
  }
})

// 外部带 demandId 进入时直接选中，不弹草稿恢复
const incomingDemandId = computed(() => String(route?.query?.demandId || props.selectedId || '').trim())
watch(incomingDemandId, (id) => {
  if (!id) return
  if (props.state.demands.some(d => d.id === id)) {
    draft.demandId = id
    pendingResumeDraft.value = null
  }
}, { immediate: true })

// 仅当无外部 demandId 时检测旧草稿提示恢复
onMounted(() => {
  if (!incomingDemandId.value) {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || localStorage.getItem(LEGACY_DRAFT_KEY) || 'null')
      if (saved && typeof saved === 'object' && (saved.demandId || saved.title)) {
        pendingResumeDraft.value = saved
      }
    } catch {}
  }
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})

function onKeydown(e) {
  if (e.key === 'Escape' && inlineCreateMode.value && !e.defaultPrevented) {
    e.preventDefault()
    e.stopImmediatePropagation()
    inlineCreateMode.value = ''
  }
}

watch(draft, (val) => {
  if (!val.demandId && !val.candidateResourceIds.length) return
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(val)) } catch {}
}, { deep: true })

function applyResumeDraft() {
  if (!pendingResumeDraft.value) return
  Object.assign(draft, pendingResumeDraft.value)
  pendingResumeDraft.value = null
}
function discardResumeDraft() {
  pendingResumeDraft.value = null
  try {
    localStorage.removeItem(DRAFT_KEY)
    localStorage.removeItem(LEGACY_DRAFT_KEY)
  } catch {}
}

function setFollowUpQuick(preset) {
  if (props.api.computeQuickFollowUpDate) {
    draft.nextStepDue = props.api.computeQuickFollowUpDate(preset)
  }
}

function openInlineCreate(tab) {
  inlineCreateMode.value = tab
}
function onInlineRecordCreated({ demandId, resourceId }) {
  if (demandId) draft.demandId = demandId
  if (resourceId && !draft.candidateResourceIds.includes(resourceId)) {
    draft.candidateResourceIds = [resourceId, ...draft.candidateResourceIds]
  }
  inlineCreateMode.value = ''
}

function submitDeal(openQuote = false) {
  if (!draft.demandId) return emit('notify', '请先选择买方客户')
  try {
    const dem = selectedDemand.value
    const isDemo = Boolean(dem?.isDemo)
    const primaryResId = draft.candidateResourceIds[0] || ''
    const qty = deriveContractQuantity(dem)
    let deal = null

    if (primaryResId) {
      const res = props.state.resources.find(r => r.id === primaryResId)
      const evalRes = props.api.evaluateMatch
        ? props.api.evaluateMatch(dem, res, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        : { dimensions: [], conclusion: '待补资料', diffReasons: [] }
      const match = props.api.saveMatch({
        demandId: draft.demandId,
        resourceId: primaryResId,
        hardFilterResult: evalRes.hardReasons?.length ? '需核对' : '符合硬条件',
        dimensions: evalRes.dimensions || [],
        conclusion: evalRes.conclusion || '待补资料',
        diffReasons: evalRes.diffReasons || [],
        missingFields: [],
        isDemo
      })
      deal = props.api.createDealFromMatch(match.id, {
        title: draft.title || `${dem?.customerName || '客户'} · ${modelText(dem)}`,
        scale: draft.scale,
        primaryResourceId: primaryResId,
        candidateResourceIds: draft.candidateResourceIds.slice(),
        owner: draft.owner || '当前用户',
        nextStep: draft.nextStep || '向客户发送报价方案',
        nextStepDue: draft.nextStepDue || '',
        nextFollowUpAt: draft.nextStepDue || '',
        contract: {
          customerEntity: draft.customerEntity || dem?.customerName || '',
          supplierEntity: draft.supplierEntity || res?.supplierName || '',
          rentMonths: Number(dem?.rentMonths) || 1,
          unitPrice: Number(draft.customerAmount) || 0,
          quantity: qty
        },
        isDemo
      })
    } else {
      deal = props.api.saveDeal({
        title: draft.title || `${dem?.customerName || '客户'} · ${modelText(dem)}`,
        demandId: draft.demandId,
        scale: draft.scale,
        candidateResourceIds: [],
        primaryResourceId: '',
        owner: draft.owner || '当前用户',
        stage: 0,
        nextStep: draft.nextStep || '寻找匹配机房货源',
        nextStepDue: draft.nextStepDue || '',
        nextFollowUpAt: draft.nextStepDue || '',
        contract: {
          customerEntity: draft.customerEntity || dem?.customerName || '',
          supplierEntity: draft.supplierEntity || '',
          rentMonths: Number(dem?.rentMonths) || 1,
          unitPrice: Number(draft.customerAmount) || 0,
          quantity: qty
        },
        fee: {},
        intermediaryFees: [],
        logs: [],
        isDemo
      })
      if (dem && dem.status !== '无效·暂停' && dem.status !== '已转撮合单') {
        dem.status = '已转撮合单'
        dem.updatedAt = new Date().toISOString()
      }
      props.api.addFollowUp('deal', deal.id, {
        channel: '系统',
        content: '快速立项建单',
        origin: '建单',
        nextFollowUpAt: draft.nextStepDue || '',
        nextFollowUpNote: draft.nextStep || '',
        isDemo
      })
    }

    if (Number(draft.customerAmount) > 0) {
      props.api.saveQuote(deal.id, 'customer', {
        amount: Number(draft.customerAmount),
        unit: draft.customerUnit || '元 / 台 / 月',
        priceMode: '含税',
        invoiceType: '专票',
        sourceType: '人工确认',
        changeReason: '一屏快建自动带入建议报价',
        isDemo
      })
    }

    discardResumeDraft()
    emit('notify', openQuote ? '已立项建单，正在打开对客报价卡' : `已立项建单：${deal.title}`)
    if (openQuote) {
      emit('open-deal', { dealId: deal.id, openQuote: true })
    } else {
      emit('navigate', 'deal-detail', deal.id)
    }
  } catch (error) {
    emit('notify', error.message || '立项失败，请检查后重试')
  }
}
</script>

<style scoped>
.quick-deal-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
.pane-buyer { border-top: 3px solid #1D6FD6; }
.pane-seller { border-top: 3px solid #15805B; }
.role-dot { width: 9px; height: 9px; border-radius: 999px; display: inline-block; }
.role-dot.buyer { background: #1D6FD6; }
.role-dot.seller { background: #15805B; }

.pick-list {
  display: grid; gap: 8px; max-height: 310px; overflow-y: auto; padding-right: 2px;
}
.pick-card {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r-sm);
  background: var(--card); cursor: pointer; transition: border-color 0.12s, background 0.12s;
}
.pick-card:hover { border-color: var(--brand); background: var(--surface-soft); }
.pick-card.selected { border-color: var(--brand); background: #EDF5F7; }
.pick-main { flex: 1; min-width: 0; display: grid; gap: 3px; }
.pick-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pick-top strong { font-size: 0.94rem; color: var(--ink); }
.pick-sub { font-size: 0.82rem; color: var(--ink-2); display: flex; gap: 6px; flex-wrap: wrap; }
.pick-right { font-size: 0.88rem; font-weight: 600; white-space: nowrap; flex-shrink: 0; color: var(--ink); }

.price-preview-box {
  padding: 12px 14px; border-radius: 10px;
  background: #F6F8F9; border: 1px solid #E5ECEF;
  display: grid; gap: 10px;
}
.static-price {
  min-height: 36px; display: flex; align-items: center; padding: 0 10px;
  border-radius: 8px; background: #FFFFFF; border: 1px solid var(--line-soft);
  font-weight: 600; color: #15805B;
}
.markup-pill-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.chip-btn {
  padding: 3px 9px; border-radius: 6px; border: 1px solid #DCE4E8;
  background: #FFFFFF; color: var(--ink-2); font-size: 0.78rem; cursor: pointer;
}
.chip-btn:hover { border-color: var(--brand); color: var(--ink); }
.chip-btn.active { background: var(--brand); color: #FFFFFF; border-color: var(--brand); }

.more-details summary { font-size: 0.84rem; color: var(--brand); cursor: pointer; user-select: none; }
.quick-deal-actions {
  display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap;
  padding-top: 8px; border-top: 1px dashed var(--line-soft);
}

@media (max-width: 920px) {
  .quick-deal-split { grid-template-columns: 1fr; }
}
</style>
