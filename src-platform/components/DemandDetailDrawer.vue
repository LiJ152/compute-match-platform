<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="客户需求详情">
      <div class="drawer-head">
        <div>
          <h2>{{ demand.customerName || '未命名客户' }}</h2>
          <span class="muted small">{{ demandSpec(demand) }} · {{ quantity(demand) }} · {{ demand.rentMonths ? demand.rentMonths + ' 个月' : '租期待补' }}</span>
        </div>
        <div class="actions">
          <button v-if="demand.customerName" class="btn btn-sm" type="button" @click="$emit('open-profile', { company: demand.customerName })">全貌</button>
          <button class="btn btn-sm" type="button" @click="openSourcingPreview">发群寻卡</button>
          <button class="btn btn-sm" type="button" @click="openFullDetail">深度编辑</button>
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

        <section class="card">
          <div class="card-h">
            <b>核心需求与约束</b>
            <span :class="['tag', statusClass(demand.status)]">{{ demand.status || '待核验' }}</span>
          </div>
          <div class="card-body">
            <div class="detail-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
              <div class="detail-item"><label>品牌 / 型号</label><strong>{{ demandBrand(demand) || '待补' }} · {{ demandSpec(demand) }}</strong></div>
              <div class="detail-item"><label>规模 / 租期</label><strong>{{ quantity(demand) }} · {{ demand.rentMonths ? demand.rentMonths + ' 个月' : '租期待补' }}</strong></div>
              <div class="detail-item"><label>预算口径</label><strong>{{ demand.budget ? money(demand.budget) + ' / ' + (demand.budgetPeriod || '月') : '待补' }} · {{ demand.budgetTaxIncluded === false ? '未税' : '含税' }}</strong></div>
              <div class="detail-item"><label>发票 / 截止</label><strong>{{ demand.invoiceRequirement || '不限' }} · {{ demand.bidDeadline || '无截止' }}</strong></div>
              <div class="detail-item"><label>地域要求</label><strong>{{ regionLabel(demand.region) || '不限 / 待补' }}</strong></div>
              <div class="detail-item"><label>组网 / 用途</label><strong>{{ demand.networkNeed || '待确认' }} · {{ demand.purpose || '待补' }}</strong></div>
            </div>
            <div v-if="demand.contacts?.length" class="small muted" style="margin-top:8px">
              联系人：{{ demand.contacts.map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat ? '微信 ' + c.wechat : ''].filter(Boolean).join(' ')).join('；') }}
            </div>
            <div v-if="missingFields.length" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line-soft)">
              <span class="small muted">待补项提醒：</span>
              <span v-for="f in missingFields" :key="f" class="tag amber">{{ f }}</span>
            </div>
          </div>
        </section>

        <section class="card">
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
                <input v-model="nextFollowup" class="input" style="width:142px;min-height:30px;padding:4px 8px;font-size:13px" type="date" />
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
              <div v-for="log in followups.slice(0, 8)" :key="log.id || log.at" class="timeline-item">
                <span class="timeline-date">{{ formatTime(log.at || log.createdAt) }}</span>
                <span class="timeline-content">{{ log.content || log.note || log.text }} <span class="muted">· {{ log.by || demand.owner || '当前用户' }}</span></span>
              </div>
            </div>
            <div v-else class="small muted">暂无跟进记录</div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>核验清单与关联商机</b><span>{{ relatedDeals.length }} 笔商机</span></div>
          <div class="card-body" style="display:grid;gap:8px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button v-for="(label, idx) in checklistLabels" :key="label" type="button" :class="['qv-pill', { active: demand.checklist?.[idx] }]" style="padding:3px 9px;font-size:12px" @click="toggleChecklist(idx)">
                {{ demand.checklist?.[idx] ? '✓ ' : '' }}{{ label }}
              </button>
            </div>
            <div v-if="relatedDeals.length" style="display:grid;gap:6px;margin-top:4px">
              <button v-for="d in relatedDeals" :key="d.id" class="related-row" type="button" @click="openDeal(d.id)">
                <strong>{{ d.title }}</strong>
                <span class="tag blue">{{ stageName(d.stage) }}</span>
                <small>{{ d.nextStep || '待补下一步' }}</small>
              </button>
            </div>
            <div class="actions" style="justify-content:flex-end;margin-top:6px">
              <button class="btn btn-sm btn-danger" type="button" @click="removeDemand">删除需求</button>
            </div>
          </div>
        </section>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { STAGES } from '../data.js'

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
const checklistLabels = ['型号', '数量', '租期', '预算', '地域', '截止日', '发票']
const missingFields = computed(() => props.api.getDemandMissingFields ? props.api.getDemandMissingFields(props.demand) : [])

const followups = computed(() => {
  const combined = [...(props.demand.logs || []), ...props.state.followups.filter(x => x.entityType === 'demand' && x.entityId === props.demand.id)]
  const unique = new Map()
  for (const item of combined) {
    const key = item.id || [item.at || item.createdAt, item.content || item.note || item.text].join('|')
    unique.set(key, item)
  }
  return [...unique.values()].sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt)))
})
const relatedDeals = computed(() => props.state.deals.filter(d => d.demandId === props.demand.id))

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
  if (!window.confirm(`确认删除需求「${props.demand.customerName || '未命名'}」？此操作不可撤销。`)) return
  try {
    props.api.deleteDemand(props.demand.id)
    emit('notify', '需求已删除')
    emit('deleted', props.demand.id)
    emit('close')
  } catch (e) { emit('notify', e.message || '删除失败') }
}

function demandSpec(d) { return d?.modelText || (d?.model === '其他' ? (d?.customModel || '其他型号') : d?.model) || '规格待补' }
function demandBrand(d) { const b = d?.customerBrand === '其他' ? (d?.customerBrandCustom || '其他品牌') : d?.customerBrand; return b || d?.brand || '' }
function quantity(d) { return d?.totalCards ? d.totalCards + ' 卡' : d?.machineCount ? d.machineCount + ' 台' : '数量待补' }
function regionLabel(v) { if (typeof v === 'string') return v; if (!v || typeof v !== 'object') return ''; return [v.province, v.city, v.customTag, v.label].filter(Boolean).join(' · ') }
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) }
function stageName(s) { return STAGES[s] || '推进中' }
function statusClass(s) { return s === '已转撮合单' ? 'teal' : s === '无效·暂停' ? 'gray' : s === '需求确认中' ? 'blue' : 'amber' }
function formatTime(at) { return at ? String(at).replace('T', ' ').slice(0, 16) : '刚刚' }
</script>

<style scoped>
.related-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; border: 1px solid var(--line-soft); border-radius: var(--r-sm);
  background: var(--surface-soft); text-align: left; width: 100%;
}
.related-row:hover { border-color: var(--brand); }
.related-row small { color: var(--ink-3); font-size: 0.82rem; }
</style>
