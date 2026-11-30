<template>
  <section class="page">
    <div class="page-toolbar-head">
      <div class="quick-view-bar" style="padding:0" role="tablist" aria-label="商机快捷视图">
        <button :class="['qv-pill', { active: quickView === 'all' }]" type="button" @click="quickView = 'all'">全部 <span class="qv-count">{{ quickCounts.all }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'today' }]" type="button" @click="quickView = 'today'">今日待跟进 <span class="qv-count">{{ quickCounts.today }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'overdue' }]" type="button" @click="quickView = 'overdue'">已超期 <span class="qv-count">{{ quickCounts.overdue }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'stale' }]" type="button" @click="quickView = 'stale'">沉睡预警（&gt;3天） <span class="qv-count">{{ quickCounts.stale }}</span></button>
      </div>
      <div class="page-head-actions">
        <input v-model="search" class="input" style="width:190px" placeholder="搜索客户、机型、货源" aria-label="搜索商机" />
        <select v-model="deadlineFilter" class="select" style="width:115px" aria-label="按期限筛选">
          <option value="">全部期限</option>
          <option value="overdue">已超期</option>
          <option value="today">今日到期</option>
          <option value="future">未到期</option>
        </select>
        <button class="btn" :class="{ 'btn-pri': view === 'kanban' }" type="button" @click="view = 'kanban'">4 列看板</button>
        <button class="btn" :class="{ 'btn-pri': view === 'list' }" type="button" @click="view = 'list'">列表</button>
        <button class="btn btn-orange" type="button" @click="$emit('navigate', 'new-deal')">＋ 新建商机</button>
      </div>
    </div>

    <!-- 4 列成交漏斗看板 -->
    <div v-if="view === 'kanban'" class="kanban-4col" @dragover.prevent>
      <section
        v-for="col in funnelColumns"
        :key="col.key"
        class="kanban-col"
        :class="{ 'drag-over': dragOverCol === col.key }"
        @dragenter.prevent="dragOverCol = col.key"
        @dragover.prevent="dragOverCol = col.key"
        @dragleave="onColDragLeave($event, col.key)"
        @drop.prevent="dropOnColumn(col)"
      >
        <div class="kanban-title">
          <div class="col-head-left">
            <i class="led-dot" :class="col.dot"></i>
            <span>{{ col.label }}</span>
          </div>
          <div class="col-head-right">
            <span v-if="state.role === 'boss' && dealsInColumn(col).length" class="col-profit-sum num" title="该列预计税后净利合计">
              {{ money2(colNetProfit(col)) }}
            </span>
            <b class="num">{{ String(dealsInColumn(col).length).padStart(2, '0') }}</b>
          </div>
        </div>

        <button
          v-for="deal in dealsInColumn(col)"
          :key="deal.id"
          class="deal-card"
          :class="{ overdue: isOverdue(deal) }"
          draggable="true"
          @dragstart="dragging = deal.id"
          @dragend="dragging = ''; dragOverCol = ''"
          @click="$emit('navigate', 'deal-detail', deal.id)"
        >
          <div class="deal-title">{{ deal.title }}</div>
          <div class="deal-sub">货源：{{ resourceNames(deal) }}</div>
          <div class="deal-dashed"></div>
          <div class="deal-foot">
            <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">
              <span v-if="state.role === 'boss'" class="tag teal num">预计净赚 {{ money(dealNetProfit(deal)) }}</span>
              <span v-else class="tag blue">{{ stageLabel(deal.stage) }}</span>
              <span v-if="staleDaysOf(deal) >= 3" class="tag amber">沉睡 {{ staleDaysOf(deal) }} 天</span>
              <button class="chip-followup-btn" type="button" @click.stop="openQuickFollowup(deal)">+ 记跟进</button>
            </div>
            <div class="deal-due">
              <strong :class="isOverdue(deal) ? 'text-red' : ''">{{ dueLabel(deal) }}</strong>
              <small>{{ deal.nextStep || stageLabel(deal.stage) }}</small>
            </div>
          </div>
        </button>

        <div v-if="!dealsInColumn(col).length" class="empty stage-empty">拖动商机卡到此列</div>
        <!-- 极速记跟进浮窗 -->
    <div v-if="quickFollowupDeal" class="modal-backdrop" @click.self="closeQuickFollowup">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="极速记跟进">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>记一笔跟进 · {{ quickFollowupDeal.title }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="closeQuickFollowup">×</button>
        </div>
        <div style="display:grid;gap:10px">
          <div class="form-grid" style="grid-template-columns:1fr 110px">
            <label class="field">
              <span>沟通结果（按回车立即保存）</span>
              <input v-model="qfForm.content" class="input" placeholder="如：客户已收到报价，约明早试机" @keydown.enter.prevent="submitQuickFollowup" />
            </label>
            <label class="field">
              <span>渠道</span>
              <select v-model="qfForm.channel" class="select">
                <option>微信</option><option>电话</option><option>会议</option><option>手动</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>下一步行动（可选）</span>
            <input v-model="qfForm.nextNote" class="input" placeholder="如：跟进客户确认试机时间" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="small muted">下次跟进：</span>
            <input v-model="qfForm.nextDate" class="input" style="width:145px;min-height:30px;padding:4px 8px" type="date" />
            <button v-for="p in quickDatePresets" :key="p.key" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="qfForm.nextDate = presetDate(p.key)">{{ p.label }}</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="closeQuickFollowup">取消</button>
          <button class="btn btn-pri" type="button" @click="submitQuickFollowup">保存跟进</button>
        </div>
      </section>
    </div>
  </section>
    </div>

    <!-- 列表模式：可精细切换 9 个阶段 -->
    <section v-else class="card list-card">
      <div class="toolbar">
        <label class="checkline"><input v-model="showClosed" type="checkbox" />显示已关闭商机</label>
        <span class="toolbar-spacer"></span>
        <span class="muted small">{{ filteredDeals.length }} 笔商机</span>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>商机 / 客户</th><th>配对货源 / 同行</th><th>精细阶段</th><th>预计净赚</th><th>下一步行动</th><th>期限</th></tr>
          </thead>
          <tbody>
            <tr v-for="deal in filteredDeals" :key="deal.id" :class="{ demo: deal.isDemo }">
              <td><button class="table-link" @click="$emit('navigate', 'deal-detail', deal.id)">{{ deal.title }}</button><small>{{ demandName(deal.demandId) }}</small></td>
              <td>{{ resourceNames(deal) }}<small>同行返佣 {{ deal.intermediaryFees?.length || 0 }} 笔</small></td>
              <td>
                <div class="row" style="gap:6px">
                  <select :value="deal.stage" :disabled="deal.status === '已关闭'" class="select stage-select" aria-label="推进商机阶段" @click.stop @change="setStage(deal, $event)">
                    <option v-for="stage in allStages" :key="stage.index" :value="stage.index">{{ stage.label }}</option>
                    <option value="closed">已关闭（需原因）</option>
                  </select>
                  <button v-if="deal.status === '已关闭'" class="btn btn-sm" type="button" @click.stop="reopen(deal)">重新打开</button>
                </div>
              </td>
              <td class="num text-teal">{{ state.role === 'boss' ? money(dealNetProfit(deal)) : '已隐藏' }}</td>
              <td>{{ deal.nextStep || '待补下一步' }}</td>
              <td><span :class="isOverdue(deal) ? 'text-red' : ''">{{ dueLabel(deal) }}</span></td>
            </tr>
            <tr v-if="!filteredDeals.length"><td colspan="6" class="empty">没有符合筛选条件的商机</td></tr>
          </tbody>
        </table>
      </div>
      <!-- 极速记跟进浮窗 -->
    <div v-if="quickFollowupDeal" class="modal-backdrop" @click.self="closeQuickFollowup">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="极速记跟进">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>记一笔跟进 · {{ quickFollowupDeal.title }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="closeQuickFollowup">×</button>
        </div>
        <div style="display:grid;gap:10px">
          <div class="form-grid" style="grid-template-columns:1fr 110px">
            <label class="field">
              <span>沟通结果（按回车立即保存）</span>
              <input v-model="qfForm.content" class="input" placeholder="如：客户已收到报价，约明早试机" @keydown.enter.prevent="submitQuickFollowup" />
            </label>
            <label class="field">
              <span>渠道</span>
              <select v-model="qfForm.channel" class="select">
                <option>微信</option><option>电话</option><option>会议</option><option>手动</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>下一步行动（可选）</span>
            <input v-model="qfForm.nextNote" class="input" placeholder="如：跟进客户确认试机时间" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="small muted">下次跟进：</span>
            <input v-model="qfForm.nextDate" class="input" style="width:145px;min-height:30px;padding:4px 8px" type="date" />
            <button v-for="p in quickDatePresets" :key="p.key" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="qfForm.nextDate = presetDate(p.key)">{{ p.label }}</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="closeQuickFollowup">取消</button>
          <button class="btn btn-pri" type="button" @click="submitQuickFollowup">保存跟进</button>
        </div>
      </section>
    </div>
  </section>
    <!-- 关闭商机原因弹窗（替代原生 prompt） -->
    <div v-if="closingDeal" class="modal-backdrop" @click.self="cancelCloseModal">
      <section class="modal-card" role="dialog" aria-modal="true" aria-label="填写关闭原因">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>关闭商机</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="cancelCloseModal">×</button>
        </div>
        <p style="margin:0 0 10px">关闭「<strong>{{ closingDeal.title }}</strong>」前，请填写关闭原因（便于后续复盘）：</p>
        <input
          v-model="closeReasonInput"
          class="input"
          placeholder="如：客户预算不足 / 暂缓采购 / 已选其他方案"
          @keydown.enter.prevent="confirmCloseFromBoard"
        />
        <div class="modal-actions">
          <button class="btn" type="button" @click="cancelCloseModal">取消</button>
          <button class="btn btn-danger" type="button" @click="confirmCloseFromBoard">确认关闭</button>
        </div>
        <!-- 极速记跟进浮窗 -->
    <div v-if="quickFollowupDeal" class="modal-backdrop" @click.self="closeQuickFollowup">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="极速记跟进">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>记一笔跟进 · {{ quickFollowupDeal.title }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="closeQuickFollowup">×</button>
        </div>
        <div style="display:grid;gap:10px">
          <div class="form-grid" style="grid-template-columns:1fr 110px">
            <label class="field">
              <span>沟通结果（按回车立即保存）</span>
              <input v-model="qfForm.content" class="input" placeholder="如：客户已收到报价，约明早试机" @keydown.enter.prevent="submitQuickFollowup" />
            </label>
            <label class="field">
              <span>渠道</span>
              <select v-model="qfForm.channel" class="select">
                <option>微信</option><option>电话</option><option>会议</option><option>手动</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>下一步行动（可选）</span>
            <input v-model="qfForm.nextNote" class="input" placeholder="如：跟进客户确认试机时间" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="small muted">下次跟进：</span>
            <input v-model="qfForm.nextDate" class="input" style="width:145px;min-height:30px;padding:4px 8px" type="date" />
            <button v-for="p in quickDatePresets" :key="p.key" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="qfForm.nextDate = presetDate(p.key)">{{ p.label }}</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="closeQuickFollowup">取消</button>
          <button class="btn btn-pri" type="button" @click="submitQuickFollowup">保存跟进</button>
        </div>
      </section>
    </div>
  </section>
    </div>
    <!-- 极速记跟进浮窗 -->
    <div v-if="quickFollowupDeal" class="modal-backdrop" @click.self="closeQuickFollowup">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="极速记跟进">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>记一笔跟进 · {{ quickFollowupDeal.title }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="closeQuickFollowup">×</button>
        </div>
        <div style="display:grid;gap:10px">
          <div class="form-grid" style="grid-template-columns:1fr 110px">
            <label class="field">
              <span>沟通结果（按回车立即保存）</span>
              <input v-model="qfForm.content" class="input" placeholder="如：客户已收到报价，约明早试机" @keydown.enter.prevent="submitQuickFollowup" />
            </label>
            <label class="field">
              <span>渠道</span>
              <select v-model="qfForm.channel" class="select">
                <option>微信</option><option>电话</option><option>会议</option><option>手动</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>下一步行动（可选）</span>
            <input v-model="qfForm.nextNote" class="input" placeholder="如：跟进客户确认试机时间" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="small muted">下次跟进：</span>
            <input v-model="qfForm.nextDate" class="input" style="width:145px;min-height:30px;padding:4px 8px" type="date" />
            <button v-for="p in quickDatePresets" :key="p.key" type="button" class="qv-pill" style="padding:3px 9px;font-size:12px" @click="qfForm.nextDate = presetDate(p.key)">{{ p.label }}</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="closeQuickFollowup">取消</button>
          <button class="btn btn-pri" type="button" @click="submitQuickFollowup">保存跟进</button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { formatLocalDate } from '../data.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])

const allStages = [
  { index: 0, label: '有需求' }, { index: 1, label: '找货源' }, { index: 2, label: '上游报价' },
  { index: 3, label: '报给下游' }, { index: 4, label: '试机/看机房' }, { index: 5, label: '谈判' },
  { index: 6, label: '签约' }, { index: 7, label: '交付' }, { index: 8, label: '服务费结算' }
]
const funnelColumns = [
  { key: 'quoting', label: '01 配货与报价', dot: 'amber', stages: [0, 1, 2, 3], dropStage: 3 },
  { key: 'testing', label: '02 试机 / 看机房', dot: 'blue', stages: [4], dropStage: 4 },
  { key: 'closing', label: '03 谈判与签约', dot: 'green', stages: [5, 6], dropStage: 5 },
  { key: 'settling', label: '04 交付与结佣', dot: 'green', stages: [7, 8], dropStage: 7 }
]

const view = ref('kanban')
const search = ref('')
const deadlineFilter = ref('')
const quickView = ref('all')
const showClosed = ref(false)
const dragging = ref('')
const dragOverCol = ref('')
const closingDeal = ref(null)
const closeReasonInput = ref('')
const closingSelectEl = ref(null)
const quickFollowupDeal = ref(null)
const qfForm = ref({ content: '', channel: '微信', nextDate: '', nextNote: '' })
const quickDatePresets = [
  { key: 'tomorrow', label: '明天' },
  { key: 'plus3', label: '3天后' },
  { key: 'nextMonday', label: '下周一' }
]
function presetDate(key) {
  return props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate(key) : ''
}
function openQuickFollowup(deal) {
  quickFollowupDeal.value = deal
  qfForm.value = { content: '', channel: '微信', nextDate: deal.nextStepDue || '', nextNote: deal.nextStep || '' }
}
function closeQuickFollowup() { quickFollowupDeal.value = null }
function submitQuickFollowup() {
  if (!quickFollowupDeal.value) return
  if (!qfForm.value.content.trim()) return emit('notify', '请填写沟通结果')
  try {
    props.api.addFollowUp('deal', quickFollowupDeal.value.id, {
      content: qfForm.value.content.trim(),
      channel: qfForm.value.channel || '微信',
      nextFollowUpAt: qfForm.value.nextDate,
      nextFollowUpNote: qfForm.value.nextNote
    })
    emit('notify', '跟进记录与下次提醒已保存')
    quickFollowupDeal.value = null
  } catch (e) { emit('notify', e.message || '保存失败') }
}

const baseDeals = computed(() => props.state.deals.filter(deal => {
  if (props.state.settings?.hideDemo && deal.isDemo) return false
  if (!showClosed.value && deal.status === '已关闭') return false
  return true
}))
const staleMap = computed(() => {
  const m = new Map()
  const list = props.api.getStaleDeals ? props.api.getStaleDeals(props.state.deals, { days: 3, hideDemo: props.state.settings?.hideDemo, followups: props.state.followups }) : []
  list.forEach(item => m.set(item.deal.id, item.staleDays))
  return m
})
function staleDaysOf(deal) { return staleMap.value.get(deal.id) || 0 }
const quickCounts = computed(() => ({
  all: baseDeals.value.length,
  today: baseDeals.value.filter(d => dueLabel(d) === '今日').length,
  overdue: baseDeals.value.filter(isOverdue).length,
  stale: baseDeals.value.filter(d => staleDaysOf(d) >= 3).length
}))

const filteredDeals = computed(() => baseDeals.value.filter(deal => {
  if (quickView.value === 'today' && dueLabel(deal) !== '今日') return false
  if (quickView.value === 'overdue' && !isOverdue(deal)) return false
  if (quickView.value === 'stale' && staleDaysOf(deal) < 3) return false
  if (deadlineFilter.value === 'overdue' && !isOverdue(deal)) return false
  if (deadlineFilter.value === 'today' && dueLabel(deal) !== '今日') return false
  if (deadlineFilter.value === 'future' && (isOverdue(deal) || dueLabel(deal) === '今日')) return false
  if (search.value) {
    const text = [deal.title, demandName(deal.demandId), resourceNames(deal), deal.nextStep].join(' ').toLowerCase()
    if (!text.includes(search.value.trim().toLowerCase())) return false
  }
  return true
}))

function dealsInColumn(col) { return filteredDeals.value.filter(item => item.status !== '已关闭' && col.stages.includes(Number(item.stage))) }
function stageLabel(stage) { return allStages.find(s => s.index === Number(stage))?.label || '推进中' }
function demandName(id) { return props.state.demands.find(item => item.id === id)?.customerName || '需求待补' }
function resourceNames(deal) {
  const ids = deal.candidateResourceIds || (deal.primaryResourceId ? [deal.primaryResourceId] : [])
  return ids.map(id => props.state.resources.find(item => item.id === id)?.supplierName).filter(Boolean).join('、') || '货源待配'
}
function dealNetProfit(deal) {
  try {
    return Number(props.api.calculateProfit({ fee: deal.fee, intermediaryFees: deal.intermediaryFees, taxConfig: deal.taxConfigSnapshot || props.state.taxConfig, role: props.state.role }).netIncome || 0)
  } catch {
    return Number(deal.profit?.netIncome || 0)
  }
}
function colNetProfit(col) {
  return dealsInColumn(col).reduce((sum, d) => sum + dealNetProfit(d), 0)
}
function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) }
function money2(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function isOverdue(deal) {
  if (Number(deal.stage) >= 8 || !deal.nextStepDue || deal.status === '已关闭') return false
  return new Date(deal.nextStepDue + 'T00:00:00') < new Date(new Date().toDateString())
}
function dueLabel(deal) {
  if (deal.status === '已关闭') return '已关闭'
  if (!deal.nextStepDue) return '无截止'
  if (isOverdue(deal)) return '超期'
  return deal.nextStepDue === formatLocalDate() ? '今日' : deal.nextStepDue.slice(5)
}
function reopen(deal) {
  try {
    props.api.reopenDeal(deal.id)
    emit('notify', '商机已重新打开，可继续推进阶段')
  } catch (error) { emit('notify', error.message) }
}
function setStage(deal, event) {
  const value = event.target.value
  try {
    if (value === 'closed') {
      closingDeal.value = deal
      closeReasonInput.value = ''
      closingSelectEl.value = event.target
      return
    }
    props.api.updateDealStage(deal.id, Number(value))
  } catch (error) { emit('notify', error.message); event.target.value = String(deal.stage) }
}
function cancelCloseModal() {
  if (closingSelectEl.value && closingDeal.value) {
    closingSelectEl.value.value = String(closingDeal.value.stage)
  }
  closingDeal.value = null
  closeReasonInput.value = ''
  closingSelectEl.value = null
}
function confirmCloseFromBoard() {
  if (!closingDeal.value) return
  if (!closeReasonInput.value.trim()) {
    emit('notify', '请先填写关闭原因')
    return
  }
  try {
    props.api.updateDealStage(closingDeal.value.id, 'closed', closeReasonInput.value.trim())
    emit('notify', '商机已关闭')
    closingDeal.value = null
    closeReasonInput.value = ''
    closingSelectEl.value = null
  } catch (error) {
    emit('notify', error.message || '关闭失败')
  }
}
function onBoardKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (quickFollowupDeal.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    closeQuickFollowup()
    return
  }
  if (!closingDeal.value) return
  e.preventDefault()
  e.stopImmediatePropagation()
  cancelCloseModal()
}
onMounted(() => window.addEventListener('keydown', onBoardKeydown, true))
onUnmounted(() => window.removeEventListener('keydown', onBoardKeydown, true))
function onColDragLeave(event, colKey) {
  if (event.currentTarget && !event.currentTarget.contains(event.relatedTarget)) {
    if (dragOverCol.value === colKey) dragOverCol.value = ''
  }
}
function dropOnColumn(col) {
  dragOverCol.value = ''
  if (!dragging.value) return
  const deal = props.state.deals.find(item => item.id === dragging.value)
  if (!deal || col.stages.includes(Number(deal.stage))) { dragging.value = ''; return }
  try {
    props.api.updateDealStage(deal.id, col.dropStage)
    emit('notify', `已推进到「${col.label}」`)
  } catch (error) { emit('notify', error.message) }
  dragging.value = ''
}
</script>

<style scoped>
.kanban-4col { display: grid; grid-template-columns: repeat(4, minmax(220px, 1fr)); gap: 14px; overflow-x: auto; padding-bottom: 10px; }
.kanban-col {
  min-height: 430px; padding: 12px; border: 1px solid rgba(20, 38, 48, 0.06);
  border-radius: var(--r); background: rgba(255, 255, 255, 0.55);
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}
.kanban-col.drag-over {
  border: 2px dashed #1D6FD6;
  background: rgba(235, 243, 254, 0.72);
  box-shadow: inset 0 0 0 1px rgba(29, 111, 214, 0.12), 0 4px 16px rgba(29, 111, 214, 0.08);
}
.kanban-title { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 2px 2px 12px; }
.col-head-left { display: flex; align-items: center; gap: 7px; font-size: .9rem; font-weight: 700; color: var(--ink); }
.col-head-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.col-profit-sum {
  font-size: .78rem; font-weight: 600; color: var(--teal);
  background: var(--teal-soft); padding: 2px 7px; border-radius: 6px;
}
.kanban-title b {
  min-width: 24px; padding: 2px 7px; border-radius: 6px; background: var(--surface-tint);
  color: var(--ink-2); font-size: .86rem; text-align: center;
}
.deal-card {
  width: 100%; display: grid; gap: 7px; margin: 0 0 10px; padding: 13px 14px;
  border: 1px solid rgba(20, 38, 48, 0.06); border-radius: var(--r); background: var(--card);
  box-shadow: var(--shadow-card); color: var(--ink); text-align: left; cursor: grab;
  transition: transform 0.12s, border-color 0.12s;
}
.deal-card:hover { border-color: var(--brand); transform: translateY(-1px); }
.deal-card.overdue { border-left: 3px solid var(--red); }
.deal-title { font-size: .92rem; font-weight: 600; color: var(--ink); line-height: 1.35; }
.deal-sub { font-size: .86rem; color: var(--ink-2); }
.deal-dashed { height: 1px; border-top: 1px dashed var(--line-soft); margin: 2px 0; }
.deal-foot { display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; }
.deal-due { display: grid; text-align: right; gap: 1px; }
.deal-due strong { font-size: .86rem; font-family: var(--font-mono); color: var(--ink-2); }
.deal-due small { font-size: .84rem; color: var(--ink-3); max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stage-empty { padding: 30px 8px; font-size: .86rem; }
.list-card { overflow: hidden; }
.table-link { padding: 0; border: 0; background: none; color: var(--brand); text-align: left; font-size: .86rem; font-weight: 600; }
.table td small { display: block; margin-top: 4px; color: var(--ink-3); font-size: .86rem; }
.stage-select { width: 140px; min-height: 30px; padding: 3px 6px; font-size: .86rem; }
.chip-followup-btn {
  padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line);
  background: var(--surface-soft); color: var(--brand); font-size: 11px; font-weight: 600;
}
.chip-followup-btn:hover { border-color: var(--brand); background: var(--surface-tint); }
@media (max-width: 1060px) { .kanban-4col { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .kanban-4col { grid-template-columns: 1fr; } }
</style>
