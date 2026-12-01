<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="客户需求详情">
      <div class="drawer-head">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2>{{ demand.customerName || '未命名客户' }}</h2>
            <span class="role-solid-badge role-downstream">下游客户</span>
            <span :class="['tag', statusClass(demand.status)]">{{ demand.status || '待核验' }}</span>
          </div>
          <span class="muted small">{{ demandSpec(demand) }} · {{ quantity(demand) }} · {{ demand.rentMonths ? demand.rentMonths + ' 个月' : '租期待补' }}</span>
        </div>
        <div class="actions" style="flex-shrink:0">
          <button class="btn btn-sm" type="button" @click="openSourcingPreview">发群寻卡</button>
          <button class="btn btn-sm btn-pri" type="button" @click="openFullDetail">深度编辑</button>
          <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
        </div>
      </div>

      <div class="drawer-body" style="display:grid;gap:14px">
        <section v-if="showSourcingPreview" class="callout" style="display:grid;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <b>发群寻卡文案（已脱敏，可直接发上游/同行群）</b>
            <div class="actions">
              <button class="btn btn-sm btn-pri" type="button" @click="copySourcingText">复制文案</button>
              <button class="link-button" type="button" @click="showSourcingPreview = false">收起</button>
            </div>
          </div>
          <label class="checkline" style="margin:0">
            <input v-model="hideBudget" type="checkbox" @change="refreshSourcingText" />
            <span>隐藏客户预算（发群写“预算一单一议”，防上游顶格报价）</span>
          </label>
          <textarea v-model="sourcingText" class="textarea" style="min-height:140px"></textarea>
        </section>

        <!-- 顶部核心结论卡 -->
        <section class="hero-summary-card downstream">
          <div class="hero-summary-top">
            <div>
              <div class="small muted">客户预算</div>
              <div class="hero-price num">
                {{ demand.budget ? money(demand.budget) + ' / ' + (demand.budgetPeriod || '月') : '预算待补' }}
              </div>
              <div class="small muted" style="margin-top:2px">
                {{ demand.budgetTaxIncluded === false ? '未税' : '含税' }} · {{ demand.invoiceRequirement || '票种不限' }}
                <template v-if="demand.bidDeadline"> · 截止 {{ demand.bidDeadline }}</template>
              </div>
            </div>
            <button v-if="demand.customerName" class="btn btn-sm" type="button" @click="$emit('open-profile', { company: demand.customerName })">客户全貌</button>
          </div>

          <div class="hero-spec-line">
            <b>{{ demandBrand(demand) || '品牌待补' }} · {{ demandSpec(demand) }}</b>
            <span>·</span>
            <span><b>{{ quantity(demand) }}</b></span>
            <span>·</span>
            <span>{{ demand.rentMonths ? demand.rentMonths + ' 个月' : '租期待补' }}</span>
            <span>·</span>
            <span>{{ regionLabel(demand.region) || '不限地域' }}</span>
          </div>

          <div v-if="(demand.contacts || []).length" class="hero-contact-bar">
            <span class="small muted">联系人：</span>
            <div v-for="(c, idx) in demand.contacts" :key="idx" class="actions" style="gap:6px">
              <template v-if="typeof c === 'string'">
                <button class="btn btn-sm" type="button" @click="copyVal(c, '联系方式')">{{ c }}</button>
              </template>
              <template v-else>
                <span class="small" style="font-weight:600;color:var(--ink)">{{ c.name || '对接人' }}</span>
                <button v-if="c.phone" class="btn btn-sm" type="button" @click="copyVal(c.phone, '电话')">{{ c.phone }}</button>
                <button v-if="c.wechat" class="btn btn-sm" type="button" @click="copyVal(c.wechat, '微信')">微信 {{ c.wechat }}</button>
              </template>
            </div>
          </div>

          <div v-if="missingFields.length" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--line-soft)">
            <span class="small muted">待补项：</span>
            <span v-for="f in missingFields" :key="f" class="tag amber">{{ f }}</span>
          </div>
        </section>

        <!-- 3 页签切换 -->
        <div class="drawer-tabs" role="tablist" aria-label="需求详情分类">
          <button :class="['dtab-btn', { active: activeTab === 'followups' }]" type="button" @click="activeTab = 'followups'">
            跟进记录 <span class="num">{{ followups.length }}</span>
          </button>
          <button :class="['dtab-btn', { active: activeTab === 'detail' }]" type="button" @click="activeTab = 'detail'">详细需求与核验</button>
          <button :class="['dtab-btn', { active: activeTab === 'deals' }]" type="button" @click="activeTab = 'deals'">
            关联商机 <span class="num">{{ relatedDeals.length }}</span>
          </button>
        </div>

        <!-- Tab 1: 跟进记录 -->
        <section v-show="activeTab === 'followups'" class="card">
          <div class="card-h">
            <b>极速跟进时间线</b>
            <span v-if="demand.nextFollowUpAt" class="tag blue">下次跟进 {{ demand.nextFollowUpAt }}</span>
            <span v-else class="muted small">Enter 立即保存</span>
          </div>
          <div class="card-body">
            <div style="display:grid;gap:8px;margin-bottom:10px;padding:10px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px solid var(--line-soft)">
              <div style="display:grid;grid-template-columns:minmax(0,1fr) 82px auto;gap:8px;align-items:center">
                <input v-model="followupText" class="input" placeholder="输入沟通结果，按 Enter 立即保存…" @keydown.enter.prevent="saveFollowup" />
                <select v-model="followupChannel" class="select" aria-label="跟进渠道"><option>微信</option><option>电话</option><option>会议</option></select>
                <button class="btn btn-pri btn-sm" type="button" @click="saveFollowup">保存</button>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="small muted">下次跟进：</span>
                <DatePicker v-model="nextFollowup" :compact="true" preset="followup" style="width:154px" aria-label="下次跟进日期" />
                <button
                  v-for="p in [{k:'tomorrow',l:'明天'},{k:'plus3',l:'3天后'},{k:'nextMonday',l:'下周一'}]"
                  :key="p.k"
                  type="button"
                  :class="['qv-pill', { active: nextFollowup === presetDate(p.k) }]"
                  style="padding:3px 10px;font-size:12px"
                  @click="nextFollowup = presetDate(p.k)"
                >{{ p.l }}</button>
              </div>
            </div>
            <div v-if="followups.length" class="timeline">
              <div v-for="log in visibleFollowups" :key="log.id || log.at" class="timeline-item">
                <span class="timeline-date">{{ formatTime(log.at || log.createdAt) }}</span>
                <span class="timeline-content">{{ log.content || log.note || log.text }} <span class="muted">· {{ log.by || demand.owner || '当前用户' }}</span></span>
              </div>
              <button
                v-if="followups.length > 8"
                class="link-button"
                type="button"
                style="justify-self:start;margin-top:4px"
                @click="showAllFollowups = !showAllFollowups"
              >{{ showAllFollowups ? '收起部分跟进' : `展开全部 ${followups.length} 条跟进` }}</button>
            </div>
            <div v-else class="small muted">暂无跟进记录</div>
          </div>
        </section>

        <!-- Tab 2: 详细需求与核验 -->
        <section v-show="activeTab === 'detail'" class="card">
          <div class="card-h"><b>需求明细与核验清单</b></div>
          <div class="card-body" style="display:grid;gap:12px">
            <div class="detail-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
              <div class="detail-item"><label>组网 / 用途</label><strong>{{ demand.networkNeed || '待确认' }} · {{ demand.purpose || '待补' }}</strong></div>
              <div class="detail-item"><label>付款偏好 / 来源</label><strong>{{ demand.paymentPreference || '待确认' }} · {{ demand.source || '手动录入' }}</strong></div>
              <div class="detail-item"><label>地域要求</label><strong>{{ regionLabel(demand.region) || '不限 / 待补' }}</strong></div>
              <div class="detail-item"><label>负责人</label><strong>{{ demand.owner || '待补' }}</strong></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--line-soft)">
              <button v-for="(label, idx) in checklistLabels" :key="label" type="button" :class="['qv-pill', { active: demand.checklist?.[idx] }]" style="padding:3px 9px;font-size:12px" @click="toggleChecklist(idx)">
                {{ demand.checklist?.[idx] ? '✓ ' : '' }}{{ label }}
              </button>
            </div>
          </div>
        </section>

        <!-- Tab 3: 关联商机 -->
        <section v-show="activeTab === 'deals'" class="card">
          <div class="card-h"><b>关联商机</b><span>{{ relatedDeals.length }} 笔</span></div>
          <div class="card-body" style="display:grid;gap:10px">
            <div v-if="relatedDeals.length" style="display:grid;gap:6px">
              <button v-for="d in relatedDeals" :key="d.id" class="related-row" type="button" @click="openDeal(d.id)">
                <strong>{{ d.title }}</strong>
                <span class="tag blue">{{ stageName(d.stage) }}</span>
                <small>{{ d.nextStep || '待补下一步' }}</small>
              </button>
            </div>
            <div v-else class="empty compact-empty">暂无关联商机</div>
            <div class="actions" style="justify-content:flex-end;padding-top:8px;border-top:1px solid var(--line-soft)">
              <template v-if="confirmDelete">
                <span class="small muted">确认删除「{{ demand.customerName || '未命名' }}」？不可撤销</span>
                <button class="btn btn-sm btn-danger" type="button" @click="removeDemand">确认删除</button>
                <button class="btn btn-sm" type="button" @click="confirmDelete = false">取消</button>
              </template>
              <button v-else class="btn btn-sm btn-danger" type="button" @click="confirmDelete = true">删除需求</button>
            </div>
          </div>
        </section>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { STAGES, formatRegionDisplay } from '../data.js'
import DatePicker from './DatePicker.vue'

const props = defineProps({
  demand: { type: Object, required: true },
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['close', 'navigate', 'notify', 'open-profile', 'deleted'])

const followupText = ref('')
const followupChannel = ref('微信')
const nextFollowup = ref('')
const showSourcingPreview = ref(false)
const hideBudget = ref(true)
const sourcingText = ref('')
const activeTab = ref('followups')
const showAllFollowups = ref(false)
const confirmDelete = ref(false)
const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const checklistLabels = ['型号', '数量', '租期', '预算', '地域', '截止日', '发票']
const missingFields = computed(() => props.api.getDemandMissingFields ? props.api.getDemandMissingFields(props.demand) : [])
async function copyVal(val, label) {
  try {
    await navigator.clipboard?.writeText(String(val))
    emit('notify', `已复制${label}：${val}`)
  } catch { emit('notify', `${label}：${val}`) }
}

const followups = computed(() => {
  const combined = [...(props.demand.logs || []), ...props.state.followups.filter(x => x.entityType === 'demand' && x.entityId === props.demand.id)]
  const unique = new Map()
  for (const item of combined) {
    const key = item.id || [item.at || item.createdAt, item.content || item.note || item.text].join('|')
    unique.set(key, item)
  }
  return [...unique.values()].sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt)))
})
const visibleFollowups = computed(() => showAllFollowups.value ? followups.value : followups.value.slice(0, 8))
const relatedDeals = computed(() => props.state.deals.filter(d => d.demandId === props.demand.id && (!hideDemo.value || !d.isDemo)))

function presetDate(key) { return props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate(key) : '' }
function saveFollowup() {
  if (!followupText.value.trim()) return emit('notify', '请填写跟进内容')
  try {
    props.api.addFollowUp('demand', props.demand.id, { content: followupText.value, channel: followupChannel.value, nextFollowUpAt: nextFollowup.value, by: props.demand.owner, origin: 'manual' })
    followupText.value = ''
    emit('notify', '跟进已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}
function toggleChecklist(idx) {
  const next = { ...(props.demand.checklist || {}), [idx]: !props.demand.checklist?.[idx] }
  props.api.saveDemand({ ...JSON.parse(JSON.stringify(props.demand)), checklist: next })
}
function refreshSourcingText() {
  sourcingText.value = props.api.buildGroupSourcingText(props.demand, { hideBudget: hideBudget.value })
}
function openSourcingPreview() {
  refreshSourcingText()
  showSourcingPreview.value = true
}
async function copySourcingText() {
  try {
    await navigator.clipboard?.writeText(sourcingText.value)
    emit('notify', '已复制脱敏「发群寻卡文案」')
  } catch { emit('notify', '复制失败，请手动全选文本框复制') }
}
function openFullDetail() { emit('navigate', 'demand-detail', props.demand.id); emit('close') }
function openDeal(id) { emit('navigate', 'deal-detail', id); emit('close') }
function removeDemand() {
  try {
    props.api.deleteDemand(props.demand.id)
    emit('notify', '需求已删除')
    emit('deleted', props.demand.id)
    emit('close')
  } catch (e) { emit('notify', e.message || '删除失败') }
}

function onDrawerEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopImmediatePropagation()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onDrawerEsc))
onUnmounted(() => window.removeEventListener('keydown', onDrawerEsc))

function demandSpec(d) { return d?.modelText || (d?.model === '其他' ? (d?.customModel || '其他型号') : d?.model) || '规格待补' }
function demandBrand(d) { const b = d?.customerBrand === '其他' ? (d?.customerBrandCustom || '其他品牌') : d?.customerBrand; return b || d?.brand || '' }
function quantity(d) { return d?.totalCards ? d.totalCards + ' 卡' : d?.machineCount ? d.machineCount + ' 台' : '数量待补' }
function regionLabel(v) { return formatRegionDisplay(v, ' · ') }
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) }
function stageName(s) { return STAGES[s] || '推进中' }
function statusClass(s) { return s === '已转撮合单' ? 'teal' : s === '无效·暂停' ? 'gray' : s === '需求确认中' ? 'blue' : 'amber' }
function formatTime(at) { return at ? String(at).replace('T', ' ').slice(0, 16) : '刚刚' }
</script>

<style scoped>
.role-solid-badge.role-downstream { display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border-radius:6px;font-size:0.78rem;font-weight:600;background:#1D6FD6;color:#FFFFFF; }
.hero-summary-card { display:grid;gap:10px;padding:14px 16px;border:1px solid var(--line);border-left:4px solid #1D6FD6;border-radius:var(--r);background:var(--surface-soft); }
.hero-summary-top { display:flex;justify-content:space-between;align-items:flex-start;gap:12px; }
.hero-price { font-size:1.32rem;font-weight:700;color:var(--ink);margin-top:2px; }
.hero-spec-line { display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.88rem;color:var(--ink-2); }
.hero-contact-bar { display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--line-soft); }
.drawer-tabs { display:flex;align-items:center;gap:6px;padding:4px;border-radius:10px;background:var(--surface-tint);border:1px solid var(--line-soft); }
.dtab-btn { flex:1;padding:7px 10px;border:0;border-radius:7px;background:transparent;color:var(--ink-2);font-size:0.85rem;font-weight:500;transition:all 0.12s; }
.dtab-btn.active { background:var(--card);color:var(--brand-ink);font-weight:600;box-shadow:0 1px 3px rgba(16,38,46,0.08); }
.dtab-btn span { margin-left:4px;opacity:0.75;font-size:0.78rem; }
.related-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; border: 1px solid var(--line-soft); border-radius: var(--r-sm);
  background: var(--surface-soft); text-align: left; width: 100%;
}
.related-row:hover { border-color: var(--brand); }
.related-row small { color: var(--ink-3); font-size: 0.82rem; }
</style>
