<template>
  <section class="page">
    <div class="page-head">
      <div>
        <h1>撮合单看板</h1>
        <p>九阶段跟进 · 上游与对客报价独立管理</p>
      </div>
      <div class="page-head-actions">
        <button class="btn" :class="{ 'btn-pri': view === 'kanban' }" @click="view = 'kanban'">阶段看板</button>
        <button class="btn" :class="{ 'btn-pri': view === 'list' }" @click="view = 'list'">列表</button>
        <button class="btn btn-pri" @click="$emit('navigate', 'new-deal')">新建撮合单</button>
      </div>
    </div>

    <div class="card filters-card">
      <div class="toolbar">
        <input v-model="search" class="input" placeholder="搜索撮合单、需求或资源" aria-label="搜索撮合单" />
        <select v-model="ownerFilter" class="select" aria-label="按负责人筛选">
          <option value="">全部负责人</option>
          <option v-for="owner in owners" :key="owner" :value="owner">{{ owner }}</option>
        </select>
        <select v-model="deadlineFilter" class="select" aria-label="按期限筛选">
          <option value="">全部期限</option>
          <option value="overdue">已超期</option>
          <option value="today">今日到期</option>
          <option value="future">未到期</option>
        </select>
        <label class="checkline"><input v-model="showClosed" type="checkbox" />显示已关闭</label>
      </div>
    </div>

    <template v-if="view === 'kanban'">
      <div class="kanban-board" @dragover.prevent>
        <section
          v-for="stage in earlyStages"
          :key="stage.index"
          class="kanban-col"
          @dragover.prevent
          @drop.prevent="dropOnStage(stage.index)"
        >
          <div class="kanban-title">
            <span>{{ stage.label }}</span><b>{{ dealsByStage(stage.index).length }}</b>
          </div>
          <button
            v-for="deal in dealsByStage(stage.index)"
            :key="deal.id"
            class="deal-card"
            :class="{ overdue: isOverdue(deal) }"
            draggable="true"
            @dragstart="dragging = deal.id"
            @dragend="dragging = ''"
            @click="$emit('navigate', 'deal-detail', deal.id)"
          >
            <span class="row-title">{{ deal.title }}</span>
            <span class="row-sub">{{ demandName(deal.demandId) }} · {{ resourceNames(deal) }}</span>
            <span class="deal-meta">
              <span class="tag purple">中介 {{ deal.intermediaryFees?.length || 0 }}</span>
              <span v-if="quoteState(deal)" class="tag" :class="quoteTone(deal)">{{ quoteState(deal) }}</span>
              <span v-if="resourceStockState(deal)" class="tag amber">{{ resourceStockState(deal) }}</span>
            </span>
            <span v-if="regionNote(deal)" class="deal-next">地域规则：{{ regionNote(deal) }}</span>
            <span class="deal-next">{{ deal.nextStep || '待补下一步' }}</span>
            <span class="row-sub">{{ deal.owner || '未分配' }} · {{ dueLabel(deal) }} · 停留 {{ daysInStage(deal) }} 天</span>
            <span v-if="deal.isDemo" class="demo-pill">演示数据</span>
          </button>
          <div v-if="!dealsByStage(stage.index).length" class="empty stage-empty">拖动撮合单到此阶段</div>
        </section>
      </div>
      <section class="later-stages">
        <div class="section-title"><h2>签约 · 交付 · 服务费结算</h2><span>后 3 阶段摘要，可展开查看</span></div>
        <details v-for="stage in lateStages" :key="stage.index" class="later-card">
          <summary>
            <span>{{ stage.label }}</span><span class="tag teal">{{ dealsByStage(stage.index).length }} 单</span>
          </summary>
          <div class="later-deals">
            <button
              v-for="deal in dealsByStage(stage.index)"
              :key="deal.id"
              class="later-deal"
              @click="$emit('navigate', 'deal-detail', deal.id)"
            >
              <span><b>{{ deal.title }}</b><small>{{ demandName(deal.demandId) }} · {{ deal.nextStep || '待补下一步' }}</small></span>
              <span class="row-sub">{{ dueLabel(deal) }} · {{ deal.owner || '未分配' }}</span>
              <span v-if="deal.isDemo" class="tag amber">演示</span>
            </button>
            <div v-if="!dealsByStage(stage.index).length" class="empty stage-empty">暂无该阶段撮合单</div>
          </div>
        </details>
      </section>
    </template>

    <section v-else class="card list-card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>撮合单 / 需求</th><th>资源 / 中介</th><th>阶段</th><th>报价与库存</th><th>地域规则</th><th>负责人 / 下一步</th><th>期限</th><th>演示标记</th></tr>
          </thead>
          <tbody>
            <tr v-for="deal in filteredDeals" :key="deal.id" :class="{ demo: deal.isDemo }">
              <td><button class="table-link" @click="$emit('navigate', 'deal-detail', deal.id)">{{ deal.title }}</button><small>{{ demandName(deal.demandId) }}</small></td>
              <td>{{ resourceNames(deal) }}<small>中介 {{ deal.intermediaryFees?.length || 0 }} 家</small></td>
              <td>
                <select :value="deal.stage" class="select stage-select" aria-label="推进撮合阶段" @click.stop @change="setStage(deal, $event)">
                  <option v-for="stage in allStages" :key="stage.index" :value="stage.index">{{ stage.label }}</option>
                  <option value="closed">已关闭（需原因）</option>
                </select>
              </td>
              <td>{{ quoteState(deal) || '待报价' }}<small>{{ resourceStockState(deal) || '库存待核对' }}</small></td>
              <td>{{ regionNote(deal) || '待询问' }}</td>
              <td>{{ deal.owner || '未分配' }}<small>{{ deal.nextStep || '待补下一步' }}</small></td>
              <td><span :class="isOverdue(deal) ? 'text-red' : ''">{{ dueLabel(deal) }}</span></td>
              <td><span v-if="deal.isDemo" class="demo-pill">演示</span><span v-else class="tag gray">真实</span></td>
            </tr>
            <tr v-if="!filteredDeals.length"><td colspan="8" class="empty">没有符合筛选条件的撮合单</td></tr>
          </tbody>
        </table>
      </div>
    </section>
    <p class="small muted board-note">阶段推进会写入跟进时间线。关闭撮合单必须记录原因。库存和报价有效期分别核验，不代表现货承诺。</p>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
defineEmits(['navigate', 'notify'])

const allStages = [
  { index: 0, label: '有需求' }, { index: 1, label: '找货源' }, { index: 2, label: '上游报价' },
  { index: 3, label: '报给下游' }, { index: 4, label: '试机/看机房' }, { index: 5, label: '谈判' },
  { index: 6, label: '签约' }, { index: 7, label: '交付' }, { index: 8, label: '服务费结算' }
]
const earlyStages = allStages.slice(0, 6)
const lateStages = allStages.slice(6)
const view = ref('kanban')
const search = ref('')
const ownerFilter = ref('')
const deadlineFilter = ref('')
const showClosed = ref(false)
const dragging = ref('')
const owners = computed(() => [...new Set(props.state.deals.map(item => item.owner).filter(Boolean))])

const filteredDeals = computed(() => props.state.deals.filter(deal => {
  if (props.state.settings?.hideDemo && deal.isDemo) return false
  if (!showClosed.value && deal.status === '已关闭') return false
  if (ownerFilter.value && deal.owner !== ownerFilter.value) return false
  if (deadlineFilter.value === 'overdue' && !isOverdue(deal)) return false
  if (deadlineFilter.value === 'today' && dueLabel(deal) !== '今日') return false
  if (deadlineFilter.value === 'future' && (isOverdue(deal) || dueLabel(deal) === '今日')) return false
  if (search.value) {
    const text = [deal.title, demandName(deal.demandId), resourceNames(deal), deal.nextStep].join(' ').toLowerCase()
    if (!text.includes(search.value.trim().toLowerCase())) return false
  }
  return true
}))
function dealsByStage(index) { return filteredDeals.value.filter(item => item.status !== '已关闭' && Number(item.stage) === index) }
function demandName(id) { return props.state.demands.find(item => item.id === id)?.customerName || '需求待补' }
function resourceNames(deal) {
  const ids = deal.candidateResourceIds || (deal.primaryResourceId ? [deal.primaryResourceId] : [])
  return ids.map(id => props.state.resources.find(item => item.id === id)?.supplierName).filter(Boolean).join('、') || '资源待找'
}
function isOverdue(deal) {
  if (Number(deal.stage) >= 8 || !deal.nextStepDue || deal.status === '已关闭') return false
  return new Date(deal.nextStepDue + 'T00:00:00') < new Date(new Date().toDateString())
}
function dueLabel(deal) {
  if (deal.status === '已关闭') return '已关闭'
  if (!deal.nextStepDue) return '无截止'
  if (isOverdue(deal)) return '超期'
  return deal.nextStepDue === new Date().toISOString().slice(0, 10) ? '今日' : deal.nextStepDue.slice(5).replace('-', '/')
}
function daysInStage(deal) {
  const days = Math.floor((Date.now() - new Date(deal.updatedAt || deal.createdAt || Date.now()).getTime()) / 86400000)
  return Math.max(0, days)
}
function currentQuotes(deal) {
  return (deal.quotes || []).filter(quote => !quote.supersededAt && !['已被新版本取代', '已过期'].includes(quote.status))
}
function quoteState(deal) {
  const quotes = currentQuotes(deal)
  if (!quotes.length) return '待报价'
  if (quotes.some(item => item.status === '有效')) return '报价有效'
  if (quotes.some(item => item.status === '待书面')) return '待书面'
  return quotes[0].status || '报价草稿'
}
function quoteTone(deal) {
  const state = quoteState(deal)
  return state === '报价有效' ? 'teal' : state === '报价已过期' ? 'red' : 'amber'
}
function resourceStockState(deal) {
  const ids = deal.candidateResourceIds || []
  const resources = ids.map(id => props.state.resources.find(item => item.id === id)).filter(Boolean)
  if (!resources.length) return '库存待确认'
  if (resources.some(item => item.stockStatus === '可租' || item.stock?.status === '可租')) return '库存可租'
  if (resources.some(item => item.stockStatus === '已过期' || item.stock?.status === '已失效')) return '库存已失效'
  return '库存待确认'
}
function regionNote(deal) {
  const demand = props.state.demands.find(item => item.id === deal.demandId)
  const region = demand?.regionAcceptance
  if (!region || region.mode === '未询问') return ''
  if (region.mode === '接受全国') return '接受全国'
  const rules = region.rules || []
  if (rules.some(item => item.attitude === '拒绝')) return '含拒绝地域'
  if (rules.some(item => item.attitude === '有条件')) return '有条件地域'
  return '按地域规则'
}
function setStage(deal, event) {
  const value = event.target.value
  try {
    if (value === 'closed') {
      const reason = window.prompt('请填写关闭原因')
      if (!reason?.trim()) { event.target.value = String(deal.stage); return }
      props.api.updateDealStage(deal.id, 'closed', reason.trim())
    } else {
      props.api.updateDealStage(deal.id, Number(value))
    }
  } catch (error) { window.alert(error.message); event.target.value = String(deal.stage) }
}
function dropOnStage(stage) {
  if (!dragging.value) return
  const deal = props.state.deals.find(item => item.id === dragging.value)
  if (!deal || Number(deal.stage) === stage) return
  try { props.api.updateDealStage(deal.id, stage) } catch (error) { window.alert(error.message) }
  dragging.value = ''
}
</script>

<style scoped>
.filters-card { margin-bottom: 12px; }
.kanban-board { display: grid; grid-template-columns: repeat(6, minmax(176px, 1fr)); gap: 8px; overflow-x: auto; padding: 4px 2px 10px; }
.kanban-col { min-width: 176px; min-height: 390px; padding: 8px; border-radius: 9px; background: #edf0f5; }
.kanban-title { display: flex; align-items: center; justify-content: space-between; padding: 3px 4px 8px; color: var(--ink-2); font-size:.86rem; font-weight: 600; }
.kanban-title b { min-width: 20px; padding: 1px 6px; border-radius: 10px; background: #fff; color: var(--ink-3); font-weight: 500; text-align: center; }
.deal-card { width: 100%; display: grid; gap: 6px; margin: 0 0 7px; padding: 10px; border: 1px solid var(--line); border-radius: 8px; background: #fff; box-shadow: 0 1px 2px rgba(16,24,40,.04); color: var(--ink); text-align: left; cursor: grab; }
.deal-card:hover { border-color: #9eb8ef; }
.deal-card.overdue { border-left: 3px solid var(--red); }
.deal-meta { display: flex; gap: 5px; flex-wrap: wrap; }
.deal-next { color: var(--ink-2); font-size:.78rem; line-height: 1.45; overflow-wrap: anywhere; }
.stage-empty { padding: 20px 6px; font-size:.78rem; }
.later-stages { margin-top: 10px; }
.later-card { margin-bottom: 7px; border: 1px solid var(--line); border-radius: 8px; background: #fff; }
.later-card summary { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; color: var(--ink-2); font-size:.86rem; cursor: pointer; }
.later-deals { padding: 0 10px 8px; }
.later-deal { width: 100%; display: grid; grid-template-columns: 1.4fr 1fr auto; align-items: center; gap: 10px; padding: 8px; border: 0; border-top: 1px solid var(--line-soft); background: transparent; text-align: left; }
.later-deal small { display: block; margin-top: 3px; color: var(--ink-3); font-size:.78rem; }
.list-card { overflow: hidden; }
.list-card .table { min-width: 1120px; }
.table-link { padding: 0; border: 0; background: none; color: var(--brand); text-align: left; font-size:.86rem; font-weight: 600; }
.table td small { display: block; margin-top: 4px; color: var(--ink-3); font-size:.78rem; }
.stage-select { width: 140px; min-height: 26px; padding: 3px 6px; font-size:.78rem; }
.board-note { margin: 10px 3px; }
@media(max-width: 1399px) { .kanban-board { grid-template-columns: repeat(6, 176px); } }
</style>
