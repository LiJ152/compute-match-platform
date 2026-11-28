<template>
  <LoginView v-if="page === 'login'" @enter="page = 'dashboard'" />
  <div v-else class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="brand-copy"><strong>算力整合平台</strong><small>撮合 · 资源 · 需求</small></div>
      </div>
      <div class="nav-group">
        <span class="nav-label">总览</span>
        <button :class="['nav-item', { active: page === 'dashboard' }]" @click="go('dashboard')">
          <span class="nav-icon">◫</span><span>工作台</span>
        </button>
      </div>
      <div class="nav-group">
        <span class="nav-label">业务</span>
        <button :class="['nav-item', { active: page === 'demands' || page === 'demand-detail' }]" @click="go('demands')">
          <span class="nav-icon">⌕</span><span>需求库</span><b v-if="demandCount" class="nav-count">{{ demandCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'resources' }]" @click="go('resources')">
          <span class="nav-icon">▤</span><span>资源库</span><b v-if="reviewCount" class="nav-count amber-count">{{ reviewCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'match' }]" @click="go('match')">
          <span class="nav-icon">⇄</span><span>供需匹配</span>
        </button>
        <button :class="['nav-item', { active: ['deals', 'deal-detail', 'new-deal'].includes(page) }]" @click="go('deals')">
          <span class="nav-icon">▦</span><span>撮合单</span><b v-if="lateCount" class="nav-count red-count">{{ lateCount }}</b>
        </button>
        <button :class="['nav-item', { active: page === 'intermediaries' }]" @click="go('intermediaries')">
          <span class="nav-icon">♧</span><span>中介档案</span>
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
          <button class="icon-button" aria-label="协作待办" @click="showNotices = !showNotices">
            <span>♧</span><i v-if="lateCount"></i>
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
import { computed, onMounted, onUnmounted, ref } from 'vue'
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
.nav-count{margin-left:auto;min-width:20px;padding:2px 6px;border-radius:10px;background:rgba(255,255,255,.1);font-size:11px;text-align:center;color:#dce4f3}
.red-count{background:rgba(224,87,74,.22);color:#ffb4ab}.amber-count{background:rgba(224,150,26,.18);color:#ffd28a}
.sidebar-bottom{margin-top:auto}.sidebar-rule{height:1px;background:rgba(255,255,255,.09);margin:18px 4px 14px}
.role-switch{padding:0 6px 10px}.role-switch-label{display:block;margin-bottom:8px;color:#7988a5;font-size:11px}.role-pills{display:flex;padding:3px;border-radius:7px;background:rgba(0,0,0,.2)}
.role-pills button{flex:1;border:0;border-radius:5px;background:transparent;color:#97a5bf;padding:6px 4px;font-size:11px;cursor:pointer}.role-pills button.selected{background:rgba(59,123,255,.28);color:#fff}
.sidebar-profile{display:flex;width:100%;align-items:center;gap:9px;padding:10px 5px;border:0;border-top:1px solid rgba(255,255,255,.08);background:transparent;text-align:left;color:#fff;cursor:pointer}
.avatar{display:grid;width:30px;height:30px;place-items:center;border-radius:50%;background:#314264;font-size:12px}
.profile-copy{display:grid;gap:3px}.profile-copy strong{font-size:12px;font-weight:600}.profile-copy small{font-size:10px;color:#8997b2}.profile-more{margin-left:auto;color:#8492ac}
.top-actions{position:relative;display:flex;align-items:center;gap:12px}.global-search{position:relative;display:flex;width:min(310px,28vw);align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:7px;background:#fff;color:var(--ink-3)}
.global-search input{width:100%;min-width:0;border:0;outline:none;color:var(--ink);font:inherit;font-size:12px}.search-icon{font-size:17px}.global-search kbd{white-space:nowrap;padding:2px 4px;border:1px solid var(--line);border-radius:4px;color:var(--ink-3);font:10px inherit}
.search-results,.notice-popover{position:absolute;z-index:30;top:calc(100% + 8px);right:0;width:340px;padding:8px;border:1px solid var(--line);border-radius:9px;background:#fff;box-shadow:0 12px 30px rgba(15,23,48,.16)}
.search-results button{display:grid;width:100%;grid-template-columns:52px 1fr;gap:4px 8px;padding:9px 8px;border:0;border-radius:6px;background:#fff;text-align:left;color:var(--ink);cursor:pointer}
.search-results button:hover,.notice-popover button:hover{background:#f3f6fb}.search-results small{grid-column:2;color:var(--ink-3);font-size:11px}.search-type{color:var(--brand);font-size:11px}.icon-button{position:relative;border:0;background:transparent;color:var(--ink-2);font-size:18px;cursor:pointer}.icon-button i{position:absolute;top:1px;right:0;width:6px;height:6px;border-radius:50%;background:var(--red)}
.demo-pill{display:flex;align-items:center;gap:6px;padding:6px 9px;border:1px solid #f0d9ae;border-radius:6px;background:var(--amber-soft);color:#a86a0a;font-size:11px;cursor:pointer}.demo-pill span{width:6px;height:6px;border-radius:50%;background:var(--amber)}
.demo-pill.real-only{border-color:#bfe8de;background:var(--teal-soft);color:#0e7f6e}.demo-pill.real-only span{background:var(--teal)}
.backup-modal{width:min(460px,calc(100% - 32px))}.backup-actions{display:grid;gap:9px}.backup-upload{cursor:pointer}
.save-status{color:var(--ink-3);font-size:10px;white-space:nowrap}.save-failed{padding:5px 8px;border:1px solid #efc0ba;border-radius:6px;background:#fdf0ee;color:#b9402f;cursor:pointer}
.notice-popover{right:54px;width:260px}.notice-title{display:flex;justify-content:space-between;padding:6px 8px 10px;font-size:12px;font-weight:600}.notice-title span{color:var(--red)}.notice-popover button{display:block;width:100%;padding:9px 8px;border:0;border-radius:5px;background:#fff;text-align:left;font-size:11px;color:var(--ink-2);cursor:pointer}
.screen-warning{padding:8px 24px;background:#fff3df;color:#9a680e;font-size:12px}.crumb-current{color:var(--ink-3)}
.modal-backdrop{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:rgba(8,15,33,.42)}.modal-card{width:min(420px,calc(100% - 32px));padding:22px;border-radius:12px;background:#fff;box-shadow:0 14px 42px rgba(15,23,48,.22)}.modal-card h2{margin:0 0 10px;font-size:18px}.modal-card p{color:var(--ink-2);font-size:13px;line-height:1.6}.modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
.toast{position:fixed;z-index:80;right:28px;bottom:24px;padding:12px 16px;border-radius:8px;background:#1a2233;color:#fff;font-size:12px;box-shadow:0 6px 24px rgba(0,0,0,.18)}
</style>
