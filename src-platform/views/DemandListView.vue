<template>
  <section class="page">
    <PageHeader title="需求全表">
      <template #subtitle>
        共 <b>{{ baseDemands.length }}</b> 条客户需求档案
      </template>
      <template #actions>
        <button class="btn" type="button" @click="exportDemandsCsv">导出表格</button>
        <button class="btn" type="button" @click="$emit('navigate','match')">快速配货</button>
        <button class="btn btn-pri" type="button" @click="$emit('record', { mode: 'manual', manualTab: 'demand' })">+ 新建需求</button>
      </template>
    </PageHeader>

    <div v-if="showForm" class="card new-demand">
      <div class="card-h">
        <b>新建客户需求（精准 7 项）</b>
        <span class="tag amber">字段可留空先存</span>
      </div>
      <div class="card-body">
        <div v-if="duplicateDemands.length" class="banner" style="margin-bottom:10px">
          <div>
            <strong>防撞单/防重提醒：库里已有相似客户需求</strong>
            <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
              <button v-for="dup in duplicateDemands" :key="dup.id" type="button" class="link-button" @click="$emit('navigate', 'demand-detail', dup.id)">
                {{ dup.title }}（{{ dup.subtitle }} · {{ dup.reason }}）→
              </button>
            </div>
          </div>
        </div>
        <div class="form-grid cols-3">
          <label class="field required">
            <span class="field-label">1. 客户名称</span>
            <input v-model="form.customerName" class="input" placeholder="公司或机构名称" />
          </label>
          <label class="field">
            <span class="field-label">联系人姓名</span>
            <input v-model="contactName" class="input" placeholder="如：张总" />
          </label>
          <label class="field">
            <span class="field-label">联系人微信 / 手机</span>
            <input v-model="contactWechat" class="input" placeholder="如：wx_zhang" />
          </label>
          <label class="field">
            <span class="field-label">2. 客户来源</span>
            <select v-model="form.source" class="select">
              <option value="手动">直客对接</option>
              <option value="公开采购">公开采购</option>
              <option value="中介介绍">同行转介</option>
              <option value="转介绍">老客转介绍</option>
              <option value="聊天文本">聊天整理</option>
            </select>
          </label>

          <label v-if="form.source === '中介介绍'" class="field span-3">
            <span class="field-label">关联带客同行（用于防撞单与返佣归属）</span>
            <select v-model="form.intermediaryId" class="select">
              <option value="">选择同行 / 渠道</option>
              <option v-for="item in visibleIntermediaries" :key="item.id" :value="item.id">{{ item.name }}（{{ item.channelRole || item.type }}）</option>
            </select>
          </label>

          <div class="field span-2">
            <span class="field-label">3. 显卡型号 / 规格（客户原话）</span>
            <ModelSpecPicker
              v-model="form.modelText"
              :benchmarks="getMergedBenchmarks(state.settings?.specBenchmarks)"
              placeholder="搜型号或直接输入，如：H200 / 4090 / 昇腾 910B"
              @select="({ spec }) => { if (spec) { form.category = spec.category || 'GPU'; form.brand = spec.brand || ''; form.productLine = spec.productLine || ''; form.model = spec.model || '' } }"
            />
          </div>
          <div class="form-grid" style="gap:8px">
            <label class="field">
              <span class="field-label">需求台数</span>
              <input v-model.number="form.machineCount" type="number" min="0" class="input" placeholder="如 2" />
            </label>
            <label class="field">
              <span class="field-label">或总卡数</span>
              <input v-model.number="form.totalCards" type="number" min="0" class="input" placeholder="如 16" />
            </label>
          </div>

          <label class="field">
            <span class="field-label">4. 租期（月）</span>
            <input v-model.number="form.rentMonths" type="number" min="0" class="input" placeholder="如 6" />
          </label>
          <label class="field">
            <span class="field-label">心理预算（元 / 月）</span>
            <input v-model.number="form.budget" type="number" min="0" class="input" placeholder="可留空待补" />
          </label>
          <label class="field span-3">
            <span class="field-label">5. 要求机房地区</span>
            <RegionPicker v-model="form.region" />
          </label>

          <label class="field">
            <span class="field-label">6. 组网硬性要求</span>
            <select v-model="form.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select>
          </label>
          <label class="field">
            <span class="field-label">要求发票</span>
            <select v-model="form.invoiceRequirement" class="select"><option>不限</option><option>专票</option><option>普票</option></select>
          </label>
          <div class="field">
            <span class="field-label">7. 响应截止日期</span>
            <DatePicker v-model="form.bidDeadline" preset="followup" aria-label="响应截止日期" />
          </div>

          <label class="field span-3">
            <span class="field-label">用途 / 一句话备注</span>
            <input v-model="form.purpose" class="input" placeholder="如：大模型微调 / 需要先远程试机 2 天" />
          </label>
        </div>

        <details class="spec-details">
          <summary>展开更多高级条件（业务线、精确芯片级联、付款偏好、地域规则）</summary>
          <div class="form-grid cols-3" style="margin-top:8px">
            <label class="field"><span class="field-label">业务线</span><select v-model="form.serviceType" class="select"><option v-for="t in SERVICE_TYPES" :key="t">{{ t }}</option></select></label>
            <label class="field"><span class="field-label">预算周期</span><select v-model="form.budgetPeriod" class="select"><option>月</option><option>总额</option><option>年</option></select></label>
            <label class="field"><span class="field-label">付款偏好</span><select v-model="form.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
            <label class="field"><span class="field-label">客户说的品牌</span><select v-model="form.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
            <label v-if="form.customerBrand === '其他'" class="field"><span class="field-label">自定义品牌</span><input v-model="form.customerBrandCustom" class="input" /></label>
          </div>
          <div style="margin-top:10px">
            <ModelCascade v-model="modelPick" :catalog="state.settings.modelCatalog" />
          </div>
          <div class="region-block">
            <div class="field-label">地域接受规则</div>
            <div class="region-rule-row">
              <input v-model="regionRule.name" class="input" placeholder="省 / 市 / 标签" />
              <select v-model="regionRule.attitude" class="select"><option>未询问</option><option>接受</option><option>有条件</option><option>拒绝</option></select>
              <input v-model="regionRule.reason" class="input" placeholder="原因 / 客户原话" />
              <button class="btn btn-sm" type="button" @click="addRegionRule">添加规则</button>
            </div>
            <div class="rule-chips"><span v-for="(rule,index) in form.regionAcceptance.rules" :key="index" :class="['tag', rule.attitude==='拒绝'?'red':rule.attitude==='有条件'?'amber':'teal']">{{ rule.region }} · {{ rule.attitude }} <button type="button" @click="form.regionAcceptance.rules.splice(index,1)">×</button></span></div>
          </div>
        </details>

        <div class="form-actions">
          <button class="btn" type="button" @click="showForm = false">取消</button>
          <button class="btn btn-pri" type="button" @click="createDemand">保存需求</button>
        </div>
      </div>
    </div>

    <section class="card">
      <div class="quick-view-bar" role="tablist" aria-label="需求快捷视图">
        <button :class="['qv-pill', { active: quickView === 'all' }]" type="button" @click="quickView = 'all'">全部 <span class="qv-count">{{ quickCounts.all }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'pending_match' }]" type="button" @click="quickView = 'pending_match'">待配货 <span class="qv-count">{{ quickCounts.pending_match }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'untouched' }]" type="button" @click="quickView = 'untouched'">3天未跟进 <span class="qv-count">{{ quickCounts.untouched }}</span></button>
      </div>
      <div class="toolbar">
        <input v-model="query" class="input" style="width:220px" placeholder="搜索客户、型号、地域" />
        <select v-model="statusFilter" class="select"><option value="">全部状态</option><option v-for="s in statuses" :key="s">{{ s }}</option></select>
        <select v-model="invoiceFilter" class="select"><option value="">全部发票</option><option>专票</option><option>普票</option><option>不限</option></select>
        <span class="toolbar-spacer"></span>
        <span class="muted small">{{ filtered.length }} 条需求</span>
      </div>
      <div class="table-wrap"><table class="table demand-table">
        <thead><tr><th style="width:17%">客户 / 来源</th><th style="width:19%">需求规格</th><th style="width:12%">数量 / 租期</th><th style="width:12%">地域 / 发票</th><th style="width:13%">预算 / 截止</th><th style="width:12%">状态</th><th style="width:148px;text-align:right">操作</th></tr></thead>
        <tbody>
          <tr v-for="(item, dIdx) in filtered" :key="item.id" :class="{ demo: item.isDemo }" @click="$emit('navigate','demand-detail',item.id)">
            <td>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0">
                <span class="row-title demand-client-link" :title="item.customerName || '客户待补'">{{ item.customerName || '客户待补' }}</span>
                <button v-if="item.customerName" class="link-button" type="button" style="font-size:0.8rem;flex-shrink:0" @click.stop="$emit('open-profile', { company: item.customerName })">全貌</button>
              </div>
              <span class="row-sub">{{ sourceLabel(item) }}</span>
            </td>
            <td>
              <span class="row-title" :title="demandSpec(item)">{{ demandSpec(item) }}</span>
              <span class="row-sub">{{ demandBrand(item) || item.serviceType }}</span>
            </td>
            <td>{{ quantity(item) }}<span class="row-sub">{{ item.rentMonths ? item.rentMonths + ' 个月' : '租期待补' }}</span></td>
            <td><span class="row-title" :title="regionLabel(item.region) || '不限 / 待补'">{{ shortRegion(item.region) || '不限 / 待补' }}</span><span class="row-sub">{{ item.invoiceRequirement || '不限' }}</span></td>
            <td><span class="num">{{ item.budget ? `${money(item.budget)}/${item.budgetPeriod || '月'}` : '预算待补' }}</span><span class="row-sub">{{ item.bidDeadline || '无截止' }}</span></td>
            <td class="status-cell"><span :class="['tag', statusClass(item.status)]">{{ item.status || '待核验' }}</span></td>
            <td class="actions-cell" @click.stop>
              <div class="row-ops">
                <button class="act-pill" type="button" @click="$emit('navigate','match',item.id)">配货</button>
                <button class="act-link" type="button" @click="copySourcing(item)">寻卡</button>
                <div class="row-more-wrap">
                  <button
                    class="act-more-btn"
                    type="button"
                    aria-label="更多操作"
                    :aria-expanded="openMenuItem?.id === item.id"
                    @click.stop="toggleRowMenu(item, $event)"
                  >···</button>
                </div>
              </div>
            </td>
          </tr>
          <tr v-if="!filtered.length">
            <td colspan="7" class="empty">
              <strong>没有符合条件的需求</strong>
              <div>{{ hasActiveFilters ? '可重置筛选条件查看全部需求，或点右上角新建需求。' : '点右上角新建需求或微信粘贴录单。' }}</div>
              <button v-if="hasActiveFilters" class="btn btn-sm" type="button" style="margin-top:10px" @click="resetFilters">一键重置筛选</button>
            </td>
          </tr>
        </tbody>
      </table></div>
    </section>

    <Teleport to="body">
      <div v-if="openMenuItem" class="row-more-menu" :style="menuStyle" @click.stop>
        <button class="menu-item" type="button" @click="$emit('navigate','demand-detail',openMenuItem.id); closeRowMenu()">查看详情</button>
        <div class="menu-divider"></div>
        <template v-if="confirmDeleteId !== openMenuItem.id">
          <button class="menu-item danger" type="button" @click="confirmDeleteId = openMenuItem.id">删除需求</button>
        </template>
        <div v-else class="menu-confirm">
          <span class="menu-confirm-tip">确认永久删除？</span>
          <div class="menu-confirm-btns">
            <button class="btn btn-sm" type="button" @click="confirmDeleteId = ''">取消</button>
            <button class="btn btn-sm btn-danger" type="button" @click="confirmRemoveDemand(openMenuItem)">确认</button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { CUSTOMER_BRANDS, DEMAND_NETWORK_NEEDS, DEMAND_PAYMENT_PREFS, SERVICE_TYPES, formatRegionDisplay, getMergedBenchmarks } from '../data.js'
import ModelCascade from '../components/ModelCascade.vue'
import RegionPicker from '../components/RegionPicker.vue'
import PageHeader from '../components/PageHeader.vue'
import DatePicker from '../components/DatePicker.vue'
import ModelSpecPicker from '../components/ModelSpecPicker.vue'
import { buildDemandsCsv, triggerCsvDownload } from '../store/export-csv.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify', 'record', 'open-profile'])

const MODEL_CHIPS = ['H200 8卡', 'H100 8卡', 'H800 8卡', 'A100 8卡', 'RTX 4090 8卡', '昇腾 910B']
const query = ref(''), statusFilter = ref(''), invoiceFilter = ref(''), quickView = ref('all'), showForm = ref(false), contactName = ref(''), contactWechat = ref('')
watch(() => props.selectedId, (id) => {
  if (id === '__new__') showForm.value = true
}, { immediate: true })
const statuses = ['待核验', '需求确认中', '已转撮合单', '无效·暂停']

const initial = () => ({
  customerName: '', region: '', source: '手动', intermediaryId: '', owner: '王磊', contacts: [],
  serviceType: '服务器租赁', purpose: '', networkNeed: '待确认', paymentPreference: '待确认',
  customerBrand: '', customerBrandCustom: '', modelText: '', category: 'GPU', brand: '', productLine: '', model: '', customModel: '',
  modelSubstitutable: [], totalCards: null, machineCount: null, cardsPerMachine: null, rentMonths: null, startDate: '',
  budget: null, budgetPeriod: '月', budgetTaxIncluded: true, bidDeadline: '', invoiceRequirement: '不限',
  regionAcceptance: { mode: 'rules', rules: [] }, checklist: {}, status: '待核验', isDemo: false
})
const form = reactive(initial()), regionRule = reactive({ name: '', attitude: '未询问', reason: '' })
const duplicateDemands = computed(() => (showForm.value && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('demand', form, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
const modelPick = computed({
  get: () => ({ category: form.category, brand: form.brand, productLine: form.productLine, model: form.model, customModel: form.customModel || '' }),
  set: v => { form.category = v.category; form.brand = v.brand; form.productLine = v.productLine; form.model = v.model; form.customModel = v.customModel }
})
const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const baseDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
const visibleIntermediaries = computed(() => (props.state.intermediaries || []).filter(i => !hideDemo.value || !i.isDemo))
function isPendingMatch(d) {
  if (d.status === '已转撮合单' || d.status === '无效·暂停') return false
  return !props.state.deals.some(deal => deal.demandId === d.id && deal.status !== '已关闭' && (!hideDemo.value || !deal.isDemo))
}
function isUntouchedDemand(d) {
  return props.api.isDemandUntouched ? props.api.isDemandUntouched(d, 3, new Date(), props.state.followups) : false
}
const quickCounts = computed(() => ({
  all: baseDemands.value.length,
  pending_match: baseDemands.value.filter(isPendingMatch).length,
  untouched: baseDemands.value.filter(isUntouchedDemand).length
}))
const filtered = computed(() => baseDemands.value.filter(d => {
  if (quickView.value === 'pending_match' && !isPendingMatch(d)) return false
  if (quickView.value === 'untouched' && !isUntouchedDemand(d)) return false
  const q = query.value.toLowerCase()
  const matchesQuery = !q || [d.customerName, d.model, d.modelText, d.customerBrand, d.customerBrandCustom, regionLabel(d.region), d.owner, ...(d.contacts || []).flatMap(c => [c.name, c.phone, c.wechat].filter(Boolean))].join(' ').toLowerCase().includes(q)
  return matchesQuery && (!statusFilter.value || d.status === statusFilter.value) && (!invoiceFilter.value || d.invoiceRequirement === invoiceFilter.value)
}))

function exportDemandsCsv() {
  const csv = buildDemandsCsv(filtered.value, { role: props.state.role })
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  triggerCsvDownload(csv, `需求台账-${today}.csv`)
  emit('notify', props.state.role === 'boss' ? `已导出 ${filtered.value.length} 条需求表格 (.csv)` : `已导出脱敏需求表格 (.csv)`)
}

function addRegionRule() {
  if (!regionRule.name.trim()) return
  form.regionAcceptance.rules.push({ region: regionRule.name.trim(), attitude: regionRule.attitude, reason: regionRule.reason.trim() })
  regionRule.name = ''; regionRule.reason = ''
}
function missing(d) {
  return ['customerName', 'serviceType', 'rentMonths', 'budget', 'invoiceRequirement']
    .filter(k => !d[k] && d[k] !== 0)
    .concat((d.totalCards || d.machineCount) ? [] : ['qty'])
    .concat((d.model || d.modelText || d.customerBrand) ? [] : ['model/brand'])
}
function cloneJson(value) { return JSON.parse(JSON.stringify(value)) }
function createDemand() {
  if (!form.customerName.trim()) { emit('notify', '请填写客户名称'); return }
  try {
    const payload = cloneJson(form)
    if (contactName.value.trim() || contactWechat.value.trim()) {
      payload.contacts = [{ name: contactName.value.trim() || '对接人', wechat: contactWechat.value.trim() }]
    }
    const saved = props.api.saveDemand({ ...payload, regionAcceptance: cloneJson(form.regionAcceptance), status: missing(payload).length ? '待核验' : '需求确认中' })
    showForm.value = false
    contactName.value = ''
    contactWechat.value = ''
    Object.assign(form, initial())
    emit('notify', '需求已保存：' + saved.customerName)
  } catch (error) {
    emit('notify', error.message || '保存失败，请重试')
  }
}
async function copySourcing(item) {
  try {
    const text = props.api.buildGroupSourcingText ? props.api.buildGroupSourcingText(item, { hideBudget: true }) : ''
    if (!text) return emit('notify', '暂无法生成寻卡文案')
    await navigator.clipboard?.writeText(text)
    emit('notify', `已复制「${item.customerName || '客户'}」脱敏寻卡文案`)
  } catch {
    emit('notify', '复制失败，请进入详情页手动复制')
  }
}
const openMenuItem = ref(null)
const confirmDeleteId = ref('')
const menuStyle = ref({})
function toggleRowMenu(item, event) {
  if (openMenuItem.value?.id === item.id) {
    closeRowMenu()
    return
  }
  const rect = event?.currentTarget?.getBoundingClientRect()
  if (rect) {
    const right = Math.max(12, window.innerWidth - rect.right)
    const openUp = window.innerHeight - rect.bottom < 160
    menuStyle.value = openUp
      ? { position: 'fixed', zIndex: 110, right: `${right}px`, bottom: `${window.innerHeight - rect.top + 4}px` }
      : { position: 'fixed', zIndex: 110, right: `${right}px`, top: `${rect.bottom + 4}px` }
  }
  openMenuItem.value = item
  confirmDeleteId.value = ''
}
function closeRowMenu() {
  openMenuItem.value = null
  confirmDeleteId.value = ''
}
function onDocClick() {
  if (openMenuItem.value) closeRowMenu()
}
function onKeydown(e) {
  if (e.key === 'Escape' && openMenuItem.value) closeRowMenu()
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', closeRowMenu, true)
  window.addEventListener('resize', closeRowMenu)
})
onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', closeRowMenu, true)
  window.removeEventListener('resize', closeRowMenu)
})

function confirmRemoveDemand(item) {
  try {
    props.api.deleteDemand(item.id)
    closeRowMenu()
    emit('notify', '需求已删除')
  } catch (error) {
    emit('notify', error.message || '删除失败')
  }
}
function sourceLabel(item) {
  if (item.intermediaryId) {
    const name = props.state.intermediaries.find(i => i.id === item.intermediaryId)?.name
    if (name) return `同行转介 · ${name}`
  }
  return item.source === '中介介绍' ? '同行转介' : (item.source || '直客对接')
}
function quantity(d) { return d.totalCards ? d.totalCards + ' 卡' : d.machineCount ? d.machineCount + ' 台' : '数量待补' }
function demandSpec(d) { return d.modelText || (d.model === '其他' ? (d.customModel || '其他型号') : d.model) || '规格待补' }
function demandBrand(d) { const b = d.customerBrand === '其他' ? (d.customerBrandCustom || '其他品牌') : d.customerBrand; return b || d.brand || '' }
const hasActiveFilters = computed(() => Boolean(query.value.trim() || statusFilter.value || invoiceFilter.value || quickView.value !== 'all'))
function resetFilters() {
  query.value = ''
  statusFilter.value = ''
  invoiceFilter.value = ''
  quickView.value = 'all'
}
function regionLabel(value) { return formatRegionDisplay(value, ' · ') }
function shortRegion(value) {
  const full = formatRegionDisplay(value, '·')
  if (!full) return ''
  return full
    .split('·')
    .map(s => s.trim().replace(/(?:维吾尔|壮族|回族)?自治区$|特别行政区$|[省市]$/, ''))
    .filter(Boolean)
    .join('·')
}
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) }
function statusClass(s) { return s === '已转撮合单' ? 'teal' : s === '无效·暂停' ? 'gray' : s === '需求确认中' ? 'blue' : 'amber' }
</script>

<style scoped>
.new-demand { margin-bottom: 12px; }
.quick-chips { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 5px; }
.chip-btn { border: 1px solid var(--line); border-radius: 6px; background: var(--surface-soft); padding: 3px 9px; font-size: .84rem; color: var(--ink-2); }
.chip-btn:hover { border-color: var(--brand); color: var(--brand-ink); background: var(--brand-soft); }
.spec-details { margin-top: 12px; border: 1px dashed var(--line); border-radius: var(--r-sm); padding: 8px 12px; background: var(--surface-soft); }
.spec-details summary { cursor: pointer; color: var(--ink-2); font-size: .84rem; font-weight: 500; }
.spec-details[open] summary { margin-bottom: 8px; }
.region-block { margin-top: 12px; padding: 10px; border-radius: var(--r-sm); background: var(--surface-tint); }
.region-rule-row { display: grid; grid-template-columns: 1fr 120px 1.5fr auto; gap: 7px; margin-top: 7px; }
.rule-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.rule-chips button { padding: 0; border: 0; background: transparent; color: inherit; font-size: .92rem; }
.form-actions { display: flex; justify-content: flex-end; gap: 7px; margin-top: 12px; }
.demand-table tbody tr { cursor: pointer; }
.demand-client-link { color: var(--brand-ink); flex: 0 1 auto; }
.demand-table tbody tr:hover .demand-client-link { color: var(--brand); text-decoration: underline; }
.actions-cell { white-space: nowrap; text-align: right; }
.row-ops { display: inline-flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: nowrap; }
.act-pill {
  padding: 4px 10px; border-radius: 6px; border: 1px solid #D3E0E5; background: #FFFFFF;
  color: var(--ink); font-size: 0.8rem; font-weight: 500; white-space: nowrap;
  transition: border-color 0.14s, background 0.14s, color 0.14s;
}
.act-pill:hover { border-color: var(--brand); color: var(--brand); background: #F2F8FA; }
.act-link {
  border: 0; background: transparent; padding: 4px 4px;
  color: var(--brand); font-size: 0.82rem; font-weight: 500; white-space: nowrap;
}
.act-link:hover { text-decoration: underline; }
.row-more-wrap { position: relative; display: inline-flex; }
.act-more-btn {
  width: 28px; height: 26px; border-radius: 6px; border: 1px solid transparent;
  background: transparent; color: var(--ink-3); font-weight: 700; letter-spacing: 0.5px;
  display: grid; place-items: center;
}
.act-more-btn:hover, .act-more-btn[aria-expanded="true"] {
  background: var(--surface-soft); border-color: var(--line); color: var(--ink);
}
.row-more-menu {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 40;
  min-width: 148px; padding: 5px; border-radius: 10px;
  background: #FFFFFF; border: 1px solid var(--line);
  box-shadow: 0 10px 26px rgba(15, 31, 38, 0.14);
  display: grid; gap: 2px; text-align: left;
}
.row-more-menu.up { top: auto; bottom: calc(100% + 4px); }
.menu-item {
  width: 100%; border: 0; background: transparent; border-radius: 6px;
  padding: 7px 10px; font-size: 0.82rem; color: var(--ink); text-align: left;
}
.menu-item:hover { background: var(--surface-soft); }
.menu-item.danger { color: #C43427; }
.menu-item.danger:hover { background: #FDECE9; }
.menu-divider { height: 1px; background: var(--line-soft); margin: 3px 4px; }
.menu-confirm { padding: 6px 8px; display: grid; gap: 6px; }
.menu-confirm-tip { font-size: 0.78rem; color: #C43427; font-weight: 600; }
.menu-confirm-btns { display: flex; justify-content: flex-end; gap: 6px; }
@media (max-width: 760px) { .region-rule-row { grid-template-columns: 1fr; } }
</style>
