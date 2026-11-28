<template>
  <section v-if="deal" class="page">
    <div class="detail-head">
      <div>
        <button class="link-button" @click="$emit('navigate', 'deals')">‹ 返回撮合单</button>
        <h1>{{ deal.title }}</h1>
        <p>{{ demand?.customerName || '需求资料待补' }} · {{ demand?.modelText || demand?.model || demand?.serviceType || '型号待补' }}</p>
        <span v-if="deal.isDemo" class="demo-pill">演示数据</span>
      </div>
      <div class="actions">
        <button class="btn" @click="$emit('record', deal.id)">记一笔</button>
        <button class="btn btn-pri" @click="advanceStage">推进阶段</button>
      </div>
    </div>

    <div v-if="deal.status === '已关闭'" class="banner red">
      <b>已关闭</b><span>{{ deal.closedReason || '关闭原因未记录' }}</span>
    </div>
    <div v-if="!demand" class="banner">
      关联需求缺失。此撮合单仍可补充跟进与报价，需求关系需要修复后才能用于完整匹配。
    </div>

    <div class="stage-line card" aria-label="撮合阶段">
      <div v-for="stage in stages" :key="stage" class="stage-node" :class="{ done: stages.indexOf(stage) < Number(deal.stage), current: stages.indexOf(stage) === Number(deal.stage) }">
        <i class="stage-dot"></i><span>{{ stage }}</span>
      </div>
    </div>

    <div class="split-layout detail-layout">
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>供需桥接与报价版本</b><span>上游 / 对客独立版本</span></div>
          <div class="card-body">
            <div class="bridge">
              <div class="bridge-box"><small>供给方</small><strong>{{ resourceNames || '资源待补' }}</strong><small>{{ currentQuote('upstream')?.amount ?? '待报价' }} {{ currentQuote('upstream')?.unit || '' }}</small></div>
              <div class="bridge-arrow">⇄</div>
              <div class="bridge-box"><small>需求方</small><strong>{{ demand?.customerName || '待补需求' }}</strong><small>{{ currentQuote('customer')?.amount ?? '待报价' }} {{ currentQuote('customer')?.unit || '' }}</small></div>
              <div class="fee-line"><span class="tag purple">平台居间</span><span>服务费单独约定，供需双方直接签约</span></div>
            </div>
            <div class="quote-columns">
              <div v-for="side in quoteSides" :key="side.key" class="quote-pane">
                <h3>{{ side.label }}报价</h3>
                <div class="quote-current" v-if="currentQuote(side.key)">
                  <b>v{{ currentQuote(side.key).version }} · {{ currentQuote(side.key).amount }} {{ currentQuote(side.key).unit }}</b>
                  <span class="tag" :class="quoteTone(currentQuote(side.key).status)">{{ currentQuote(side.key).status }}</span>
                  <small>{{ currentQuote(side.key).priceMode }}<template v-if="canSeeNet"> · 税率 {{ currentQuote(side.key).taxRate }}%</template> · {{ currentQuote(side.key).invoiceType }} · 有效期 {{ currentQuote(side.key).validUntil || '待补' }}</small>
                  <small>书面依据：{{ evidenceLabel(currentQuote(side.key).evidenceId) }}</small>
                </div>
                <div v-else class="empty compact-empty">暂无报价版本</div>
                <details v-if="canEdit" class="add-form">
                  <summary>添加{{ side.label }}报价版本</summary>
                  <div class="form-grid">
                    <label class="field">金额<input v-model="quoteForms[side.key].amount" class="input" type="number" min="0" step="0.01" /></label>
                    <label class="field">单位<select v-model="quoteForms[side.key].unit" class="select"><option value="">待补</option><option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option></select></label>
                    <label class="field">价格模式<select v-model="quoteForms[side.key].priceMode" class="select"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
                    <label v-if="canSeeNet" class="field">税率 %（待财务确认）<input v-model="quoteForms[side.key].taxRate" class="input" type="number" min="0" step="0.01" /></label>
                    <label class="field">发票类型<select v-model="quoteForms[side.key].invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
                    <label class="field">有效期<input v-model="quoteForms[side.key].validUntil" class="input" type="date" /></label>
                    <label class="field">凭据<select v-model="quoteForms[side.key].evidenceId" class="select"><option value="">待书面</option><option v-for="item in evidenceOptions" :key="item.id" :value="item.id">{{ item.sourceType }} · {{ item.note || item.kind }}</option></select></label>
                    <label class="field span-2">变更原因<input v-model="quoteForms[side.key].changeReason" class="input" placeholder="记录价格变化原因" /></label>
                  </div>
                  <button class="btn btn-pri btn-sm" @click="addQuote(side.key)">保存新版本</button>
                </details>
                <div class="quote-history">
                  <small class="muted">历史版本</small>
                  <div v-for="item in quoteHistory(side.key)" :key="item.id" class="history-row">
                    <span>v{{ item.version }} · {{ item.amount }} {{ item.unit }}</span>
                    <span>{{ item.status }} · {{ item.validUntil || '有效期待补' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>签约与交付</b><span>供需双方直签 · 平台另签居间服务合同</span></div>
          <div class="card-body">
            <div class="form-grid">
              <label class="field">需求方签约主体<input v-model="contract.customerEntity" class="input" :disabled="!canEdit" placeholder="待补" /></label>
              <label class="field">供给方签约主体<input v-model="contract.supplierEntity" class="input" :disabled="!canEdit" placeholder="待补" /></label>
              <label class="field">供需合同编号<input v-model="contract.number" class="input" :disabled="!canEdit" placeholder="待签约" /></label>
              <label class="field">签约日期<input v-model="contract.signedAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">交付状态<select v-model="delivery.status" class="select" :disabled="!canEdit"><option>待补</option><option>待交付</option><option>交付中</option><option>已验收</option></select></label>
              <label class="field">验收日期<input v-model="delivery.acceptedAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field span-2">交付与验收记录<textarea v-model="delivery.note" class="textarea" :disabled="!canEdit" placeholder="记录交付节点与书面验收资料" /></label>
            </div>
            <button v-if="canEdit" class="btn btn-sm" @click="saveContract">保存签约 / 交付记录</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>服务费结算</b><span>{{ deal.fee?.status || '未约定' }}</span></div>
          <div class="card-body">
            <div class="form-grid cols-3">
              <label class="field">含税金额<input v-model="feeForm.amount" class="input" type="number" min="0" step="0.01" :disabled="!canEdit" /></label>
              <label class="field">付款方<select v-model="feeForm.payer" class="select" :disabled="!canEdit"><option>客户</option><option>上游</option><option>双方</option></select></label>
              <label class="field">计价方式<select v-model="feeForm.priceMode" class="select" :disabled="!canEdit"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
              <label v-if="canSeeNet" class="field">税率 %（待财务确认）<input v-model="feeForm.taxRate" class="input" type="number" min="0" step="0.01" :disabled="!canEdit" /></label>
              <label class="field">发票类型<select v-model="feeForm.invoiceType" class="select" :disabled="!canEdit"><option>待补</option><option>专票</option><option>普票</option><option>对方无需</option></select></label>
              <label class="field">结算状态<select v-model="feeForm.status" class="select" :disabled="!canEdit"><option>未约定</option><option>已约定·待结算</option><option>部分结算</option><option>已结清</option><option>异常·争议</option></select></label>
            </div>
            <div class="section-title"><h2>服务费收款 / 开票节点</h2><button v-if="canEdit" class="btn btn-sm" @click="addFeeNode">添加节点</button></div>
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>节点</th><th>计划日期</th><th>金额（含税）</th><th>到账</th><th>开票</th></tr></thead>
                <tbody>
                  <tr v-for="(node, index) in feeForm.nodes" :key="node.id || index">
                    <td><input v-model="node.name" class="input compact-input" :disabled="!canEdit" /></td>
                    <td><input v-model="node.plannedAt" class="input compact-input" type="date" :disabled="!canEdit" /></td>
                    <td><input v-model="node.amount" class="input compact-input" type="number" min="0" step="0.01" :disabled="!canEdit" /></td>
                    <td><select v-model="node.status" class="select compact-input" :disabled="!canEdit"><option>未到期</option><option>已到期</option><option>部分收付</option><option>已收付</option><option>逾期</option></select></td>
                    <td><select v-model="node.invoiceStatus" class="select compact-input" :disabled="!canEdit"><option>未开</option><option>已开</option><option>对方无需</option></select></td>
                  </tr>
                  <tr v-if="!feeForm.nodes.length"><td colspan="5" class="empty">暂无收付节点</td></tr>
                </tbody>
              </table>
            </div>
            <button v-if="canEdit" class="btn btn-pri btn-sm" @click="saveFee">保存服务费</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>中介费用</b><span>{{ deal.intermediaryFees?.length || 0 }} 家 · 可为 0..n 家</span></div>
          <div class="card-body">
            <div v-for="entry in deal.intermediaryFees || []" :key="entry.id" class="intermediary-row">
              <div>
                <b>{{ intermediaryName(entry.intermediaryId) }}</b>
                <small>{{ entry.role || '中介' }} · {{ entry.fee?.invoiceType || '发票待补' }} · {{ entry.fee?.status || entry.status || '未约定' }}</small>
              </div>
              <span>{{ money(entry.fee?.amount ?? entry.fee?.value) }} {{ entry.fee?.unit || '元' }}</span>
              <label class="field inline-field">费用状态<select class="select compact-input" :value="entry.fee?.status || entry.status || '未约定'" :disabled="!canEdit" @change="updateIntermediaryStatus(entry, $event.target.value)"><option v-for="s in INTERMEDIARY_FEE_STATUSES" :key="s">{{ s }}</option></select></label>
              <span class="tag" :class="entry.payer === '平台' ? 'purple' : 'gray'">付款方 {{ entry.payer || '待补' }}</span>
            </div>
            <div v-if="canEdit" class="add-intermediary form-grid">
              <label class="field">中介<select v-model="intermediaryForm.intermediaryId" class="select"><option value="">选择中介</option><option v-for="item in state.intermediaries" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
              <label class="field">费用金额<input v-model="intermediaryForm.amount" class="input" type="number" min="0" step="0.01" /></label>
              <label class="field">费用类型<select v-model="intermediaryForm.method" class="select"><option>固定</option><option>比例</option><option>阶梯</option></select></label>
              <label class="field">票种<select v-model="intermediaryForm.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
              <label class="field">付款方<select v-model="intermediaryForm.payer" class="select"><option>平台</option><option>上游</option><option>客户</option></select></label>
              <label class="field">税点承担方<select v-model="intermediaryForm.taxBearer" class="select"><option>中介</option><option>平台</option></select></label>
              <label class="field">费用单位<select v-model="intermediaryForm.unit" class="select"><option v-for="u in FEE_UNITS" :key="u">{{ u }}</option></select></label>
              <div class="span-2"><button class="btn btn-sm" @click="addIntermediaryFee">添加中介费用</button></div>
            </div>
            <p class="small muted">专票按不含税口径判断可抵扣；普票与无票按规则计入成本。默认税率需财务确认。</p>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>跟进时间线</b><span>阶段推进自动留痕</span></div>
          <div class="card-body">
            <div v-for="item in timeline" :key="item.id || item.at" class="timeline-item">
              <time>{{ formatDate(item.at) }}</time><div>{{ item.content || item.t }}<small>{{ item.by || '演示用户' }} · {{ item.channel || '系统' }}</small></div>
            </div>
            <div v-if="canEdit" class="followup-form">
              <textarea v-model="followupText" class="textarea" placeholder="记录沟通结果、客户反馈或下一步" />
              <div class="form-grid">
                <label class="field">下次跟进<input v-model="followupDate" class="input" type="date" /></label>
                <label class="field">下一步<input v-model="followupNext" class="input" placeholder="填写下一步行动" /></label>
              </div>
              <button class="btn btn-sm" @click="saveFollowup">保存跟进</button>
            </div>
          </div>
        </section>
      </div>

      <aside class="stack side-summary">
        <section class="card">
          <div class="card-h"><b>撮合单摘要</b><span class="tag blue">{{ stages[deal.stage] }}</span></div>
          <div class="card-body">
            <div class="detail-item"><label>需求方</label><strong>{{ demand?.customerName || '待补' }}</strong></div>
            <div class="detail-item"><label>候选资源</label><strong>{{ resourceNames || '待补' }}</strong></div>
            <div class="detail-item"><label>下一步</label><strong>{{ deal.nextStep || '待补' }}</strong></div>
            <div class="detail-item"><label>期限</label><strong>{{ deal.nextStepDue || '无截止' }}</strong></div>
            <div class="detail-item"><label>保护期</label><strong>{{ deal.fee?.protectionDays ?? '待补' }} 天</strong></div>
            <button v-if="canEdit" class="btn btn-sm" @click="$emit('record', deal.id)">记一笔</button>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>收益测算</b><span v-if="!canSeeNet" class="tag gray">仅老板视角</span></div>
          <div class="card-body">
            <template v-if="canSeeNet">
              <div class="calc-row"><span>服务费不含税</span><strong>{{ money(profit.serviceFeeNetAmount) }}</strong></div>
              <div class="calc-row"><span>应纳增值税</span><strong>{{ money(profit.vatPayableAmount) }}</strong></div>
              <div class="calc-row"><span>附加税</span><strong>{{ money(profit.surchargeAmount) }}</strong></div>
              <div class="calc-row"><span>中介净成本</span><strong>{{ money(profit.intermediaryCostsAmount) }}</strong></div>
              <div class="calc-row"><span>预计所得税</span><strong>{{ money(profit.incomeTaxAmount) }}</strong></div>
              <div class="calc-total"><small>税后净收入</small><strong>{{ money(profit.netIncome) }}</strong></div>
              <div class="small muted">净利率 {{ (Number(profit.netProfitMargin || 0) * 100).toFixed(1) }}% · 税率参数待财务确认</div>
            </template>
            <div v-else class="callout">商务视角不展示净收入与税率参数。</div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>库存 / 证据状态</b></div>
          <div class="card-body">
            <div v-for="resource in resources" :key="resource.id" class="evidence-row">
              <b>{{ resource.supplierName }}</b><span class="tag amber">{{ resource.stockStatus || '待确认' }}</span>
              <small>库存确认 {{ resource.stock?.confirmedAt || '待补' }} · 报价有效期 {{ currentResourceQuote(resource)?.validUntil || '待补' }}</small>
            </div>
            <div class="small muted">库存确认时间与报价有效期分别记录，未知库存不代表确定可交付。</div>
          </div>
        </section>
      </aside>
    </div>
  </section>
  <section v-else class="page">
    <div class="page-head"><div><h1>撮合单详情</h1><p>选择一张撮合单后查看报价、跟进和结算</p></div><button class="btn" @click="$emit('navigate', 'deals')">返回看板</button></div>
    <div class="card empty"><strong>尚未选择撮合单</strong><button class="btn btn-pri" @click="$emit('navigate', 'deals')">打开撮合单看板</button></div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { INTERMEDIARY_FEE_STATUSES, QUOTE_UNITS, FEE_UNITS } from '../data.js'
const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify', 'record'])
const stages = ['有需求', '找货源', '上游报价', '报给下游', '试机/看机房', '谈判', '签约', '交付', '服务费结算']
const deal = computed(() => props.state.deals.find(item => item.id === props.selectedId))
const demand = computed(() => props.state.demands.find(item => item.id === deal.value?.demandId))
const resources = computed(() => (deal.value?.candidateResourceIds || []).map(id => props.state.resources.find(item => item.id === id)).filter(Boolean))
const resourceNames = computed(() => resources.value.map(item => item.supplierName).join('、'))
const canEdit = computed(() => true)
const canSeeNet = computed(() => props.state.role === 'boss')
const quoteSides = [{ key: 'upstream', label: '上游' }, { key: 'customer', label: '对客' }]
const evidenceOptions = computed(() => props.state.evidence.filter(item => item.entityType === 'resource' || item.entityId === deal.value?.id))
const timeline = computed(() => {
  const followups = props.state.followups.filter(item => item.entityType === 'deal' && item.entityId === deal.value?.id)
  return [...followups, ...(deal.value?.logs || [])].sort((a, b) => new Date(b.at || b.d || 0) - new Date(a.at || a.d || 0))
})
const quoteForms = reactive({
  upstream: { amount: '', unit: '', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', changeReason: '' },
  customer: { amount: '', unit: '', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', changeReason: '' }
})
const contract = reactive({})
const delivery = reactive({})
const feeForm = reactive({ amount: '', payer: '客户', priceMode: '含税', taxRate: '6', invoiceType: '待补', status: '未约定', nodes: [] })
const intermediaryForm = reactive({ intermediaryId: '', amount: '', method: '固定', invoiceType: '待补', payer: '平台', taxBearer: '中介', unit: '元 / 单' })
const followupText = ref('')
const followupDate = ref('')
const followupNext = ref('')
const profit = computed(() => props.api.calculateProfit({ fee: deal.value?.fee || {}, intermediaryFees: deal.value?.intermediaryFees || [], taxConfig: deal.value?.taxConfigSnapshot || props.state.taxConfig, role: props.state.role, contract: deal.value?.contract || {} }))

watch(deal, item => {
  if (!item) return
  Object.assign(contract, item.contract || {})
  Object.assign(delivery, item.delivery || {})
  Object.assign(feeForm, { amount: item.fee?.amount ?? '', payer: item.fee?.payer || '客户', priceMode: item.fee?.priceMode || '含税', taxRate: String(item.fee?.taxRate ?? props.state.taxConfig.defaults.brokerage), invoiceType: item.fee?.invoiceType || '待补', status: item.fee?.status || '未约定', nodes: JSON.parse(JSON.stringify(item.fee?.nodes || [])) })
}, { immediate: true })

function currentQuote(side) { return [...(deal.value?.quotes || [])].filter(item => item.side === side && !item.supersededAt).sort((a, b) => b.version - a.version)[0] }
function quoteHistory(side) { return [...(deal.value?.quotes || [])].filter(item => item.side === side).sort((a, b) => b.version - a.version) }
function quoteTone(status) { return status === '有效' ? 'teal' : status === '已过期' ? 'red' : 'amber' }
function evidenceLabel(id) {
  const item = props.state.evidence.find(row => row.id === id)
  return item ? item.sourceType : '待书面'
}
function currentResourceQuote(resource) { return resource.quotes?.find(item => !item.supersededAt) }
function intermediaryName(id) { return props.state.intermediaries.find(item => item.id === id)?.name || '中介待补' }
function money(value) { return value == null || value === '' ? '—' : '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function formatDate(value) { return value ? new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '日期待补' }
function addQuote(side) {
  const form = quoteForms[side]
  if (!(Number(form.amount) > 0)) return emit('notify', '请先填写有效报价金额')
  try {
    const quote = { ...form, amount: Number(form.amount), isDemo: deal.value.isDemo }
    if (canSeeNet.value) quote.taxRate = Number(form.taxRate)
    else delete quote.taxRate
    props.api.saveQuote(deal.value.id, side, quote)
    form.changeReason = ''
    emit('notify', '报价新版本已保存，历史版本已保留')
  } catch (error) { emit('notify', error.message) }
}
function saveContract() {
  props.api.saveDeal({ ...deal.value, contract: { ...contract }, delivery: { ...delivery } })
  emit('notify', '签约与交付记录已保存')
}
function addFeeNode() {
  feeForm.nodes.push({ id: props.api.makeId('node'), name: '收付节点', plannedAt: '', amount: '', status: '未到期', invoiceStatus: '未开' })
}
function saveFee() {
  try {
    const fee = { ...feeForm, amount: feeForm.amount === '' ? null : Number(feeForm.amount), nodes: JSON.parse(JSON.stringify(feeForm.nodes)) }
    if (canSeeNet.value) fee.taxRate = Number(feeForm.taxRate)
    else delete fee.taxRate
    props.api.saveFee(deal.value.id, fee)
    emit('notify', '服务费与结算节点已保存')
  } catch (error) { emit('notify', error.message) }
}
function updateIntermediaryStatus(entry, status) {
  try {
    props.api.saveIntermediaryFee(props.selectedId, { ...JSON.parse(JSON.stringify(entry)), status, fee: { ...entry.fee, status } })
    emit('notify', '中介费用状态已更新：' + status)
  } catch (error) { emit('notify', error.message || '状态更新失败') }
}
function addIntermediaryFee() {
  if (!intermediaryForm.intermediaryId) return emit('notify', '请选择中介档案')
  if (!(Number(intermediaryForm.amount) >= 0)) return emit('notify', '请填写中介费用金额')
  try {
    props.api.saveIntermediaryFee(deal.value.id, {
      intermediaryId: intermediaryForm.intermediaryId,
      role: '渠道',
      payer: intermediaryForm.payer,
      fee: { amount: Number(intermediaryForm.amount), method: intermediaryForm.method, invoiceType: intermediaryForm.invoiceType, taxBearer: intermediaryForm.taxBearer, unit: intermediaryForm.unit, priceMode: '含税', taxRate: props.state.intermediaries.find(item => item.id === intermediaryForm.intermediaryId)?.defaultTaxRate ?? undefined },
      isDemo: deal.value.isDemo
    })
    intermediaryForm.amount = ''
    emit('notify', '中介费用已加入撮合单')
  } catch (error) { emit('notify', error.message) }
}
function saveFollowup() {
  if (!followupText.value.trim()) return emit('notify', '请填写跟进内容')
  props.api.addFollowUp('deal', deal.value.id, { content: followupText.value, nextFollowUpAt: followupDate.value, nextFollowUpNote: followupNext.value, channel: '手动' })
  followupText.value = ''
  emit('notify', '跟进记录已保存')
}
function advanceStage() {
  if (Number(deal.value.stage) >= 8) return emit('notify', '当前已到服务费结算阶段')
  try { props.api.updateDealStage(deal.value.id, Number(deal.value.stage) + 1); emit('notify', '阶段已推进并写入跟进记录') }
  catch (error) { emit('notify', error.message) }
}
</script>

<style scoped>
.detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.detail-head h1 { margin: 4px 0; font-size: 19px; }
.detail-head p { margin: 4px 0 8px; color: var(--ink-2); font-size: 11px; }
.detail-layout { margin-top: 12px; grid-template-columns: minmax(0,1fr) 310px; }
.stage-line { grid-template-columns: repeat(9,minmax(0,1fr)); padding: 15px 12px 10px; }
.stage-node { font-size: 9px; }
.quote-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; margin-top: 13px; }
.quote-pane { padding: 10px; border: 1px solid var(--line-soft); border-radius: 7px; background: #fbfcfe; }
.quote-pane h3 { margin: 0 0 9px; color: var(--ink-2); font-size: 11px; }
.quote-current { display: grid; gap: 6px; padding: 9px; border-radius: 6px; background: #fff; border: 1px solid var(--line-soft); font-size: 10px; }
.quote-current small { color: var(--ink-3); font-size: 9px; }
.add-form { margin-top: 9px; color: var(--brand); font-size: 10px; }
.add-form summary { margin-bottom: 8px; cursor: pointer; }
.add-form .form-grid { margin-bottom: 8px; }
.compact-empty { padding: 10px; font-size: 10px; }
.quote-history { display: grid; gap: 5px; margin-top: 9px; }
.history-row { display: flex; justify-content: space-between; gap: 8px; color: var(--ink-2); font-size: 9px; }
.detail-item { min-height: 42px; }
.section-title { margin: 12px 0 7px; }
.compact-input { width: 100%; min-width: 80px; min-height: 27px; padding: 3px 6px; font-size: 9px; }
.intermediary-row { display: grid; grid-template-columns: minmax(0,1fr) auto auto; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 10px; }
.intermediary-row small { display: block; margin-top: 3px; color: var(--ink-3); font-size: 9px; }
.add-intermediary { margin: 12px 0 8px; padding: 10px; border-radius: 7px; background: #f7f8fb; }
.timeline-item { display: grid; grid-template-columns: 115px 1fr; gap: 9px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); color: var(--ink-2); font-size: 10px; }
.timeline-item time { color: var(--ink-3); font-size: 9px; }
.timeline-item small { display: block; margin-top: 3px; color: var(--ink-3); font-size: 9px; }
.followup-form { display: grid; gap: 8px; margin-top: 10px; }
.calc-row { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; color: var(--ink-2); font-size: 10px; }
.calc-total { display: grid; gap: 4px; margin: 8px 0; padding: 9px; border-radius: 6px; background: var(--teal-soft); color: #0e7f6e; }
.calc-total strong { font-size: 18px; }
.evidence-row { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 5px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 10px; }
.evidence-row small { grid-column: 1 / -1; color: var(--ink-3); font-size: 9px; }
@media(max-width: 1399px) { .detail-layout { grid-template-columns: minmax(0,1fr) 280px; } }
</style>
