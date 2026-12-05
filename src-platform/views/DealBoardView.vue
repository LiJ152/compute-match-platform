<template>
  <section class="page">
    <PageHeader title="在谈单子" tabs-label="商机快捷视图">
      <template #actions>
        <input v-model="search" class="input" style="width:220px" placeholder="搜索客户、机型、货源" aria-label="搜索商机" />
        <div class="board-view-seg" role="tablist" aria-label="切换视图">
          <button :class="['board-seg-btn', { active: view === 'kanban' }]" type="button" @click="view = 'kanban'">4 列看板</button>
          <button :class="['board-seg-btn', { active: view === 'list' }]" type="button" @click="view = 'list'">列表</button>
        </div>
        <button class="btn" type="button" @click="exportDealsCsv">导出表格</button>
        <button class="btn btn-pri" type="button" @click="$emit('navigate', 'new-deal')">+ 新建商机</button>
      </template>
      <template #tabs>
        <button :class="['ph-tab', { active: quickView === 'all' }]" type="button" @click="quickView = 'all'">
          全部 <span class="ph-tab-count">{{ quickCounts.all }}</span>
        </button>
        <button :class="['ph-tab', { active: quickView === 'today' }]" type="button" @click="quickView = 'today'">
          今日待跟进 <span class="ph-tab-count">{{ quickCounts.today }}</span>
        </button>
        <button :class="['ph-tab', { active: quickView === 'overdue' }]" type="button" @click="quickView = 'overdue'">
          已超期 <span v-if="quickCounts.overdue" class="ph-tab-badge red">{{ quickCounts.overdue }}</span><span v-else class="ph-tab-count">0</span>
        </button>
        <button :class="['ph-tab', { active: quickView === 'future' }]" type="button" @click="quickView = 'future'">
          未到期 <span class="ph-tab-count">{{ quickCounts.future }}</span>
        </button>
        <button :class="['ph-tab', { active: quickView === 'stale' }]" type="button" @click="quickView = 'stale'">
          沉睡预警 <span v-if="quickCounts.stale" class="ph-tab-badge amber">{{ quickCounts.stale }}</span><span v-else class="ph-tab-count">0</span>
        </button>
      </template>
      <template #tabsRight>
        <label v-if="view === 'kanban'" class="checkline small" style="white-space:nowrap;margin:0">
          <input v-model="hideEmptyCols" type="checkbox" />隐藏空列
        </label>
      </template>
    </PageHeader>

    <!-- 4 列成交漏斗看板 -->
    <template v-if="view === 'kanban'">
      <div v-if="!filteredDeals.length && hasActiveFilter" class="card empty" style="margin-bottom:12px">
        <strong>没有符合筛选条件的商机</strong>
        <button class="btn btn-sm btn-pri" type="button" @click="resetFilters">一键重置筛选</button>
      </div>
      <div v-if="visibleFunnelColumns.length" class="kanban-scroll-wrap" @dragover.prevent>
        <div class="kanban-4col" :style="{ '--kanban-cols': Math.max(1, visibleFunnelColumns.length) }">
          <section
            v-for="col in visibleFunnelColumns"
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

        <article
          v-for="deal in dealsInColumn(col)"
          :key="deal.id"
          class="deal-card"
          :class="{ overdue: isOverdue(deal) }"
          role="button"
          tabindex="0"
          draggable="true"
          @dragstart="dragging = deal.id"
          @dragend="dragging = ''; dragOverCol = ''"
          @click="$emit('navigate', 'deal-detail', deal.id)"
          @keydown.enter.self="$emit('navigate', 'deal-detail', deal.id)"
        >
          <div class="deal-title">{{ deal.title }}</div>
          <div class="deal-sub">货源：{{ resourceNames(deal) }}</div>
          <div v-if="dealOverviewLine(deal)" class="deal-spec-line num">{{ dealOverviewLine(deal) }}</div>
          <div class="deal-dashed"></div>
          <div class="deal-foot">
            <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">
              <span class="tag blue">{{ stageLabel(deal.stage) }}</span>
              <span v-if="state.role === 'boss'" class="tag teal num">预计净赚 {{ money(dealNetProfit(deal)) }}</span>
              <span v-if="staleDaysOf(deal) >= 3" class="tag amber">沉睡 {{ staleDaysOf(deal) }} 天</span>
            </div>
            <div class="deal-next-line" :title="deal.nextStep || stageLabel(deal.stage)">
              {{ deal.nextStep || stageLabel(deal.stage) }}
            </div>
            <div class="deal-due-row">
              <div class="deal-due">
                <strong :class="isOverdue(deal) ? 'text-red' : ''">{{ dueLabel(deal) }}</strong>
              </div>
              <div class="deal-card-btns">
                <button
                  v-if="isOverdue(deal) || staleDaysOf(deal) >= 3"
                  class="chip-followup-btn chip-chase"
                  type="button"
                  title="一键复制微信催复话术"
                  @click.stop="copyDealChase(deal)"
                >催复话术</button>
                <button
                  v-else-if="col.key === 'quoting'"
                  class="chip-followup-btn"
                  type="button"
                  title="进入详情并打开高清报价图"
                  @click.stop="openDealQuote(deal)"
                >报价图</button>
                <button class="chip-followup-btn" type="button" @click.stop="openQuickFollowup(deal)">+ 记跟进</button>
              </div>
            </div>
          </div>
        </article>

        <div v-if="!dealsInColumn(col).length" class="empty stage-empty">拖动商机卡到此列</div>
          </section>
        </div>
      </div>
    </template>

    <!-- 列表模式：可精细切换 9 个阶段 -->
    <section v-else class="card list-card">
      <div class="toolbar">
        <label class="checkline"><input v-model="showClosed" type="checkbox" />显示已结清 / 已关闭商机</label>
        <span class="toolbar-spacer"></span>
        <span class="muted small">{{ filteredDeals.length }} 笔商机</span>
      </div>
      <div class="table-wrap">
        <table class="table deal-list-table">
          <thead>
            <tr>
              <th style="width:22%">商机 / 客户</th>
              <th style="width:16%">配对货源 / 同行</th>
              <th style="width:128px">精细阶段</th>
              <th style="width:90px">预计净赚</th>
              <th style="width:16%">下一步行动</th>
              <th style="width:74px">期限</th>
              <th class="deal-op-col" style="width:102px;text-align:right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="deal in filteredDeals" :key="deal.id" :class="{ demo: deal.isDemo }">
              <td>
                <button class="table-link" :title="deal.title" @click="$emit('navigate', 'deal-detail', deal.id)">{{ deal.title }}</button>
                <small v-if="!String(deal.title || '').includes(demandName(deal.demandId))" :title="demandName(deal.demandId)">{{ demandName(deal.demandId) }}</small>
                <small v-else>{{ stageLabel(deal.stage) }}</small>
              </td>
              <td><span class="row-title" style="font-weight:500" :title="resourceNames(deal)">{{ resourceNames(deal) }}</span><small>同行返佣 {{ deal.intermediaryFees?.length || 0 }} 笔</small></td>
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
              <td :title="deal.nextStep || '待补下一步'">{{ deal.nextStep || '待补下一步' }}</td>
              <td><span :class="isOverdue(deal) ? 'text-red' : ''">{{ dueLabel(deal) }}</span></td>
              <td class="deal-op-col" style="text-align:right"><button class="chip-followup-btn" type="button" @click.stop="openQuickFollowup(deal)">+ 记跟进</button></td>
            </tr>
            <tr v-if="!filteredDeals.length">
              <td colspan="7" class="empty">
                <span>没有符合筛选条件的商机</span>
                <button v-if="hasActiveFilter" class="btn btn-sm btn-pri" type="button" style="margin-left:10px" @click="resetFilters">一键重置筛选</button>
              </td>
            </tr>
          </tbody>
        </table>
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
        <label v-if="canRestoreClosingDemand" class="checkline" style="margin-top:10px;padding:9px 11px;border-radius:8px;background:#F3F8FD;border:1px solid #C8DDF4">
          <input v-model="restoreDemandOnClose" type="checkbox" />
          <span>同时把「<b>{{ demandName(closingDeal.demandId) }}</b>」的需求放回撮合大厅（继续配其他机房）</span>
        </label>
        <div class="modal-actions">
          <button class="btn" type="button" @click="cancelCloseModal">取消</button>
          <button class="btn btn-danger" type="button" @click="confirmCloseFromBoard">确认关闭</button>
        </div>
      </section>
    </div>
    <!-- 跨列拖拽精细阶段确认弹窗 -->
    <div v-if="pendingDrop" class="modal-backdrop" @click.self="pendingDrop = null">
      <section class="modal-card" style="width:min(440px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="选择目标阶段">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>确认移动阶段 · {{ pendingDrop.col.label }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="pendingDrop = null">×</button>
        </div>
        <p style="margin:0 0 10px">
          将「<strong>{{ pendingDrop.deal.title }}</strong>」从「{{ stageLabel(pendingDrop.deal.stage) }}」移动到：
        </p>
        <p v-if="pendingDrop.isJump" class="small text-amber" style="margin:0 0 10px">
          提示：本次跨越多个漏斗列，请确认具体落位阶段，避免误跳级。
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button
            v-for="sIdx in pendingDrop.col.stages"
            :key="sIdx"
            type="button"
            class="btn"
            :class="{ 'btn-pri': sIdx === pendingDrop.defaultStage }"
            @click="confirmDropStage(sIdx)"
          >
            {{ stageLabel(sIdx) }}
          </button>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="pendingDrop = null">取消</button>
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
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="small muted" style="align-self:center">快捷：</span>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '已发报价'; qfForm.nextDate = presetDate('plus3')">已发报价</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '客户比价中'; qfForm.nextDate = presetDate('plus3')">客户比价中</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '已约试机'; qfForm.nextDate = presetDate('tomorrow')">已约试机</button>
            <button type="button" class="qv-pill" style="padding:2px 9px;font-size:12px" @click="qfForm.content = '客户暂缓'; qfForm.nextDate = presetDate('nextMonday')">客户暂缓</button>
          </div>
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
            <DatePicker v-model="qfForm.nextDate" :compact="true" preset="followup" style="width:154px" aria-label="下次跟进日期" />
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
import { useRouter } from 'vue-router'
import { formatLocalDate } from '../data.js'
import DatePicker from '../components/DatePicker.vue'
import PageHeader from '../components/PageHeader.vue'
import { buildDealsCsv, triggerCsvDownload } from '../store/export-csv.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify'])
const router = useRouter()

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
const quickView = ref('all')
const showClosed = ref(false)
const hideEmptyCols = ref(false)
const dragging = ref('')
const dragOverCol = ref('')
const pendingDrop = ref(null)
const closingDeal = ref(null)
const closeReasonInput = ref('')
const restoreDemandOnClose = ref(true)
const closingSelectEl = ref(null)
const canRestoreClosingDemand = computed(() => {
  if (!closingDeal.value?.demandId) return false
  const dem = props.state.demands.find(d => d.id === closingDeal.value.demandId)
  if (!dem || dem.status !== '已转撮合单') return false
  return !props.state.deals.some(d => d.id !== closingDeal.value.id && d.demandId === dem.id && d.status !== '已关闭' && d.leaseState !== 'retired' && d.leaseState !== 'renewed')
})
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

function isDealFullySettled(deal) {
  if (deal?.fee?.status !== '已结清') return false
  const settled = new Set(['已付清', '已支付', '已收付', '已收款', '已结清'])
  return (deal.intermediaryFees || []).every(e => settled.has(e.status || e.fee?.status))
}
const activeLeasesCount = computed(() => props.state.deals.filter(deal =>
  (!props.state.settings?.hideDemo || !deal.isDemo)
  && deal.status !== '已关闭'
  && deal.leaseState !== 'retired'
  && deal.leaseState !== 'renewed'
  && (deal.delivery?.status === '已验收' || Number(deal.stage) >= 7 || Boolean(deal.leaseState))
).length)
const activeDeals = computed(() => props.state.deals.filter(deal => {
  if (props.state.settings?.hideDemo && deal.isDemo) return false
  if (deal.status === '已关闭') return false
  if (deal.leaseState === 'retired' || deal.leaseState === 'renewed') return false
  if ((deal.delivery?.status === '已验收' || Number(deal.stage) >= 8) && isDealFullySettled(deal)) return false
  return true
}))
const baseDeals = computed(() => props.state.deals.filter(deal => {
  if (props.state.settings?.hideDemo && deal.isDemo) return false
  if (!(view.value === 'list' && showClosed.value)) {
    if (deal.status === '已关闭') return false
    if (deal.leaseState === 'retired' || deal.leaseState === 'renewed') return false
    if ((deal.delivery?.status === '已验收' || Number(deal.stage) >= 8) && isDealFullySettled(deal)) return false
  }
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
  all: activeDeals.value.length,
  today: activeDeals.value.filter(d => dueLabel(d) === '今日').length,
  overdue: activeDeals.value.filter(isOverdue).length,
  future: activeDeals.value.filter(d => !isOverdue(d) && dueLabel(d) !== '今日').length,
  stale: activeDeals.value.filter(d => staleDaysOf(d) >= 3).length
}))

const filteredDeals = computed(() => baseDeals.value.filter(deal => {
  if (quickView.value === 'today' && dueLabel(deal) !== '今日') return false
  if (quickView.value === 'overdue' && !isOverdue(deal)) return false
  if (quickView.value === 'future' && (isOverdue(deal) || dueLabel(deal) === '今日')) return false
  if (quickView.value === 'stale' && staleDaysOf(deal) < 3) return false
  if (search.value) {
    const text = [deal.title, demandName(deal.demandId), resourceNames(deal), deal.nextStep].join(' ').toLowerCase()
    if (!text.includes(search.value.trim().toLowerCase())) return false
  }
  return true
}))

function exportDealsCsv() {
  const csv = buildDealsCsv(filteredDeals.value, props.state, { role: props.state.role })
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  triggerCsvDownload(csv, `在谈商机台账-${today}.csv`)
  emit('notify', props.state.role === 'boss' ? `已导出 ${filteredDeals.value.length} 笔商机表格 (.csv)` : `已导出脱敏商机表格 (.csv)`)
}

function dealPriorityRank(deal) {
  if (isOverdue(deal)) return 0
  if (dueLabel(deal) === '今日') return 1
  if (staleDaysOf(deal) >= 3) return 2
  return 3
}
function dealsInColumn(col) {
  return filteredDeals.value
    .filter(item => item.status !== '已关闭' && col.stages.includes(Number(item.stage)))
    .slice()
    .sort((a, b) => {
      const ra = dealPriorityRank(a)
      const rb = dealPriorityRank(b)
      if (ra !== rb) return ra - rb
      const pa = dealNetProfit(a)
      const pb = dealNetProfit(b)
      if (pb !== pa) return pb - pa
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    })
}
function shortPrice(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n >= 10000) return `¥${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)}万`
  return `¥${n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`
}
function latestDealQuote(deal, side) {
  return [...(deal?.quotes || [])]
    .filter(q => q.side === side && !q.supersededAt && Number(q.amount) > 0)
    .sort((a, b) => (b.version || 0) - (a.version || 0))[0] || null
}
function dealOverviewLine(deal) {
  const demand = props.state.demands.find(d => d.id === deal.demandId)
  const parts = []
  const machines = Number(deal.contract?.quantity || demand?.machineCount || 0)
  const months = Number(deal.contract?.leaseMonths || deal.contract?.rentMonths || demand?.rentMonths || 0)
  if (machines > 0) parts.push(`${machines}台`)
  else if (deal.scale) parts.push(deal.scale)
  if (months > 0) parts.push(`${months}个月`)
  const cu = latestDealQuote(deal, 'customer')
  const up = latestDealQuote(deal, 'upstream')
  const priceParts = []
  if (cu) priceParts.push(`卖${shortPrice(cu.amount)}`)
  if (up && props.state.role === 'boss') priceParts.push(`底${shortPrice(up.amount)}`)
  if (priceParts.length) parts.push(priceParts.join(' / '))
  return parts.join(' · ')
}
async function copyDealChase(deal) {
  const demand = props.state.demands.find(d => d.id === deal.demandId) || {}
  const resId = deal.primaryResourceId || deal.candidateResourceIds?.[0] || ''
  const resource = props.state.resources.find(r => r.id === resId) || {}
  const text = props.api.buildDealFollowUpText
    ? props.api.buildDealFollowUpText({ deal, demand, resource, staleDays: staleDaysOf(deal) })
    : `您好，跟进一下「${deal.title}」这边最新进展，方便的话咱们这两天同步一下下一步安排。`
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制微信催复话术到剪贴板')
  } catch {
    emit('notify', text)
  }
}
function openDealQuote(deal) {
  router.push({ path: `/deals/${encodeURIComponent(deal.id)}`, query: { openQuote: '1' } }).catch(() => {
    emit('navigate', 'deal-detail', deal.id)
  })
}
const visibleFunnelColumns = computed(() => hideEmptyCols.value ? funnelColumns.filter(col => dealsInColumn(col).length > 0) : funnelColumns)
const hasActiveFilter = computed(() => quickView.value !== 'all' || Boolean(search.value.trim()))
function resetFilters() {
  quickView.value = 'all'
  search.value = ''
  hideEmptyCols.value = false
}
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
function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function money2(n) { return money(n) }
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
      restoreDemandOnClose.value = true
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
    const restore = canRestoreClosingDemand.value && restoreDemandOnClose.value
    props.api.updateDealStage(closingDeal.value.id, 'closed', { reason: closeReasonInput.value.trim(), restoreDemand: restore })
    emit('notify', restore ? '商机已关闭，客户需求已放回撮合大厅' : '商机已关闭')
    closingDeal.value = null
    closeReasonInput.value = ''
    restoreDemandOnClose.value = true
    closingSelectEl.value = null
  } catch (error) {
    emit('notify', error.message || '关闭失败')
  }
}
function onBoardKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (pendingDrop.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    pendingDrop.value = null
    return
  }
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
function confirmDropStage(targetStage) {
  if (!pendingDrop.value) return
  const { deal, col } = pendingDrop.value
  pendingDrop.value = null
  try {
    props.api.updateDealStage(deal.id, targetStage)
    emit('notify', `已移动至「${col.label} · ${stageLabel(targetStage)}」`)
  } catch (error) { emit('notify', error.message) }
}
function dropOnColumn(col) {
  dragOverCol.value = ''
  if (!dragging.value) return
  const deal = props.state.deals.find(item => item.id === dragging.value)
  dragging.value = ''
  if (!deal || col.stages.includes(Number(deal.stage))) return
  const fromColIdx = funnelColumns.findIndex(c => c.stages.includes(Number(deal.stage)))
  const toColIdx = funnelColumns.findIndex(c => c.key === col.key)
  const isForward = toColIdx > fromColIdx
  const isJump = fromColIdx >= 0 && Math.abs(toColIdx - fromColIdx) > 1
  const defaultStage = isForward ? col.stages[0] : col.stages[col.stages.length - 1]
  if (col.stages.length > 1 || isJump) {
    pendingDrop.value = { deal, col, defaultStage, isJump }
    return
  }
  try {
    props.api.updateDealStage(deal.id, defaultStage)
    emit('notify', `已推进到「${col.label}」`)
  } catch (error) { emit('notify', error.message) }
}
</script>

<style scoped>
.kanban-scroll-wrap { width: 100%; overflow-x: auto; overflow-y: visible; -webkit-overflow-scrolling: touch; padding-bottom: 6px; }
.kanban-4col { display: grid; grid-template-columns: repeat(var(--kanban-cols, 4), minmax(190px, 1fr)); gap: 12px; min-width: 100%; padding-bottom: 4px; }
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
.deal-next-line {
  font-size: .8rem; color: var(--ink-2);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.deal-sub { font-size: .86rem; color: var(--ink-2); }
.deal-spec-line {
  font-size: .8rem; color: var(--ink-3); background: var(--surface-soft);
  padding: 3px 8px; border-radius: 6px; border: 1px solid var(--line-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.deal-card-btns { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.board-view-seg {
  display: inline-flex; align-items: center; height: 40px; padding: 3px; border-radius: 10px;
  background: var(--surface-tint); border: 1px solid var(--line);
}
.board-seg-btn {
  height: 100%; padding: 0 13px; border: 0; border-radius: 7px; background: transparent;
  color: var(--ink-2); font-size: .88rem; font-weight: 500; white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease;
}
.board-seg-btn.active {
  background: var(--card); color: var(--brand); font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 38, 46, 0.08);
}
.chip-chase {
  border-color: rgba(196, 127, 23, 0.35);
  background: var(--amber-soft);
  color: #9A5F09;
}
.chip-chase:hover { border-color: var(--amber); background: #FDEBC8; }
.deal-dashed { height: 1px; border-top: 1px dashed var(--line-soft); margin: 2px 0; }
.deal-foot { display: grid; gap: 8px; }
.deal-due-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.deal-due { display: flex; align-items: baseline; gap: 6px; min-width: 0; flex: 1; text-align: left; }
.deal-due strong { flex-shrink: 0; white-space: nowrap; font-size: .86rem; font-family: var(--font-mono); color: var(--ink-2); }
.deal-due small { flex: 1; min-width: 0; font-size: .84rem; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.col-head-left span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stage-empty { padding: 30px 8px; font-size: .86rem; }
.list-card { overflow: hidden; }
.deal-list-table { width: 100%; table-layout: fixed; min-width: 740px; }
.deal-list-table th, .deal-list-table td { overflow: hidden; text-overflow: ellipsis; }
.deal-list-table .deal-op-col { width: 102px; min-width: 102px; white-space: nowrap; overflow: visible !important; padding-right: 12px; }
.table-link { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0; border: 0; background: none; color: var(--brand); text-align: left; font-size: .88rem; font-weight: 600; }
.table td small { display: block; margin-top: 4px; color: var(--ink-3); font-size: .84rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stage-select { width: 100%; min-width: 108px; max-width: 136px; min-height: 30px; padding: 3px 6px; font-size: .86rem; }
.chip-followup-btn {
  flex-shrink: 0; white-space: nowrap;
  padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line);
  background: var(--surface-soft); color: var(--brand); font-size: 11px; font-weight: 600;
}
.chip-followup-btn:hover { border-color: var(--brand); background: var(--surface-tint); }
@media (max-width: 1060px) { .kanban-4col { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .kanban-4col { grid-template-columns: 1fr; } }
</style>
