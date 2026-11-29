<template>
  <div v-if="authChecking" class="app-shell" style="display:grid;place-items:center;min-height:100vh">
    <div class="card" style="padding:24px 32px;text-align:center">
      <b>正在核验登录状态…</b>
      <p class="small muted" style="margin:6px 0 0">请稍候，正在连接工作台</p>
    </div>
  </div>
  <LoginView v-else-if="page === 'login'" :cloud-mode="cloudMode" @enter="go('dashboard')" @authenticated="onAuthenticated" />
  <div v-else :class="['app-layout', { 'companion-mode': companionMode }]">
    <div v-if="mobileNavOpen" class="sidebar-backdrop" @click="mobileNavOpen = false"></div>

    <aside :class="['app-sidebar', { 'mobile-open': mobileNavOpen }]" aria-label="主导航侧边栏">
      <div class="sidebar-brand" @click="go('dashboard')">
        <div class="sidebar-brand-left">
          <div class="brand-mark" aria-hidden="true">算</div>
          <strong>算力整合平台</strong>
        </div>
      </div>

      <nav class="sidebar-nav" aria-label="主导航">
        <div>
          <div class="nav-group-label">业务撮合</div>
          <div class="nav-group-list">
            <button :class="['side-nav-item', { active: page === 'dashboard' }]" type="button" @click="go('dashboard')">
              <span class="side-nav-left"><i class="dot-sm" :class="page === 'dashboard' ? 'info' : 'muted'"></i>今日工作台</span>
            </button>
            <button :class="['side-nav-item', { active: page === 'demands' || page === 'demand-detail' }]" type="button" @click="go('demands')">
              <span class="side-nav-left"><i class="dot-sm" :class="page === 'demands' || page === 'demand-detail' ? 'info' : 'muted'"></i>需求池</span>
              <span v-if="demandCount" class="side-nav-badge">{{ demandCount }}</span>
            </button>
            <button :class="['side-nav-item', { active: page === 'resources' }]" type="button" @click="go('resources')">
              <span class="side-nav-left"><i class="dot-sm" :class="reviewCount ? 'warn' : (page === 'resources' ? 'info' : 'muted')"></i>资源库</span>
              <span v-if="reviewCount" class="side-nav-badge" title="待核验">{{ reviewCount }}</span>
            </button>
            <button :class="['side-nav-item', { active: page === 'match' }]" type="button" @click="go('match')">
              <span class="side-nav-left"><i class="dot-sm" :class="page === 'match' ? 'info' : 'muted'"></i>智能匹配</span>
            </button>
            <button :class="['side-nav-item', { active: ['deals', 'deal-detail', 'new-deal'].includes(page) }]" type="button" @click="go('deals')">
              <span class="side-nav-left"><i class="dot-sm" :class="lateCount ? 'danger' : (['deals', 'deal-detail', 'new-deal'].includes(page) ? 'info' : 'muted')"></i>商机看板</span>
              <span v-if="lateCount" class="side-nav-badge text-red" title="超期">{{ lateCount }}</span>
            </button>
          </div>
        </div>

        <div>
          <div class="nav-group-label">人脉与效率工具</div>
          <div class="nav-group-list">
            <button :class="['side-nav-item', { active: page === 'intermediaries' }]" type="button" @click="go('intermediaries')">
              <span class="side-nav-left"><i class="dot-sm" :class="page === 'intermediaries' ? 'info' : 'muted'"></i>居间人与联系人</span>
            </button>
            <button class="side-nav-item" type="button" @click="showConverterModal = true; mobileNavOpen = false">
              <span class="side-nav-left"><i class="dot-sm muted"></i>单价换算器</span>
            </button>
            <button class="side-nav-item" type="button" @click="openSettings('appearance')">
              <span class="side-nav-left"><i class="dot-sm muted"></i>话术模板库</span>
            </button>
          </div>
        </div>

        <div>
          <div class="nav-group-label">系统管理</div>
          <div class="nav-group-list">
            <button class="side-nav-item" type="button" @click="openSettings('data')">
              <span class="side-nav-left"><i class="dot-sm muted"></i>数据快照与设置</span>
            </button>
          </div>
        </div>
      </nav>

      <div class="sidebar-foot">
        <button v-if="cloudMode" class="sync-inline" type="button" :title="cloudSyncLabel" @click="syncNow">
          <i class="dot-sm" :class="cloudSyncStatus === 'error' ? 'danger' : cloudSyncStatus === 'syncing' ? 'warn' : 'ok'"></i>
          <span>{{ cloudSyncLabel }}</span>
        </button>
        <span v-else class="sync-inline"><i class="dot-sm ok"></i><span>本机模式</span></span>

        <button class="theme-toggle-btn" type="button" :title="theme === 'dark' ? '切换浅色模式' : '切换深色模式'" @click="toggleTheme">
          <span>{{ theme === 'dark' ? '浅色' : '深色' }}</span>
        </button>
      </div>
    </aside>

    <div class="app-workspace">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-btn" type="button" aria-label="展开导航菜单" @click="mobileNavOpen = !mobileNavOpen">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>
          </button>
          <span class="topbar-title">{{ currentPageTitle }}</span>
          <span class="topbar-date num">{{ todayDateLabel }}</span>
        </div>

        <div class="topbar-search-wrap">
          <input
            ref="searchInputRef"
            v-model="search"
            class="topbar-search-input"
            placeholder="搜人名、公司、手机后四位、型号、城市… (↑↓选择)"
            @focus="showSearch = true; showNotices = false"
            @keydown.down.prevent="moveSearchSelection(1)"
            @keydown.up.prevent="moveSearchSelection(-1)"
            @keydown.enter.prevent="searchActive"
          />
          <span class="topbar-search-kbd">Ctrl+K</span>

          <div v-if="showSearch && search" class="popover-box search-popover" style="left:0;right:auto;width:100%;min-width:340px">
            <div v-if="searchResults.length" class="search-results">
              <button
                v-for="(result, idx) in searchResults"
                :key="result.key || result.id"
                :class="{ active: idx === activeSearchIndex }"
                @mouseenter="activeSearchIndex = idx"
                @click="openSearchResult(result)"
              >
                <span class="search-type">{{ result.typeLabel }}</span><span>{{ result.title }}</span><small>{{ result.subtitle }}</small>
              </button>
            </div>
            <div v-else class="small muted" style="padding:8px 4px">没有找到匹配记录</div>
          </div>
        </div>

        <div class="topbar-right" style="position:relative">
          <button v-if="state.settings.saveStatus === 'failed'" class="btn btn-sm btn-danger" @click="retryPersist">保存失败 · 重试</button>
          <button
            class="btn btn-sm btn-ghost"
            type="button"
            :title="companionMode ? '退出微信伴随窄屏模式' : '切换微信/QQ 分屏伴随窄栏'"
            @click="companionMode = !companionMode"
          >
            {{ companionMode ? '还原宽屏' : '伴随模式' }}
          </button>
          <button class="btn btn-sm btn-pri" type="button" title="Ctrl+Shift+V 一键读取剪贴板解析" @click="openRecordFromClipboard">+ 粘贴录单</button>
          <button class="icon-btn" type="button" aria-label="提醒" title="待处理提醒" @click="showNotices = !showNotices; showSearch = false">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2.2a3.5 3.5 0 0 0-3.5 3.5v2.6L3 10.5h10l-1.5-2.2V5.7A3.5 3.5 0 0 0 8 2.2z"/><path d="M6.5 12.2a1.6 1.6 0 0 0 3 0"/></svg>
            <i v-if="lateCount || reviewCount" class="bell-dot"></i>
          </button>

          <div v-if="showNotices" class="popover-box notice-popover">
            <div class="notice-title">需要关注 <span>{{ lateCount + reviewCount }}</span></div>
            <button v-if="lateCount" @click="go('deals')">有 {{ lateCount }} 笔商机待办超期</button>
            <button v-if="reviewCount" @click="go('resources')">有 {{ reviewCount }} 批货源待核验</button>
            <button v-if="!state.settings.hideDemo" @click="openSettings('data')">当前包含演示数据 · 点此切换仅看真实</button>
            <div v-if="!lateCount && !reviewCount && state.settings.hideDemo" class="muted small">当前没有待处理提醒</div>
          </div>
        </div>
      </header>

      <div v-if="companionMode" class="companion-banner">
        <span>微信 / QQ 伴随模式已开启：左侧栏已自动收起，点击左上角菜单按钮可切换页面。</span>
        <button class="link-button" type="button" @click="companionMode = false">还原宽屏</button>
      </div>

      <div v-if="cloudMode && cloudSyncStatus === 'error'" class="companion-banner" style="border-color:var(--danger);color:var(--danger)">
        <span>云端同步失败：本机修改尚未上传，请检查网络后重试。</span>
        <button class="btn btn-sm btn-danger" type="button" @click="syncNow">立即重试</button>
      </div>

      <div v-if="cloudMode && remoteNewRev > 0" class="companion-banner">
        <span>检测到其他设备已更新云端数据（v{{ remoteNewRev }}），可刷新加载最新版本。</span>
        <button class="btn btn-sm btn-pri" type="button" @click="refreshFromCloud">点击刷新加载最新</button>
      </div>

      <main class="main-shell">
        <component
          :is="currentView"
          :state="state"
          :api="api"
          :selected-id="selectedId"
          @navigate="navigate"
          @notify="notify"
          @record="openRecord"
          @open-settings="openSettings"
          @open-profile="openEntityProfile"
        />
      </main>
    </div>

    <div v-if="showConverterModal" class="modal-backdrop" @click.self="showConverterModal = false">
      <section class="modal-card" style="width:min(540px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="单价口径换算器">
        <div class="card-h" style="padding:0 0 12px;border-bottom:1px solid var(--border-subtle);margin-bottom:12px">
          <b>单价口径快速换算</b>
          <button class="link-button" type="button" @click="showConverterModal = false">关闭</button>
        </div>
        <PriceUnitConverter :open-by-default="true" @notify="notify" />
      </section>
    </div>

    <EntityProfileDrawer
      v-if="profileQuery"
      :query="profileQuery"
      :state="state"
      :api="api"
      @close="profileQuery = null"
      @navigate="navigate"
      @notify="notify"
    />

    <RecordDrawer
      v-if="recordOpen"
      :state="state"
      :api="api"
      :deal-id="recordDealId"
      :initial-text="recordInitialText"
      :auto-parse="recordAutoParse"
      @close="recordOpen = false"
      @saved="onRecordSaved"
      @notify="notify"
    />

    <GlobalSettingsModal
      v-if="showGlobalSettings"
      :state="state"
      :api="api"
      :initial-tab="settingsTab"
      :cloud-mode="cloudMode"
      @close="showGlobalSettings = false"
      @saved="notify"
      @notify="notify"
      @reset-demo="resetDemo"
      @backup-restored="onBackupRestored"
      @logout="onLogout"
    />

    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pageToLocation } from './router.js'
import { state, cloudSyncStatus, getCloudRev, hydrateFromCloud, setCloudSyncEnabled, flushCloudSync, flushCloudSyncKeepalive, clearLocalBusinessState, loadCloudLatest, forceCloudPush, resetDemo as resetPlatformDemo, retryPersist as retryPlatformPersist, makeId, saveDemand, saveResource, saveResourceCredit, saveAttachment, saveDeal, updateDealStage, reopenDeal, addFollowUp, saveQuote, saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, computeSpreadHint, attachResourceToDeal, saveIntentEvent, buildResourceFollowUpText, buildDemandFollowUpText, buildGroupSourcingText, buildMultiNodeCompareText, createDealFromMatch, addEvidence, deleteDemand, deleteResource, deleteDeal, deleteIntermediary, renewResourceValidity, setResourceListingStatus, saveScreenshotEvidence, uploadScreenshotEvidence, deleteEvidence, saveContact, deleteContact, getAllContacts, recordQuoteDispatch, getRecentQuotesForCustomer, saveDealPoc, saveDealRegistration, computeLeaseEndDate, formatLocalDate, buildFinancialCsv, calculateProfit, reverseCalculateDeal, computeQuickFollowUpDate, getDealLastActivityAt, isStaleDeal, getStaleDeals, isDemandUntouched, findDuplicateRecords, getEntityProfile, buildDailyBriefText, convertComputeUnitPrices, DEFAULT_QUICK_PHRASES, changeTaxConfig, saveModelCatalog, saveSettings, exportBackupData, importBackupData } from './data.js'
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
import EntityProfileDrawer from './components/EntityProfileDrawer.vue'
import PriceUnitConverter from './components/PriceUnitConverter.vue'

const route = useRoute()
const router = useRouter()
const authChecking = ref(true)
const page = ref(String(route.meta?.page || 'dashboard'))
const cloudMode = ref(false)
const selectedId = ref(route.params?.id ? String(route.params.id) : '')
const search = ref('')
const showSearch = ref(false)
const activeSearchIndex = ref(0)
const searchInputRef = ref(null)
const profileQuery = ref(null)
const companionMode = ref(false)
const mobileNavOpen = ref(false)
const showConverterModal = ref(false)
const theme = ref(globalThis.localStorage?.getItem('suanli-theme') === 'dark' ? 'dark' : 'light')
watch(theme, (val) => {
  document.documentElement.dataset.theme = val
  try { globalThis.localStorage?.setItem('suanli-theme', val) } catch {}
}, { immediate: true })
function toggleTheme() { theme.value = theme.value === 'dark' ? 'light' : 'dark' }
const todayDateLabel = formatLocalDate()
const currentPageTitle = computed(() => ({
  dashboard: '今日工作台',
  demands: '需求池',
  'demand-detail': '需求详情',
  resources: '资源库',
  match: '智能匹配',
  deals: '商机看板',
  'deal-detail': '商机详情',
  'new-deal': '新建商机',
  intermediaries: '居间人与联系人'
})[page.value] || '算力整合平台')
const showNotices = ref(false)
const showGlobalSettings = ref(false)
const settingsTab = ref('appearance')
const recordOpen = ref(false)
const recordDealId = ref('')
const recordInitialText = ref('')
const recordAutoParse = ref(false)
const toast = ref('')
const remoteNewRev = ref(0)
let toastTimer
let revPollTimer

watch(() => [route.meta?.page, route.params?.id], ([nextPage, nextId]) => {
  if (nextPage) page.value = String(nextPage)
  selectedId.value = nextId ? String(nextId) : ''
})

const api = {
  makeId, saveDemand, saveResource, saveResourceCredit, saveAttachment, saveDeal, updateDealStage, reopenDeal, addFollowUp, saveQuote,
  saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, computeSpreadHint, attachResourceToDeal,
  saveIntentEvent, buildResourceFollowUpText, buildDemandFollowUpText, buildGroupSourcingText, buildMultiNodeCompareText,
  createDealFromMatch, addEvidence,
  deleteDemand, deleteResource, deleteDeal, deleteIntermediary, renewResourceValidity, setResourceListingStatus,
  saveScreenshotEvidence, uploadScreenshotEvidence, deleteEvidence, saveContact, deleteContact, getAllContacts, recordQuoteDispatch,
  getRecentQuotesForCustomer, saveDealPoc, saveDealRegistration, computeLeaseEndDate, formatLocalDate, buildFinancialCsv,
  calculateProfit, reverseCalculateDeal, hydrateFromCloud, changeTaxConfig, saveModelCatalog, saveSettings, exportBackupData, importBackupData,
  computeQuickFollowUpDate, getDealLastActivityAt, isStaleDeal, getStaleDeals, isDemandUntouched,
  findDuplicateRecords, getEntityProfile, buildDailyBriefText, convertComputeUnitPrices, DEFAULT_QUICK_PHRASES
}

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
  const seen = new Set()
  const push = (item) => {
    const k = item.key || `${item.type}:${item.id}`
    if (seen.has(k)) return
    seen.add(k)
    result.push({ ...item, key: k })
  }

  for (const item of visibleDemands.value) {
    const contactText = (item.contacts || []).map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat].filter(Boolean).join(' ')).join(' ')
    const hay = [item.customerName, item.modelText, item.model, item.region?.province, item.region?.city, item.purpose, contactText].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({ id: item.id, type: 'demand', typeLabel: '需求', title: item.customerName || '未命名客户', subtitle: item.modelText || item.model || item.serviceType || '待补型号' })
    }
  }
  for (const item of visibleResources.value) {
    const contactText = (item.contacts || []).map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat].filter(Boolean).join(' ')).join(' ')
    const hay = [item.supplierName, item.modelText, item.model, item.region?.province, item.region?.city, item.stock?.note, contactText].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({ id: item.id, type: 'resource', typeLabel: '货源', title: item.supplierName || '未命名机房', subtitle: item.modelText || item.model || item.serviceType || '待补型号' })
    }
  }
  for (const item of visibleDeals.value) {
    const customerName = state.demands.find(d => d.id === item.demandId)?.customerName || ''
    const resIds = item.candidateResourceIds || (item.primaryResourceId ? [item.primaryResourceId] : [])
    const resNames = resIds.map(id => state.resources.find(r => r.id === id)?.supplierName).filter(Boolean).join(' ')
    const hay = [item.title, item.id, item.nextStep, customerName, resNames].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({ id: item.id, type: 'deal', typeLabel: '商机', title: item.title, subtitle: item.nextStep || '暂无下一步' })
    }
  }
  for (const p of state.intermediaries) {
    if (state.settings?.hideDemo && p.isDemo) continue
    const hay = [p.name, p.contact, p.specialtyTags, p.notes].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({ id: p.id, type: 'intermediary', typeLabel: '同行', title: p.name, subtitle: p.contact || p.channelRole || '同行渠道', profileQuery: { intermediaryId: p.id, company: p.name } })
    }
  }
  for (const c of getAllContacts({ hideDemo: Boolean(state.settings?.hideDemo) })) {
    const hay = [c.name, c.company, c.phone, c.wechat, c.qq, c.tags, c.notes].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({
        id: c.id,
        type: 'contact',
        typeLabel: '联系人',
        title: c.name,
        subtitle: [c.company, c.phone || c.wechat].filter(Boolean).join(' · ') || c.channelType,
        profileQuery: { name: c.name, company: c.company, phone: c.phone, wechat: c.wechat }
      })
    }
  }
  return result.slice(0, 12)
})

watch(searchResults, () => { activeSearchIndex.value = 0 })

function go(target) {
  page.value = target
  selectedId.value = ''
  search.value = ''
  showNotices.value = false
  showSearch.value = false
  mobileNavOpen.value = false
  router.push(pageToLocation(target)).catch(() => {})
}
function navigate(target, id = '') {
  page.value = target
  selectedId.value = id
  showNotices.value = false
  showSearch.value = false
  mobileNavOpen.value = false
  router.push(pageToLocation(target, id)).catch(() => {})
}
async function toggleSearch() {
  showSearch.value = true
  showNotices.value = false
  await nextTick()
  searchInputRef.value?.focus()
  searchInputRef.value?.select?.()
}
function openSettings(tab = 'appearance') {
  settingsTab.value = tab || 'appearance'
  showGlobalSettings.value = true
  showNotices.value = false
  showSearch.value = false
  mobileNavOpen.value = false
}
function notify(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}
function openRecord(payload = '') {
  if (payload && typeof payload === 'object') {
    recordDealId.value = payload.dealId || (page.value === 'deal-detail' ? selectedId.value : '')
    recordInitialText.value = payload.text || ''
    recordAutoParse.value = Boolean(payload.autoParse)
  } else {
    recordDealId.value = payload || (page.value === 'deal-detail' ? selectedId.value : '')
    recordInitialText.value = ''
    recordAutoParse.value = false
  }
  recordOpen.value = true
}
async function openRecordFromClipboard() {
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (text.trim()) {
      openRecord({ text, autoParse: true })
      return
    }
  } catch {}
  openRecord('')
}
function onRecordSaved(message) {
  recordOpen.value = false
  notify(message || '记录已保存')
}
function openEntityProfile(query) {
  profileQuery.value = query
  showSearch.value = false
  showNotices.value = false
}
function openSearchResult(result) {
  if (result.type === 'contact' || result.type === 'intermediary') {
    openEntityProfile(result.profileQuery || { keyword: result.title })
    search.value = ''
    showSearch.value = false
    return
  }
  const route = result.type === 'demand' ? 'demand-detail' : result.type === 'deal' ? 'deal-detail' : 'resources'
  navigate(route, result.id)
  search.value = ''
  showSearch.value = false
}
function moveSearchSelection(delta) {
  const len = searchResults.value.length
  if (!len) return
  activeSearchIndex.value = (activeSearchIndex.value + delta + len) % len
}
function searchActive() {
  const target = searchResults.value[activeSearchIndex.value] || searchResults.value[0]
  if (target) openSearchResult(target)
}
const currentFontSize = computed(() => Math.min(18, Math.max(12, Number(state.settings?.fontSize) || 14)))
watch(currentFontSize, (size) => {
  document.documentElement.style.setProperty('--app-font-size', size + 'px')
  document.documentElement.style.fontSize = size + 'px'
}, { immediate: true })

function onBackupRestored(msg) { notify(msg); go('dashboard') }
function resetDemo() { resetPlatformDemo(); notify('演示记录已清除，真实数据未受影响'); go('dashboard') }
function retryPersist() {
  const saved = retryPlatformPersist()
  notify(saved ? '本机数据保存成功' : '保存仍失败，请先导出或复制未保存内容')
}
function keyboard(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    toggleSearch()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'v') {
    const tag = document.activeElement?.tagName
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      event.preventDefault()
      openRecordFromClipboard()
    }
    return
  }
  if (event.key === 'Escape') {
    recordOpen.value = false
    showNotices.value = false
    showSearch.value = false
    showGlobalSettings.value = false
    showConverterModal.value = false
    mobileNavOpen.value = false
    profileQuery.value = null
  }
}
const cloudSyncLabel = computed(() => {
  if (cloudSyncStatus.value === 'syncing') return '同步中'
  if (cloudSyncStatus.value === 'error') return '同步失败'
  return '云端已同步'
})
async function loadCloudState(defaultPassword = false) {
  try {
    const res = await fetch('/api/state')
    if (res.status === 401) {
      setCloudSyncEnabled(false)
      go('login')
      return
    }
    if (!res.ok) {
      // 服务器读取出错时绝不上传本机数据，避免演示/旧数据覆盖云端真实数据
      notify('读取云端数据失败，未上传本机数据；请检查服务器后重试')
      if (page.value === 'login') go('dashboard')
      return
    }
    const data = await res.json()
    if (data.exists && data.state) {
      hydrateFromCloud(data.state, data.rev)
      setCloudSyncEnabled(true)
    } else if (data.exists === false) {
      const hasLocalData = Boolean(state.demands.length || state.resources.length || state.deals.length)
      const hasDemoData = state.demands.some(d => d.isDemo) || state.resources.some(r => r.isDemo) || state.deals.some(d => d.isDemo)
      let allowPush = true
      if (hasLocalData) {
        allowPush = window.confirm(
          hasDemoData
            ? '云端暂无数据，检测到本机包含演示/本地数据。是否将当前本机数据首次推送到云端？\n点「取消」将暂不上传（可先在设置中清除演示后再手动同步）。'
            : '云端暂无数据，是否将当前本机业务数据首次推送到云端？'
        )
      }
      if (allowPush) {
        setCloudSyncEnabled(true)
        await flushCloudSync()
      } else {
        setCloudSyncEnabled(false)
        notify('已取消首次推送；可在顶部云端按钮手动同步')
      }
    } else {
      notify('云端数据格式异常，未上传本机数据')
    }
    if (page.value === 'login') go('dashboard')
    if (defaultPassword) notify('当前正在使用默认密码，建议到「系统设置 → 数据与备份」修改密码')
  } catch {
    notify('读取云端数据失败，未上传本机数据；当前暂用本机缓存')
  }
}
async function syncNow() {
  if (cloudSyncStatus.value === 'conflict') {
    const ok = await forceCloudPush()
    notify(ok ? '已以本机版本强制覆盖云端' : '强制同步失败，请检查网络')
    return
  }
  const ok = await flushCloudSync()
  notify(ok ? '已手动同步到云端服务器' : '云端同步失败，请检查网络连接')
}
watch(cloudSyncStatus, (status) => {
  if (status === 'authExpired') {
    setCloudSyncEnabled(false)
    go('login')
    notify('登录已过期，请重新登录；本机修改已保留，登录后会自动同步')
  }
  if (status === 'conflict') {
    const loadCloud = window.confirm('云端数据已被其他设备更新。\n点「确定」加载云端最新版本（本机未同步的修改会被替换）；\n点「取消」保留本机版本，之后点顶部同步按钮可强制上传本机版本。')
    if (loadCloud) {
      loadCloudLatest().then((ok) => notify(ok ? '已加载云端最新版本' : '加载云端失败，请重试'))
    } else {
      notify('已保留本机版本；点顶部「云端同步」可强制上传')
    }
  }
})
async function onAuthenticated(info) {
  cloudMode.value = true
  await loadCloudState(Boolean(info?.defaultPassword))
}
async function onLogout() {
  try { await fetch('/api/auth/logout', { method: 'POST' }) } catch {}
  clearLocalBusinessState()
  showGlobalSettings.value = false
  go('login')
  notify('已安全退出登录，本机缓存已清理')
}
function onUnloadSync() {
  flushCloudSyncKeepalive()
}
function onVisibilityChange() {
  if (document.visibilityState === 'hidden') flushCloudSyncKeepalive()
}
function onPlatformError(event) {
  if (event?.detail) notify('系统提示：' + event.detail)
}
async function refreshFromCloud() {
  const ok = await loadCloudLatest()
  if (ok) {
    remoteNewRev.value = 0
    notify('已加载云端最新版本')
  } else {
    notify('加载云端最新版本失败，请稍后重试')
  }
}
async function pollCloudRev() {
  if (!cloudMode.value || document.visibilityState !== 'visible' || page.value === 'login') return
  try {
    const res = await fetch('/api/state/rev')
    if (!res.ok) return
    const info = await res.json()
    const localRev = getCloudRev()
    if (info.exists && localRev != null && Number(info.rev) > Number(localRev)) {
      remoteNewRev.value = Number(info.rev)
    } else if (info.exists && localRev != null && Number(info.rev) <= Number(localRev)) {
      remoteNewRev.value = 0
    }
  } catch {}
}
onMounted(async () => {
  window.addEventListener('keydown', keyboard)
  window.addEventListener('beforeunload', onUnloadSync)
  window.addEventListener('pagehide', onUnloadSync)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('platform:error', onPlatformError)
  revPollTimer = setInterval(pollCloudRev, 30000)
  try {
    const res = await fetch('/api/auth/me')
    if (res.ok) {
      const me = await res.json()
      if (me && typeof me.authenticated === 'boolean') {
        cloudMode.value = true
        if (!me.authenticated) {
          go('login')
        } else {
          await loadCloudState(Boolean(me.defaultPassword))
        }
      }
    }
  } catch {
    // 非云端托管环境保持本地模式
  } finally {
    authChecking.value = false
  }
})
onUnmounted(() => {
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('beforeunload', onUnloadSync)
  window.removeEventListener('pagehide', onUnloadSync)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('platform:error', onPlatformError)
  clearTimeout(toastTimer)
  clearInterval(revPollTimer)
})
</script>

<style scoped>
.icon-btn {
  position: relative; width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--border); border-radius: var(--r-sm); background: var(--surface); color: var(--ink-2);
}
.icon-btn:hover { background: var(--surface-hover); color: var(--ink); }
.bell-dot { position: absolute; top: 5px; right: 6px; width: 5px; height: 5px; border-radius: 50%; background: var(--danger); }

.popover-box {
  position: absolute; z-index: 40; top: calc(100% + 6px); right: 0;
  width: min(400px, 92vw); padding: 8px; border: 1px solid var(--border); border-radius: var(--r);
  background: var(--surface); box-shadow: var(--shadow-float);
}
.search-results { display: grid; gap: 2px; max-height: 360px; overflow-y: auto; }
.search-results button, .notice-popover button {
  display: grid; width: 100%; grid-template-columns: 52px 1fr; gap: 2px 8px; padding: 7px 8px;
  border: 0; border-radius: var(--r-sm); background: transparent; text-align: left; color: var(--ink);
}
.notice-popover button { grid-template-columns: 1fr; font-size: 0.84rem; color: var(--ink-2); }
.search-results button:hover, .search-results button.active, .notice-popover button:hover { background: var(--surface-hover); }
.search-results button.active { outline: 1px solid var(--border); }
.search-results small { grid-column: 2; color: var(--ink-3); font-size: 0.82rem; }
.search-type { color: var(--accent); font-size: 0.82rem; font-weight: 600; }
.notice-title { display: flex; justify-content: space-between; padding: 4px 8px 6px; font-size: 0.84rem; font-weight: 600; border-bottom: 1px solid var(--border-subtle); margin-bottom: 4px; }
.notice-title span { color: var(--danger); }

.companion-banner {
  margin: 10px 24px 0; padding: 7px 12px; border-radius: var(--r-sm);
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: var(--surface); border: 1px solid var(--border); color: var(--ink-2); font-size: 0.82rem;
}
</style>
