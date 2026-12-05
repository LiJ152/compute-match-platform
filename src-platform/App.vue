<template>
  <div v-if="authChecking" class="app-shell" style="display:grid;place-items:center;min-height:100vh">
    <div class="card" style="padding:24px 32px;text-align:center">
      <b>正在核验登录状态…</b>
      <p class="small muted" style="margin:6px 0 0">请稍候，正在连接工作台</p>
    </div>
  </div>
  <LoginView v-else-if="page === 'login' || (cloudMode && !cloudAuthed)" :cloud-mode="cloudMode" @enter="onEnterAfterLogin" @authenticated="onAuthenticated" />
  <div v-else :class="['app-shell', 'app-layout', { 'rail-collapsed': sidebarCollapsed, 'rail-expanded': !sidebarCollapsed }]">
    <!-- ==================== 左侧固定深墨青导航栏 ==================== -->
    <aside class="side-rail" aria-label="主导航">
      <div class="rail-top">
        <div class="rail-brand" title="回到工作台" @click="go('dashboard')">
          <svg class="brand-glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
            <path d="M5 18L11.5 6H14.5L8 18H5Z" fill="#FFFFFF"/>
            <path d="M11 18L17.5 6H20L13.5 18H11Z" fill="#5EEAD4"/>
          </svg>
          <span class="rail-brand-title">算力整合平台</span>
        </div>

        <nav class="rail-nav">

          <button :class="['rail-item', { active: navPage === 'dashboard' }]" type="button" title="工作台" @mouseenter="prefetchView('dashboard')" @click="go('dashboard')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
              <span class="rail-label">工作台</span>
            </span>
          </button>

          <button :class="['rail-item', { active: navPage === 'match' }]" type="button" :title="reviewCount ? `撮合大厅 · ${reviewCount} 批货源待书面核验` : '撮合大厅'" @mouseenter="prefetchView('match')" @click="go('match')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="18" rx="1.5"/><rect x="13" y="3" width="8" height="18" rx="1.5"/></svg>
              <span class="rail-label">撮合大厅</span>
            </span>
            <span v-if="reviewCount" class="rail-badge" :title="`有 ${reviewCount} 批货源待书面核验，建议优先核验再推单`">{{ reviewCount }}</span>
          </button>

          <button :class="['rail-item', { active: navPage === 'deals' }]" type="button" title="在谈单子" @mouseenter="prefetchView('deals')" @click="go('deals')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>
              <span class="rail-label">在谈单子</span>
            </span>
            <span v-if="lateCount" class="rail-badge warn" :title="`有 ${lateCount} 笔商机超期`">{{ lateCount }}</span>
          </button>

          <button :class="['rail-item', { active: navPage === 'leases' }]" type="button" :title="expiringLeaseCount ? `在租台账 · ${expiringLeaseCount} 笔即将到期` : '在租台账'" @mouseenter="prefetchView('leases')" @click="go('leases')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="7" rx="2"/><rect x="2" y="13" width="20" height="7" rx="2"/><path d="M6 7.5h.01M6 16.5h.01M10 7.5h8M10 16.5h8"/></svg>
              <span class="rail-label">在租台账</span>
            </span>
            <span v-if="expiringLeaseCount" class="rail-badge warn" :title="`有 ${expiringLeaseCount} 笔在租单 30 天内到期或已到期`">{{ expiringLeaseCount }}</span>
            <span v-else-if="activeLeasesList.length" class="rail-badge">{{ activeLeasesList.length }}</span>
          </button>

          <button :class="['rail-item', { active: navPage === 'intermediaries' }]" type="button" title="人脉同行" @mouseenter="prefetchView('intermediaries')" @click="go('intermediaries')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg>
              <span class="rail-label">人脉同行</span>
            </span>
          </button>

          <button :class="['rail-item', { active: navPage === 'fishpond' }]" type="button" :title="freshFishpondLeadCount ? `找客鱼塘 · ${freshFishpondLeadCount} 条待跟进线索（上游机房 / 下游客户）` : '找客鱼塘'" @mouseenter="prefetchView('fishpond')" @click="go('fishpond')">
            <span class="rail-item-main">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>
              <span class="rail-label">找客鱼塘</span>
            </span>
            <span v-if="freshFishpondLeadCount" class="rail-badge" :title="`${freshFishpondLeadCount} 条待跟进线索（上游机房 / 下游客户）`">{{ freshFishpondLeadCount }}</span>
          </button>
        </nav>

        <div class="rail-group">
          <div class="rail-section-label">数据台账</div>
          <nav class="rail-nav">
            <button :class="['rail-item', { active: navPage === 'demands' }]" type="button" title="需求全表" @mouseenter="prefetchView('demands')" @click="go('demands')">
              <span class="rail-item-main">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                <span class="rail-label">需求全表</span>
              </span>
              <span v-if="demandCount" class="rail-badge">{{ demandCount }}</span>
            </button>

            <button :class="['rail-item', { active: navPage === 'resources' }]" type="button" title="货源全表" @mouseenter="prefetchView('resources')" @click="go('resources')">
              <span class="rail-item-main">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="1.5"/><rect x="2" y="14" width="20" height="7" rx="1.5"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>
                <span class="rail-label">货源全表</span>
              </span>
              <span v-if="resourceCount" class="rail-badge">{{ resourceCount }}</span>
            </button>

            <button :class="['rail-item', { active: navPage === 'spec-kb' }]" type="button" title="算力装机库" @mouseenter="prefetchView('spec-kb')" @click="go('spec-kb')">
              <span class="rail-item-main">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>
                <span class="rail-label">算力装机库</span>
              </span>
            </button>
          </nav>
        </div>
      </div>

      <div class="rail-foot">
        <div class="rail-section-label">工具</div>
        <button v-if="cloudMode" class="rail-item" type="button" :title="cloudSyncLabel" @click="syncNow">
          <span class="rail-item-main">
            <i class="led-dot" :class="cloudSyncStatus === 'error' ? 'red' : cloudSyncStatus === 'syncing' ? 'amber' : 'green'"></i>
            <span class="rail-label">{{ cloudSyncLabel }}</span>
          </span>
        </button>

        <button class="rail-item" type="button" title="单价口径换算器（台/卡/时）" @click="showConverterModal = true; showSearch = false">
          <span class="rail-item-main">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h2M14 10h2M8 14h2M14 14h2M8 18h2M14 18h2"/></svg>
            <span class="rail-label">单价换算器</span>
          </span>
        </button>

        <button class="rail-item" type="button" aria-label="系统设置" title="系统设置（字号、话术、备份与账号）" @click="openSettings('appearance')">
          <span class="rail-item-main">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
            <span class="rail-label">系统设置</span>
          </span>
        </button>

        <button class="rail-item rail-collapse-btn" type="button" :title="sidebarCollapsed ? '展开侧栏' : '收起侧栏'" @click="sidebarCollapsed = !sidebarCollapsed">
          <span class="rail-item-main">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/></svg>
            <span class="rail-label">{{ sidebarCollapsed ? '展开侧栏' : '收起侧栏' }}</span>
          </span>
        </button>
      </div>
    </aside>

    <!-- ==================== 右侧工作区 ==================== -->
    <div class="workspace-main">
      <div ref="glowRef" class="ambient-cursor-glow" aria-hidden="true"></div>
      <canvas ref="fxCanvasRef" class="ambient-fx-canvas" aria-hidden="true"></canvas>
      <header class="workspace-topbar">
        <div class="topbar-inner">
          <div class="topbar-left">
            <div id="topbar-slot-left" class="topbar-slot-left"></div>
            <div class="topbar-date-chip">
              <i class="led-dot green" aria-hidden="true"></i>
              <span>{{ todayHeaderLabel }}</span>
            </div>
          </div>

          <div class="header-actions">
            <div class="topbar-global-tools">
              <button class="search-trigger" type="button" aria-label="全局搜索" title="全局搜索客户 / 机房 / 型号 (Ctrl+K)" @click="toggleSearch">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <span class="search-trigger-text">搜客户 / 机房 / 型号</span>
                <kbd>Ctrl K</kbd>
              </button>

              <button class="btn topbar-ai-reply-btn" type="button" title="Alt+R 在任意页面随时唤起 AI 微信回话助手" @click="openGlobalAiReply">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                <span>AI 回话</span>
              </button>

              <button class="btn btn-pri topbar-cta" type="button" title="Ctrl+Shift+V 一键读取剪贴板微信文本并 AI 拆单" @click="openRecordFromClipboard(false)">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                AI 粘贴录单
              </button>
              <button v-if="state.settings.saveStatus === 'failed'" class="btn btn-sm btn-danger" @click="retryPersist">保存失败 · 重试</button>
            </div>
          </div>
        </div>
      </header>

      <div v-if="cloudMode && cloudSyncStatus === 'error'" class="companion-banner" style="background:var(--red-soft,#fdecec);border-color:var(--red,#d93025);color:var(--red,#b3261e)">
        <span>云端同步失败：本机修改尚未上传，请检查网络后重试。</span>
        <button class="btn btn-sm btn-danger" type="button" @click="syncNow">立即重试</button>
      </div>

      <div v-if="cloudMode && remoteNewRev > 0" class="companion-banner" style="background:var(--brand-soft,#e8f0fe);border-color:var(--brand,#1b4d5c);color:var(--brand-ink,#143a45)">
        <span>检测到其他设备已更新云端数据（v{{ remoteNewRev }}），可刷新加载最新版本。</span>
        <button class="btn btn-sm btn-pri" type="button" @click="refreshFromCloud">点击刷新加载最新</button>
      </div>

      <main class="main-shell">
        <component
          :is="currentView"
          :key="page + ':' + selectedId"
          :state="state"
          :api="api"
          :selected-id="selectedId"
          @navigate="navigate"
          @open-deal="onRecordDealCreated"
          @notify="notify"
          @record="openRecord"
          @open-settings="openSettings"
          @open-profile="openEntityProfile"
        />
      </main>
    </div>

    <div v-if="showSearch" class="modal-backdrop command-backdrop" @click.self="showSearch = false">
      <section class="modal-card command-palette" role="dialog" aria-modal="true" aria-label="全局搜索">
        <div class="command-input-wrap">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input
            ref="searchInputRef"
            v-model="search"
            class="input command-input"
            placeholder="搜客户、机房、型号、城市或手机后四位..."
            @keydown.down.prevent="moveSearchSelection(1)"
            @keydown.up.prevent="moveSearchSelection(-1)"
            @keydown.enter.prevent="searchActive"
            @keydown.esc.prevent="showSearch = false"
          />
          <button class="drawer-close" type="button" aria-label="关闭搜索" title="关闭 (Esc)" @click="showSearch = false">×</button>
        </div>
        <div v-if="search && searchResults.length" class="search-results command-results">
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
        <div v-else-if="search" class="small muted command-empty">没有找到匹配记录</div>
        <div v-else class="small muted command-empty">输入关键词即时检索需求、货源、商机、同行或联系人</div>
        <div class="command-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 直达</span>
          <span><kbd>Esc</kbd> 关闭</span>
        </div>
      </section>
    </div>

    <div v-if="showConverterModal" class="modal-backdrop" @click.self="showConverterModal = false">
      <section class="modal-card" style="width:min(540px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="单价口径换算器">
        <div class="card-h" style="padding:0 0 10px;border-bottom:1px dashed var(--line);margin-bottom:10px">
          <b>单价口径快速换算</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="showConverterModal = false">×</button>
        </div>
        <PriceUnitConverter :open-by-default="true" :flat="true" @notify="notify" />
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
      ref="recordDrawerRef"
      :state="state"
      :api="api"
      :deal-id="recordDealId"
      :initial-text="recordInitialText"
      :auto-parse="recordAutoParse"
      :initial-mode="recordMode"
      :initial-manual-tab="recordManualTab"
      @close="recordOpen = false"
      @saved="onRecordSaved"
      @saved-and-match="onRecordSavedAndMatch"
      @deal-created="onRecordDealCreated"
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

    <GlobalAiReplyModal
      v-if="showAiReplyModal"
      :open="showAiReplyModal"
      :state="state"
      :initial-deal-id="currentDealContextId"
      @close="showAiReplyModal = false"
      @notify="notify"
      @open-settings="(tab) => { showAiReplyModal = false; openSettings(tab || 'ai') }"
    />

    <!-- 409 多设备冲突三选一弹窗 -->
    <div v-if="showConflictModal" class="modal-backdrop" @click.self="showConflictModal = false">
      <section class="modal-card" style="width:min(520px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="云端数据版本冲突">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>检测到云端数据版本冲突</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="showConflictModal = false">×</button>
        </div>
        <p style="margin:0 0 14px">其他设备刚刚更新了云端数据。为避免覆盖掉重要单据，请选择处理方式：</p>
        <div style="display:grid;gap:8px">
          <button class="btn btn-pri" type="button" @click="resolveConflictPull">1. 拉取云端最新版本（推荐，直接同步最新）</button>
          <button class="btn" type="button" @click="resolveConflictBackupAndPull">2. 先导出本机备份 (.json)，再拉取云端最新</button>
          <button class="btn btn-danger" type="button" @click="resolveConflictForcePush">3. 以当前本机版本为准，覆盖云端</button>
        </div>
      </section>
    </div>

    <Transition name="toast-pop">
      <div v-if="toast" class="toast" :class="{ 'toast-success': toastIsSuccess }" role="status">
        <span v-if="toastIsSuccess" class="toast-check-badge" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
            <path class="toast-check-path" d="M3.5 8.5L6.5 11.5L12.5 4.8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span v-else class="toast-info-dot" aria-hidden="true"></span>
        <span>{{ toast }}</span>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, h, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pageToLocation } from './router.js'
import { isSuccessToastText } from './motion.js'
import { state, cloudSyncStatus, getCloudRev, hasUnsyncedLocalChanges, hydrateFromCloud, setCloudSyncEnabled, flushCloudSync, flushCloudSyncKeepalive, syncAfterVisibilityReturn, clearLocalBusinessState, loadCloudLatest, forceCloudPush, resetDemo as resetPlatformDemo, retryPersist as retryPlatformPersist, makeId, saveDemand, saveResource, saveResourceCredit, saveAttachment, saveDeal, updateDealStage, reopenDeal, addFollowUp, saveQuote, saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, computeSpreadHint, attachResourceToDeal, saveIntentEvent, getResourceMissingFields, getDemandMissingFields, buildResourceFollowUpText, buildDemandFollowUpText, buildGroupSourcingText, buildMultiNodeCompareText, buildInternalSettlementText, buildIntermediarySettlementText, createDealFromMatch, addEvidence, deleteDemand, deleteResource, deleteDeal, deleteIntermediary, renewResourceValidity, setResourceListingStatus, saveScreenshotEvidence, uploadScreenshotEvidence, deleteEvidence, saveContact, deleteContact, getAllContacts, recordQuoteDispatch, getRecentQuotesForCustomer, saveDealPoc, saveDealRegistration, computeLeaseEndDate, formatLocalDate, buildFinancialCsv, calculateProfit, reverseCalculateDeal, computeQuickFollowUpDate, getDealLastActivityAt, isStaleDeal, getStaleDeals, isDemandUntouched, findDuplicateRecords, mergeBatchLeadIntoExisting, getEntityProfile, buildDailyBriefText, convertComputeUnitPrices, DEFAULT_QUICK_PHRASES, changeTaxConfig, saveModelCatalog, saveSpecBenchmark, resetSpecBenchmark, saveSettings, exportBackupData, importBackupData, saveFishpondPost, deleteFishpondPost, touchFishpondPostChecked, saveFishpondLeads, updateFishpondLeadStatus, updateFishpondLeadFields, addFishpondLeadNote, markFishpondLeadContacted, linkFishpondLeadToDemand, deleteFishpondLead, purgeDirtyFishpondLeads, convertFishpondLeadToDemand, convertFishpondLeadToResource, convertFishpondLeadToIntermediary, saveXhsPublishLog, deleteXhsPublishLog, isUpstreamCarrierLead } from './data.js'
function reloadOnceForChunkError() {
  try {
    const key = 'suanli_chunk_reload_at'
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last > 15000) {
      sessionStorage.setItem(key, String(Date.now()))
      window.location.reload()
    }
  } catch {
    window.location.reload()
  }
}
const AsyncViewLoading = {
  render() {
    return h('div', { class: 'page', style: 'padding:28px 24px;color:var(--ink-3);font-size:13px' }, '正在打开页面…')
  }
}
function safeAsyncComponent(loader) {
  return defineAsyncComponent({
    loader: () => loader().catch((err) => {
      reloadOnceForChunkError()
      throw err
    }),
    loadingComponent: AsyncViewLoading,
    delay: 140,
    onError(_err, _retry, fail) {
      reloadOnceForChunkError()
      fail()
    }
  })
}
const VIEW_LOADERS = {
  login: () => import('./views/LoginView.vue'),
  dashboard: () => import('./views/DashboardView.vue'),
  deals: () => import('./views/DealBoardView.vue'),
  match: () => import('./views/MatchHallView.vue'),
  demands: () => import('./views/DemandListView.vue'),
  'demand-detail': () => import('./views/DemandDetailView.vue'),
  resources: () => import('./views/ResourceListView.vue'),
  'deal-detail': () => import('./views/DealDetailView.vue'),
  'new-deal': () => import('./views/NewDealView.vue'),
  leases: () => import('./views/ActiveLeasesView.vue'),
  intermediaries: () => import('./views/IntermediaryView.vue'),
  fishpond: () => import('./views/GrowthFishpondView.vue'),
  'spec-kb': () => import('./views/SpecBuilderView.vue')
}
const prefetchedViews = new Set()
function prefetchView(name) {
  const loader = VIEW_LOADERS[name]
  if (!loader || prefetchedViews.has(name)) return
  prefetchedViews.add(name)
  loader().catch(() => { prefetchedViews.delete(name) })
}
function schedulePrefetchMainViews() {
  const keys = ['dashboard', 'match', 'deals', 'fishpond', 'resources', 'demands', 'leases', 'intermediaries', 'spec-kb', 'deal-detail']
  const run = () => {
    keys.forEach((k, idx) => {
      setTimeout(() => prefetchView(k), idx * 90)
    })
  }
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1500 })
  } else {
    setTimeout(run, 600)
  }
}
const LoginView = safeAsyncComponent(VIEW_LOADERS.login)
const DashboardView = safeAsyncComponent(VIEW_LOADERS.dashboard)
const DealBoardView = safeAsyncComponent(VIEW_LOADERS.deals)
const MatchHallView = safeAsyncComponent(VIEW_LOADERS.match)
const DemandListView = safeAsyncComponent(VIEW_LOADERS.demands)
const DemandDetailView = safeAsyncComponent(VIEW_LOADERS['demand-detail'])
const ResourceListView = safeAsyncComponent(VIEW_LOADERS.resources)
const DealDetailView = safeAsyncComponent(VIEW_LOADERS['deal-detail'])
const NewDealView = safeAsyncComponent(VIEW_LOADERS['new-deal'])
const ActiveLeasesView = safeAsyncComponent(VIEW_LOADERS.leases)
const IntermediaryView = safeAsyncComponent(VIEW_LOADERS.intermediaries)
const GrowthFishpondView = safeAsyncComponent(VIEW_LOADERS.fishpond)
const SpecBuilderView = safeAsyncComponent(VIEW_LOADERS['spec-kb'])
const RecordDrawer = safeAsyncComponent(() => import('./components/RecordDrawer.vue'))
const GlobalSettingsModal = safeAsyncComponent(() => import('./components/GlobalSettingsModal.vue'))
const GlobalAiReplyModal = safeAsyncComponent(() => import('./components/GlobalAiReplyModal.vue'))
const EntityProfileDrawer = safeAsyncComponent(() => import('./components/EntityProfileDrawer.vue'))
const PriceUnitConverter = safeAsyncComponent(() => import('./components/PriceUnitConverter.vue'))

const route = useRoute()
const router = useRouter()
const authChecking = ref(true)
const page = ref(String(route.meta?.page || 'dashboard'))
const cloudMode = ref(false)
const cloudAuthed = ref(false)
const selectedId = ref(route.params?.id ? String(route.params.id) : '')
const search = ref('')
const showSearch = ref(false)
const activeSearchIndex = ref(0)
const searchInputRef = ref(null)
const profileQuery = ref(null)
const sidebarCollapsed = ref(typeof window !== 'undefined' ? window.innerWidth <= 1240 : false)
const showConverterModal = ref(false)
const showGlobalSettings = ref(false)
const showAiReplyModal = ref(false)
const showConflictModal = ref(false)
const currentDealContextId = computed(() => (page.value === 'deal-detail' && selectedId.value ? String(selectedId.value) : ''))
function openGlobalAiReply() {
  showSearch.value = false
  showAiReplyModal.value = true
}
const settingsTab = ref('appearance')
const recordOpen = ref(false)
const recordDrawerRef = ref(null)
const recordDealId = ref('')
const recordInitialText = ref('')
const recordAutoParse = ref(false)
const recordMode = ref('paste')
const recordManualTab = ref('demand')
const toast = ref('')
const toastIsSuccess = computed(() => isSuccessToastText(toast.value))
const remoteNewRev = ref(0)
let toastTimer
let revPollTimer

watch(() => [route.meta?.page, route.params?.id], ([nextPage, nextId]) => {
  if (cloudMode.value && !cloudAuthed.value && nextPage && nextPage !== 'login') {
    if (route.fullPath && route.path !== '/login' && route.path !== '/') {
      pendingRedirectPath.value = route.fullPath
    }
    page.value = 'login'
    router.replace('/login').catch(() => {})
    return
  }
  if (nextPage) page.value = String(nextPage)
  selectedId.value = nextId ? String(nextId) : ''
})
// 左侧导航高亮直接以当前地址为准，避免跳转后高亮错位
const navPage = computed(() => {
  const p = String(route.path || '')
  if (p.startsWith('/match')) return 'match'
  if (p.startsWith('/deals')) return 'deals'
  if (p.startsWith('/leases')) return 'leases'
  if (p.startsWith('/demands')) return 'demands'
  if (p.startsWith('/resources')) return 'resources'
  if (p.startsWith('/intermediaries')) return 'intermediaries'
  if (p.startsWith('/fishpond')) return 'fishpond'
  if (p.startsWith('/spec-kb')) return 'spec-kb'
  if (p.startsWith('/dashboard')) return 'dashboard'
  const pg = page.value
  if (['deal-detail', 'new-deal'].includes(pg)) return 'deals'
  if (pg === 'demand-detail') return 'demands'
  return pg
})

const api = {
  makeId, saveDemand, saveResource, saveResourceCredit, saveAttachment, saveDeal, updateDealStage, reopenDeal, addFollowUp, saveQuote,
  saveFee, saveIntermediaryFee, saveIntermediary, saveMatch, evaluateMatch, computeSpreadHint, attachResourceToDeal,
  saveIntentEvent, getResourceMissingFields, getDemandMissingFields, buildResourceFollowUpText, buildDemandFollowUpText, buildGroupSourcingText, buildMultiNodeCompareText,
  buildInternalSettlementText, buildIntermediarySettlementText,
  createDealFromMatch, addEvidence,
  deleteDemand, deleteResource, deleteDeal, deleteIntermediary, renewResourceValidity, setResourceListingStatus,
  saveScreenshotEvidence, uploadScreenshotEvidence, deleteEvidence, saveContact, deleteContact, getAllContacts, recordQuoteDispatch,
  getRecentQuotesForCustomer, saveDealPoc, saveDealRegistration, computeLeaseEndDate, formatLocalDate,
  buildFinancialCsv: (opts = {}) => buildFinancialCsv({ role: state.role, ...opts }),
  calculateProfit, reverseCalculateDeal, hydrateFromCloud, changeTaxConfig, saveModelCatalog, saveSpecBenchmark, resetSpecBenchmark, saveSettings, exportBackupData, importBackupData,
  computeQuickFollowUpDate, getDealLastActivityAt, isStaleDeal, getStaleDeals, isDemandUntouched,
  findDuplicateRecords, mergeBatchLeadIntoExisting, getEntityProfile, buildDailyBriefText, convertComputeUnitPrices, DEFAULT_QUICK_PHRASES,
  saveFishpondPost, deleteFishpondPost, touchFishpondPostChecked, saveFishpondLeads, updateFishpondLeadStatus, updateFishpondLeadFields, addFishpondLeadNote, markFishpondLeadContacted, linkFishpondLeadToDemand, deleteFishpondLead, purgeDirtyFishpondLeads, convertFishpondLeadToDemand, convertFishpondLeadToResource, convertFishpondLeadToIntermediary, saveXhsPublishLog, deleteXhsPublishLog
}

const currentView = computed(() => ({
  dashboard: DashboardView,
  demands: DemandListView,
  'demand-detail': DemandDetailView,
  resources: ResourceListView,
  deals: DealBoardView,
  'deal-detail': DealDetailView,
  leases: ActiveLeasesView,
  match: MatchHallView,
  'new-deal': NewDealView,
  intermediaries: IntermediaryView,
  fishpond: GrowthFishpondView,
  'spec-kb': SpecBuilderView,
})[page.value] || DashboardView)

const visibleDemands = computed(() => state.demands.filter(item => !state.settings.hideDemo || !item.isDemo))
const visibleResources = computed(() => state.resources.filter(item => !state.settings.hideDemo || !item.isDemo))
const visibleDeals = computed(() => state.deals.filter(item => !state.settings.hideDemo || !item.isDemo))
const freshFishpondLeadCount = computed(() => {
  const todayStr = formatLocalDate()
  const todayMs = new Date(todayStr + 'T00:00:00').getTime()
  return (state.fishpondLeads || []).filter(item => {
    if (state.settings.hideDemo && item.isDemo) return false
    if (item.status && item.status !== 'fresh') return false
    if (isUpstreamCarrierLead(item)) return false
    const isUpstream = item.leadRole === 'upstream'
    if (!isUpstream && !item.manualImported) {
      if (item.isExpired) return false
      if (item.deadline && item.deadline < todayStr) return false
      if (Number(item.daysAgo) > 5) return false
      if (item.capturedDate) {
        const capMs = new Date(item.capturedDate + 'T00:00:00').getTime()
        if (Math.floor((todayMs - capMs) / 86_400_000) > 5) return false
      }
    }
    // 口径与鱼塘主屏一致：无任何联系方式的线索在「待补联系方式」子列，不计入主待办红点
    const hasDirectContact = Boolean(String(item.phone || item.contactPhone || item.wechat || item.email || item.qq || '').trim())
    if (!hasDirectContact) return false
    return true
  }).length
})
function isDealFullySettled(deal) {
  if (deal?.fee?.status !== '已结清') return false
  const settled = new Set(['已付清', '已支付', '已收付', '已收款', '已结清'])
  return (deal.intermediaryFees || []).every(e => settled.has(e.status || e.fee?.status))
}
const activeLeasesList = computed(() => visibleDeals.value.filter(item =>
  item.status !== '已关闭'
  && item.leaseState !== 'retired'
  && item.leaseState !== 'renewed'
  && (item.delivery?.status === '已验收' || Number(item.stage) >= 7 || Boolean(item.leaseState))
))
const expiringLeaseCount = computed(() => {
  const todayMs = new Date(formatLocalDate() + 'T00:00:00').getTime()
  return activeLeasesList.value.filter(d => {
    const end = d.contract?.leaseEndAt
    if (!end) return false
    const diff = Math.floor((new Date(end + 'T00:00:00').getTime() - todayMs) / 86_400_000)
    return diff <= 30
  }).length
})
// 与首页、在谈看板统一口径：未关闭、未归档为已续签/已退租，且未「已交付验收并账目两清」
const activeDealsList = computed(() => visibleDeals.value.filter(item =>
  item.status !== '已关闭'
  && item.leaseState !== 'retired'
  && item.leaseState !== 'renewed'
  && !((item.delivery?.status === '已验收' || Number(item.stage) >= 8) && isDealFullySettled(item))
))
const lateCount = computed(() => activeDealsList.value.filter(item => item.stage < 8 && item.nextStepDue && new Date(item.nextStepDue) < new Date(new Date().toDateString())).length)
const demandCount = computed(() => visibleDemands.value.length)
const resourceCount = computed(() => visibleResources.value.length)
const activeDealCount = computed(() => activeDealsList.value.length)
const sidebarNetIncomeText = computed(() => {
  if (state.role !== 'boss') return '已隐藏'
  const total = activeDealsList.value.reduce((sum, deal) => {
    try {
      return sum + Number(calculateProfit({ fee: deal.fee, intermediaryFees: deal.intermediaryFees, taxConfig: deal.taxConfigSnapshot || state.taxConfig, role: state.role }).netIncome || 0)
    } catch {
      return sum + Number(deal.profit?.netIncome || 0)
    }
  }, 0)
  return '¥' + total.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
})
const reviewCount = computed(() => visibleResources.value.filter(item => !['已书面核验', '书面已确认'].includes(item.verifiedStatus)).length)
const isHallPage = computed(() => ['demands', 'demand-detail', 'resources', 'match'].includes(page.value))
const todayHeaderLabel = computed(() => {
  const now = new Date()
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`
})
const pageMeta = computed(() => ({
  dashboard: { title: '工作台', sub: '每日行动清单与快捷入口' },
  match: { title: '撮合大厅', sub: '左需右货单屏智能配货' },
  demands: { title: '需求全表', sub: '全部客户需求批量筛选与管理' },
  'demand-detail': { title: '需求详情', sub: '需求核验、跟进与配货跳转' },
  resources: { title: '货源全表', sub: '机房货盘维护与型号字典' },
  deals: { title: '在谈单子', sub: '全流程商机看板与推进' },
  'deal-detail': { title: '商机详情', sub: '配货报价、试机报备、签约算账' },
  leases: { title: '在租台账', sub: '已交付在租客户、到期续租盯防与分期收款' },
  'new-deal': { title: '新建商机', sub: '从撮合结果立项建单' },
  intermediaries: { title: '人脉同行', sub: '居间人、上下游通讯录管理' },
  fishpond: { title: '找客鱼塘', sub: '上游机房寻源与下游客户双轨工作台' },
  'spec-kb': { title: '算力装机库', sub: '主流服务器标配知识库与装机式租金测算' }
})[page.value] || { title: '工作台', sub: '算力整合平台' })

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
    const contactText = (item.contacts || []).map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat, c.qq].filter(Boolean).join(' ')).join(' ')
    const hay = [item.customerName, item.modelText, item.model, item.region?.province, item.region?.city, item.purpose, item.sourceGroup, contactText].join(' ').toLowerCase()
    if (hay.includes(needle)) {
      push({ id: item.id, type: 'demand', typeLabel: '需求', title: item.customerName || '未命名客户', subtitle: item.modelText || item.model || item.serviceType || '待补型号' })
    }
  }
  for (const item of visibleResources.value) {
    const contactText = (item.contacts || []).map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat, c.qq].filter(Boolean).join(' ')).join(' ')
    const hay = [item.supplierName, item.modelText, item.model, item.region?.province, item.region?.city, item.stock?.note, item.sourceGroup, contactText].join(' ').toLowerCase()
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
    const hay = [p.name, p.contact, p.specialtyTags, p.notes, p.sourceGroup].join(' ').toLowerCase()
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
  showSearch.value = false
  router.push(pageToLocation(target)).catch(() => {})
}
function navigate(target, id = '') {
  page.value = target
  selectedId.value = id
  showSearch.value = false
  router.push(pageToLocation(target, id)).catch(() => {})
}
async function toggleSearch() {
  showSearch.value = !showSearch.value
  if (showSearch.value) {
    await nextTick()
    searchInputRef.value?.focus()
  }
}
function openSettings(tab = 'appearance') {
  settingsTab.value = tab || 'appearance'
  showGlobalSettings.value = true
  showSearch.value = false
}
function notify(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}
function openRecord(payload = '') {
  if (payload && typeof payload === 'object') {
    recordDealId.value = 'dealId' in payload ? (payload.dealId || '') : (page.value === 'deal-detail' ? selectedId.value : '')
    recordInitialText.value = payload.text || ''
    recordAutoParse.value = Boolean(payload.autoParse)
    recordMode.value = payload.mode === 'manual' ? 'manual' : 'paste'
    recordManualTab.value = ['demand', 'resource', 'both'].includes(payload.manualTab) ? payload.manualTab : 'demand'
  } else {
    recordDealId.value = payload || (page.value === 'deal-detail' ? selectedId.value : '')
    recordInitialText.value = ''
    recordAutoParse.value = false
    recordMode.value = 'paste'
    recordManualTab.value = 'demand'
  }
  recordOpen.value = true
}
// 顶部按钮：只带入剪贴板文字、不自动调用 AI、不默认绑定当前商机；快捷键 Ctrl+Shift+V 才一键自动拆单
async function openRecordFromClipboard(autoParse = false) {
  const auto = autoParse === true
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (text.trim()) {
      openRecord({ text, autoParse: auto, dealId: '', mode: 'paste' })
      return
    }
  } catch {}
  openRecord({ text: '', autoParse: false, dealId: '', mode: 'paste' })
}
function onRecordSaved(message) {
  recordOpen.value = false
  notify(message || '记录已保存')
}
function onRecordSavedAndMatch({ message, demandId, resourceId } = {}) {
  recordOpen.value = false
  notify(message || '记录已保存')
  if (demandId || resourceId) navigate('match', demandId || resourceId)
}
function onRecordDealCreated({ message, dealId, openQuote } = {}) {
  recordOpen.value = false
  if (message) notify(message)
  if (!dealId) return
  page.value = 'deal-detail'
  selectedId.value = dealId
  showSearch.value = false
  if (openQuote) {
    router.push({ path: `/deals/${dealId}`, query: { openQuote: '1' } }).catch(() => {})
  } else {
    router.push(pageToLocation('deal-detail', dealId)).catch(() => {})
  }
}
function openEntityProfile(query) {
  profileQuery.value = query
  showSearch.value = false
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
const currentFontSize = computed(() => Math.min(18, Math.max(12, Number(state.settings?.fontSize) || 15)))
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
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'r') {
    if (page.value !== 'login') {
      event.preventDefault()
      openGlobalAiReply()
    }
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'v') {
    const tag = document.activeElement?.tagName
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      event.preventDefault()
      openRecordFromClipboard(true)
    }
    return
  }
  if (event.key === 'Escape') {
    if (event.defaultPrevented) return
    if (showConflictModal.value) { event.preventDefault(); event.stopImmediatePropagation(); showConflictModal.value = false; return }
    if (showAiReplyModal.value) { event.preventDefault(); event.stopImmediatePropagation(); showAiReplyModal.value = false; return }
    if (showSearch.value) { event.preventDefault(); event.stopImmediatePropagation(); showSearch.value = false; return }
    if (showConverterModal.value) { event.preventDefault(); event.stopImmediatePropagation(); showConverterModal.value = false; return }
    if (showGlobalSettings.value) { event.preventDefault(); event.stopImmediatePropagation(); showGlobalSettings.value = false; return }
    if (recordOpen.value) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (recordDrawerRef.value?.requestClose) recordDrawerRef.value.requestClose()
      else recordOpen.value = false
      return
    }
    if (profileQuery.value) { event.preventDefault(); event.stopImmediatePropagation(); profileQuery.value = null }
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
      cloudAuthed.value = false
      setCloudSyncEnabled(false)
      go('login')
      return
    }
    cloudAuthed.value = true
    if (!res.ok) {
      // 服务器读取出错时绝不上传本机数据，避免演示/旧数据覆盖云端真实数据
      cloudSyncStatus.value = 'error'
      notify('读取云端数据失败，未上传本机数据；请检查服务器后重试')
      if (page.value === 'login') onEnterAfterLogin()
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
    if (page.value === 'login') onEnterAfterLogin()
    if (defaultPassword) notify('当前正在使用默认密码，建议到「系统设置 → 账号与安全」修改密码')
  } catch {
    cloudSyncStatus.value = 'error'
    notify('读取云端数据失败，未上传本机数据；当前暂用本机缓存')
  }
}
async function syncNow() {
  if (cloudSyncStatus.value === 'conflict') {
    showConflictModal.value = true
    return
  }
  const ok = await flushCloudSync()
  notify(ok ? '已手动同步到云端服务器' : '云端同步失败，请检查网络连接')
}
async function resolveConflictPull() {
  showConflictModal.value = false
  const ok = await loadCloudLatest()
  notify(ok ? '已拉取云端最新版本' : '加载云端失败，请稍后重试')
}
async function resolveConflictBackupAndPull() {
  try {
    const json = JSON.stringify(exportBackupData({ includeDemo: true }), null, 2)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `算力整合平台-冲突前本机备份-${formatLocalDate()}.json`
    a.click()
    URL.revokeObjectURL(url)
  } catch {}
  showConflictModal.value = false
  const ok = await loadCloudLatest()
  notify(ok ? '已导出本机备份并拉取云端最新版本' : '已导出本机备份，但拉取云端失败，请重试')
}
async function resolveConflictForcePush() {
  showConflictModal.value = false
  const ok = await forceCloudPush()
  notify(ok ? '已以本机版本覆盖云端' : '覆盖云端失败，请检查网络')
}
watch(cloudSyncStatus, (status) => {
  if (status === 'authExpired') {
    setCloudSyncEnabled(false)
    go('login')
    notify('登录已过期，请重新登录；本机修改已保留，登录后会自动同步')
  }
  if (status === 'conflict') {
    showConflictModal.value = true
  }
})
const pendingRedirectPath = ref('')
function onEnterAfterLogin() {
  schedulePrefetchMainViews()
  const target = pendingRedirectPath.value
  pendingRedirectPath.value = ''
  if (target && target !== '/login' && target !== '/') {
    router.replace(target).catch(() => go('dashboard'))
    return
  }
  go('dashboard')
}
async function onAuthenticated(info) {
  cloudMode.value = true
  await loadCloudState(Boolean(info?.defaultPassword))
}
async function onLogout() {
  try { await fetch('/api/auth/logout', { method: 'POST' }) } catch {}
  cloudAuthed.value = false
  pendingRedirectPath.value = ''
  clearLocalBusinessState()
  showGlobalSettings.value = false
  go('login')
  notify('已安全退出登录，本机缓存已清理')
}
function onUnloadSync() {
  flushCloudSyncKeepalive()
}
function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    flushCloudSyncKeepalive()
  } else if (document.visibilityState === 'visible' && cloudMode.value && cloudAuthed.value && page.value !== 'login') {
    syncAfterVisibilityReturn().then(() => pollCloudRev()).catch(() => {})
  }
}
function onPlatformError(event) {
  if (event?.detail) notify('系统提示：' + event.detail)
}
async function refreshFromCloud() {
  if (hasUnsyncedLocalChanges()) {
    const confirmed = window.confirm('本机还有未同步到云端的修改，加载云端最新版本将覆盖本机未同步改动。\n确定要放弃本机未同步修改并加载云端最新吗？')
    if (!confirmed) return
  }
  const ok = await loadCloudLatest()
  if (ok) {
    remoteNewRev.value = 0
    notify('已加载云端最新版本')
  } else {
    notify('加载云端最新版本失败，请稍后重试')
  }
}
async function pollCloudRev() {
  if (!cloudMode.value || !cloudAuthed.value || document.visibilityState !== 'visible' || page.value === 'login') return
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
// ==================== 侧栏同色背景聚光点阵 + 柔和光晕与轻涟漪（静止自动 0 耗电休眠） ====================
const glowRef = ref(null)
const fxCanvasRef = ref(null)
let glowRaf = 0
let glowCurrX = -400
let glowCurrY = -400
let glowTargetX = -400
let glowTargetY = -400
let pointerActive = false
let lastRippleX = -999
let lastRippleY = -999
const ripples = []

let lastAutoNarrow = typeof window !== 'undefined' ? window.innerWidth <= 1100 : false
function onViewportResize() {
  syncFxCanvasSize()
  const isNarrow = window.innerWidth <= 1100
  if (isNarrow !== lastAutoNarrow) {
    lastAutoNarrow = isNarrow
    sidebarCollapsed.value = isNarrow
  }
}

function syncFxCanvasSize() {
  const cvs = fxCanvasRef.value
  if (!cvs) return
  const rect = cvs.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, Math.round(rect.width * dpr))
  const h = Math.max(1, Math.round(rect.height * dpr))
  if (cvs.width !== w || cvs.height !== h) {
    cvs.width = w
    cvs.height = h
  }
}

function spawnRipple(localX, localY, strong = false) {
  if (localX < 0 || localY < 0) return
  if (ripples.length > 8) ripples.shift()
  ripples.push({
    x: localX,
    y: localY,
    r: strong ? 10 : 6,
    maxR: strong ? 120 : 84,
    alpha: strong ? 0.22 : 0.14
  })
}

function stepAmbientGlow() {
  const dx = glowTargetX - glowCurrX
  const dy = glowTargetY - glowCurrY
  glowCurrX += dx * 0.12
  glowCurrY += dy * 0.12

  const el = glowRef.value
  let localX = -400
  let localY = -400
  if (el) {
    const rect = el.getBoundingClientRect()
    localX = glowCurrX - rect.left
    localY = glowCurrY - rect.top
    el.style.setProperty('--gx', `${localX.toFixed(1)}px`)
    el.style.setProperty('--gy', `${localY.toFixed(1)}px`)
  }

  const cvs = fxCanvasRef.value
  if (cvs) {
    syncFxCanvasSize()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const ctx = cvs.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cvs.width / dpr, cvs.height / dpr)

      // 1. 背景层柔和侧栏同色跟随光晕
      if (pointerActive && localX > -120) {
        const g = ctx.createRadialGradient(localX, localY, 0, localX, localY, 220)
        g.addColorStop(0, 'rgba(19, 48, 58, 0.08)')
        g.addColorStop(0.55, 'rgba(27, 77, 92, 0.032)')
        g.addColorStop(1, 'rgba(19, 48, 58, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(localX, localY, 220, 0, Math.PI * 2)
        ctx.fill()
      }

      // 2. 背景层轻柔水波涟漪
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        rp.r += (rp.maxR - rp.r) * 0.08 + 0.8
        rp.alpha *= 0.94
        if (rp.alpha < 0.006 || rp.r >= rp.maxR) {
          ripples.splice(i, 1)
          continue
        }
        ctx.strokeStyle = `rgba(19, 48, 58, ${rp.alpha.toFixed(3)})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }

  const stillMoving = Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35 || ripples.length > 0
  if (stillMoving) {
    glowRaf = window.requestAnimationFrame(stepAmbientGlow)
  } else {
    glowRaf = 0
  }
}

function ensureGlowLoop() {
  if (!glowRaf) {
    glowRaf = window.requestAnimationFrame(stepAmbientGlow)
  }
}

function onAmbientPointerMove(e) {
  if (document.hidden) return
  if (!pointerActive) {
    glowCurrX = e.clientX
    glowCurrY = e.clientY
    pointerActive = true
  }
  glowTargetX = e.clientX
  glowTargetY = e.clientY

  const el = glowRef.value
  if (el) {
    const rect = el.getBoundingClientRect()
    const lx = e.clientX - rect.left
    const ly = e.clientY - rect.top
    if (lx >= 0 && ly >= 0 && Math.hypot(lx - lastRippleX, ly - lastRippleY) > 130) {
      lastRippleX = lx
      lastRippleY = ly
      spawnRipple(lx, ly, false)
    }
  }
  ensureGlowLoop()
}

function onAmbientPointerDown(e) {
  if (document.hidden) return
  const el = glowRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const lx = e.clientX - rect.left
  const ly = e.clientY - rect.top
  if (lx >= 0 && ly >= 0) {
    spawnRipple(lx, ly, true)
    ensureGlowLoop()
  }
}

function onAmbientPointerLeave() {
  pointerActive = false
  ensureGlowLoop()
}

onMounted(async () => {
  window.addEventListener('pointermove', onAmbientPointerMove, { passive: true })
  window.addEventListener('pointerdown', onAmbientPointerDown, { passive: true })
  window.addEventListener('resize', onViewportResize, { passive: true })
  document.addEventListener('mouseleave', onAmbientPointerLeave, { passive: true })
  window.addEventListener('keydown', keyboard, true)
  window.addEventListener('beforeunload', onUnloadSync)
  window.addEventListener('pagehide', onUnloadSync)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('platform:error', onPlatformError)
  window.addEventListener('vite:preloadError', reloadOnceForChunkError)
  revPollTimer = setInterval(pollCloudRev, 30000)
  try {
    const res = await fetch('/api/auth/me')
    if (res.ok) {
      const me = await res.json()
      if (me && typeof me.authenticated === 'boolean') {
        cloudMode.value = true
        if (!me.authenticated) {
          if (route.fullPath && route.path !== '/login' && route.path !== '/') {
            pendingRedirectPath.value = route.fullPath
          }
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
    if (!cloudMode.value || cloudAuthed.value) {
      schedulePrefetchMainViews()
    }
  }
})
onUnmounted(() => {
  window.removeEventListener('pointermove', onAmbientPointerMove)
  window.removeEventListener('pointerdown', onAmbientPointerDown)
  window.removeEventListener('resize', onViewportResize)
  document.removeEventListener('mouseleave', onAmbientPointerLeave)
  if (glowRaf) window.cancelAnimationFrame(glowRaf)
  window.removeEventListener('keydown', keyboard, true)
  window.removeEventListener('beforeunload', onUnloadSync)
  window.removeEventListener('pagehide', onUnloadSync)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('platform:error', onPlatformError)
  window.removeEventListener('vite:preloadError', reloadOnceForChunkError)
  clearTimeout(toastTimer)
  clearInterval(revPollTimer)
})
</script>

<style scoped>
.nav-count-inline { font-style: normal; font-size: 0.85rem; opacity: 0.85; }
.topbar-ai-reply-btn {
  display: inline-flex; align-items: center; gap: 5px;
  min-height: 36px; padding: 0 12px;
  border-color: #C7DCE3; background: #F1F8FA; color: #134E5E; font-weight: 600;
}
.topbar-ai-reply-btn:hover { background: #E3F2F6; border-color: var(--brand); }
.companion-switch {
  display: inline-flex; align-items: center; gap: 7px; padding: 4px 8px;
  border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--ink-2); font-size: 0.86rem;
}
.companion-switch:hover { background: rgba(255,255,255,0.65); }
.switch-track {
  width: 32px; height: 18px; border-radius: 999px; background: #CFD8DC; padding: 2px;
  display: inline-flex; align-items: center; transition: background 0.16s ease;
}
.switch-track i { width: 14px; height: 14px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.2); transition: transform 0.16s ease; }
.companion-switch.on .switch-track { background: var(--teal); }
.companion-switch.on .switch-track i { transform: translateX(14px); }
.companion-switch.on .switch-label { color: var(--teal); font-weight: 600; }
.cloud-pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
  border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink-2); font-size: 0.86rem;
}
.cloud-pill:hover { border-color: var(--brand); color: var(--ink); }

.icon-btn {
  position: relative; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--line); border-radius: 50%; background: var(--card); color: var(--ink-2);
}
.icon-btn:hover { border-color: var(--brand); color: var(--brand); }
.bell-dot { position: absolute; top: 6px; right: 7px; width: 6px; height: 6px; border-radius: 50%; background: var(--accent-orange); }

.popover-box {
  position: absolute; z-index: 40; top: calc(100% + 10px); right: 0;
  width: min(360px, calc(100vw - 24px)); padding: 10px; border: 1px solid var(--line); border-radius: var(--r);
  background: var(--card); box-shadow: var(--shadow-float);
}
.search-results { margin-top: 8px; display: grid; gap: 3px; max-height: 380px; overflow-y: auto; }
.command-backdrop { align-items: start; padding-top: min(14vh, 110px); }
.command-palette { width: min(580px, calc(100% - 32px)); padding: 14px 16px 12px; }
.command-input-wrap { display: flex; align-items: center; gap: 10px; color: var(--ink-3); }
.command-input { flex: 1; min-width: 0; }
.command-results { margin-top: 10px; max-height: min(52vh, 380px); }
.command-empty { padding: 18px 6px; text-align: center; }
.command-foot {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--line-soft);
  font-size: 0.78rem; color: var(--ink-3);
}
.command-foot kbd {
  display: inline-block; padding: 1px 5px; margin-right: 3px;
  border: 1px solid var(--line); border-radius: 4px; background: var(--surface-soft);
  font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-2);
}
.search-results button, .notice-popover button {
  display: grid; width: 100%; grid-template-columns: 54px 1fr; gap: 2px 8px; padding: 8px;
  border: 0; border-radius: var(--r-sm); background: transparent; text-align: left; color: var(--ink);
}
.notice-popover button { grid-template-columns: 1fr; font-size: 0.84rem; color: var(--ink-2); }
.search-results button:hover, .search-results button.active, .notice-popover button:hover { background: var(--surface-soft); }
.search-results button.active { outline: 1px solid var(--brand); background: var(--brand-soft); }
.search-results small { grid-column: 2; color: var(--ink-3); font-size: 0.86rem; }
.search-type { color: var(--brand); font-size: 0.86rem; font-weight: 600; }
.notice-title { display: flex; justify-content: space-between; padding: 4px 8px 8px; font-size: 0.85rem; font-weight: 600; }
.notice-title span { color: var(--red); }

.companion-banner {
  max-width: 640px; margin: 4px auto 0; padding: 7px 14px; border-radius: var(--r-sm);
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: var(--teal-soft); border: 1px solid #BFE2D4; color: var(--teal); font-size: 0.8rem;
}
.hall-subbar {
  max-width: 1320px; margin: 4px auto -6px; padding: 0 24px;
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
</style>
