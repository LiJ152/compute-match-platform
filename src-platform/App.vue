<template>
  <LoginView v-if="page === 'login'" @enter="page = 'dashboard'" />
  <div v-else class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">算</div>
        <div class="brand-copy"><strong>算力整合平台</strong><small>撮合 · 资源 · 需求</small></div>
      </div>
      <div class="nav-group">
        <span class="nav-label">总览</span>
        <button :class="['nav-item', { active: page === 'dashboard' }]" @click="go('dashboard')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>
          </span>
          <span>工作台</span>
        </button>
      </div>
      <div class="nav-group">
        <span class="nav-label">业务</span>
        <button :class="['nav-item', { active: page === 'demands' || page === 'demand-detail' }]" @click="go('demands')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 3.5h10M3 8h10M3 12.5h6"/></svg>
          </span>
          <span>需求库</span><b v-if="demandCount" class="nav-count">{{ demandCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'resources' }]" @click="go('resources')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2.5" width="12" height="4.5" rx="1"/><rect x="2" y="9" width="12" height="4.5" rx="1"/></svg>
          </span>
          <span>资源库</span><b v-if="reviewCount" class="nav-count amber-count">{{ reviewCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'match' }]" @click="go('match')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 5h10M10 2.5L13 5l-3 2.5M13 11H3M6 8.5L3 11l3 2.5"/></svg>
          </span>
          <span>供需匹配</span>
        </button>
        <button :class="['nav-item', { active: ['deals', 'deal-detail', 'new-deal'].includes(page) }]" @click="go('deals')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 3.5h11v9h-11zM6 3.5v9M10 3.5v9"/></svg>
          </span>
          <span>撮合单</span><b v-if="lateCount" class="nav-count red-count">{{ lateCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'intermediaries' }]" @click="go('intermediaries')">
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6" cy="5.5" r="2.2"/><path d="M2.5 13c0-2 1.6-3.2 3.5-3.2s3.5 1.2 3.5 3.2"/><circle cx="11.5" cy="6" r="1.7"/><path d="M10.5 10c1.6.2 3 1.2 3 3"/></svg>
          </span>
          <span>中介档案</span>
        </button>
      </div>
      <div class="sidebar-bottom">
        <div class="sidebar-rule"></div>
        <div class="role-switch">
          <span class="role-switch-label">演示视角</span>
          <div class="role-pills">
            <button :class="{ selected: state.role !== 'boss' }" @click="state.role = 'me'">我的</button>
            <button :class="{ selected: state.role === 'boss' }" @click="state.role = 'boss'">老板</button>
          </div>
        </div>
        <button class="sidebar-profile" @click="page = 'login'">
          <span class="avatar">{{ state.role === 'boss' ? '李' : '王' }}</span>
          <span class="profile-copy"><strong>{{ state.role === 'boss' ? '李总' : '王磊' }}</strong><small>{{ state.role === 'boss' ? '老板视角' : '商务负责人' }}</small></span>
          <span class="profile-more">⌄</span>
        </button>
      </div>
    </aside>

    <main class="main-shell">
      <header class="topbar">
        <div class="breadcrumbs">
          <span>算力整合平台</span><span class="crumb-sep">/</span><strong>{{ pageTitle }}</strong>
          <span v-if="page === 'demand-detail' && selectedDemand" class="crumb-current">· {{ selectedDemand.customerName }}</span>
          <span v-if="page === 'deal-detail' && selectedDeal" class="crumb-current">· {{ selectedDeal.title }}</span>
        </div>
        <div class="top-actions">
          <div class="global-search">
            <span class="search-icon">⌕</span>
            <input v-model="search" aria-label="全局搜索" placeholder="搜索需求、资源、撮合单" @keydown.enter="searchFirst" />
            <kbd>Ctrl K</kbd>
            <div v-if="search && searchResults.length" class="search-results">
              <button v-for="result in searchResults" :key="result.id" @click="openSearchResult(result)">
                <span class="search-type">{{ result.typeLabel }}</span><span>{{ result.title }}</span><small>{{ result.subtitle }}</small>
              </button>
            </div>
          </div>
          <div class="font-control" role="group" aria-label="字体大小调节">
            <button type="button" title="缩小字号" @click="adjustFontSize(-1)">A-</button>
            <span class="num">{{ currentFontSize }}px</span>
            <button type="button" title="放大字号" @click="adjustFontSize(1)">A+</button>
          </div>
          <button class="icon-button" aria-label="协作待办" @click="showNotices = !showNotices">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.2a3.5 3.5 0 0 0-3.5 3.5v2.6L3 10.5h10l-1.5-2.2V5.7A3.5 3.5 0 0 0 8 2.2z"/><path d="M6.5 12.2a1.6 1.6 0 0 0 3 0"/></svg>
            <i v-if="lateCount"></i>
          </button>
          <button
            class="demo-pill"
            :class="{ 'real-only': state.settings.hideDemo }"
            title="点击切换是否隐藏演示数据"
            @click="toggleHideDemo"
          >
            <span></span>{{ state.settings.hideDemo ? '仅看真实' : '含演示数据' }}
          </button>
          <button v-if="state.role === 'boss'" class="btn btn-sm" @click="showGlobalSettings = true">全局设置</button>
          <button class="btn btn-sm" @click="showBackupModal = true">数据备份</button>
          <button v-if="state.settings.saveStatus==='failed'" class="save-status save-failed" @click="retryPersist">本机保存失败 · 重试</button>
          <span v-else class="save-status">本机已保存</span>
          <div v-if="showNotices" class="notice-popover">
            <div class="notice-title">需要关注 <span>{{ lateCount + reviewCount }}</span></div>
            <button v-if="lateCount" @click="go('deals')">有 {{ lateCount }} 项撮合待办超期</button>
            <button v-if="reviewCount" @click="go('resources')">有 {{ reviewCount }} 项资源待核验</button>
            <div v-if="!lateCount && !reviewCount" class="muted small">当前没有待处理提醒</div>
          </div>
        </div>
      </header>

      <div v-if="screenWarning" class="screen-warning">
        当前窗口较窄，建议使用桌面端查看。核心内容仍可浏览。
      </div>

      <component
        :is="currentView"
        :state="state"
        :api="api"
        :selected-id="selectedId"
        @navigate="navigate"
        @notify="notify"
        @record="openRecord"
      />
    </main>

    <RecordDrawer
      v-if="recordOpen"
      :state="state"
      :api="api"
      :deal-id="recordDealId"
      @close="recordOpen = false"
      @saved="onRecordSaved"
    />

    <GlobalSettingsModal
      v-if="showGlobalSettings"
      :state="state"
      :api="api"
      @close="showGlobalSettings = false"
      @saved="notify"
      @notify="notify"
    />

    <div v-if="showBackupModal" class="modal-backdrop" @click.self="showBackupModal = false">
      <section class="modal-card backup-modal" role="dialog" aria-modal="true" aria-labelledby="backup-title">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b id="backup-title">本机数据备份与恢复</b>
          <button class="link-button" type="button" @click="showBackupModal = false">关闭</button>
        </div>
        <p class="small muted" style="margin:0 0 12px">当前数据保存在浏览器本机存储中。建议定期导出 JSON 备份文件，防止清缓存或换设备丢失真单。</p>
        <div class="backup-actions">
          <button class="btn btn-pri" type="button" @click="downloadBackup(false)">导出真实业务备份 (.json)</button>
          <button class="btn" type="button" @click="downloadBackup(true)">导出全量备份（含演示）(.json)</button>
          <label class="btn backup-upload">
            从 JSON 备份文件恢复
            <input type="file" accept=".json,application/json" hidden @change="onImportBackup" />
          </label>
          <button class="btn btn-danger" type="button" @click="showBackupModal = false; resetDemoConfirm = true">重置演示数据</button>
        </div>
      </section>
    </div>

    <div v-if="resetDemoConfirm" class="modal-backdrop" @click.self="resetDemoConfirm = false">
      <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <h2 id="reset-title">重置演示数据？</h2>
        <p>将恢复示例数据并清除本工作台新增的演示记录。此操作不可撤销。</p>
        <div class="modal-actions"><button class="btn" @click="resetDemoConfirm = false">取消</button><button class="btn btn-danger" @click="resetDemo">确认重置</button></div>
      </section>
    </div>
    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { state, resetDemo as resetPlatformDemo, retryPersist as retryPlatformPersist, makeId, saveDemand, saveResource, saveAttachment, saveDeal, updateDealStage, addFollowUp, saveQuote, saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, attachResourceToDeal, saveIntentEvent, buildResourceFollowUpText, buildDemandFollowUpText, createDealFromMatch, addEvidence, calculateProfit, changeTaxConfig, saveModelCatalog, saveSettings, exportBackupData, importBackupData } from './data.js'
import LoginView from './views/LoginView.vue'
import DashboardView from './views/DashboardView.vue'
import DemandListView from './views/DemandListView.vue'
import DemandDetailView from './views/DemandDetailView.vue'
import ResourceListView from './views/ResourceListView.vue'
import DealBoardView from './views/DealBoardView.vue'
import DealDetailView from './views/DealDetailView.vue'
import MatchView from './views/MatchView.vue'
import NewDealView from './views/NewDealView.vue'
import IntermediaryView from './views/IntermediaryView.vue'
import RecordDrawer from './components/RecordDrawer.vue'
import GlobalSettingsModal from './components/GlobalSettingsModal.vue'

const page = ref('dashboard')
const selectedId = ref('')
const search = ref('')
const showNotices = ref(false)
const showGlobalSettings = ref(false)
const showBackupModal = ref(false)
const resetDemoConfirm = ref(false)
const recordOpen = ref(false)
const recordDealId = ref('')
const toast = ref('')
const screenWarning = ref(window.innerWidth < 1280)
let toastTimer

const api = { makeId, saveDemand, saveResource, saveAttachment, saveDeal, updateDealStage, addFollowUp, saveQuote, saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, attachResourceToDeal, saveIntentEvent, buildResourceFollowUpText, buildDemandFollowUpText, createDealFromMatch, addEvidence, calculateProfit, changeTaxConfig, saveModelCatalog, saveSettings, exportBackupData, importBackupData }
const routeTitles = {
  dashboard: '工作台',
  demands: '需求库',
  'demand-detail': '需求详情',
  resources: '资源库',
  deals: '撮合单',
  'deal-detail': '撮合单详情',
  match: '供需匹配',
  'new-deal': '新建撮合单',
  intermediaries: '中介档案',
  login: '登录演示'
}
const pageTitle = computed(() => routeTitles[page.value] || '工作台')
const currentView = computed(() => ({
  dashboard: DashboardView,
  demands: DemandListView,
  'demand-detail': DemandDetailView,
  resources: ResourceListView,
  deals: DealBoardView,
  'deal-detail': DealDetailView,
  match: MatchView,
  'new-deal': NewDealView,
  intermediaries: IntermediaryView,
})[page.value] || DashboardView)
const selectedDemand = computed(() => state.demands.find(item => item.id === selectedId.value))
const selectedDeal = computed(() => state.deals.find(item => item.id === selectedId.value))
const visibleDemands = computed(() => state.demands.filter(item => !state.settings.hideDemo || !item.isDemo))
const visibleResources = computed(() => state.resources.filter(item => !state.settings.hideDemo || !item.isDemo))
const visibleDeals = computed(() => state.deals.filter(item => !state.settings.hideDemo || !item.isDemo))
const lateCount = computed(() => visibleDeals.value.filter(item => item.stage < 8 && item.status !== '已关闭' && item.nextStepDue && new Date(item.nextStepDue) < new Date(new Date().toDateString())).length)
const demandCount = computed(() => visibleDemands.value.length)
const reviewCount = computed(() => visibleResources.value.filter(item => !['已书面核验', '书面已确认'].includes(item.verifiedStatus)).length)
const searchResults = computed(() => {
  const needle = search.value.trim().toLowerCase()
  if (!needle) return []
  const result = []
  for (const item of visibleDemands.value) if ([item.customerName, item.modelText, item.model, item.region?.city, item.region?.province].join(' ').toLowerCase().includes(needle)) result.push({ id: item.id, type: 'demand', typeLabel: '需求', title: item.customerName, subtitle: item.modelText || item.model || item.serviceType || '待补型号' })
  for (const item of visibleResources.value) if ([item.supplierName, item.modelText, item.model, item.region?.city, item.region?.province].join(' ').toLowerCase().includes(needle)) result.push({ id: item.id, type: 'resource', typeLabel: '资源', title: item.supplierName, subtitle: item.modelText || item.model || item.serviceType || '待补型号' })
  for (const item of visibleDeals.value) if ([item.title, item.id].join(' ').toLowerCase().includes(needle)) result.push({ id: item.id, type: 'deal', typeLabel: '撮合单', title: item.title, subtitle: item.nextStep || '暂无下一步' })
  return result.slice(0, 8)
})

function go(target) {
  page.value = target
  selectedId.value = ''
  search.value = ''
  showNotices.value = false
}
function navigate(target, id = '') {
  page.value = target
  selectedId.value = id
  showNotices.value = false
}
function notify(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}
function openRecord(id = '') {
  recordDealId.value = id || (page.value === 'deal-detail' ? selectedId.value : '')
  recordOpen.value = true
}
function onRecordSaved(message) {
  recordOpen.value = false
  notify(message || '记录已保存')
}
function openSearchResult(result) {
  const route = result.type === 'demand' ? 'demand-detail' : result.type === 'deal' ? 'deal-detail' : 'resources'
  navigate(route, result.id)
  search.value = ''
}
function searchFirst() {
  if (searchResults.value[0]) openSearchResult(searchResults.value[0])
}
const currentFontSize = computed(() => Math.min(18, Math.max(12, Number(state.settings?.fontSize) || 14)))
watch(currentFontSize, (size) => {
  document.documentElement.style.setProperty('--app-font-size', size + 'px')
  document.documentElement.style.fontSize = size + 'px'
}, { immediate: true })
function adjustFontSize(delta) {
  const next = Math.min(18, Math.max(12, currentFontSize.value + delta))
  saveSettings({ fontSize: next })
  notify(`当前字号已设为 ${next}px`)
}
function toggleHideDemo() {
  const next = !state.settings.hideDemo
  saveSettings({ hideDemo: next })
  notify(next ? '已切换为仅看真实业务数据' : '已显示含演示数据')
}
function downloadBackup(includeDemo) {
  const payload = exportBackupData({ includeDemo })
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `算力撮合备份-${includeDemo ? '全量' : '真实业务'}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  notify(includeDemo ? '全量备份已导出' : '真实业务备份已导出')
}
async function onImportBackup(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const summary = importBackupData(text)
    showBackupModal.value = false
    notify(`已恢复：需求 ${summary.demands}、资源 ${summary.resources}、撮合单 ${summary.deals}、中介 ${summary.intermediaries}`)
    go('dashboard')
  } catch (error) {
    notify(error.message || '备份恢复失败')
  } finally {
    event.target.value = ''
  }
}
function resetDemo() {
  resetPlatformDemo()
  resetDemoConfirm.value = false
  notify('演示数据已恢复')
  go('dashboard')
}
function retryPersist() {
  const saved = retryPlatformPersist()
  notify(saved ? '本机数据保存成功' : '保存仍失败，请先导出或复制未保存内容')
}
function keyboard(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    document.querySelector('.global-search input')?.focus()
  }
  if (event.key === 'Escape') {
    recordOpen.value = false
    showNotices.value = false
    resetDemoConfirm.value = false
  }
}
function resize() {
  screenWarning.value = window.innerWidth < 1280
}
onMounted(() => {
  window.addEventListener('keydown', keyboard)
  window.addEventListener('resize', resize)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('resize', resize)
  clearTimeout(toastTimer)
})
</script>

<style scoped>
.nav-count{margin-left:auto;min-width:20px;padding:1px 6px;border-radius:10px;background:#E5E7EB;font-size:.75rem;text-align:center;color:var(--ink-2);font-family:var(--font-mono)}
.red-count{background:var(--red-soft);color:var(--red)}.amber-count{background:var(--amber-soft);color:var(--amber)}
.sidebar-bottom{margin-top:auto}.sidebar-rule{height:1px;background:var(--line);margin:14px 4px 12px}
.role-switch{padding:0 4px 10px}.role-switch-label{display:block;margin-bottom:6px;color:var(--ink-3);font-size:.75rem}.role-pills{display:flex;padding:2px;border-radius:6px;background:#E5E7EB}
.role-pills button{flex:1;border:0;border-radius:4px;background:transparent;color:var(--ink-2);padding:5px 4px;font-size:.78rem;cursor:pointer}.role-pills button.selected{background:#fff;color:var(--ink);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.sidebar-profile{display:flex;width:100%;align-items:center;gap:9px;padding:10px 5px;border:0;border-top:1px solid var(--line);background:transparent;text-align:left;color:var(--ink);cursor:pointer}
.avatar{display:grid;width:30px;height:30px;place-items:center;border-radius:50%;background:#E5E7EB;color:var(--ink);font-size:.85rem;font-weight:600}
.profile-copy{display:grid;gap:2px}.profile-copy strong{font-size:.86rem;font-weight:600}.profile-copy small{font-size:.74rem;color:var(--ink-3)}.profile-more{margin-left:auto;color:var(--ink-3)}
.top-actions{position:relative;display:flex;align-items:center;gap:10px}.global-search{position:relative;display:flex;width:min(280px,24vw);align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink-3)}
.global-search input{width:100%;min-width:0;border:0;outline:none;color:var(--ink);font:inherit;font-size:.85rem}.search-icon{font-size:1rem}.global-search kbd{white-space:nowrap;padding:1px 5px;border:1px solid var(--line);border-radius:4px;color:var(--ink-3);font-size:.72rem;font-family:var(--font-mono)}
.font-control{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:6px;background:#fff;overflow:hidden}
.font-control button{border:0;background:transparent;padding:4px 8px;color:var(--ink-2);font-size:.78rem;font-weight:600}
.font-control button:hover{background:#F3F4F6;color:var(--ink)}
.font-control span{padding:0 6px;border-left:1px solid var(--line-soft);border-right:1px solid var(--line-soft);font-size:.75rem;color:var(--ink-3)}
.search-results,.notice-popover{position:absolute;z-index:30;top:calc(100% + 8px);right:0;width:340px;padding:8px;border:1px solid var(--line);border-radius:8px;background:#fff;box-shadow:0 10px 26px rgba(17,24,39,.12)}
.search-results button{display:grid;width:100%;grid-template-columns:52px 1fr;gap:4px 8px;padding:8px;border:0;border-radius:6px;background:#fff;text-align:left;color:var(--ink);cursor:pointer}
.search-results button:hover,.notice-popover button:hover{background:#F3F4F6}.search-results small{grid-column:2;color:var(--ink-3);font-size:.76rem}.search-type{color:var(--brand);font-size:.78rem}.icon-button{position:relative;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink-2);cursor:pointer}.icon-button i{position:absolute;top:5px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--red)}
.demo-pill{display:flex;align-items:center;gap:6px;padding:5px 9px;border:1px solid #FDE68A;border-radius:6px;background:var(--amber-soft);color:var(--amber);font-size:.78rem;cursor:pointer}.demo-pill span{width:6px;height:6px;border-radius:50%;background:var(--amber)}
.demo-pill.real-only{border-color:#CCFBF1;background:var(--teal-soft);color:var(--teal)}.demo-pill.real-only span{background:var(--teal)}
.backup-modal{width:min(460px,calc(100% - 32px))}.backup-actions{display:grid;gap:9px}.backup-upload{cursor:pointer}
.save-status{color:var(--ink-3);font-size:.75rem;white-space:nowrap}.save-failed{padding:5px 8px;border:1px solid #FECACA;border-radius:6px;background:var(--red-soft);color:var(--red);cursor:pointer}
.notice-popover{right:54px;width:260px}.notice-title{display:flex;justify-content:space-between;padding:6px 8px 10px;font-size:.85rem;font-weight:600}.notice-title span{color:var(--red)}.notice-popover button{display:block;width:100%;padding:8px;border:0;border-radius:5px;background:#fff;text-align:left;font-size:.82rem;color:var(--ink-2);cursor:pointer}
.screen-warning{padding:8px 24px;background:var(--amber-soft);color:var(--amber);font-size:.85rem}.crumb-current{color:var(--ink-3)}
.modal-backdrop{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:rgba(17,24,39,.4)}.modal-card{width:min(420px,calc(100% - 32px));padding:22px;border-radius:10px;background:#fff;box-shadow:0 14px 36px rgba(17,24,39,.18)}.modal-card h2{margin:0 0 10px;font-size:1.15rem}.modal-card p{color:var(--ink-2);font-size:0.88rem;line-height:1.6}.modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
.toast{position:fixed;z-index:80;right:28px;bottom:24px;padding:10px 15px;border-radius:7px;background:var(--primary);color:#fff;font-size:.84rem;box-shadow:0 6px 20px rgba(0,0,0,.16)}
</style>
