<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>中介档案</h1>
        <p>维护渠道、居间人和介绍人的合作资料、报备及结算状态。</p>
      </div>
      <div class="page-head-actions">
        <label class="toolbar-search">
          <span aria-hidden="true">⌕</span>
          <input v-model="search" class="input" aria-label="搜索中介档案" placeholder="搜索名称或联系人" />
        </label>
        <select v-model="typeFilter" class="select" aria-label="按中介类型筛选">
          <option value="">全部类型</option>
          <option value="公司">公司</option>
          <option value="个体工商户">个体工商户</option>
          <option value="个人">个人</option>
        </select>
        <button v-if="canSeeTax" class="btn" type="button" @click="showTaxSettings=true">全局税率设置</button>
        <button class="btn btn-pri" type="button" @click="startCreate">＋ 新建中介</button>
      </div>
    </header>

    <div class="demo-callout banner warn" role="note">
      当前记录为演示资料。合作关系、报备与费用需按实际确认材料维护。
    </div>

    <div class="kpis intermediary-kpis" aria-label="中介档案汇总">
      <article class="card kpi">
        <div class="l">中介总数</div>
        <div class="v num">{{ state.intermediaries.length }}<small> 位 / 家</small></div>
        <div class="hint">公司 {{ typeCounts.company }} · 个体 {{ typeCounts.individual }} · 个人 {{ typeCounts.person }}</div>
      </article>
      <article class="card kpi">
        <div class="l">在途费用（平台支付）</div>
        <div class="v num">{{ money(inTransitGross) }}</div>
        <div class="hint">{{ unsettledCount }} 笔尚未付清，金额按含税口径汇总</div>
      </article>
      <article v-if="canSeeTax" class="card kpi">
        <div class="l">专票可抵扣进项</div>
        <div class="v num">{{ money(deductibleInputVat) }}</div>
        <div class="hint">按有效专票与纳税人身份估算 · 税率需财务确认</div>
      </article>
      <article v-else class="card kpi">
        <div class="l">合作中撮合单</div>
        <div class="v num">{{ activeDealCount }}<small> 单</small></div>
        <div class="hint">汇总仍在推进或结算中的关联业务</div>
      </article>
      <article class="card kpi" :class="{ 'kpi-warn': conflicts.length > 0 }">
        <div class="l">报备冲突</div>
        <div class="v num">{{ conflicts.length }}<small> 起</small></div>
        <div class="hint" :class="{ 'text-red': conflicts.length > 0 }">
          {{ conflicts.length ? '同一需求存在多个中介报备，需核对报备与保护期' : '暂无重复报备' }}
        </div>
      </article>
    </div>

    <div v-if="showTaxSettings" class="modal-backdrop" @click.self="showTaxSettings=false">
      <section class="modal-card tax-settings-modal" role="dialog" aria-modal="true" aria-label="全局税率设置">
      <div class="card-h">
        <b>全局税率设置</b>
        <span class="tag amber">示例值 · 待财务确认</span>
        <button class="link-button" type="button" @click="showTaxSettings=false">关闭</button>
      </div>
      <div class="card-body">
        <div class="tax-config-grid">
          <label class="field">服务器租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.serverRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">卡时 / 卡月服务 <span class="input-suffix"><input v-model.number="taxForm.defaults.computeService" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">算力机柜租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.cabinetRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">居间服务费 <span class="input-suffix"><input v-model.number="taxForm.defaults.brokerage" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">公司中介 <span class="input-suffix"><input v-model.number="taxForm.defaults.companyIntermediary" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">个人代开参考下限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMin" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">个人代开参考上限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMax" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">附加率 <span class="input-suffix"><input v-model.number="taxForm.additionalRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">所得税率 <span class="input-suffix"><input v-model.number="taxForm.incomeTaxRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">印花税率 <span class="input-suffix"><input v-model.number="taxForm.stampRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">纳税人身份
            <select v-model="taxForm.taxpayerType" class="select"><option>一般纳税人</option><option>小规模纳税人</option></select>
          </label>
          <label class="field">中介费用预警阈值 <span class="input-suffix"><input v-model.number="taxForm.intermediaryLimitRatio" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
        </div>
        <div class="field" style="margin-top:12px"><span>默认供应方所在地（新建资源自动继承，可逐条覆盖）</span><RegionPicker v-model="defaultRegion"/></div>
        <div class="tax-config-actions">
          <span class="small muted">变更只用于新单；已有撮合单使用创建时保留的税率快照。</span>
          <button class="btn btn-pri" type="button" @click="saveTaxConfig">保存默认参数</button>
        </div>
      </div>
      </section>
    </div>

    <section class="card intermediary-table-card" aria-label="中介列表">
      <div class="card-h">
        <b>中介列表</b>
        <span>{{ filteredIntermediaries.length }} 条记录</span>
      </div>
      <div class="table-wrap">
        <table class="table intermediary-table">
          <thead>
            <tr>
              <th>中介</th>
              <th>类型</th>
              <th>发票能力</th>
              <th v-if="canSeeTax">默认税率</th>
              <th>在推撮合单</th>
              <th>在途费用</th>
              <th>保护期</th>
              <th>最近报备</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in filteredIntermediaries" :key="item.id" :class="{ demo: item.isDemo }">
              <td>
                <span class="row-title">{{ item.name }}</span>
                <span v-if="item.isDemo" class="tag amber demo-mini">演示</span>
                <span class="row-sub">{{ item.contact || '联系人待补' }}<template v-if="item.settlementAccount"> · 对公资料已录</template></span>
              </td>
              <td><span class="tag" :class="typeTone(item.type)">{{ item.type || '待补' }}</span></td>
              <td>
                <span>{{ item.invoiceCapability || '待确认' }}</span>
                <span v-if="invoiceIssue(item)" class="tag amber invoice-warning">待核实</span>
              </td>
              <td v-if="canSeeTax">
                <span v-if="item.defaultTaxRate != null">{{ formatRate(item.defaultTaxRate) }}</span>
                <span v-else class="muted">待财务确认</span>
              </td>
              <td>
                <button
                  v-for="deal in dealsForIntermediary(item.id).slice(0, 2)"
                  :key="deal.id"
                  class="inline-link deal-link"
                  type="button"
                  @click="openDeal(deal)"
                >
                  {{ deal.title }}
                </button>
                <span v-if="dealsForIntermediary(item.id).length > 2" class="row-sub">
                  另有 {{ dealsForIntermediary(item.id).length - 2 }} 单
                </span>
                <span v-if="!dealsForIntermediary(item.id).length" class="muted">暂无</span>
              </td>
              <td>
                <span class="num">{{ money(intermediaryInTransit(item.id)) }}</span>
                <span class="row-sub">{{ outstandingCount(item.id) }} 笔未付清</span>
              </td>
              <td>{{ protectionSummary(item.id) }}</td>
              <td>
                <span>{{ recentReport(item.id)?.reportAt || '暂无' }}</span>
                <span v-if="recentReport(item.id)?.deal" class="row-sub">{{ relatedDemandName(recentReport(item.id).deal) }}</span>
              </td>
              <td>
                <div class="actions">
                  <button class="btn btn-sm" type="button" @click="viewDetails(item)">详情</button>
                  <button class="btn btn-sm" type="button" @click="startEdit(item)">编辑</button>
                </div>
              </td>
            </tr>
            <tr v-if="!filteredIntermediaries.length">
              <td :colspan="tableColumnCount" class="empty">
                <strong>{{ search || typeFilter ? '没有符合条件的中介' : '还没有中介档案' }}</strong>
                <span>{{ search || typeFilter ? '调整搜索词或类型筛选。' : '录入合作中介后，可在撮合单中登记报备及费用。' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="intermediary-bottom">
      <section class="card">
        <div class="card-h">
          <b>报备与去重</b>
          <span>按关联需求、报备日期和保护期核对</span>
        </div>
        <div class="card-body conflict-list">
          <article v-for="conflict in conflicts" :key="conflict.key" class="conflict-item">
            <div class="conflict-copy">
              <b>{{ conflict.demandName }}</b>
              <p>
                <span v-for="(entry, index) in conflict.entries" :key="entry.id">
                  <template v-if="index">、</template>{{ intermediaryName(entry.intermediaryId) }}
                  （{{ entry.reportAt || '报备日期待补' }}）
                </span>
                在同一需求登记了报备。请核对保护期与实际沟通记录。
              </p>
            </div>
            <button class="btn btn-sm" type="button" @click="openDeal(conflict.deal)">查看撮合单</button>
          </article>
          <div v-if="!conflicts.length" class="empty compact-empty">当前演示数据中没有同一需求的重复报备。</div>
          <p class="small muted policy-note">
            冲突提示用于人工核对。报备归属和付款条件应按合同、书面记录及保护期约定确认。
          </p>
        </div>
      </section>

      <section class="card">
        <div class="card-h">
          <b>结算与开票</b>
          <span>来自撮合单费用节点</span>
        </div>
        <div class="card-body settlements">
          <article v-for="row in settlementRows" :key="row.key" class="settlement-row">
            <div class="settlement-main">
              <b>{{ row.intermediaryName }} · {{ row.dealTitle }}</b>
              <span class="row-sub">{{ row.nodeName }}<template v-if="row.plannedAt"> · {{ row.plannedAt }}</template></span>
            </div>
            <div class="settlement-amount">
              <strong class="num">{{ money(row.amount) }}</strong>
              <span class="row-sub">{{ row.invoiceStatus }}</span>
            </div>
            <span class="tag" :class="settlementTone(row.status)">{{ row.status }}</span>
            <button class="inline-link" type="button" @click="openDeal(row.deal)">查看</button>
          </article>
          <div v-if="!settlementRows.length" class="empty compact-empty">尚无中介费用结算节点。</div>
          <p class="small muted policy-note">
            专票抵扣、普票成本及个人无票税点按费用记录和纳税人设置测算。所有默认税率均需财务确认。
          </p>
        </div>
      </section>
    </div>

    <div v-if="editing || detailItem" class="modal-backdrop" @click.self="closePanel">
      <section
        class="modal-card intermediary-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="detailItem ? 'intermediary-detail-title' : 'intermediary-form-title'"
      >
        <header class="modal-heading">
          <div>
            <h2 v-if="detailItem" id="intermediary-detail-title">{{ detailItem.name }}</h2>
            <h2 v-else id="intermediary-form-title">{{ form.id ? '编辑中介档案' : '新建中介档案' }}</h2>
            <p v-if="detailItem">合作资料及关联业务</p>
            <p v-else>资料不足时可先保存，并标记待补。</p>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="closePanel">×</button>
        </header>

        <div v-if="detailItem" class="intermediary-detail">
          <div class="detail-grid">
            <div class="detail-item"><label>类型</label><strong>{{ detailItem.type || '待补' }}</strong></div>
            <div class="detail-item"><label>联系人</label><strong>{{ detailItem.contact || '待补' }}</strong></div>
            <div class="detail-item"><label>发票能力</label><strong>{{ detailItem.invoiceCapability || '待确认' }}</strong></div>
            <div v-if="canSeeTax" class="detail-item"><label>默认税率</label><strong>{{ formatRate(detailItem.defaultTaxRate) }} · 待财务确认</strong></div>
            <div class="detail-item"><label>结算资料</label><strong>{{ detailItem.settlementAccount || '待补' }}</strong></div>
            <div class="detail-item"><label>资料状态</label><strong>{{ detailItem.missingFields?.length ? '待补' : '已录入' }}</strong></div>
          </div>
          <div class="divider"></div>
          <p>{{ detailItem.notes || '暂无补充说明。' }}</p>
          <div class="section-title"><h3>在推撮合单</h3></div>
          <div v-for="deal in dealsForIntermediary(detailItem.id)" :key="deal.id" class="detail-deal-row">
            <span>{{ deal.title }} · {{ relatedDemandName(deal) }}</span>
            <button class="inline-link" type="button" @click="openDeal(deal)">查看撮合单</button>
          </div>
          <div v-if="!dealsForIntermediary(detailItem.id).length" class="muted small">暂无关联撮合单</div>
          <div class="modal-actions">
            <button class="btn" type="button" @click="startEdit(detailItem)">编辑档案</button>
            <button class="btn btn-pri" type="button" @click="closePanel">完成</button>
          </div>
        </div>

        <form v-else class="intermediary-form" @submit.prevent="save">
          <div class="form-grid">
            <label class="field span-2">
              中介名称
              <input v-model.trim="form.name" class="input" required maxlength="100" placeholder="公司或联系人名称" />
            </label>
            <label class="field">
              类型
              <select v-model="form.type" class="select">
                <option>公司</option><option>个体工商户</option><option>个人</option>
              </select>
            </label>
            <label class="field">
              联系人 / 联系方式
              <input v-model.trim="form.contact" class="input" maxlength="120" placeholder="可留空待补" />
            </label>
            <label class="field">
              发票能力
              <select v-model="form.invoiceCapability" class="select">
                <option>待确认</option><option>专票</option><option>普票</option><option>代开</option><option>无票</option>
              </select>
            </label>
            <label v-if="canSeeTax" class="field">
              默认税率（待财务确认）
              <input v-model="form.defaultTaxRate" class="input" type="number" min="0" step="0.01" placeholder="按当地规则确认" />
              <small v-if="form.type !== '公司'" class="field-hint">个人 / 个体代开示例区间 {{ state.taxConfig.defaults.individualWithInvoiceMin }}%–{{ state.taxConfig.defaults.individualWithInvoiceMax }}%，具体按当地规则确认。</small>
            </label>
            <label class="field span-2">
              结算资料
              <input v-model.trim="form.settlementAccount" class="input" maxlength="160" placeholder="仅记录结算所需信息，资料可待补" />
            </label>
            <label class="field span-2">
              合作说明
              <textarea v-model.trim="form.notes" class="textarea" maxlength="1200" placeholder="合作范围、渠道角色及需核验的约定" />
            </label>
          </div>
          <div class="modal-actions">
            <button class="btn" type="button" @click="closePanel">取消</button>
            <button class="btn btn-pri" type="submit">{{ form.id ? '保存修改' : '保存档案' }}</button>
          </div>
        </form>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import RegionPicker from '../components/RegionPicker.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify'])

const search = ref('')
const typeFilter = ref('')
const editing = ref(false)
const showTaxSettings = ref(false)
const defaultRegion = ref(props.state.settings?.defaultRegion || '')
const detailItem = ref(null)
const form = reactive(emptyForm())
const taxForm = reactive({ ...props.state.taxConfig, defaults: { ...props.state.taxConfig.defaults } })
watch(() => form.type, (type) => {
  form.defaultTaxRate = type === '公司' ? String(props.state.taxConfig.defaults.companyIntermediary ?? '') : ''
})
watch(() => props.state.taxConfig, (value) => {
  Object.assign(taxForm, value, { defaults: { ...value.defaults } })
}, { deep: true })
const canSeeTax = computed(() => props.state.role === 'boss')
const tableColumnCount = computed(() => canSeeTax.value ? 9 : 8)
const typeCounts = computed(() => ({
  company: props.state.intermediaries.filter(item => item.type === '公司').length,
  individual: props.state.intermediaries.filter(item => item.type === '个体工商户').length,
  person: props.state.intermediaries.filter(item => item.type === '个人').length
}))

const allEntries = computed(() => props.state.deals.flatMap(deal =>
  (deal.intermediaryFees || []).map(entry => ({ ...entry, deal }))
))
const outstandingEntries = computed(() => allEntries.value.filter(entry => !isPaid(entry)))
const inTransitGross = computed(() => outstandingEntries.value
  .filter(entry => isPlatformPayer(entry.payer))
  .reduce((sum, entry) => sum + feeAmount(entry), 0))
const unsettledCount = computed(() => outstandingEntries.value.filter(entry => isPlatformPayer(entry.payer)).length)
const activeDealCount = computed(() => {
  const ids = new Set(allEntries.value
    .filter(entry => !isPaid(entry))
    .map(entry => entry.deal.id))
  return ids.size
})
const deductibleInputVat = computed(() => {
  if (!canSeeTax.value || props.state.taxConfig.taxpayerType?.includes('小规模')) return 0
  return outstandingEntries.value.reduce((sum, entry) => {
    const fee = entry.fee || entry
    if (!isPlatformPayer(entry.payer) || fee.invoiceType !== '专票') return sum
    const result = props.api.calculateProfit({
      serviceFee: { amount: 0, taxRate: 0 },
      intermediaries: [entry],
      taxConfig: props.state.taxConfig
    })
    return sum + Number(result.deductibleInputVatAmount || 0)
  }, 0)
})
const filteredIntermediaries = computed(() => props.state.intermediaries.filter(item => {
  const query = search.value.trim().toLowerCase()
  const matchesQuery = !query || [item.name, item.contact, item.notes].join(' ').toLowerCase().includes(query)
  return matchesQuery && (!typeFilter.value || item.type === typeFilter.value)
}))
const conflicts = computed(() => {
  const groups = new Map()
  for (const entry of allEntries.value) {
    if (!entry.intermediaryId || !entry.reportAt) continue
    const demandKey = entry.deal.demandId || entry.deal.title
    if (!groups.has(demandKey)) groups.set(demandKey, [])
    groups.get(demandKey).push(entry)
  }
  const output = []
  for (const [key, entries] of groups) {
    const distinct = new Set(entries.map(entry => entry.intermediaryId))
    if (distinct.size < 2) continue
    const first = entries[0]
    output.push({
      key,
      deal: first.deal,
      demandName: relatedDemandName(first.deal),
      entries: [...entries].sort((a, b) => String(a.reportAt).localeCompare(String(b.reportAt)))
    })
  }
  return output
})
const settlementRows = computed(() => allEntries.value.flatMap(entry => {
  const fee = entry.fee || entry
  const nodes = Array.isArray(entry.nodes) && entry.nodes.length
    ? entry.nodes
    : Array.isArray(fee.nodes) && fee.nodes.length
      ? fee.nodes
      : [{ name: '中介费用', amount: fee.amount ?? fee.value, status: entry.status || '未约定', invoiceStatus: entry.invoiceStatus || '未开' }]
  return nodes.map((node, index) => ({
    key: entry.id + '-' + index,
    intermediaryName: intermediaryName(entry.intermediaryId),
    dealTitle: entry.deal.title,
    deal: entry.deal,
    nodeName: node.name || '中介费用',
    amount: node.amount ?? node.ratioOrAmount ?? fee.amount ?? fee.value,
    status: node.status || entry.status || '未约定',
    invoiceStatus: node.invoiceStatus || fee.invoiceStatus || fee.invoiceType || '待补',
    plannedAt: node.plannedAt || ''
  }))
}).sort((a, b) => String(a.plannedAt || '').localeCompare(String(b.plannedAt || ''))))

function emptyForm(intermediaryType = '公司') {
  const defaultTaxRate = intermediaryType === '公司' ? props.state.taxConfig.defaults.companyIntermediary : ''
  return {
    id: '',
    name: '',
    type: intermediaryType,
    contact: '',
    invoiceCapability: '待确认',
    defaultTaxRate: String(defaultTaxRate ?? ''),
    settlementAccount: '',
    notes: '',
    isDemo: true
  }
}
function resetForm(item = null) {
  Object.assign(form, emptyForm(item?.type || '公司'), item ? {
    id: item.id,
    name: item.name || '',
    type: item.type || '公司',
    contact: item.contact || '',
    invoiceCapability: item.invoiceCapability || '待确认',
    defaultTaxRate: item.defaultTaxRate == null ? '' : String(item.defaultTaxRate),
    settlementAccount: item.settlementAccount || '',
    notes: item.notes || '',
    isDemo: item.isDemo ?? true
  } : {})
}
function startCreate() {
  detailItem.value = null
  resetForm()
  editing.value = true
}
function startEdit(item) {
  detailItem.value = null
  resetForm(item)
  editing.value = true
}
function viewDetails(item) {
  editing.value = false
  detailItem.value = item
}
function closePanel() {
  editing.value = false
  detailItem.value = null
}
function save() {
  try {
    const payload = {
      ...form,
      name: form.name.trim(),
      defaultTaxRate: canSeeTax.value && form.defaultTaxRate !== '' ? Number(form.defaultTaxRate) : undefined,
      taxConfirmationSnapshot: props.state.taxConfig.confirmationStatus,
      missingFields: [
        !form.contact && '联系人 / 联系方式',
        form.invoiceCapability === '待确认' && '发票能力',
        !form.settlementAccount && '结算资料'
      ].filter(Boolean),
      isDemo: true
    }
    const saved = props.api.saveIntermediary(payload)
    closePanel()
    emit('notify', saved.missingFields.length ? '中介档案已保存，仍有资料待补' : '中介档案已保存')
  } catch (error) {
    emit('notify', error.message || '保存中介档案失败')
  }
}
function saveTaxConfig() {
  try {
    props.api.changeTaxConfig({
      ...taxForm,
      defaults: { ...taxForm.defaults },
      confirmationStatus: '待财务确认'
    })
    props.api.saveSettings({ defaultRegion: defaultRegion.value })
    showTaxSettings.value = false
    emit('notify', '全局设置已保存，税率标记仍为待财务确认')
  } catch (error) {
    emit('notify', error.message || '平台税率参数保存失败')
  }
}
function openDeal(deal) {
  if (!deal) return
  closePanel()
  emit('navigate', 'deal-detail', deal.id)
}
function intermediaryName(id) {
  return props.state.intermediaries.find(item => item.id === id)?.name || '中介待补'
}
function dealsForIntermediary(id) {
  return props.state.deals.filter(deal => (deal.intermediaryFees || []).some(entry => entry.intermediaryId === id))
}
function relatedDemandName(deal) {
  return props.state.demands.find(item => item.id === deal.demandId)?.customerName || '关联需求待补'
}
function recentReport(id) {
  const entries = allEntries.value
    .filter(entry => entry.intermediaryId === id)
    .sort((a, b) => String(b.reportAt || '').localeCompare(String(a.reportAt || '')))
  return entries[0] || null
}
function intermediaryInTransit(id) {
  return outstandingEntries.value
    .filter(entry => entry.intermediaryId === id && isPlatformPayer(entry.payer))
    .reduce((sum, entry) => sum + feeAmount(entry), 0)
}
function outstandingCount(id) {
  return outstandingEntries.value.filter(entry => entry.intermediaryId === id && isPlatformPayer(entry.payer)).length
}
function protectionSummary(id) {
  const values = allEntries.value
    .filter(entry => entry.intermediaryId === id && entry.protectionDays)
    .map(entry => Number(entry.protectionDays))
  return values.length ? [...new Set(values)].sort((a, b) => b - a).map(value => value + ' 天').join(' / ') : '待约定'
}
function invoiceIssue(item) {
  return !item.invoiceCapability || item.invoiceCapability === '待确认' || (item.type === '个人' && item.invoiceCapability === '专票')
}
function typeTone(type) {
  if (type === '公司') return 'teal'
  if (type === '个人') return 'purple'
  if (type === '个体工商户') return 'amber'
  return 'gray'
}
function settlementTone(status) {
  if (['已付清', '已支付', '已收付', '已收款'].includes(status)) return 'teal'
  if (['逾期', '争议', '异常·争议'].includes(status)) return 'red'
  if (['已约定·待支付', '已到期', '部分支付', '部分收款'].includes(status)) return 'amber'
  return 'gray'
}
function isPaid(entry) {
  if (['已付清', '已支付', '已收付', '已收款'].includes(entry.status)) return true
  const fee = entry.fee || entry
  const nodes = [...(entry.nodes || []), ...(fee.nodes || [])]
  return nodes.length > 0 && nodes.every(node => ['已付清', '已支付', '已收付', '已收款'].includes(node.status))
}
function isPlatformPayer(payer) {
  return payer === '平台' || payer === 'platform' || !payer
}
function feeAmount(entry) {
  const fee = entry.fee || entry
  const value = Number(fee.amount ?? fee.value ?? 0)
  if (fee.method === '比例' || fee.method === '比例计费' || fee.method === '阶梯') return 0
  return Number.isFinite(value) ? value : 0
}
function money(value) {
  if (value == null || value === '') return '待补'
  return '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function formatRate(value) {
  if (value == null || value === '') return '待确认'
  return Number(value) + '%'
}
</script>

<style scoped>
.demo-callout{margin-bottom:12px}
.intermediary-kpis{grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:12px}
.intermediary-kpis .kpi{min-width:0}
.hint{margin-top:6px;color:var(--ink-3);font-size:10px;line-height:1.45}
.kpi-warn{border-color:#f0d9ae;background:#fffaf0}
.text-red{color:#b9402f}
.intermediary-table-card{overflow:hidden}
.tax-config-card{margin-bottom:12px}
.tax-settings-modal{width:min(880px,calc(100% - 32px));max-height:88vh;overflow:auto}
.tax-config-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px 12px}
.tax-config-grid .field{font-size:10px}
.input-suffix{display:flex;align-items:center;gap:6px;margin-top:4px}
.input-suffix .input{min-width:0}
.input-suffix i{color:var(--ink-3);font-size:10px;font-style:normal}
.tax-config-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:13px;padding-top:11px;border-top:1px solid var(--line-soft)}
.intermediary-table{min-width:1040px}
.intermediary-table td{height:58px}
.intermediary-table th:nth-child(1){width:17%}
.intermediary-table th:nth-child(2){width:9%}
.intermediary-table th:nth-child(3){width:14%}
.intermediary-table th:nth-child(4){width:11%}
.intermediary-table th:nth-child(5){width:15%}
.intermediary-table th:nth-child(6){width:13%}
.intermediary-table th:nth-child(7){width:10%}
.intermediary-table th:nth-child(8){width:13%}
.intermediary-table th:nth-child(9){width:10%}
.intermediary-table .tag{vertical-align:middle}
.demo-mini,.invoice-warning{margin-left:4px}
.deal-link{display:block;max-width:150px;overflow:hidden;text-align:left;text-overflow:ellipsis;white-space:nowrap}
.inline-link{padding:0;border:0;background:transparent;color:var(--brand);font:inherit;font-size:10px;cursor:pointer}
.inline-link:hover{text-decoration:underline}
.intermediary-bottom{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:12px;margin-top:12px}
.conflict-list,.settlements{display:grid;gap:9px}
.conflict-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid #f0d9ae;border-radius:7px;background:#fffaf0}
.conflict-copy{min-width:0}
.conflict-copy b{font-size:11px}
.conflict-copy p{margin:4px 0 0;color:var(--ink-2);font-size:10px;line-height:1.5}
.policy-note{margin:2px 0 0;line-height:1.5}
.compact-empty{padding:17px}
.settlement-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--line-soft)}
.settlement-row:last-of-type{border-bottom:0}
.settlement-main{min-width:0}
.settlement-main b{display:block;overflow:hidden;color:var(--ink);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.settlement-amount{text-align:right}
.settlement-amount strong{font-size:10px}
.settlement-amount .row-sub{margin-top:2px}
.toolbar-search{display:flex;align-items:center;gap:5px;padding-left:8px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink-3)}
.toolbar-search .input{width:165px;border:0;box-shadow:none}
.intermediary-modal{width:min(620px,calc(100% - 32px));max-height:min(88vh,820px);overflow:auto;padding:0}
.modal-heading{position:sticky;top:0;z-index:2;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line);background:#fff}
.modal-heading h2{margin:0;color:var(--ink);font-size:16px}
.modal-heading p{margin:5px 0 0;color:var(--ink-2);font-size:10px}
.intermediary-form,.intermediary-detail{padding:18px 20px}
.intermediary-form .field{font-size:10px}
.field-hint{display:block;margin-top:4px;color:var(--ink-3);font-size:9px;line-height:1.45}
.intermediary-form .input,.intermediary-form .select,.intermediary-form .textarea{font-size:11px}
.modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:17px}
.detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
.detail-item{padding:8px 0;border-bottom:1px solid var(--line-soft)}
.detail-item label{display:block;margin-bottom:4px;color:var(--ink-3);font-size:10px}
.detail-item strong{color:var(--ink);font-size:11px;font-weight:500}
.intermediary-detail p{color:var(--ink-2);font-size:11px;line-height:1.6}
.intermediary-detail h3{margin:0;font-size:12px}
.detail-deal-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line-soft);font-size:10px}
@media(max-width:1280px){
  .tax-config-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .intermediary-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .intermediary-bottom{grid-template-columns:1fr}
}
@media(max-width:760px){
  .page-head{flex-direction:column}
  .page-head-actions{justify-content:flex-start}
  .tax-config-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .tax-config-actions{align-items:flex-start;flex-direction:column}
  .toolbar-search .input{width:130px}
  .settlement-row{grid-template-columns:minmax(0,1fr) auto}
  .settlement-row>.tag,.settlement-row>.inline-link{justify-self:start}
}
</style>
