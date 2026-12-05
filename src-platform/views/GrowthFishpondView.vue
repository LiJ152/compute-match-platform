<template>
  <section class="page fishpond-page">
    <PageHeader title="找客鱼塘" tabs-label="找客工作模式切换">
      <template #subtitle>
        <span class="fp-weekly-stat-line">
          上游待核验 <b>{{ upstreamFreshVisibleCount }}</b> 家 · 下游待联系 <b>{{ downstreamFreshLeads.length }}</b> 位<template v-if="noContactLeads.length"> · 待补联系方式 <b>{{ noContactLeads.length }}</b> 条</template><template v-if="totalConvertedCount"> · 已入库 <b>{{ totalConvertedCount }}</b> 条</template><template v-if="upstreamCarrierCount"> · 已折叠运营商 <b>{{ upstreamCarrierCount }}</b> 家</template>
        </span>
      </template>

      <template #actions>
        <button type="button" class="btn btn-pri fp-hero-btn" @click="openIntakeModal()">
          + 收机房 / 客户
        </button>
        <div ref="moreMenuRef" class="fp-more-wrap">
          <button
            type="button"
            class="btn fp-hero-btn"
            :aria-expanded="showMoreMenu"
            @click.stop="showMoreMenu = !showMoreMenu"
          >
            更多工具 ▾
          </button>
          <div v-if="showMoreMenu" class="fp-more-menu" role="menu" @click.stop>
            <button type="button" class="fp-more-item" :disabled="upstreamDiscoverRunning" @click="showMoreMenu = false; runUpstreamDiscoverNow()">
              <span>{{ upstreamDiscoverRunning ? '正在巡 7 路硬源机房…' : '巡一批上游机房（牌照/政采/白名单/论坛）' }}</span>
              <span class="small muted">7路公开源</span>
            </button>
            <button type="button" class="fp-more-item" :disabled="patrolRunning" @click="showMoreMenu = false; runAutoPatrolNow()">
              <span>{{ patrolRunning ? '正在全网自动巡客…' : '立即巡一轮下游真客' }}</span>
              <span class="small muted">4路民营源</span>
            </button>
            <label class="fp-more-item fp-more-toggle" @click.stop>
              <span>每日定时自动巡源（北京时间 08:30 / 13:30）</span>
              <input type="checkbox" :checked="patrolConfig.enabled" @change="toggleAutoPatrol($event.target.checked)" />
            </label>
            <label class="fp-more-item fp-more-toggle" @click.stop>
              <span>启用「全国公开项目」独立渠道</span>
              <input type="checkbox" :checked="publicProjectsEnabled" @change="togglePublicProjectsChannel($event.target.checked)" />
            </label>
            <div class="fp-more-sep"></div>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openWechatImportModal()">
              <span>导入微信群聊（下游踢贩子洗客）</span>
            </button>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openCampaignModal()">
              <span>以货找客定向战役</span>
            </button>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; activeTab = 'xhs'">
              <span>小红书钓鱼出图</span>
              <span v-if="xhsSources.length" class="small muted">{{ xhsSources.length }} 批好货</span>
            </button>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openMailModal(mailStats.unreadHotCount > 0 ? 'replies' : 'approval')">
              <span>冷邮件自动外联</span>
              <span class="small muted">已发 {{ mailStats.todaySentTotal || 0 }}<template v-if="mailStats.hotReplyCount"> · 热复 {{ mailStats.hotReplyCount }}</template></span>
            </button>
            <div class="fp-more-sep"></div>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openManualRadarModal()">
              <span>手动精搜雷达 / 常看热帖夹</span>
              <span class="small muted">{{ visiblePosts.length }} 篇</span>
            </button>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openMailModal('progress')">
              <span>数据源 ROI 战报</span>
            </button>
            <button type="button" class="fp-more-item" @click="showMoreMenu = false; openFeedbackHistory()">
              <span>错单与拉黑学习库</span>
              <span class="small muted">{{ feedbackItems.length }} 条</span>
            </button>
          </div>
        </div>
      </template>

      <template #tabs>
        <button
          type="button"
          :class="['ph-tab', { active: activeTab === 'cockpit' && activeTrack === 'upstream' }]"
          @click="switchTrack('upstream')"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="7" rx="1.5"/><rect x="2" y="14" width="20" height="7" rx="1.5"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>
          找上游机房
          <span v-if="upstreamFreshVisibleCount" class="ph-tab-badge teal">待核验 {{ upstreamFreshVisibleCount }}</span>
        </button>
        <button
          type="button"
          :class="['ph-tab', { active: activeTab === 'cockpit' && activeTrack === 'downstream' }]"
          @click="switchTrack('downstream')"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          找下游客户
          <span v-if="downstreamFreshLeads.length" class="ph-tab-badge red">待联系 {{ downstreamFreshLeads.length }}</span>
        </button>
        <button
          v-if="publicProjectsEnabled"
          type="button"
          :class="['ph-tab', { active: activeTab === 'public_projects' }]"
          @click="activeTab = 'public_projects'"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>
          全国公开项目
        </button>
      </template>
    </PageHeader>

    <!-- 5 秒撤销提示条 -->
    <div v-if="undoBanner" class="fp-undo-bar" role="status">
      <span>{{ undoBanner.label }}</span>
      <button type="button" class="link-button" @click="executeUndo">5 秒内撤销</button>
    </div>

    <!-- 分流完成顺手跳转提示条（留在当前队列处理下一条，不强制跳走） -->
    <div v-else-if="convertedJumpBanner" class="fp-undo-bar" role="status">
      <span>{{ convertedJumpBanner.label }}</span>
      <button type="button" class="link-button" @click="jumpToConvertedTab">{{ convertedJumpBanner.actionLabel }}</button>
    </div>

    <!-- ==================== 页签 1：极简双轨跟进台（默认「找上游机房」，一键切换「找下游客户」） ==================== -->
    <div v-if="activeTab === 'cockpit'" class="fp-cockpit-wrap">
      <!-- 上游模式：今日急缺直达条（最多 3 条，点一下直开找源弹窗并预填城市+型号） -->
      <div v-if="activeTrack === 'upstream' && upstreamDemandGaps.length" class="fp-top-gap-strip small">
        <span class="fp-top-gap-label">今日急缺：</span>
        <button
          v-for="gap in upstreamDemandGaps.slice(0, 3)"
          :key="gap.id"
          type="button"
          class="chip-btn fp-top-gap-chip"
          @click="openIntakeModalWithKeyword(gap.keyword)"
        >{{ gap.label }} · 去找源 ↗</button>
      </div>

      <!-- 干净的左右双栏：左列极简选人（4 队列 + 搜索），右列专心核验/跟进 -->
      <div class="fp-cockpit-grid">
        <!-- 左列：队列 -->
        <section class="card fp-queue-card">
          <div class="fp-queue-head">
            <div class="fp-status-row">
              <div class="fp-status-pills" role="tablist" :aria-label="activeTrack === 'upstream' ? '上游机房核验状态' : '下游客户跟进状态'">
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'fresh' }]" @click="leadStatusTab = 'fresh'">
                  {{ activeTrack === 'upstream' ? '待核验' : '待联系' }} <span class="qv-count">{{ activeTrack === 'upstream' ? upstreamFreshVisibleCount : downstreamFreshLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'contacted' }]" @click="leadStatusTab = 'contacted'">
                  已联系 <span class="qv-count">{{ activeTrack === 'upstream' ? upstreamContactedVisibleCount : contactedLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'no_contact' }]" @click="leadStatusTab = 'no_contact'">
                  待补联系方式 <span class="qv-count">{{ activeTrack === 'upstream' ? upstreamNoContactVisibleCount : noContactLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'converted' }]" @click="leadStatusTab = 'converted'">
                  {{ activeTrack === 'upstream' ? '已入库' : '已转需求' }} <span class="qv-count">{{ convertedLeads.length }}</span>
                </button>
              </div>
              <button
                type="button"
                class="fp-patrol-mini-btn"
                :disabled="activeTrack === 'upstream' ? upstreamDiscoverRunning : patrolRunning"
                :title="activeTrack === 'upstream' ? '后台巡一批算力券白名单机房与 V2EX/NodeSeek/Hostloc 放盘' : '后台巡一轮 4 路民营真客'"
                @click="activeTrack === 'upstream' ? runUpstreamDiscoverNow() : runAutoPatrolNow()"
              >{{ activeTrack === 'upstream' ? (upstreamDiscoverRunning ? '巡盘中(约15s)…' : '巡新盘') : (patrolRunning ? '巡源中(约30s)…' : '巡新盘') }}</button>
            </div>

            <div class="fp-queue-search-row">
              <input
                v-model="queueSearch"
                class="input fp-queue-search-input"
                :placeholder="activeTrack === 'upstream' ? '搜机房名、卡型、城市或平台…' : '搜客户名、卡型或渠道…'"
              />
              <button
                v-if="queueSearch"
                type="button"
                class="link-button small"
                @click="queueSearch = ''"
              >清空</button>
              <span v-else class="fp-kbd-tip small muted" title="按键盘 ↑ / ↓ 极速切换上下条">↑↓</span>
            </div>
            <div v-if="leadStatusTab === 'fresh' && !queueSearch.trim() && filteredQueueLeads.length" class="fp-curated-bar small">
              <span class="fp-curated-label">
                {{ showAllQueueLeads ? `全部可联系线索（共 ${filteredQueueLeads.length} 条）` : `今日精选（最多 10 条${filteredQueueLeads.length > 10 ? ` · 共 ${filteredQueueLeads.length} 条` : ''}）` }}
              </span>
              <button
                v-if="!showAllQueueLeads && curatedHiddenCount > 0"
                type="button"
                class="link-button small"
                @click="showAllQueueLeads = true"
              >查看全部 ({{ filteredQueueLeads.length }})</button>
              <button
                v-else-if="showAllQueueLeads && filteredQueueLeads.length > 10"
                type="button"
                class="link-button small"
                @click="showAllQueueLeads = false"
              >只看精选 10 条</button>
            </div>
          </div>

          <div v-if="displayedLeads.length" ref="leadListRef" class="fp-queue-list">
            <article
              v-for="lead in displayedLeads"
              :key="lead.id"
              :data-lead-id="lead.id"
              :class="['fp-q-item', { active: activeLead?.id === lead.id, urgent: activeTrack === 'downstream' && isUrgentQueueLead(lead) }]"
              @click="selectLead(lead)"
            >
              <!-- 上游机房卡片 -->
              <template v-if="activeTrack === 'upstream'">
                <div class="fp-q-top">
                  <div class="fp-q-title-row">
                    <span :class="['tag', upstreamTierBadge(lead).color]">{{ upstreamTierBadge(lead).label }}</span>
                    <strong class="fp-q-name">{{ lead.nickname }}</strong>
                  </div>
                  <span class="tag gray">{{ lead.platform || '社媒' }}</span>
                </div>

                <div class="fp-q-meta small">
                  <b>{{ lead.modelText || '待核实卡型' }}</b>
                  <span v-if="lead.machineCount">· {{ lead.machineCount }} 台</span>
                  <span v-else-if="lead.totalCards">· {{ lead.totalCards }} 卡</span>
                  <span v-if="lead.regionHint">· {{ lead.regionHint }}</span>
                  <span v-if="lead.quoteAmount" class="fp-q-budget">· ¥{{ Number(lead.quoteAmount).toLocaleString('zh-CN') }}{{ lead.quoteUnit || '' }}</span>
                </div>

                <div class="fp-q-tags">
                  <span v-if="lead.riskLevel === 'red'" class="tag red">红灯预警</span>
                  <span v-else-if="lead.riskLevel === 'yellow'" class="tag amber">黄灯预警</span>
                  <span v-if="lead.isClearance" class="tag red">清仓急出</span>
                  <span v-if="lead.deliveryType === '远期期货'" class="tag amber">远期期货</span>
                  <span v-if="lead.priceDropInfo?.dropAmount > 0" class="tag teal">↓ 降价 ¥{{ lead.priceDropInfo.dropAmount.toLocaleString('zh-CN') }}</span>
                  <span v-if="Array.isArray(lead.signalChannels) && lead.signalChannels.length >= 2" class="tag blue">多源命中</span>
                  <span v-if="lead.matchedLibraryName" class="tag gray">库内已有</span>
                  <span v-if="lead.priceMode === '未税'" class="tag amber">未税价</span>
                  <span v-else-if="lead.priceMode === '含税'" class="tag teal">含税</span>
                  <span v-if="lead.canVisitDc" class="tag blue">可看机/验机</span>
                  <span v-if="leadStaleDays(lead) > 14" class="tag amber">{{ leadStaleDays(lead) }} 天未核</span>
                  <span v-if="leadContactTier(lead) === 2" class="tag teal">电话/邮箱</span>
                  <span v-else-if="leadContactTier(lead) === 1" class="tag blue">仅微信/QQ</span>
                  <span v-else class="tag amber">待补联系方式</span>
                  <span v-if="lead.isDemo" class="tag gray">样例</span>
                </div>

                <div v-if="getLeadCuratedReason(lead)" class="fp-q-reason small">{{ getLeadCuratedReason(lead) }}</div>
                <div v-if="leadMasterHint(lead)" class="fp-q-master-hint small">{{ leadMasterHint(lead) }}</div>

                <p class="fp-q-preview">{{ lead.summary || lead.rawText }}</p>
              </template>

              <!-- 下游客户卡片（原汁原味保留） -->
              <template v-else>
                <div class="fp-q-top">
                  <div class="fp-q-title-row">
                    <span v-if="isTodayNewLead(lead)" class="tag red fp-new-tag">新到</span>
                    <span class="tag" :class="leadIdentity(lead).categoryColor">
                      {{ leadIdentity(lead).categoryLabel }}
                    </span>
                    <strong class="fp-q-name">{{ lead.nickname }}</strong>
                  </div>
                  <span :class="['tag', leadIdentity(lead).reachColor]">{{ leadIdentity(lead).reachLabel }}</span>
                </div>

                <div class="fp-q-meta small">
                  <b>{{ lead.modelText || '待确认卡型' }}</b>
                  <span v-if="lead.machineCount">· {{ lead.machineCount }} 台</span>
                  <span v-else-if="lead.totalCards">· {{ lead.totalCards }} 卡</span>
                  <span v-if="lead.budget" class="fp-q-budget">· ¥{{ Number(lead.budget).toLocaleString('zh-CN') }}</span>
                  <span v-if="lead.phone" class="fp-q-phone">· {{ lead.phone }}</span>
                  <span v-else-if="lead.email" class="fp-q-phone">· {{ lead.email }}</span>
                  <span v-else-if="lead.wechat" class="fp-q-phone">· 微信 {{ lead.wechat }}</span>
                  <span v-else-if="lead.qq" class="fp-q-phone">· QQ {{ lead.qq }}</span>
                </div>

                <div class="fp-q-tags">
                  <span v-if="getLeadInventoryMatch(lead).matched" class="tag teal fp-match-tag">{{ getLeadInventoryMatch(lead).badge }}</span>
                  <span v-if="leadContactTier(lead) === 1" class="tag blue">仅微信/QQ</span>
                  <span v-else-if="leadContactTier(lead) === 0" class="tag amber">待补联系方式</span>
                  <span v-if="lead.contactRole" class="tag blue">{{ lead.contactRole }}</span>
                  <span v-if="lead.isDemo" class="tag gray">样例体验</span>
                  <span v-if="lead.needLevel === 'high'" class="tag teal">高意向</span>
                  <span
                    v-if="lead.nextFollowAt && lead.status !== 'converted' && lead.status !== 'archived'"
                    :class="['tag', lead.nextFollowAt < todayStr ? 'red' : (lead.nextFollowAt === todayStr ? 'amber' : 'blue')]"
                  >
                    {{ lead.nextFollowAt < todayStr ? `超期 ${lead.nextFollowAt.slice(5)}` : (lead.nextFollowAt === todayStr ? '今日回访' : `${lead.nextFollowAt.slice(5)} 回访`) }}
                  </span>
                  <span v-if="lead.deadline" :class="['tag', lead.isExpired ? 'gray' : (lead.daysLeft <= 3 ? 'red' : 'amber')]">
                    {{ lead.isExpired ? '已截止' : `截止剩${lead.daysLeft ?? '?'}天` }}
                  </span>
                </div>

                <div v-if="getLeadCuratedReason(lead)" class="fp-q-reason small">{{ getLeadCuratedReason(lead) }}</div>
                <div v-if="leadMasterHint(lead)" class="fp-q-master-hint small">{{ leadMasterHint(lead) }}</div>

                <p class="fp-q-preview">{{ lead.whyNowHook || lead.rawText || lead.summary }}</p>
              </template>
            </article>

            <!-- 今日精选超 10 条时底部提供展开全部按钮 -->
            <div v-if="!showAllQueueLeads && curatedHiddenCount > 0" class="fp-carrier-fold-bar">
              <span class="small muted">今日精选仅展示前 10 条，其余 {{ curatedHiddenCount }} 条未主动打扰</span>
              <button type="button" class="link-button small" @click="showAllQueueLeads = true">查看全部 ({{ filteredQueueLeads.length }})</button>
            </div>

            <!-- 上游模式：三大运营商默认折叠条（展示收纳，非资质否定） -->
            <div v-if="activeTrack === 'upstream' && foldedCarrierCount > 0" class="fp-carrier-fold-bar">
              <span class="small muted">
                {{ showCarriers ? `运营商机房（一手，已展开 ${foldedCarrierCount} 家）` : `运营商机房（一手，已默认折叠 ${foldedCarrierCount} 家）` }}
              </span>
              <button type="button" class="link-button small" @click="showCarriers = !showCarriers">
                {{ showCarriers ? '重新折叠' : '展开查看' }}
              </button>
            </div>
          </div>

          <!-- 极简空状态 -->
          <div v-else class="fp-queue-empty">
            <template v-if="activeTrack === 'upstream'">
              <strong class="fp-guide-title">「{{ statusTabLabel }}」里还没有上游机房</strong>
              <p class="small muted" style="margin:0">点「+ 收机房 / 客户」直达小红书、知乎、V2EX、NodeSeek 等 12 个平台捞放盘帖与评论区源头报价，或一键巡一批官方白名单机房</p>
              <div class="fp-empty-actions">
                <button type="button" class="btn btn-pri" @click="openIntakeModal('upstream')">+ 收机房 / 贴评论</button>
                <button type="button" class="btn" :disabled="upstreamDiscoverRunning" @click="runUpstreamDiscoverNow">巡白名单 + 论坛机房</button>
                <button v-if="leadStatusTab === 'fresh'" type="button" class="link-button small" @click="runUpstreamDemoShowcase">载入上游放盘样例体验</button>
              </div>
              <div v-if="foldedCarrierCount > 0 && !showCarriers" class="fp-carrier-fold-bar" style="margin-top:8px;width:100%">
                <span class="small muted">另有运营商机房（一手，已默认折叠 {{ foldedCarrierCount }} 家）</span>
                <button type="button" class="link-button small" @click="showCarriers = true">展开查看</button>
              </div>
            </template>
            <template v-else>
              <strong class="fp-guide-title">「{{ statusTabLabel }}」里还没有下游买家</strong>
              <p class="small muted" style="margin:0">点「+ 收机房 / 客户」粘贴社媒评论或微信群，或直接巡一轮民营真客</p>
              <div class="fp-empty-actions">
                <button type="button" class="btn btn-pri" @click="openIntakeModal('downstream')">+ 收下游客户</button>
                <button type="button" class="btn" :disabled="patrolRunning" @click="runAutoPatrolNow">巡一轮民营真客</button>
                <button v-if="leadStatusTab === 'fresh'" type="button" class="link-button small" @click="runDemoShowcase">载入演示买家体验</button>
              </div>
            </template>
          </div>
        </section>

        <!-- 右列：专注核验上游机房 或 跟进下游客户 -->
        <div class="fp-detail-col">
          <!-- ===== 右列 A：上游机房 3 步核验闭环 ===== -->
          <section v-if="activeLead && activeTrack === 'upstream'" class="card fp-detail-card">
            <div class="fp-detail-head">
              <div class="fp-detail-title-block">
                <div class="fp-detail-badges">
                  <span :class="['tag', upstreamTierBadge(activeLead).color]">{{ upstreamTierBadge(activeLead).label }}</span>
                  <span class="tag gray">{{ activeLead.platform || '社媒' }}</span>
                  <span v-if="activeLead.canVisitDc" class="tag blue">支持看机/验机</span>
                  <span v-if="leadStaleDays(activeLead) > 14" class="tag amber">{{ leadStaleDays(activeLead) }} 天未核</span>
                  <span v-if="activeLead.isDemo" class="tag gray">样例体验</span>
                </div>
                <h2 class="fp-detail-name">{{ activeLead.nickname }}</h2>
                <div class="small muted">
                  {{ activeLead.postTitle && activeLead.postTitle !== activeLead.nickname ? `来源：${activeLead.postTitle}` : '' }}
                  {{ activeLead.metaTime ? ` · ${activeLead.metaTime}` : '' }}
                  {{ activeLead.contactedAt ? ` · 已联系 ${activeLead.contactedAt.slice(5)}` : '' }}
                </div>
              </div>

              <div class="fp-inline-btns">
                <a
                  v-if="activeLead.sourceUrl"
                  :href="activeLead.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-sm"
                >查看原帖 ↗</a>
                <button
                  type="button"
                  :class="['btn', 'btn-sm', showEditLead ? 'btn-pri' : '']"
                  @click="toggleEditLead"
                >{{ showEditLead ? '收起修改' : '改信息' }}</button>
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="openConvertResourceModal(activeLead)"
                >转入正式货源库 →</button>
                <button
                  v-else-if="activeLead.convertedResourceId"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="$emit('navigate', 'resources')"
                >去货源全表查看 →</button>
                <button
                  v-else-if="activeLead.convertedIntermediaryId"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="$emit('navigate', 'intermediaries')"
                >去人脉同行查看 →</button>
                <button
                  v-if="activeLead.status === 'converted'"
                  type="button"
                  class="btn btn-sm"
                  title="仅从鱼塘已入库列表移除本条线索，不影响正式货源库/需求库"
                  @click="removeLeadQuick(activeLead)"
                >删除记录</button>
              </div>
            </div>

            <!-- 演示样例防误打扰横幅 -->
            <div v-if="activeLead.isDemo" class="fp-tax-warn-bar small" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <span><b>提示：</b>这是一条演示体验样例（虚构数据，并非真实机房，请勿搜索微信或拨打电话）。</span>
              <button type="button" class="btn btn-sm" @click="clearDemoFishpondLeads">一键清空演示样例</button>
            </div>

            <!-- ① 机房底细与含税照妖镜 -->
            <div class="fp-detail-specs">
              <span class="fp-spec-pill"><b>{{ activeLead.modelText || '待核实卡型' }}</b></span>
              <span v-if="activeLead.machineCount" class="fp-spec-pill">{{ activeLead.machineCount }} 台</span>
              <span v-else-if="activeLead.totalCards" class="fp-spec-pill">{{ activeLead.totalCards }} 卡</span>
              <span v-if="activeLead.regionHint" class="fp-spec-pill">{{ activeLead.regionHint }}</span>
              <span v-if="activeLead.quoteAmount" class="fp-spec-pill budget">
                初报 ¥{{ Number(activeLead.quoteAmount).toLocaleString('zh-CN') }}{{ activeLead.quoteUnit || '元/台/月' }}
                <template v-if="activeLead.priceMode">（{{ activeLead.priceMode }}）</template>
              </span>

              <button
                v-if="activeLead.phone"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.phone, `已复制电话 ${activeLead.phone}`)"
              >电话：{{ activeLead.phone }} 复制</button>
              <button
                v-if="activeLead.wechat"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.wechat, `已复制微信号 ${activeLead.wechat}`)"
              >微信：{{ activeLead.wechat }} 复制</button>
              <button
                v-if="activeLead.email"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.email, `已复制邮箱 ${activeLead.email}`)"
              >邮箱：{{ activeLead.email }} 复制</button>
              <button
                v-if="activeLead.qq"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.qq, `已复制 QQ 号 ${activeLead.qq}`)"
              >QQ：{{ activeLead.qq }} 复制</button>
              <button
                type="button"
                class="fp-contact-btn"
                @click="copyNickname(activeLead)"
              >复制账号名</button>
            </div>

            <!-- 未税报价自动折算 13% 专票提醒 -->
            <div v-if="activeLead.priceMode === '未税' && activeLead.quoteAmount" class="fp-tax-warn-bar small">
              <b>含税提醒：</b>对方初报为「未税/裸价」，按 13% 专票折算真实含税底价约
              <b>¥{{ (activeLead.taxIncludedEst || Math.round(Number(activeLead.quoteAmount) * 1.13)).toLocaleString('zh-CN') }}{{ activeLead.quoteUnit || '元/台/月' }}</b>，谈单前务必确认是否含电费与跨机互联。
            </div>

            <!-- 红黄灯、配置自洽、异常价与工商规模偏差排雷预警条 -->
            <div
              v-if="activeUpstreamLiveRiskFlags.length"
              :class="['fp-risk-alert-bar', 'small', activeUpstreamLiveRiskLevel === 'red' ? 'is-red' : 'is-yellow']"
            >
              <b>{{ activeUpstreamLiveRiskLevel === 'red' ? '排雷红灯（高危/配置或规模矛盾）：' : '排雷黄灯（需重点核验）：' }}</b>
              <span>{{ activeUpstreamLiveRiskFlags.join('；') }}</span>
            </div>

            <!-- 4 项全包口径 + 实时折算真实全包月价（仅内部可见） -->
            <div v-if="state.role === 'boss' && activeUpstreamAllInCalc.valid" class="fp-allin-calc-bar small">
              <div class="fp-allin-calc-main">
                <span>
                  <b>折算全包月价（{{ activeUpstreamAllInCalc.regionZone }}）：</b>
                  <b class="fp-allin-num">¥{{ activeUpstreamAllInCalc.allInMonthly.toLocaleString('zh-CN') }} / 台 / 月</b>
                </span>
                <span v-if="activeUpstreamAllInCalc.refRange" class="tag teal">
                  行情参考 ¥{{ (activeUpstreamAllInCalc.refRange[0] / 10000).toFixed(1) }}~{{ (activeUpstreamAllInCalc.refRange[1] / 10000).toFixed(1) }}万（{{ activeUpstreamAllInCalc.queriedAt }}）
                </span>
              </div>
              <div v-if="activeUpstreamAllInCalc.unitConverted || activeUpstreamAllInCalc.additions.length" class="muted">
                <template v-if="activeUpstreamAllInCalc.unitConverted">单位折算：{{ activeUpstreamAllInCalc.unitConversionNote }}<template v-if="activeUpstreamAllInCalc.additions.length">；</template></template>
                <template v-if="activeUpstreamAllInCalc.additions.length">按当前未勾选口径补齐：{{ activeUpstreamAllInCalc.additions.map((a) => `+${a.label} ¥${a.amount.toLocaleString('zh-CN')}`).join(' · ') }}</template>
              </div>
              <div v-else class="muted">四项全包口径已齐全（13%专票 + 电费 + IB + 运维）</div>
            </div>

            <!-- 清仓急出 / 降价追踪 / 多渠道汇总 / 内部联动 -->
            <div
              v-if="activeLead.isClearance || activeLead.priceDropInfo?.dropAmount > 0 || (Array.isArray(activeLead.signalChannels) && activeLead.signalChannels.length >= 2) || activeLead.matchedLibraryName || activeUpstreamMatchedDemands.length || (state.role === 'boss' && activeUpstreamPriceBand.ready)"
              class="fp-linkage-bar small"
            >
              <span v-if="activeLead.priceDropInfo?.dropAmount > 0" class="tag teal">
                ↓ 较上次降价 ¥{{ activeLead.priceDropInfo.dropAmount.toLocaleString('zh-CN') }}/台/月（-{{ activeLead.priceDropInfo.dropPct }}%）
              </span>
              <span v-if="Array.isArray(activeLead.signalChannels) && activeLead.signalChannels.length >= 2" class="tag blue">
                多渠道命中：{{ activeLead.signalChannels.join(' / ') }}
              </span>
              <span v-if="activeLead.matchedLibraryName" class="tag gray">
                库内已有：{{ activeLead.matchedLibraryName }}
              </span>
              <span v-if="activeLead.isClearance" class="tag red">清仓 / 急租信号</span>
              <span v-if="state.role === 'boss' && activeUpstreamPriceBand.ready" class="tag teal">
                内部行情参考（{{ activeUpstreamPriceBand.sampleCount }}条）：¥{{ activeUpstreamPriceBand.p25.toLocaleString('zh-CN') }} ~ ¥{{ activeUpstreamPriceBand.p75.toLocaleString('zh-CN') }}/台/月
              </span>
              <template v-if="activeUpstreamMatchedDemands.length">
                <span class="muted">库里正缺该卡：</span>
                <button
                  v-for="md in activeUpstreamMatchedDemands"
                  :key="md.id"
                  type="button"
                  :class="['chip-btn', { 'fp-match-warn-chip': md.qtyMismatch || md.regionMismatch || md.dateConflict }]"
                  @click="$emit('navigate', 'demand-detail', md.id)"
                >
                  {{ md.customerName }}<template v-if="md.machineCount">（{{ md.machineCount }}台）</template><template v-if="md.hints && md.hints.length"> · {{ md.hints.join(' / ') }}</template> ↗
                </button>
              </template>
            </div>

            <!-- 4 项全包口径 + 手数 + 现货/远期 1 行快捷勾选核验 -->
            <div class="fp-allin-bar small">
              <span class="muted">全包核验：</span>
              <button
                type="button"
                :class="['fp-check-pill', { active: activeLead.allInFlags?.tax }]"
                @click="toggleUpstreamAllInFlag('tax')"
              >{{ activeLead.allInFlags?.tax ? '✓' : '+' }} 含13%专票</button>
              <button
                type="button"
                :class="['fp-check-pill', { active: activeLead.allInFlags?.power }]"
                @click="toggleUpstreamAllInFlag('power')"
              >{{ activeLead.allInFlags?.power ? '✓' : '+' }} 含电费</button>
              <button
                type="button"
                :class="['fp-check-pill', { active: activeLead.allInFlags?.ib }]"
                @click="toggleUpstreamAllInFlag('ib')"
              >{{ activeLead.allInFlags?.ib ? '✓' : '+' }} 含IB互联</button>
              <button
                type="button"
                :class="['fp-check-pill', { active: activeLead.allInFlags?.ops }]"
                @click="toggleUpstreamAllInFlag('ops')"
              >{{ activeLead.allInFlags?.ops ? '✓' : '+' }} 含运维</button>
              <select
                class="select fp-mini-select"
                :value="activeLead.handTier || '未知'"
                aria-label="核验手数"
                @change="updateUpstreamQuickField('handTier', $event.target.value)"
              >
                <option value="未知">手数：未知</option>
                <option value="一手">一手直签</option>
                <option value="二手">二手核心渠</option>
                <option value="三手">三手转介</option>
              </select>
              <select
                class="select fp-mini-select"
                :value="activeLead.deliveryType || '现货'"
                aria-label="交付状态"
                @change="updateUpstreamQuickField('deliveryType', $event.target.value)"
              >
                <option value="现货">现货可排期</option>
                <option value="远期期货">远期期货</option>
              </select>
              <select
                class="select fp-mini-select"
                :value="activeLead.assetOwnership || '待确认'"
                aria-label="机器产权归属"
                @change="updateUpstreamQuickField('assetOwnership', $event.target.value)"
              >
                <option value="待确认">产权：待确认</option>
                <option value="自有">产权：自有</option>
                <option value="融资租赁">产权：融资租赁</option>
              </select>
            </div>

            <!-- 企业路径一键核验工商/牌照/中登网抵押 + 参保人数交叉防吹牛（0爬虫合规核验） -->
            <div v-if="activeUpstreamCorpLinks.length" class="fp-corp-verify-row small">
              <span class="muted">企业核验：</span>
              <a
                v-for="lk in activeUpstreamCorpLinks"
                :key="lk.id"
                :href="lk.url"
                target="_blank"
                rel="noopener noreferrer"
                class="fp-lookup-btn"
              >{{ lk.label }} ↗</a>
              <span class="fp-corp-scale-inputs">
                <input
                  type="number"
                  min="0"
                  class="input fp-tiny-num"
                  placeholder="参保人数"
                  :value="activeLead.insuredCount || ''"
                  title="填入企查查看到的参保人数，自动比对宣称规模防空壳"
                  @change="updateUpstreamQuickField('insuredCount', $event.target.value)"
                />
                <input
                  type="number"
                  min="0"
                  class="input fp-tiny-num"
                  placeholder="宣称总卡数"
                  :value="activeLead.claimedCards || activeLead.totalCards || ''"
                  title="对方宣称的总卡数，与参保人数偏差超10倍亮红灯"
                  @change="updateUpstreamQuickField('claimedCards', $event.target.value)"
                />
              </span>
            </div>

            <!-- 缺电话/邮箱或四无联系方式时：1 行快速补录（补到任意 1 项自动回原队列） -->
            <form v-if="leadContactTier(activeLead) < 2" class="fp-quick-contact-bar" @submit.prevent="saveQuickContact">
              <span class="small muted">{{ leadContactTier(activeLead) === 0 ? '待补联系方式（补任一项回主队列）：' : '补录电话 / 邮箱 / QQ：' }}</span>
              <input v-model="quickPhoneDraft" class="input fp-quick-phone-input" placeholder="手机号 / 座机" />
              <input v-model="quickEmailDraft" class="input fp-quick-phone-input" placeholder="邮箱" />
              <input v-model="quickWechatDraft" class="input fp-quick-phone-input" placeholder="微信号" />
              <input v-model="quickQqDraft" class="input fp-quick-phone-input" placeholder="QQ 号" />
              <button type="submit" class="btn btn-sm btn-pri" :disabled="!quickPhoneDraft.trim() && !quickEmailDraft.trim() && !quickWechatDraft.trim() && !quickQqDraft.trim()">保存</button>
            </form>

            <!-- 原帖 / 评论摘录 -->
            <div class="fp-detail-quote-box">
              <p class="fp-lead-quote">{{ activeLead.rawText || activeLead.summary }}</p>
              <div v-if="activeLead.reasonWhyReal" class="fp-lead-reason small">
                分级依据：{{ activeLead.reasonWhyReal }}
              </div>
              <div v-if="activeLead.note" class="fp-lead-note-line small">
                <b>最新备注：</b>{{ activeLead.note }}
              </div>
            </div>

            <!-- 可展开：修改上游机房信息 -->
            <form v-if="showEditLead" class="fp-edit-lead-box" @submit.prevent="submitEditLead">
              <div class="fp-edit-grid-4">
                <label class="field">
                  <span>机房 / 对接人名称 *</span>
                  <input v-model="editLeadForm.nickname" class="input" required />
                </label>
                <label class="field">
                  <span>主力卡型</span>
                  <input v-model="editLeadForm.modelText" class="input" placeholder="如：H200 8卡整机" />
                </label>
                <label class="field">
                  <span>空机台数</span>
                  <input v-model="editLeadForm.machineCount" type="number" min="0" step="1" class="input" placeholder="台" />
                </label>
                <label class="field">
                  <span>机房所在城市</span>
                  <input v-model="editLeadForm.regionHint" class="input" placeholder="如：庆阳 / 杭州 / 贵安" />
                </label>
              </div>
              <div class="fp-edit-grid-4">
                <label class="field">
                  <span>初报单价（元）</span>
                  <input v-model="editLeadForm.quoteAmount" type="number" min="0" step="100" class="input" placeholder="如 65000" />
                </label>
                <label class="field">
                  <span>税费口径</span>
                  <select v-model="editLeadForm.priceMode" class="select">
                    <option value="">待确认</option>
                    <option value="含税">含税（可开专票）</option>
                    <option value="未税">未税（需折13%专票）</option>
                  </select>
                </label>
                <label class="field">
                  <span>电话</span>
                  <input v-model="editLeadForm.phone" class="input" placeholder="手机号或座机" />
                </label>
                <label class="field">
                  <span>微信号</span>
                  <input v-model="editLeadForm.wechat" class="input" placeholder="微信号" />
                </label>
              </div>
              <div class="fp-form-row-2">
                <label class="field">
                  <span>联系邮箱</span>
                  <input v-model="editLeadForm.email" class="input" placeholder="邮箱（选填）" />
                </label>
                <label class="field">
                  <span>QQ 号</span>
                  <input v-model="editLeadForm.qq" class="input" placeholder="QQ 号（选填）" />
                </label>
              </div>
              <div class="fp-edit-actions">
                <button type="button" class="btn btn-sm" @click="showEditLead = false">取消</button>
                <button type="submit" class="btn btn-sm btn-pri">保存修改</button>
              </div>
            </form>

            <!-- ② 核一手 + 问含税底价 3 角度一键复制话术 -->
            <div class="fp-checklist-strip small">
              <b>核验上游必问 3 件事：</b>
              <span v-for="(tip, idx) in upstreamOutreachPack.checklist" :key="idx" class="fp-check-item">
                {{ idx + 1 }}. {{ tip }}
              </span>
            </div>

            <div class="fp-script-box">
              <div class="fp-script-head">
                <div>
                  <strong>{{ upstreamOutreachPack.title }}</strong>
                  <span class="tag teal" style="margin-left:6px">{{ upstreamOutreachPack.badge }}</span>
                </div>
                <div class="fp-inline-btns">
                  <button
                    type="button"
                    class="btn btn-sm btn-pri"
                    @click="copyOutreachAndMark(upstreamOutreachPack.text, `已复制「${upstreamOutreachPack.activeAngle.label}」核验话术`)"
                  >复制话术并标已联系</button>
                </div>
              </div>
              <div class="fp-angle-tabs">
                <button
                  v-for="(ang, idx) in upstreamOutreachPack.angles"
                  :key="ang.id"
                  type="button"
                  :class="['mini-seg-btn', { active: outreachVariant === idx }]"
                  @click="outreachVariant = idx"
                >{{ ang.label }}</button>
              </div>
              <div class="fp-script-body pre-wrap">{{ upstreamOutreachPack.text }}</div>
              <div class="small muted">复制后直接发对方微信/私信，自动标为已联系并约 2 天后回访</div>
            </div>

            <!-- 跟进备注与回访提醒 -->
            <div class="fp-followup-box">
              <div class="fp-followup-head">
                <strong>核验备注 & 下次回访</strong>
                <span class="small muted">设好日期后会自动出现在「工作台」提醒你跟进</span>
              </div>
              <div class="fp-followup-form">
                <input
                  v-model="noteDraft.text"
                  class="input fp-note-input"
                  placeholder="记一句核验结论，如：确认是一手自持机房，8卡H200含13%专票底价 6.6w/台/月，可约看机"
                  @keydown.enter.prevent="submitFollowNote"
                />
                <div class="fp-followup-date-row">
                  <span class="small muted">下次回访：</span>
                  <DatePicker v-model="noteDraft.nextFollowAt" :compact="true" preset="followup" style="width:148px" aria-label="下次回访日期" />
                  <button
                    v-for="preset in followPresets"
                    :key="preset.key"
                    type="button"
                    :class="['qv-pill', { active: noteDraft.nextFollowAt === preset.date }]"
                    style="padding:3px 10px;font-size:12px"
                    @click="noteDraft.nextFollowAt = preset.date"
                  >{{ preset.label }}</button>
                  <button type="button" class="btn btn-sm btn-pri" style="margin-left:auto" @click="submitFollowNote">保存备注</button>
                </div>
              </div>
              <div v-if="activeLead.followLogs && activeLead.followLogs.length" class="fp-follow-log-list">
                <div v-for="log in activeLead.followLogs.slice(0, 5)" :key="log.id" class="fp-follow-log-item small">
                  <span class="tag gray">{{ log.date }}</span>
                  <span>{{ log.text }}</span>
                </div>
              </div>
            </div>

            <!-- 折叠式：通用拆穿三件套 + 纯居间 5 大防跳单/履约避坑与一键复制条款 -->
            <details class="fp-pitfall-drawer">
              <summary class="fp-pitfall-summary small">
                <span><b>防跳单与机房履约 5 大核验 + 必写条款模板</b>（点开一键复制，签约前须经律师审核）</span>
                <span class="muted">展开 ▾</span>
              </summary>
              <div class="fp-pitfall-body">
                <div class="fp-trio-box small">
                  <b>验真必传三件套：</b>
                  <span v-for="(item, idx) in UPSTREAM_VERIFY_TRIO" :key="idx">{{ idx + 1 }}. {{ item }}</span>
                </div>
                <div class="fp-pitfall-list">
                  <div v-for="pit in BROKERAGE_ANTI_PITFALL_PLAYBOOK" :key="pit.id" class="fp-pitfall-item">
                    <div class="fp-pitfall-top">
                      <strong>{{ pit.title }}</strong>
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click="copyText(pit.clause, `已复制「${pit.title}」参考防坑条款`)"
                      >复制防坑条款</button>
                    </div>
                    <div class="small muted">核验动作：{{ pit.checkAction }}</div>
                    <div class="small fp-pitfall-clause">{{ pit.clause }}</div>
                  </div>
                </div>
              </div>
            </details>

            <!-- ③ 聊实后明确 3 路分流操作栏（柔和吸底，长页随时一键决策） -->
            <div class="fp-detail-foot is-sticky-upstream">
              <div class="fp-upstream-route-btns">
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="openConvertResourceModal(activeLead)"
                >转入正式货源库 →</button>
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="btn btn-sm"
                  @click="saveLeadAsUpstreamPeer(activeLead)"
                >存为上游合作同行</button>
                <button
                  v-if="publicProjectsEnabled"
                  type="button"
                  class="btn btn-sm"
                  @click="openLinkSocialModal(activeLead)"
                >归入公开项目</button>
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="fp-bad-lead-btn"
                  @click="openFeedbackModal(activeLead, 'lead')"
                >✕ 不靠谱 · 永久拉黑</button>
              </div>
              <div class="fp-lead-state-btns">
                <button
                  v-if="activeLead.status === 'fresh'"
                  type="button"
                  class="link-button small"
                  @click="markLeadContactedQuick(activeLead)"
                >标为已联系</button>
                <button
                  v-if="activeLead.status === 'contacted'"
                  type="button"
                  class="link-button small"
                  @click="markLeadStatus(activeLead, 'fresh', `已将「${activeLead.nickname}」放回待核验`)"
                >放回待核验</button>
                <button
                  type="button"
                  class="link-button small"
                  title="仅删除此条线索，不加入黑名单"
                  @click="removeLeadQuick(activeLead)"
                >删除</button>
              </div>
            </div>
          </section>

          <!-- ===== 右列 B：下游客户跟进台（保留全部成熟能力） ===== -->
          <section v-else-if="activeLead" class="card fp-detail-card">
            <!-- 买家核心档案头 -->
            <div class="fp-detail-head">
              <div class="fp-detail-title-block">
                <div class="fp-detail-badges">
                  <span class="tag" :class="leadIdentity(activeLead).categoryColor">
                    {{ leadIdentity(activeLead).categoryLabel }}
                  </span>
                  <span class="tag" :class="leadIdentity(activeLead).reachColor">
                    {{ leadIdentity(activeLead).reachLabel }}
                  </span>
                  <span v-if="activeLead.isDemo" class="tag gray">样例体验</span>
                  <span v-if="activeLead.needLevel === 'high'" class="tag teal">高意向</span>
                  <span v-if="activeLead.deadline" :class="['tag', activeLead.isExpired ? 'gray' : (activeLead.daysLeft <= 3 ? 'red' : 'amber')]">
                    {{ activeLead.isExpired ? `已截止 ${activeLead.deadline}` : `报价截止 ${activeLead.deadline}${activeLead.daysLeft != null ? `（剩${activeLead.daysLeft}天）` : ''}` }}
                  </span>
                </div>
                <h2 class="fp-detail-name">{{ activeLead.nickname }}</h2>
                <div class="small muted">
                  {{ activeLead.postTitle && activeLead.postTitle !== activeLead.nickname ? `来源：${activeLead.postTitle}` : '' }}
                  {{ activeLead.buyerUnit && activeLead.buyerUnit !== activeLead.nickname ? ` · 采购业主：${activeLead.buyerUnit}` : '' }}
                  {{ activeLead.agentName ? ` · 代理：${activeLead.agentName}` : '' }}
                  {{ activeLead.metaTime ? ` · ${activeLead.metaTime}` : '' }}
                  {{ activeLead.contactedAt ? ` · 已联系 ${activeLead.contactedAt.slice(5)}` : '' }}
                </div>
              </div>

              <div class="fp-inline-btns">
                <a
                  v-if="activeLead.sourceUrl"
                  :href="activeLead.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-sm"
                >{{ outreachPack.playbookMode === 'social_comment' ? '打开原帖 ↗' : '查看原公告 ↗' }}</a>
                <button
                  type="button"
                  :class="['btn', 'btn-sm', showEditLead ? 'btn-pri' : '']"
                  @click="toggleEditLead"
                >{{ showEditLead ? '收起修改' : '改信息' }}</button>
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="openConvertModal(activeLead)"
                >转入正式需求 →</button>
                <button
                  v-else-if="activeLead.convertedDemandId"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="$emit('navigate', 'demand-detail', activeLead.convertedDemandId)"
                >查看正式需求 →</button>
                <button
                  v-if="publicProjectsEnabled"
                  type="button"
                  class="btn btn-sm"
                  @click="openLinkSocialModal(activeLead)"
                >归入公开项目</button>
              </div>
            </div>

            <!-- 关键参数与一键复制联系方式条 -->
            <div class="fp-detail-specs">
              <span class="fp-spec-pill"><b>{{ activeLead.modelText || '待确认卡型' }}</b></span>
              <span v-if="activeLead.machineCount" class="fp-spec-pill">{{ activeLead.machineCount }} 台</span>
              <span v-else-if="activeLead.totalCards" class="fp-spec-pill">{{ activeLead.totalCards }} 卡</span>
              <span v-if="activeLead.rentMonths" class="fp-spec-pill">租 {{ activeLead.rentMonths }} 个月</span>
              <span v-if="activeLead.budget" class="fp-spec-pill budget">预算 ¥{{ Number(activeLead.budget).toLocaleString('zh-CN') }}</span>

              <button
                v-if="activeLead.phone"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.phone, `已复制电话 ${activeLead.phone}`)"
              >电话：{{ activeLead.phone }} 复制</button>
              <button
                v-if="activeLead.wechat"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.wechat, `已复制微信号 ${activeLead.wechat}`)"
              >微信：{{ activeLead.wechat }} 复制</button>
              <button
                v-if="activeLead.email"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.email, `已复制邮箱 ${activeLead.email}`)"
              >邮箱：{{ activeLead.email }} 复制</button>
              <button
                v-if="activeLead.qq"
                type="button"
                class="fp-contact-btn"
                @click="copyText(activeLead.qq, `已复制 QQ 号 ${activeLead.qq}`)"
              >QQ：{{ activeLead.qq }} 复制</button>
              <button
                v-if="activeLead.email"
                type="button"
                class="btn btn-sm btn-pri-soft"
                :disabled="mailDraftingLead"
                @click="draftColdEmailForLead(activeLead)"
              >{{ mailDraftingLead ? 'AI 写信中…' : 'AI 写冷邮件' }}</button>
              <button
                v-if="outreachPack.playbookMode === 'social_comment'"
                type="button"
                class="fp-contact-btn"
                @click="copyNickname(activeLead)"
              >复制昵称搜主页</button>
            </div>

            <!-- 实名招采单位 / 中标集成商 / 算力券企业缺电话时：10 秒查号跳板 + 免开表单 1 秒回填 -->
            <div
              v-if="(outreachPack.playbookMode === 'enterprise_b2b' || outreachPack.playbookMode === 'tender_bid') && outreachPack.lookupLinks.length && !activeLead.phone"
              class="fp-lookup-bridge"
            >
              <div class="fp-lookup-links">
                <span class="small"><b>找采购电话：</b></span>
                <a
                  v-for="lk in outreachPack.lookupLinks"
                  :key="lk.id"
                  :href="lk.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="fp-lookup-btn"
                >{{ lk.label }} ↗</a>
              </div>
              <form class="fp-quick-phone-form" @submit.prevent="saveQuickPhone">
                <input
                  v-model="quickPhoneDraft"
                  class="input fp-quick-phone-input"
                  placeholder="查到手机号/座机贴这里保存"
                />
                <button type="submit" class="btn btn-sm btn-pri" :disabled="!quickPhoneDraft.trim()">保存电话</button>
              </form>
            </div>

            <!-- 下游线索缺全部联系方式时：1 行快速补录（补到任一项自动回待联系/已联系） -->
            <form v-if="leadContactTier(activeLead) === 0" class="fp-quick-contact-bar" @submit.prevent="saveQuickContact">
              <span class="small muted">待补联系方式（补任一项回主队列）：</span>
              <input v-model="quickPhoneDraft" class="input fp-quick-phone-input" placeholder="手机号 / 座机" />
              <input v-model="quickEmailDraft" class="input fp-quick-phone-input" placeholder="邮箱" />
              <input v-model="quickWechatDraft" class="input fp-quick-phone-input" placeholder="微信号" />
              <input v-model="quickQqDraft" class="input fp-quick-phone-input" placeholder="QQ 号" />
              <button type="submit" class="btn btn-sm btn-pri" :disabled="!quickPhoneDraft.trim() && !quickEmailDraft.trim() && !quickWechatDraft.trim() && !quickQqDraft.trim()">保存</button>
            </form>

            <!-- 一句话 Why Now 今日破冰理由条 + 货源自动撮合/防跳单调货条 -->
            <div v-if="activeLead.whyNowHook" class="fp-why-now-bar small">
              <span class="tag teal">今日破冰理由</span>
              <span>{{ activeLead.whyNowHook }}</span>
              <span v-if="activeLead.contactSource" class="muted">（来源：{{ activeLead.contactSource }}）</span>
            </div>

            <!-- 原文与判真依据 -->
            <div class="fp-detail-quote-box">
              <p class="fp-lead-quote">{{ activeLead.rawText || activeLead.summary }}</p>
              <div v-if="activeLead.reasonWhyReal && activeLead.reasonWhyReal !== activeLead.whyNowHook" class="fp-lead-reason small">
                判真依据：{{ activeLead.reasonWhyReal }}
              </div>
              <div v-if="activeLead.note" class="fp-lead-note-line small">
                <b>最新备注：</b>{{ activeLead.note }}
              </div>
            </div>

            <!-- 可展开：修改买家识别信息 -->
            <form v-if="showEditLead" class="fp-edit-lead-box" @submit.prevent="submitEditLead">
              <div class="fp-edit-grid-4">
                <label class="field">
                  <span>买家称呼 *</span>
                  <input v-model="editLeadForm.nickname" class="input" required />
                </label>
                <label class="field">
                  <span>意向卡型</span>
                  <input v-model="editLeadForm.modelText" class="input" placeholder="如：H200 8卡整机" />
                </label>
                <label class="field">
                  <span>台数</span>
                  <input v-model="editLeadForm.machineCount" type="number" min="0" step="1" class="input" placeholder="台" />
                </label>
                <label class="field">
                  <span>租期（月）</span>
                  <input v-model="editLeadForm.rentMonths" type="number" min="0" step="1" class="input" placeholder="月" />
                </label>
              </div>
              <div class="fp-edit-grid-4">
                <label class="field">
                  <span>月预算（元）</span>
                  <input v-model="editLeadForm.budget" type="number" min="0" step="100" class="input" placeholder="如 180000" />
                </label>
                <label class="field">
                  <span>联系人姓名</span>
                  <input v-model="editLeadForm.contactName" class="input" placeholder="选填" />
                </label>
                <label class="field">
                  <span>电话</span>
                  <input v-model="editLeadForm.phone" class="input" placeholder="手机号或座机" />
                </label>
                <label class="field">
                  <span>微信号 / 邮箱 / QQ</span>
                  <div style="display:flex;gap:6px">
                    <input v-model="editLeadForm.wechat" class="input" placeholder="微信号" />
                    <input v-model="editLeadForm.email" class="input" placeholder="邮箱" />
                    <input v-model="editLeadForm.qq" class="input" placeholder="QQ号" />
                  </div>
                </label>
              </div>
              <div class="fp-edit-actions">
                <button type="button" class="btn btn-sm" @click="showEditLead = false">取消</button>
                <button type="submit" class="btn btn-sm btn-pri">保存修改（同步刷新话术）</button>
              </div>
            </form>

            <!-- 机房胶囊快切 + 库里没货时一键防跳单上游调货单 -->
            <div class="fp-res-capsules">
              <span v-if="activeInventoryMatch.matched" class="tag teal">{{ activeInventoryMatch.badge }}</span>
              <span v-else class="tag amber">库里暂无同卡型现货</span>
              <span class="small muted">配自家货源（点一下刷新话术）：</span>
              <button
                v-for="res in candidateResources"
                :key="res.id"
                type="button"
                :class="['chip-btn', { 'chip-active': selectedResourceId === res.id }]"
                @click="selectedResourceId = res.id"
              >
                {{ res.modelText || res.model }} · {{ shortRegion(res.region) }}（{{ res.rentableMachines || 0 }}台）
              </button>
              <button
                v-if="!activeInventoryMatch.matched"
                type="button"
                class="btn btn-sm fp-sourcing-btn"
                title="自动抹掉客户公司名和联系方式，直接发上游机房群调货防跳单"
                @click="copyAntiBypassSourcing(activeLead)"
              >复制防跳单调货单</button>
              <span v-if="!candidateResources.length" class="small muted">货源库暂无在架机器，已按通用口吻生成</span>
            </div>

            <!-- 政企核标 / 企业合作电话必问要点条 -->
            <div v-if="outreachPack.checklist && outreachPack.checklist.length" class="fp-checklist-strip small">
              <b>沟通前必对 3 件事：</b>
              <span v-for="(tip, idx) in outreachPack.checklist" :key="idx" class="fp-check-item">
                {{ idx + 1 }}. {{ tip }}
              </span>
            </div>

            <!-- 按客户身份自动切换的两步实战联系话术 -->
            <div class="fp-outreach-grid">
              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>{{ outreachPack.step1.title }}</strong>
                    <span class="tag teal" style="margin-left:6px">{{ outreachPack.step1.badge }}</span>
                  </div>
                  <div class="fp-inline-btns">
                    <button
                      v-if="outreachPack.step1.angles && outreachPack.step1.angles.length > 1"
                      type="button"
                      class="btn btn-sm"
                      @click="cycleVariant"
                    >换个切入点</button>
                    <button
                      type="button"
                      class="btn btn-sm btn-pri"
                      @click="copyOutreachAndMark(outreachPack.step1.text, `已复制「${outreachPack.step1.title.replace(/^[①②]\s*/, '')}」`)"
                    >{{ step1CopyLabel }}</button>
                  </div>
                </div>
                <div v-if="outreachPack.step1.angles && outreachPack.step1.angles.length > 1" class="fp-angle-tabs">
                  <button
                    v-for="(ang, idx) in outreachPack.step1.angles"
                    :key="ang.id"
                    type="button"
                    :class="['mini-seg-btn', { active: outreachPack.step1.activeIdx === idx }]"
                    @click="outreachVariant = idx"
                  >{{ ang.label }}</button>
                </div>
                <div class="fp-script-body pre-wrap">{{ outreachPack.step1.text }}</div>
                <div class="small muted">{{ outreachPack.step1.hint }}</div>
              </div>

              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>{{ outreachPack.step2.title }}</strong>
                    <span class="tag blue" style="margin-left:6px">{{ outreachPack.step2.badge }}</span>
                  </div>
                  <button
                    type="button"
                    class="btn btn-sm btn-pri"
                    @click="copyOutreachAndMark(outreachPack.step2.text, '已复制参考报价方案')"
                  >复制报价方案</button>
                </div>
                <div class="fp-script-body pre-wrap">{{ outreachPack.step2.text }}</div>
                <div v-if="outreachPack.internalHint && state.role === 'boss'" class="fp-boss-hint small">
                  内部核算（仅自己可见）：对应「{{ outreachPack.internalHint.supplierName }}」底价 ¥{{ outreachPack.internalHint.basePrice.toLocaleString('zh-CN') }}，预估单台月差价约 ¥{{ outreachPack.internalHint.estMonthlySpread.toLocaleString('zh-CN') }}+
                </div>
                <div v-else class="small muted">已自动隐藏上游机房名称与内部拿货底价</div>
              </div>
            </div>

            <!-- 跟进备注与回访提醒 -->
            <div class="fp-followup-box">
              <div class="fp-followup-head">
                <strong>跟进记录 & 下次回访提醒</strong>
                <span class="small muted">设好日期后会自动出现在「工作台」提醒你回访</span>
              </div>
              <div class="fp-followup-form">
                <input
                  v-model="noteDraft.text"
                  class="input fp-note-input"
                  placeholder="记一句进展（可选），如：已电话确认配置，对方约明天上午发标书"
                  @keydown.enter.prevent="submitFollowNote"
                />
                <div class="fp-followup-date-row">
                  <span class="small muted">下次回访：</span>
                  <DatePicker v-model="noteDraft.nextFollowAt" :compact="true" preset="followup" style="width:148px" aria-label="下次回访日期" />
                  <button
                    v-for="preset in followPresets"
                    :key="preset.key"
                    type="button"
                    :class="['qv-pill', { active: noteDraft.nextFollowAt === preset.date }]"
                    style="padding:3px 10px;font-size:12px"
                    @click="noteDraft.nextFollowAt = preset.date"
                  >{{ preset.label }}</button>
                  <button type="button" class="btn btn-sm btn-pri" style="margin-left:auto" @click="submitFollowNote">保存跟进</button>
                </div>
              </div>
              <div v-if="activeLead.followLogs && activeLead.followLogs.length" class="fp-follow-log-list">
                <div v-for="log in activeLead.followLogs.slice(0, 5)" :key="log.id" class="fp-follow-log-item small">
                  <span class="tag gray">{{ log.date }}</span>
                  <span>{{ log.text }}</span>
                </div>
              </div>
            </div>

            <!-- 底部状态操作（柔和吸底，长页随时一键决策） -->
            <div class="fp-detail-foot is-sticky-upstream">
              <span class="small muted">复制任意话术后自动标为已联系并约 2 天后回访</span>
              <div class="fp-lead-state-btns">
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="fp-bad-lead-btn"
                  @click="openFeedbackModal(activeLead, 'lead')"
                >✕ 这不是真客户</button>
                <button
                  v-if="activeLead.status === 'fresh'"
                  type="button"
                  class="link-button small"
                  @click="markLeadContactedQuick(activeLead)"
                >标为已联系</button>
                <button
                  v-if="activeLead.status !== 'archived' && activeLead.status !== 'converted'"
                  type="button"
                  class="link-button small muted"
                  @click="markLeadStatus(activeLead, 'archived', `已归档「${activeLead.nickname}」`)"
                >暂不跟进（归档）</button>
                <button
                  v-if="activeLead.status === 'archived' || activeLead.status === 'contacted'"
                  type="button"
                  class="link-button small"
                  @click="markLeadStatus(activeLead, 'fresh', `已将「${activeLead.nickname}」放回待联系`)"
                >放回待联系</button>
                <button
                  v-if="activeLead._effectiveStatus === 'archived'"
                  type="button"
                  class="link-button small muted"
                  @click="removeLeadQuick(activeLead)"
                >彻底删除</button>
              </div>
            </div>
          </section>

          <section v-else class="card fp-detail-empty">
            <strong>{{ activeTrack === 'upstream' ? '点选任意一家上游机房' : '点选任意一位下游买家' }}</strong>
            <p class="small muted">
              {{ activeTrack === 'upstream'
                ? '选中后这里会自动显示机房卡型、含税底价折算提醒、3 套核验一手与底价话术，以及一键转正式货源库/合作同行按钮。'
                : '选中后这里会自动显示对方的采购预算、一键复制电话、现成回复话术与转正式需求按钮。' }}
            </p>
          </section>
        </div>
      </div>
    </div>

    <!-- ==================== 页签 1.5（独立功能开关控制）：全国公开算力项目拓客 ==================== -->
    <PublicProjectsChannel
      v-else-if="activeTab === 'public_projects' && publicProjectsEnabled"
      :state="state"
      :api="api"
      @notify="(msg) => emit('notify', msg)"
    />

    <!-- ==================== 页签 2（通过「更多工具」进入）：小红书钓鱼出图 ==================== -->
    <div v-else-if="activeTab === 'xhs'" class="fp-xhs-wrap">
      <div class="fp-xhs-back-bar">
        <button type="button" class="btn btn-sm" @click="activeTab = 'cockpit'">← 返回找客鱼塘</button>
        <span class="small muted">小红书钓鱼出图工具 · 自动隐去上游机房名称与内部拿货底价</span>
      </div>
      <!-- 第 1 步：挑一批好货 -->
      <section class="card fp-step-card">
        <div class="fp-step-head">
          <div class="fp-step-title-row">
            <span class="fp-step-num">1</span>
            <div>
              <strong class="fp-step-title">点选一批手头好货，自动填好宣传词</strong>
              <p class="fp-step-sub">优先帮你挑出 15 天内即将到期空出来的在租机器和现货；自动隐去机房真名与拿货底价</p>
            </div>
          </div>
          <span class="small muted">共 {{ xhsSources.length }} 批好货可选</span>
        </div>

        <div v-if="xhsSources.length" class="fp-xhs-rec-row">
          <button
            v-for="src in xhsSources"
            :key="src.id"
            type="button"
            :class="['fp-xhs-source-pill', { active: selectedXhsSourceId === src.id }]"
            @click="applyXhsSource(src)"
          >
            <div class="fp-xhs-source-top">
              <span class="tag" :class="src.sourceType === 'expiring_lease' ? 'amber' : 'teal'">{{ src.badge }}</span>
              <strong>{{ src.modelText }}</strong>
              <span v-if="xhsSourceRepeatLabel(src.id)" class="fp-xhs-pub-tag">{{ xhsSourceRepeatLabel(src.id) }}</span>
            </div>
            <div class="small muted">{{ src.regionNode }} · {{ src.machines }} 台 · {{ src.invoiceType }}</div>
          </button>
        </div>
        <div v-else class="small muted">货源库里暂无在架机器，也可以直接在下方手动填写标题和要点生成高清配图。</div>
      </section>

      <!-- 下方双栏：左第 2 步封面图预览导出，右第 3 步标题正文与防限流自检 -->
      <div class="fp-xhs-grid">
        <!-- 左栏：第 2 步 -->
        <section class="card fp-step-card fp-canvas-panel">
          <div class="fp-step-head">
            <div class="fp-step-title-row">
              <span class="fp-step-num">2</span>
              <div>
                <strong class="fp-step-title">挑选封面样式并保存配图</strong>
                <p class="fp-step-sub">小红书标准 3:4 高清竖图（1080 × 1440），可直接复制发群或存图发笔记</p>
              </div>
            </div>
          </div>

          <div v-if="currentXhsRepeat.isRepeat" class="fp-xhs-repeat-warn small">
            提示：这批货 {{ currentXhsRepeat.repeatDaysAgo === 0 ? '今天' : `${currentXhsRepeat.repeatDaysAgo} 天前` }}刚用「{{ xhsTemplateLabelMap[xhsTemplate] }}」发过，建议切换上方另一种封面样式或换个推荐标题防重样。
          </div>

          <div class="fp-style-bar">
            <div class="mini-seg fp-tpl-seg" role="tablist" aria-label="版式切换">
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'weekly_quote' }]" @click="switchXhsTemplate('weekly_quote')">本周行情表</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'cloud_vs_monthly' }]" @click="switchXhsTemplate('cloud_vs_monthly')">云按量vs包月</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'voucher_pitfall' }]" @click="switchXhsTemplate('voucher_pitfall')">算力券避坑</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'memo' }]" @click="switchXhsTemplate('memo')">备忘录风</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'saving' }]" @click="switchXhsTemplate('saving')">成本拆解</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'compare' }]" @click="switchXhsTemplate('compare')">报价对比</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'poster' }]" @click="switchXhsTemplate('poster')">大字报</button>
            </div>
            <div class="mini-seg" role="tablist" aria-label="配色切换">
              <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'paper' }]" @click="xhsTheme = 'paper'">清爽白底</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'teal' }]" @click="xhsTheme = 'teal'">深墨青底</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'warm' }]" @click="xhsTheme = 'warm'">暖米纸底</button>
            </div>
          </div>

          <div class="fp-canvas-stage">
            <canvas ref="xhsCanvasRef" width="1080" height="1440" class="fp-xhs-canvas"></canvas>
          </div>

          <div class="fp-canvas-actions">
            <button type="button" class="btn btn-pri fp-main-btn" @click="copyCanvasImage">一键复制高清封面图</button>
            <button type="button" class="btn fp-main-btn" @click="downloadCanvasPng">下载 PNG 图片</button>
            <button type="button" class="btn fp-main-btn" @click="markXhsPublished">记一笔：已发小红书</button>
          </div>
        </section>

        <!-- 右栏：第 3 步 -->
        <section class="card fp-step-card fp-copy-panel">
          <div class="fp-step-head">
            <div class="fp-step-title-row">
              <span class="fp-step-num">3</span>
              <div>
                <strong class="fp-step-title">核对并复制小红书标题与正文</strong>
                <p class="fp-step-sub">改下面任意文字，左侧封面图会实时跟着变；发帖前自动帮你排查平台限流词</p>
              </div>
            </div>
            <button type="button" class="btn btn-pri" @click="copyXhsFullPost">一键复制标题 + 正文</button>
          </div>

          <!-- 双层合规检测条 -->
          <div :class="['fp-compliance-bar', xhsCompliance.isClean ? 'ok' : 'warn']">
            <div class="fp-compliance-left">
              <strong>{{ xhsCompliance.isClean ? '✓ 文案安全通过 · 无敏感承诺词与平台限流词' : `发现 ${xhsCompliance.allHits.length} 处容易限流或违规的词，建议一键替换` }}</strong>
              <div v-if="!xhsCompliance.isClean" class="fp-compliance-tags">
                <span
                  v-for="hit in xhsCompliance.allHits"
                  :key="hit.layer + hit.word"
                  :class="['tag', hit.layer === 'business' ? 'red' : 'amber']"
                >{{ hit.label }}：{{ hit.matched.join('、') }}</span>
              </div>
            </div>
            <button v-if="!xhsCompliance.isClean" type="button" class="btn btn-sm btn-pri" @click="fixAllXhsCopy">一键替换成安全词</button>
          </div>

          <!-- 命中高亮可视化预览 -->
          <div v-if="!xhsCompliance.isClean" class="fp-highlight-preview">
            <template v-for="(seg, idx) in xhsHighlightSegments" :key="idx">
              <mark v-if="seg.layer !== 'normal'" :class="['fp-mark', seg.layer]">{{ seg.text }}</mark>
              <span v-else>{{ seg.text }}</span>
            </template>
          </div>

          <!-- 备选标题胶囊 -->
          <div v-if="xhsTitleCandidates.length" class="fp-title-picks">
            <span class="small muted">一键换标题：</span>
            <button
              v-for="(t, i) in xhsTitleCandidates"
              :key="i"
              type="button"
              class="chip-btn"
              @click="xhsDraft.title = t"
            >推荐标题 {{ i + 1 }}</button>
          </div>

          <div class="fp-form-stack">
            <label class="field">
              <span>小红书笔记标题</span>
              <input v-model="xhsDraft.title" class="input" />
            </label>

            <div class="fp-form-row-2">
              <label class="field">
                <span>图片上的大标题（可回车换行）</span>
                <textarea v-model="xhsDraft.coverTitle" class="textarea" rows="2"></textarea>
              </label>
              <label class="field">
                <span>图片上的副标题</span>
                <textarea v-model="xhsDraft.coverSubtitle" class="textarea" rows="2"></textarea>
              </label>
            </div>

            <label class="field">
              <span>图片上的核心卖点（每行写 1 条，最多显示 5 条）</span>
              <textarea v-model="xhsDraft.bulletsText" class="textarea" rows="4"></textarea>
            </label>

            <label class="field">
              <span>小红书笔记正文（已自动隐去机房名与拿货底价）</span>
              <textarea v-model="xhsDraft.body" class="textarea" rows="7"></textarea>
            </label>
          </div>

          <!-- 最近发布记录（防同一批货短期重复发同款图） -->
          <div v-if="visibleXhsLogs.length" class="fp-xhs-history-box">
            <div class="fp-xhs-history-head">
              <strong>最近发过的小红书记录 ({{ visibleXhsLogs.length }})</strong>
              <span class="small muted">方便核对哪批货发过、避免短期重样</span>
            </div>
            <div class="fp-xhs-history-list">
              <div v-for="item in visibleXhsLogs.slice(0, 6)" :key="item.id" class="fp-xhs-history-row small">
                <span class="tag gray">{{ item.publishedAt }}</span>
                <span class="tag teal">{{ xhsTemplateLabelMap[item.template] || item.template }}</span>
                <b>{{ item.modelText }}</b>
                <span class="muted fp-xhs-history-title">{{ item.title }}</span>
                <button type="button" class="fp-icon-del" title="删除这条记录" aria-label="删除记录" @click="removeXhsLog(item.id)">×</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- 转入正式客户需求：确认信息 + 相似老客户防撞单弹窗 -->
    <Teleport to="body">
      <div v-if="convertModalLead" class="modal-backdrop fp-clean-modal-backdrop" @click.self="convertModalLead = null">
        <section class="modal-card fp-convert-modal" role="dialog" aria-modal="true" aria-label="确认转入正式需求">
          <div class="card-h" style="padding:0 0 12px;margin-bottom:12px;background:transparent">
            <div>
              <b>确认转入正式客户需求</b>
              <div class="small muted" style="margin-top:2px">转入前可顺手补全或修正客户信息，系统已自动排查库里是否有相似老客户</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="convertModalLead = null">×</button>
          </div>

          <!-- 发现相似老需求：一键归并防撞单 -->
          <div v-if="duplicateDemands.length" class="fp-dup-alert">
            <div class="fp-dup-alert-title">
              <strong>发现库里有 {{ duplicateDemands.length }} 条相似客户需求，建议直接补进去防重单：</strong>
            </div>
            <div class="fp-dup-list">
              <div v-for="dup in duplicateDemands" :key="dup.id" class="fp-dup-row">
                <div class="fp-dup-info">
                  <div>
                    <b>{{ dup.title }}</b>
                    <span class="tag amber" style="margin-left:6px">{{ dup.reason }}</span>
                  </div>
                  <div class="small muted">
                    {{ dup.subtitle }}
                    <template v-if="dup.currentQty"> · {{ dup.currentQty }} 台</template>
                    <template v-if="dup.currentAmount"> · 预算 ¥{{ Number(dup.currentAmount).toLocaleString('zh-CN') }}</template>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-pri" @click="mergeIntoExistingDemand(dup)">补到这条老需求</button>
              </div>
            </div>
          </div>

          <form class="fp-convert-form" @submit.prevent="confirmCreateNewDemand">
            <div class="fp-form-row-2">
              <label class="field">
                <span>客户名称 / 团队称呼 *</span>
                <input v-model="convertForm.customerName" class="input" required />
              </label>
              <label class="field">
                <span>意向卡型</span>
                <input v-model="convertForm.modelText" class="input" placeholder="如：H200 8卡整机" />
              </label>
            </div>
            <div class="fp-edit-grid-3">
              <label class="field">
                <span>需求台数</span>
                <input v-model="convertForm.machineCount" type="number" min="0" step="1" class="input" placeholder="台" />
              </label>
              <label class="field">
                <span>预计租期（月）</span>
                <input v-model="convertForm.rentMonths" type="number" min="0" step="1" class="input" placeholder="月" />
              </label>
              <label class="field">
                <span>{{ convertForm.budgetPeriod === '总价' ? '项目总预算（元）' : '月预算（元）' }}</span>
                <div style="display:flex;gap:6px">
                  <input v-model="convertForm.budget" type="number" min="0" step="100" class="input" placeholder="选填" style="flex:1;min-width:0" />
                  <select v-model="convertForm.budgetPeriod" class="select" style="width:82px;flex-shrink:0" aria-label="预算口径">
                    <option value="月">月预算</option>
                    <option value="总价">总预算</option>
                  </select>
                </div>
              </label>
            </div>
            <div class="fp-edit-grid-3">
              <label class="field">
                <span>联系人</span>
                <input v-model="convertForm.contactName" class="input" placeholder="选填" />
              </label>
              <label class="field">
                <span>电话</span>
                <input v-model="convertForm.phone" class="input" placeholder="手机号或座机" />
              </label>
              <label class="field">
                <span>微信号</span>
                <input v-model="convertForm.wechat" class="input" placeholder="微信号" />
              </label>
            </div>
            <div class="fp-form-row-2">
              <label class="field">
                <span>邮箱</span>
                <input v-model="convertForm.email" class="input" placeholder="邮箱（选填）" />
              </label>
              <label class="field">
                <span>QQ 号</span>
                <input v-model="convertForm.qq" class="input" placeholder="QQ 号（选填）" />
              </label>
            </div>
            <div v-if="!hasAnyContact(convertForm)" class="fp-tax-warn-bar small">
              <b>提示：</b>转入正式需求前，电话、邮箱、微信号或 QQ 号至少需填写 1 项。
            </div>

            <label class="fp-confirm-check">
              <input v-model="convertForm.manuallyConfirmed" type="checkbox" />
              <span>已通过电话 / 微信 / 邮件核实客户真实求租意向与预算（未勾时入库标为公开来源待核）</span>
            </label>

            <div class="modal-actions" style="margin-top:6px">
              <button type="button" class="btn" @click="convertModalLead = null">取消</button>
              <button type="submit" class="btn btn-pri">{{ duplicateDemands.length ? '仍然新建独立需求' : '确认新建正式需求' }}</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>

    <!-- 上游机房转入正式货源库：确认弹窗 -->
    <Teleport to="body">
      <div v-if="convertResourceModalLead" class="modal-backdrop fp-clean-modal-backdrop" @click.self="convertResourceModalLead = null">
        <section class="modal-card fp-convert-modal" role="dialog" aria-modal="true" aria-label="确认转入正式货源库">
          <div class="card-h" style="padding:0 0 12px;margin-bottom:12px;background:transparent">
            <div>
              <b>确认转入正式货源库</b>
              <div class="small muted" style="margin-top:2px">入库后自动上架到「货源全表」与「撮合大厅」，可直接给下游客户配货报价</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="convertResourceModalLead = null">×</button>
          </div>

          <form class="fp-convert-form" @submit.prevent="confirmCreateResource">
            <div class="fp-form-row-2">
              <label class="field">
                <span>上游机房 / 供应方名称 *</span>
                <input v-model="convertResourceForm.supplierName" class="input" required />
              </label>
              <label class="field">
                <span>主力卡型 / 机型 *</span>
                <input v-model="convertResourceForm.modelText" class="input" placeholder="如：H200 8卡整机" required />
              </label>
            </div>
            <div class="fp-edit-grid-3">
              <label class="field">
                <span>可租台数</span>
                <input v-model="convertResourceForm.rentableMachines" type="number" min="0" step="1" class="input" placeholder="台" />
              </label>
              <label class="field">
                <span>所在城市 / 区域</span>
                <input v-model="convertResourceForm.region" class="input" placeholder="如：庆阳 / 杭州" />
              </label>
              <label class="field">
                <span>货源层级</span>
                <select v-model="convertResourceForm.ownership" class="select">
                  <option value="待确认">待确认（公开来源）</option>
                  <option value="一手直签">一手直签（自持/包柜）</option>
                  <option value="渠道代维">核心渠道 / 代理</option>
                </select>
              </label>
            </div>
            <div class="fp-edit-grid-3">
              <label class="field">
                <span>核实底价（元）</span>
                <input v-model="convertResourceForm.quoteAmount" type="number" min="0" step="100" class="input" placeholder="选填，如 65000" />
              </label>
              <label class="field">
                <span>报价单位</span>
                <select v-model="convertResourceForm.quoteUnit" class="select">
                  <option value="元/台/月">元/台/月</option>
                  <option value="元/卡/月">元/卡/月</option>
                  <option value="元/卡/时">元/卡/时</option>
                </select>
              </label>
              <label class="field">
                <span>税费口径</span>
                <select v-model="convertResourceForm.priceMode" class="select">
                  <option value="待确认">待确认</option>
                  <option value="含税">含税（13% 专票）</option>
                  <option value="未税">未税（裸价）</option>
                </select>
              </label>
            </div>
            <div class="fp-edit-grid-3">
              <label class="field">
                <span>对接人</span>
                <input v-model="convertResourceForm.contactName" class="input" placeholder="选填" />
              </label>
              <label class="field">
                <span>电话</span>
                <input v-model="convertResourceForm.phone" class="input" placeholder="手机号或座机" />
              </label>
              <label class="field">
                <span>微信号</span>
                <input v-model="convertResourceForm.wechat" class="input" placeholder="微信号" />
              </label>
            </div>
            <div class="fp-form-row-2">
              <label class="field">
                <span>邮箱</span>
                <input v-model="convertResourceForm.email" class="input" placeholder="邮箱（选填）" />
              </label>
              <label class="field">
                <span>QQ 号</span>
                <input v-model="convertResourceForm.qq" class="input" placeholder="QQ 号（选填）" />
              </label>
            </div>
            <div v-if="!hasAnyContact(convertResourceForm)" class="fp-tax-warn-bar small">
              <b>提示：</b>转入正式货源库前，电话、邮箱、微信号或 QQ 号至少需填写 1 项。
            </div>

            <label class="fp-confirm-check">
              <input v-model="convertResourceForm.manuallyConfirmed" type="checkbox" />
              <span>已通过电话 / 微信 / QQ 实际确认现货与报价（未勾时入库标为公开来源待核，不自动起算 7 天有效期）</span>
            </label>

            <div class="modal-actions" style="margin-top:6px">
              <button type="button" class="btn" @click="convertResourceModalLead = null">取消</button>
              <button type="submit" class="btn btn-pri">确认转入正式货源库</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>

    <!-- 社媒线索归入公开项目主档弹窗（只补充联系/未核宣传证据，绝不改项目阶段与核验态） -->
    <Teleport to="body">
      <div v-if="linkSocialModalLead" class="modal-backdrop fp-clean-modal-backdrop" @click.self="linkSocialModalLead = null">
        <section class="modal-card" style="width:min(520px,calc(100vw - 32px))" role="dialog" aria-modal="true" aria-label="归入全国公开项目主档">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <b>归入「全国公开项目」主档（跨渠道去重）</b>
            <button type="button" class="drawer-close" @click="linkSocialModalLead = null">×</button>
          </div>
          <p class="small muted" style="margin:0 0 10px">
            社媒线索归并到已有公开项目时，仅补充联系方式与「社媒未核宣传」证据，绝不篡改项目阶段与人工核验状态。
          </p>
          <label class="field" style="margin-bottom:10px">
            <span>选择已有公开项目主档（不选则新建待补证据项目主档）</span>
            <select v-model="linkTargetProjectId" class="select">
              <option value="">新建待补证据项目主档（默认入项目储备）</option>
              <option v-for="proj in linkablePublicProjects" :key="proj.id" :value="proj.id">
                {{ proj.projectName }}（{{ [proj.province, proj.city].filter(Boolean).join('·') || '全国' }} · {{ proj.stageDisplayText }}）
              </option>
            </select>
          </label>
          <div class="modal-actions">
            <button type="button" class="btn" @click="linkSocialModalLead = null">取消</button>
            <button type="button" class="btn btn-pri" :disabled="linkSocialSubmitting" @click="confirmLinkSocialToProject">
              {{ linkSocialSubmitting ? '归并中…' : '确认归入公开项目' }}
            </button>
          </div>
        </section>
      </div>
    </Teleport>

    <FishpondSocialModal
      :open="showSocialModal"
      :role="intakeModalRole"
      :initial-keyword="intakeModalKeyword"
      :initial-tab="intakeModalTab"
      :clip-token="patrolConfig.clipToken"
      :clip-token-masked="patrolConfig.clipTokenMasked"
      :raw-text="rawPasteText"
      :ai-loading="aiLoading"
      :last-parse-summary="lastParseSummary"
      :filtered-noise="lastFilteredNoise"
      :demand-gaps="upstreamDemandGaps"
      @close="showSocialModal = false"
      @update:role="(r) => { intakeModalRole = r }"
      @copy-text="copyText"
      @rotate-token="rotateClipToken"
      @update:raw-text="(v) => { rawPasteText = v; isSamplePaste = false }"
      @fill-sample="(kind) => kind === 'upstream' ? fillSampleUpstream() : (kind === 'tender' ? fillSampleTender() : fillSampleComments())"
      @parse-upstream="runUpstreamLocalParse"
      @parse-local="runLocalParse"
      @parse-ai="runAiParse"
      @clear-paste="clearPasteBox"
      @notify="(msg) => emit('notify', msg)"
    />

    <!-- 错单纠偏：极简 4 选 1 原因弹窗（点一下立刻拉黑学习，不繁琐） -->
    <Teleport to="body">
      <div v-if="feedbackModal" class="modal-backdrop fp-clean-modal-backdrop" @click.self="feedbackModal = null">
        <section class="modal-card fp-feedback-modal" role="dialog" aria-modal="true" aria-label="标记这不是真客户">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <div>
              <b>标记错单 · 让系统越筛越准</b>
              <div class="small muted" style="margin-top:2px">
                对象：<b>{{ feedbackModal.item.nickname || feedbackModal.item.postTitle || '该线索' }}</b> · 选 1 个原因即可立刻清出并记住教训
              </div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="feedbackModal = null">×</button>
          </div>

          <div class="fp-feedback-reasons">
            <button
              v-for="r in FISHPOND_FEEDBACK_REASONS"
              :key="r.code || r.id"
              type="button"
              class="fp-feedback-reason-btn"
              :disabled="feedbackSubmitting"
              @click="submitFeedbackReason(r.code || r.id)"
            >
              <strong>{{ r.label }}</strong>
              <span v-if="r.hint" class="small muted">{{ r.hint }}</span>
            </button>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- 手动精搜雷达 & 常看热帖收藏夹弹窗（平时不占主刷客一屏空间） -->
    <Teleport to="body">
      <div v-if="showManualRadarModal" class="modal-backdrop fp-clean-modal-backdrop" @click.self="showManualRadarModal = false">
        <section class="modal-card fp-radar-drawer-modal" role="dialog" aria-modal="true" aria-label="手动精搜与热帖收藏">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <div>
              <b>按场景手动精搜 & 常看热帖收藏夹</b>
              <div class="small muted" style="margin-top:2px">后台每天已自动巡 4 路民营真客并直落待联系；这里用于按需精搜某卡型、查高校询价或管理热帖夹</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="showManualRadarModal = false">×</button>
          </div>
          <div class="fp-radar-drawer-body">
            <FishpondLiveRadar
              ref="radarRef"
              :existing-leads="props.state.fishpondLeads || []"
              :initial-keyword="radarKeyword"
              :bookmark-count="visiblePosts.length"
              :show-bookmarks="showBookmarkDrawer"
              @toggle-bookmarks="showBookmarkDrawer = !showBookmarkDrawer"
              @import-lead="(it) => { handleImportDiscoveredLead(it); showManualRadarModal = false }"
              @import-batch="(arr) => { handleImportDiscoveredBatch(arr); showManualRadarModal = false }"
              @convert-lead="(it) => { showManualRadarModal = false; handleConvertDiscoveredLead(it) }"
              @focus-lead="(id) => { showManualRadarModal = false; focusLeadById(id) }"
              @copy-contact="copyText"
              @report-invalid="(item) => openFeedbackModal(item, 'radar')"
              @notify="(msg) => emit('notify', msg)"
            >
              <template #bookmarks>
                <div v-if="showBookmarkDrawer" class="fp-bookmark-drawer">
                  <div class="fp-bookmark-head">
                    <div>
                      <strong>常看热帖 / 招采栏目收藏夹</strong>
                      <span class="small muted" style="margin-left:8px">存好活跃找卡网址后，可在浏览器插件点「一键慢巡常看热帖夹」（每次 1 临时页、6~10 秒拟人停顿、上限 8 篇）</span>
                    </div>
                    <button type="button" class="btn btn-sm btn-pri" @click="showAddPost = !showAddPost">
                      {{ showAddPost ? '收起表单' : '+ 添加常看网址' }}
                    </button>
                  </div>

                  <form v-if="showAddPost" class="fp-add-post-form" @submit.prevent="submitNewPost">
                    <div class="fp-form-row-3">
                      <input v-model="newPost.title" class="input" placeholder="备注名称，如：小红书 H200 询价热帖（必填）" required />
                      <select v-model="newPost.platform" class="select">
                        <option>小红书</option>
                        <option>知乎</option>
                        <option>百度贴吧</option>
                        <option>招采公示</option>
                        <option>B站 / 其他社区</option>
                      </select>
                      <input v-model="newPost.model" class="input" placeholder="帖子讨论的主型号，如 H200 8卡" />
                    </div>
                    <div class="fp-form-row-url">
                      <input v-model="newPost.url" class="input" placeholder="网页链接 https://...（选填，点打开时自动跳转）" />
                      <button type="button" class="btn btn-sm" @click="showAddPost = false">取消</button>
                      <button type="submit" class="btn btn-sm btn-pri">保存收藏</button>
                    </div>
                  </form>

                  <div v-if="visiblePosts.length" class="fp-post-list">
                    <div
                      v-for="post in visiblePosts"
                      :key="post.id"
                      :class="['fp-post-row', { active: selectedPostId === post.id }]"
                      @click="selectedPostId = selectedPostId === post.id ? '' : post.id"
                    >
                      <div class="fp-post-main">
                        <div class="fp-post-top">
                          <span class="tag" :class="post.platform === '招采公示' ? 'blue' : 'gray'">{{ post.platform }}</span>
                          <strong class="fp-post-title">{{ post.title }}</strong>
                        </div>
                        <div class="fp-post-meta small muted">
                          <span v-if="post.model">默认按「{{ post.model }}」补全买家卡型</span>
                          <span>{{ post.lastCheckedAt ? `上次巡检：${post.lastCheckedAt}` : '尚未巡检' }}</span>
                          <span v-if="post.lastPatrolNote" style="color:var(--pri)">· {{ post.lastPatrolNote }}</span>
                        </div>
                      </div>
                      <div class="fp-post-ops" @click.stop>
                        <button type="button" class="btn btn-sm btn-pri-soft" @click="patrolPost(post)">打开网页</button>
                        <button type="button" class="fp-icon-del" title="删除收藏" aria-label="删除收藏" @click="removePost(post)">×</button>
                      </div>
                    </div>
                  </div>
                  <div v-else-if="!showAddPost" class="small muted">还没有收藏常看网页，遇到活跃找卡热帖可点右上角「+ 添加常看网址」存起来。</div>
                </div>
              </template>
            </FishpondLiveRadar>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- 导入微信群聊 · 踢贩子洗客直通鱼塘弹窗 -->
    <Teleport to="body">
      <div v-if="showWechatImportModal" class="modal-backdrop fp-clean-modal-backdrop" @click.self="showWechatImportModal = false">
        <section class="modal-card fp-wechat-modal" role="dialog" aria-modal="true" aria-label="导入微信群聊洗客">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <div>
              <b>导入微信群聊 · 4 重踢贩子直通刷客台</b>
              <div class="small muted" style="margin-top:2px">自动踢掉自家机房上游、拉黑库主体和“同群既卖卡又问价”广告党；带客同行单独分流不污染终端买家</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="showWechatImportModal = false">×</button>
          </div>

          <div class="fp-wechat-form">
            <div class="fp-wechat-top-row">
              <input v-model="wechatGroupName" class="input" placeholder="来源群名称（选填），如：华东 GPU 算力交流群" />
              <label class="btn btn-sm fp-file-btn">
                选择 / 拖入多份 .txt（自动防乱码）
                <input type="file" accept=".txt,text/plain" multiple hidden @change="handleWechatTxtFiles" />
              </label>
            </div>
            <textarea
              v-model="wechatRawText"
              class="textarea fp-wechat-textarea"
              rows="8"
              placeholder="把微信算力群聊天记录直接粘贴到这里，或点右上角选入导出的多份 .txt 文件……"
            ></textarea>

            <div v-if="wechatLastResult" class="fp-wechat-result small">
              <span>已洗出终端真买家 <b>{{ wechatLastResult.buyerLeads.length }}</b> 位</span>
              <span>· 单独分流带客同行 <b>{{ wechatLastResult.channelPeerLeads.length }}</b> 位</span>
              <span>· 拦截卖卡广告/双面贩子 <b>{{ wechatLastResult.kickedSellerAdCount }}</b> 条</span>
              <span>· 拦截自家上游/拉黑同行 <b>{{ wechatLastResult.kickedPeerCount }}</b> 条</span>
            </div>

            <div class="modal-actions">
              <button type="button" class="btn" @click="showWechatImportModal = false">关闭</button>
              <button type="button" class="btn btn-pri" :disabled="!wechatRawText.trim()" @click="runWechatGroupWashAndImport">一键踢贩子并送入待联系</button>
            </div>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- 以货定客 · AI 定向拓客战役弹窗 -->
    <Teleport to="body">
      <div v-if="showCampaignModal" class="modal-backdrop fp-clean-modal-backdrop" @click.self="showCampaignModal = false">
        <section class="modal-card fp-campaign-modal" role="dialog" aria-modal="true" aria-label="以货定客 AI 拓客战役">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <div>
              <b>以货定客 · 派 AI 找最匹配的民营买家</b>
              <div class="small muted" style="margin-top:2px">选一批手头在架或 15 天内空出的好货，AI 按卡型自动反推目标民营客群、深挖决策人并把真买家直接送进待联系顶部</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="showCampaignModal = false">×</button>
          </div>

          <div class="fp-campaign-body">
            <div v-if="campaignSelectableResources.length" class="fp-campaign-picks">
              <button
                v-for="res in campaignSelectableResources"
                :key="res.id"
                type="button"
                :class="['fp-campaign-pick', { active: selectedCampaignResourceId === res.id }]"
                @click="selectedCampaignResourceId = res.id"
              >
                <div class="fp-campaign-pick-top">
                  <strong>{{ res.modelText || res.model }}</strong>
                  <span class="tag teal">{{ res.rentableMachines || 1 }} 台</span>
                </div>
                <div class="small muted">{{ shortRegion(res.region) }} · {{ res.deliveryMode || '可排期' }}</div>
              </button>
            </div>
            <div v-else class="small muted">当前货源库暂无在架机器，你仍可直接在下方输入卡型发起定向侦察。</div>

            <div class="fp-campaign-launch-bar">
              <div class="small">
                <template v-if="selectedCampaignResource">
                  已选货源：<b>{{ selectedCampaignResource.modelText || selectedCampaignResource.model }}</b>（{{ shortRegion(selectedCampaignResource.region) }} · {{ selectedCampaignResource.rentableMachines || 1 }} 台）
                </template>
                <template v-else>
                  <input v-model="customCampaignModel" class="input" placeholder="输入手头卡型，如 H200 / 4090 / 昇腾 910B" style="width:260px" />
                </template>
              </div>
              <button
                type="button"
                class="btn btn-pri"
                :disabled="campaignRunning || (!selectedCampaignResource && !customCampaignModel.trim())"
                @click="launchCargoCampaign"
              >{{ campaignRunning ? 'AI 正在四跳侦察与挖决策人…' : '立即发起定向拓客战役' }}</button>
            </div>

            <div v-if="campaignItems.length" class="fp-campaign-history">
              <div class="small muted" style="margin-bottom:6px"><b>近期 AI 拓客战役战绩（{{ campaignItems.length }}）</b></div>
              <div v-for="c in campaignItems.slice(0, 6)" :key="c.id" class="fp-campaign-row">
                <div class="fp-campaign-row-main">
                  <div class="fp-fb-history-top">
                    <strong>{{ c.resourceLabel || c.modelFamily }}</strong>
                    <span class="tag teal">找到 {{ c.foundCount || 0 }} 家</span>
                    <span v-if="c.directContactCount" class="tag blue">挖通直连 {{ c.directContactCount }}</span>
                  </div>
                  <div class="small muted">目标客群：{{ c.targetPersona }}</div>
                </div>
                <span class="small muted">{{ formatPatrolTime(c.createdAt) }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </Teleport>

    <FishpondMailModal
      ref="mailModalRef"
      :open="showMailModal"
      :initial-tab="mailModalTab"
      :leads="props.state.fishpondLeads || []"
      :resources="props.state.resources || []"
      :deals="props.state.deals || []"
      @close="showMailModal = false"
      @copy-text="copyText"
      @notify="(msg) => emit('notify', msg)"
      @updated="(st) => { mailStats = st || {} }"
    />

    <!-- 错单学习库查看与撤销拉黑弹窗 -->
    <Teleport to="body">
      <div v-if="showFeedbackHistory" class="modal-backdrop fp-clean-modal-backdrop" @click.self="showFeedbackHistory = false">
        <section class="modal-card fp-feedback-history-modal" role="dialog" aria-modal="true" aria-label="错单学习库">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px;background:transparent">
            <div>
              <b>已拉黑与错单学习库 ({{ feedbackItems.length }})</b>
              <div class="small muted" style="margin-top:2px">这里的主体会自动被全网搜客、后台巡客和插件拦截，并作为反面教材教 AI 少犯同类错</div>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="showFeedbackHistory = false">×</button>
          </div>

          <div v-if="feedbackItems.length" class="fp-fb-history-list">
            <div v-for="fb in feedbackItems" :key="fb.id" class="fp-fb-history-row">
              <div class="fp-fb-history-main">
                <div class="fp-fb-history-top">
                  <strong>{{ fb.buyerName || fb.nickname || '未命名主体' }}</strong>
                  <span class="tag red">{{ fb.reasonLabel || fb.reason }}</span>
                </div>
                <div v-if="fb.title" class="small muted">{{ fb.title }}</div>
              </div>
              <button type="button" class="btn btn-sm" @click="deleteFeedbackRecord(fb.id)">撤销拉黑</button>
            </div>
          </div>
          <div v-else class="small muted" style="padding:18px 0;text-align:center">
            还没有标过错单。在收件箱、精搜结果或客户详情里点「✕ 不是真客户」即可实时拉黑并记入学习库。
          </div>
        </section>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DatePicker from '../components/DatePicker.vue'
import PageHeader from '../components/PageHeader.vue'
import FishpondLiveRadar from '../components/FishpondLiveRadar.vue'
import FishpondSocialModal from '../components/FishpondSocialModal.vue'
import FishpondMailModal from '../components/FishpondMailModal.vue'
const PublicProjectsChannel = defineAsyncComponent(() => import('../components/PublicProjectsChannel.vue'))
import { renderXhsCoverCanvas } from '../store/xhs-canvas.js'
import {
  OUTREACH_ANGLES,
  FISHPOND_FEEDBACK_REASONS,
  parseFishpondInput,
  hasAnyContact,
  contactTier,
  resolveLeadPlaybookMode,
  describeLeadIdentityBadge,
  scoreFishpondLeadPriority,
  matchFishpondLeadToInventory,
  buildAntiBypassSourcingText,
  analyzeWechatGroupForFishpond,
  buildFishpondOutreachTexts,
  getXhsRecommendedSources,
  buildXhsCopyPack,
  scanCopyCompliance,
  sanitizePublicCopy,
  splitCopyHighlightSegments,
  dateToday,
  buildFishpondWeeklyStats,
  addDaysIso,
  checkXhsRepeat,
  resolveChineseRelativeDate,
  parseUpstreamSocialInput,
  computeLeadStaleDays,
  scoreUpstreamLeadPriority,
  buildUpstreamOutreachTexts,
  buildUpstreamEnterpriseLinks,
  computeUpstreamDemandGaps,
  computeInternalUpstreamPriceBand,
  matchUpstreamLeadToActiveDemands,
  buildFishpondCuratedReason,
  BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  UPSTREAM_VERIFY_TRIO,
  checkCorpScaleMismatch,
  calculateUpstreamAllInMonthly,
  isUpstreamCarrierLead
} from '../data.js'
import { decodeChatFileBuffer, analyzeGroupChat } from '../chatparse.js'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify'])
const route = useRoute()

const todayStr = computed(() => dateToday())
const weeklyStats = computed(() =>
  buildFishpondWeeklyStats(props.state.fishpondLeads, {
    today: todayStr.value,
    hideDemo: true
  })
)
const hasWeeklyActivity = computed(() =>
  weeklyStats.value.captured > 0 || weeklyStats.value.contacted > 0 || weeklyStats.value.converted > 0
)

const activeTab = ref('cockpit')
const activeTrack = ref('upstream') // 默认首屏直达「找上游机房」，可一键切换「找下游客户」
const publicProjectsEnabled = computed(() => props.state.settings?.enablePublicProjectsChannel !== false)
async function togglePublicProjectsChannel(enabled) {
  props.api.saveSettings?.({ enablePublicProjectsChannel: Boolean(enabled) })
  if (!enabled && activeTab.value === 'public_projects') {
    activeTab.value = 'cockpit'
  }
  try {
    await fetch('/api/public-projects/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: Boolean(enabled) })
    })
  } catch {}
  emit('notify', enabled ? '已开启「全国公开项目」独立渠道' : '已关闭「全国公开项目」渠道（原鱼塘不受影响）')
}

const linkSocialModalLead = ref(null)
const linkTargetProjectId = ref('')
const linkablePublicProjects = ref([])
const linkSocialSubmitting = ref(false)
async function openLinkSocialModal(lead) {
  if (!lead) return
  linkSocialModalLead.value = lead
  linkTargetProjectId.value = ''
  linkablePublicProjects.value = []
  try {
    const dir = lead.leadRole === 'upstream' ? 'upstream' : 'downstream'
    const res = await fetch(`/api/public-projects?direction=${dir}&includeAllPriority=1`)
    if (res.ok) {
      const d = await res.json().catch(() => ({}))
      linkablePublicProjects.value = Array.isArray(d.items) ? d.items.filter((p) => p.queue !== 'invalid') : []
    }
  } catch {}
}
async function confirmLinkSocialToProject() {
  if (!linkSocialModalLead.value || linkSocialSubmitting.value) return
  linkSocialSubmitting.value = true
  try {
    const res = await fetch('/api/public-projects/link-social', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetProjectId: linkTargetProjectId.value,
        lead: linkSocialModalLead.value
      })
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) return emit('notify', d.error || '归入公开项目失败')
    linkSocialModalLead.value = null
    emit('notify', d.mode === 'attached'
      ? `已将社媒线索补充至公开项目「${d.project?.projectName}」（未改动既有阶段与核验态）`
      : `已建立待补证据项目主档「${d.project?.projectName}」，可在「全国公开项目」页签继续推进`)
  } finally {
    linkSocialSubmitting.value = false
  }
}
const showMoreMenu = ref(false)
const moreMenuRef = ref(null)
const queueSearch = ref('')
const showAllQueueLeads = ref(false)
const showCarriers = ref(false)
const upstreamDiscoverRunning = ref(false)
const radarKeyword = ref('')
const radarRef = ref(null)
const showManualRadarModal = ref(false)
const onlyTodayNew = ref(false)
const showMailModal = ref(false)
const mailModalTab = ref('approval')
const mailModalRef = ref(null)
const mailStats = ref({})
const mailDraftingLead = ref(false)

function handleDocClickForMore(e) {
  if (!showMoreMenu.value) return
  if (moreMenuRef.value && moreMenuRef.value.contains(e.target)) return
  showMoreMenu.value = false
}

const lastSelectedByTrack = ref({ upstream: '', downstream: '' })
const lastStatusTabByTrack = ref({ upstream: 'fresh', downstream: 'fresh' })

function switchTrack(track) {
  const prevTrack = activeTrack.value
  lastSelectedByTrack.value[prevTrack] = activeLead.value?.id || activeLeadId.value || ''
  lastStatusTabByTrack.value[prevTrack] = leadStatusTab.value
  const nextTrack = track === 'downstream' ? 'downstream' : 'upstream'
  activeTab.value = 'cockpit'
  activeTrack.value = nextTrack
  leadStatusTab.value = lastStatusTabByTrack.value[nextTrack] || 'fresh'
  showEditLead.value = false
  showAllQueueLeads.value = false
  outreachVariant.value = 0
  queueSearch.value = ''
  nextTick(() => {
    const savedId = lastSelectedByTrack.value[nextTrack]
    const hit = savedId ? displayedLeads.value.find((l) => l.id === savedId) : null
    if (hit) selectLead(hit)
    else if (displayedLeads.value.length) selectLead(displayedLeads.value[0])
    else activeLeadId.value = ''
  })
}

function openMailModal(tab = 'approval') {
  mailModalTab.value = tab
  showMailModal.value = true
}

async function loadMailStatsQuick() {
  try {
    const res = await fetch('/api/mail/queue')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (data.ok && data.stats) mailStats.value = data.stats
  } catch {}
}

async function draftColdEmailForLead(lead) {
  if (!lead?.email || mailDraftingLead.value) return
  mailDraftingLead.value = true
  try {
    const res = await fetch('/api/mail/drafts/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leads: [lead],
        resource: selectedResource.value || null,
        allowDuplicate: true
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) {
      emit('notify', data.error || '生成冷邮件失败')
      return
    }
    if (data.skippedOptOut) {
      emit('notify', `该邮箱 ${lead.email} 在永久免打扰黑名单中，已自动跳过`)
      return
    }
    openMailModal('approval')
    await nextTick()
    mailModalRef.value?.loadMailQueue?.()
    emit('notify', `已按老板口吻为「${lead.nickname}」写好 ≤120 字短开发信，请审批放行`)
  } finally {
    mailDraftingLead.value = false
  }
}

function openManualRadarModal() {
  showManualRadarModal.value = true
}

// ==================== 微信群聊直通鱼塘 · 4 重踢贩子洗客 ====================
const showWechatImportModal = ref(false)
const wechatGroupName = ref('')
const wechatRawText = ref('')
const wechatLastResult = ref(null)

function openWechatImportModal() {
  wechatLastResult.value = null
  showWechatImportModal.value = true
}

async function handleWechatTxtFiles(event) {
  const files = Array.from(event?.target?.files || [])
  if (!files.length) return
  const parts = []
  for (const f of files.slice(0, 8)) {
    try {
      const buf = await f.arrayBuffer()
      const decoded = decodeChatFileBuffer(new Uint8Array(buf))
      if (decoded?.text) parts.push(decoded.text)
      if (!wechatGroupName.value && f.name) {
        wechatGroupName.value = f.name.replace(/\.txt$/i, '').slice(0, 30)
      }
    } catch {}
  }
  if (parts.length) {
    wechatRawText.value = [wechatRawText.value, ...parts].filter(Boolean).join('\n\n')
    emit('notify', `已防乱码读入 ${parts.length} 份微信群聊天记录，点击下方一键踢贩子导入`)
  }
  if (event?.target) event.target.value = ''
}

function runWechatGroupWashAndImport() {
  const raw = wechatRawText.value.trim()
  if (!raw) return
  const blockedNames = new Set(
    feedbackItems.value
      .filter((it) => it.direction !== 'positive' && it.reason !== 'wrong_phone' && it.reason !== 'converted_demand')
      .flatMap((it) => [it.buyerName, it.nickname, it.winnerCompany])
      .map((s) => String(s || '').trim().toLowerCase())
      .filter((s) => s.length >= 2)
  )
  const batch = analyzeGroupChat(raw, { today: todayStr.value })
  const washed = analyzeWechatGroupForFishpond(batch, {
    state: props.state,
    blockedNames,
    today: todayStr.value,
    groupName: wechatGroupName.value.trim() || '微信算力群'
  })
  wechatLastResult.value = washed
  const allIncoming = [...washed.buyerLeads, ...washed.channelPeerLeads]
  if (!allIncoming.length) {
    emit('notify', `已扫 ${washed.totalScanned} 条记录，拦截 ${washed.kickedSellerAdCount + washed.kickedPeerCount} 条卖卡贩子/上游消息，暂未发现新终端买方`)
    return
  }
  const saved = props.api.saveFishpondLeads(allIncoming.map((l) => ({ ...l, isDemo: false, isNewArrival: true })))
  activeTab.value = 'cockpit'
  leadStatusTab.value = 'fresh'
  channelFilter.value = washed.buyerLeads.length ? 'all' : 'channel_peer'
  const first = saved[0] || saved.mergedLeads?.[0]
  if (first) selectLead(first)
  emit('notify', `洗客完成！送入待联系 ${washed.buyerLeads.length} 位终端买家 + ${washed.channelPeerLeads.length} 位带客同行（自动踢掉 ${washed.kickedSellerAdCount + washed.kickedPeerCount} 条贩子与自家上游）`)
}

// ==================== 以货定客 · AI 拓客战役 ====================
const showCampaignModal = ref(false)
const campaignRunning = ref(false)
const campaignItems = ref([])
const selectedCampaignResourceId = ref('')
const customCampaignModel = ref('')

const campaignSelectableResources = computed(() => {
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  return (props.state.resources || [])
    .filter((r) => (!hideDemo || !r.isDemo) && !['下架', '已下架', '已租出', '已售出'].includes(r.listingStatus || '') && Number(r.rentableMachines ?? r.stock?.qty ?? 0) > 0)
    .slice(0, 12)
})

const selectedCampaignResource = computed(() =>
  campaignSelectableResources.value.find((r) => r.id === selectedCampaignResourceId.value) || null
)

async function loadOutboundCampaigns() {
  try {
    const res = await fetch('/api/fishpond/campaigns')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (data.ok && Array.isArray(data.items)) {
      campaignItems.value = data.items
    }
  } catch {}
}

function openCampaignModal(resourceId = '') {
  showCampaignModal.value = true
  loadOutboundCampaigns()
  if (resourceId) {
    selectedCampaignResourceId.value = resourceId
  } else if (!selectedCampaignResourceId.value && campaignSelectableResources.value.length) {
    selectedCampaignResourceId.value = campaignSelectableResources.value[0].id
  }
}

async function launchCargoCampaign() {
  if (campaignRunning.value) return
  const resObj = selectedCampaignResource.value || {
    id: '',
    modelText: customCampaignModel.value.trim(),
    rentableMachines: 1,
    region: ''
  }
  if (!resObj.modelText && !resObj.model) return
  campaignRunning.value = true
  try {
    const resp = await fetch('/api/fishpond/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: resObj, forceRefresh: false })
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok || data.ok === false) {
      emit('notify', data.error || '发起定向拓客战役失败，请稍后重试')
      return
    }
    if (Array.isArray(data.campaigns)) campaignItems.value = data.campaigns
    if (Array.isArray(data.leads) && data.leads.length) {
      await ingestNewArrivalsDirectly(data.leads)
    }
    showCampaignModal.value = false
    activeTab.value = 'cockpit'
    leadStatusTab.value = 'fresh'
    emit('notify', `「以货定客」战役完成！筛出 ${data.campaign?.foundCount || 0} 家匹配民营买家（挖通直连 ${data.directContactCount || 0} 家），已直接置顶到待联系`)
  } catch {
    emit('notify', '无法连接 AI 拓客战役服务，请稍后重试')
  } finally {
    campaignRunning.value = false
  }
}

// 砍掉中间收件箱：自动把后台巡客、插件抓取、战役新客静默直通落进「待联系」顶部并打「新到」标
async function ingestNewArrivalsDirectly(items = []) {
  const valid = (Array.isArray(items) ? items : []).filter((it) => it && typeof it === 'object')
  if (!valid.length) return { added: 0, merged: 0 }
  const saved = props.api.saveFishpondLeads(valid.map((it) => ({
    ...it,
    isDemo: false,
    isNewArrival: true,
    capturedDate: todayStr.value
  })))
  const inboxIds = valid.map((it) => it.inboxId).filter(Boolean)
  if (inboxIds.length) {
    await dismissInboxIds(inboxIds)
  }
  const first = saved[0] || saved.mergedLeads?.[0]
  if (first && activeTab.value === 'cockpit' && !activeLead.value) {
    selectLead(first)
  }
  return { added: saved.length, merged: Number(saved.mergedCount) || 0 }
}

function recordPositiveFeedbackSilently(lead) {
  if (!lead) return
  const reason = lead.leadRole === 'upstream' ? 'converted_resource' : 'converted_demand'
  fetch('/api/fishpond/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      direction: 'positive',
      reason,
      buyerName: lead.winnerCompany || lead.nickname || '',
      nickname: lead.nickname || '',
      title: lead.postTitle || lead.title || '',
      sourceUrl: lead.sourceUrl || '',
      platform: lead.platform || '',
      modelText: lead.modelText || ''
    })
  }).catch(() => {})
}

// ==================== 错单一键拉黑 & 负向反馈学习库 ====================
const feedbackModal = ref(null) // { item, source: 'lead' | 'inbox' | 'radar' }
const feedbackSubmitting = ref(false)
const feedbackItems = ref([])
const showFeedbackHistory = ref(false)

async function loadFishpondFeedback() {
  try {
    const res = await fetch('/api/fishpond/feedback')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (!data.ok || !Array.isArray(data.items)) return
    feedbackItems.value = data.items
    const blockedNames = new Set(
      data.items
        .filter((it) => it.reason !== 'wrong_phone')
        .flatMap((it) => [it.buyerName, it.nickname, it.winnerCompany])
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => s.length >= 2)
    )
    if (blockedNames.size > 0) {
      props.api.purgeDirtyFishpondLeads?.({ today: todayStr.value, blockedNames })
    }
  } catch {}
}

function openFeedbackModal(item, source = 'lead') {
  if (!item) return
  feedbackModal.value = { item, source }
}

function openFeedbackHistory() {
  showFeedbackHistory.value = true
  loadFishpondFeedback()
}

async function submitFeedbackReason(reasonId) {
  const ctx = feedbackModal.value
  if (!ctx?.item || feedbackSubmitting.value) return
  feedbackSubmitting.value = true
  const item = ctx.item
  try {
    const res = await fetch('/api/fishpond/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: reasonId,
        buyerName: item.winnerCompany || item.nickname || '',
        nickname: item.nickname || '',
        winnerCompany: item.winnerCompany || '',
        title: item.postTitle || item.title || '',
        sourceUrl: item.sourceUrl || '',
        platform: item.platform || '',
        inboxId: item.inboxId || ''
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.ok === false) {
      emit('notify', data.error || '提交错单反馈失败，请重试')
      return
    }
    if (Array.isArray(data.items)) feedbackItems.value = data.items
    if (Array.isArray(data.inbox)) patrolInbox.value = data.inbox

    const isPhoneOnly = reasonId === 'wrong_phone'
    if (ctx.source === 'radar') {
      radarRef.value?.removeDiscoveredLead?.(item, { clearPhoneOnly: isPhoneOnly })
    } else if (ctx.source === 'lead' && item.id) {
      if (isPhoneOnly) {
        props.api.updateFishpondLeadFields?.(item.id, { phone: '', contactPhone: '', contactName: '' })
      } else {
        const nextId = peekNextQueueLeadId(item.id)
        props.api.deleteFishpondLead?.(item.id)
        if (nextId) activeLeadId.value = nextId
      }
    }
    feedbackModal.value = null
    emit('notify', isPhoneOnly
      ? `已清空「${item.nickname}」误抓的电话并记入学习库，可点查号链接找真官网电话`
      : `已移出并永久拉黑「${item.nickname || '该错单'}」，系统下次将自动拦死同类线索`)
  } catch {
    emit('notify', '网络异常，提交错单反馈失败')
  } finally {
    feedbackSubmitting.value = false
  }
}

async function deleteFeedbackRecord(id) {
  if (!id) return
  try {
    const res = await fetch(`/api/fishpond/feedback?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      feedbackItems.value = Array.isArray(data.items) ? data.items : feedbackItems.value.filter((it) => it.id !== id)
      emit('notify', '已撤销该条拉黑记录')
    }
  } catch {
    emit('notify', '撤销拉黑失败，请稍后重试')
  }
}

// ==================== 统一「+ 收机房 / 客户」弹窗 ====================
const showSocialModal = ref(false)
const intakeModalRole = ref('upstream')
const intakeModalKeyword = ref('')
const intakeModalTab = ref('paste')
function openIntakeModal(role = '') {
  intakeModalRole.value = role === 'downstream' || role === 'upstream' ? role : activeTrack.value
  intakeModalKeyword.value = ''
  intakeModalTab.value = 'paste'
  showSocialModal.value = true
  loadAutoPatrol()
}
function openIntakeModalWithKeyword(keyword = '') {
  intakeModalRole.value = 'upstream'
  intakeModalKeyword.value = String(keyword || '').trim()
  intakeModalTab.value = 'platforms'
  showSocialModal.value = true
  loadAutoPatrol()
}
function openSocialModal(mode = 'extension') {
  openIntakeModal(mode === 'downstream' ? 'downstream' : activeTrack.value)
}

async function runUpstreamDiscoverNow() {
  if (upstreamDiscoverRunning.value) return
  upstreamDiscoverRunning.value = true
  try {
    const res = await fetch('/api/fishpond/upstream/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.ok === false) {
      emit('notify', data.error || '上游寻源失败，请稍后重试')
      return
    }
    const incoming = Array.isArray(data.leads) ? data.leads : []
    const resIn = incoming.length ? await ingestNewArrivalsDirectly(incoming) : { added: 0, merged: 0 }
    activeTab.value = 'cockpit'
    activeTrack.value = 'upstream'
    leadStatusTab.value = 'fresh'
    if (resIn.added > 0) {
      emit('notify', `上游巡源完成！已扫 ${data.scannedCount || 0} 条、拦截 ${data.filteredCount || 0} 条噪音，真实收入 ${resIn.added} 家上游机房${resIn.merged > 0 ? `（另有 ${resIn.merged} 家已归并更新）` : ''}`)
    } else if (resIn.merged > 0) {
      emit('notify', `上游巡源完成！已扫 ${data.scannedCount || 0} 条，${resIn.merged} 家已有上游记录已自动去重更新`)
    } else {
      emit('notify', `巡源完成（已扫 ${data.scannedCount || 0} 条，过滤 ${data.filteredCount || 0} 条无效/过期/新闻，暂未发现新机房，建议点「+ 收机房 / 客户」直接查名录或贴放盘）`)
    }
  } catch {
    emit('notify', '无法连接本地上游巡源服务，请确认后台服务正常运行')
  } finally {
    upstreamDiscoverRunning.value = false
  }
}

// ==================== 后台每日自动巡客 + 新客收件箱 ====================
const patrolConfig = ref({
  enabled: true,
  hours: [8, 13],
  clipToken: '',
  clipTokenMasked: '',
  lastRunAt: ''
})
const patrolInbox = ref([])
const patrolRunning = ref(false)
let patrolPollTimer = null

const extensionInboxCount = computed(() =>
  patrolInbox.value.filter((it) => it.origin === 'extension').length
)

function formatPatrolTime(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    const pad = (n) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return String(iso).slice(5, 16)
  }
}

async function loadAutoPatrol() {
  try {
    const res = await fetch('/api/fishpond/autopatrol')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (!data.ok) return
    patrolConfig.value = {
      enabled: Boolean(data.enabled),
      hours: Array.isArray(data.hours) ? data.hours : [8, 13],
      clipToken: data.clipToken || '',
      clipTokenMasked: data.clipTokenMasked || '',
      lastRunAt: data.lastRunAt || ''
    }
    const incoming = Array.isArray(data.inbox) ? data.inbox : []
    patrolInbox.value = []
    if (incoming.length) {
      await ingestNewArrivalsDirectly(incoming)
    }
  } catch {}
}

async function toggleAutoPatrol(enabled) {
  try {
    const res = await fetch('/api/fishpond/autopatrol/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: Boolean(enabled) })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      patrolConfig.value.enabled = Boolean(data.enabled)
      emit('notify', data.enabled ? '已开启每日定时自动巡客（北京时间 08:30 / 13:30 自动扫新客）' : '已关闭定时自动巡客，仍可随时手动搜索')
    }
  } catch {
    emit('notify', '切换定时巡客开关失败')
  }
}

async function rotateClipToken() {
  try {
    const res = await fetch('/api/fishpond/autopatrol/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotateClipToken: true })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      patrolConfig.value.clipToken = data.clipToken || ''
      patrolConfig.value.clipTokenMasked = data.clipTokenMasked || ''
      emit('notify', '已重置专属收客密钥，请重新复制连接码贴进浏览器插件')
    }
  } catch {
    emit('notify', '重置收客密钥失败')
  }
}

async function runAutoPatrolNow() {
  patrolRunning.value = true
  try {
    const res = await fetch('/api/fishpond/autopatrol/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRefresh: false })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.ok === false) {
      emit('notify', data.error || '自动巡客失败，请稍后重试')
      return
    }
    patrolConfig.value.lastRunAt = data.lastRunAt || new Date().toISOString()
    const incoming = Array.isArray(data.inbox) ? data.inbox : []
    patrolInbox.value = []
    const resIn = incoming.length ? await ingestNewArrivalsDirectly(incoming) : { added: 0, merged: 0 }
    activeTab.value = 'cockpit'
    leadStatusTab.value = 'fresh'
    emit('notify', (data.addedCount > 0 || resIn.added > 0)
      ? `自动巡客完成！新抓回 ${Math.max(Number(data.addedCount) || 0, resIn.added)} 位民营真买家，已直接置顶到待联系`
      : `自动巡客完成（共扫 ${data.totalScanned || 0} 条，当前均已是最新名单）`)
  } catch {
    emit('notify', '无法连接本地自动巡客服务')
  } finally {
    patrolRunning.value = false
  }
}

async function dismissInboxIds(ids = [], all = false) {
  try {
    const res = await fetch('/api/fishpond/autopatrol/inbox/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(all ? { all: true } : { inboxIds: ids })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      patrolInbox.value = Array.isArray(data.inbox) ? data.inbox : []
    }
  } catch {}
}

async function claimInboxItem(item) {
  if (!item) return
  const saved = props.api.saveFishpondLeads([{ ...item, isDemo: false }])
  await dismissInboxIds([item.inboxId])
  const target = saved[0] || saved.mergedLeads?.[0]
  if (target) {
    activeTab.value = 'cockpit'
    leadStatusTab.value = 'fresh'
    selectLead(target)
  }
  emit('notify', `已将「${item.nickname}」领进待联系跟进台`)
}

async function claimAllInbox() {
  if (!patrolInbox.value.length) return
  const items = [...patrolInbox.value]
  const saved = props.api.saveFishpondLeads(items.map((it) => ({ ...it, isDemo: false })))
  await dismissInboxIds([], true)
  activeTab.value = 'cockpit'
  leadStatusTab.value = 'fresh'
  const first = saved[0] || saved.mergedLeads?.[0]
  if (first) selectLead(first)
  emit('notify', `已一键领进 ${saved.length} 位新买家${saved.mergedCount ? `（合并更新已有 ${saved.mergedCount} 位）` : ''}`)
}

async function dismissInboxItem(item) {
  if (!item?.inboxId) return
  await dismissInboxIds([item.inboxId])
  emit('notify', `已忽略「${item.nickname}」`)
}

async function dismissAllInbox() {
  await dismissInboxIds([], true)
  emit('notify', '已清空待认领新客收件箱')
}

// ==================== 常看帖子收藏夹 ====================
const showBookmarkDrawer = ref(false)
const showAddPost = ref(false)
const newPost = ref({ title: '', platform: '小红书', model: '', url: '' })
const visiblePosts = computed(() => (props.state.fishpondPosts || []).filter(p => !props.state.settings?.hideDemo || !p.isDemo))
const selectedPostId = ref('')
const selectedPost = computed(() => visiblePosts.value.find(p => p.id === selectedPostId.value) || null)
const pasteBoxRef = ref(null)

function submitNewPost() {
  if (!newPost.value.title.trim()) return
  try {
    const saved = props.api.saveFishpondPost({
      title: newPost.value.title.trim(),
      platform: newPost.value.platform,
      model: newPost.value.model.trim(),
      url: newPost.value.url.trim(),
      isDemo: false
    })
    selectedPostId.value = saved.id
    newPost.value = { title: '', platform: '小红书', model: '', url: '' }
    showAddPost.value = false
    emit('notify', `已收藏「${saved.title}」`)
  } catch (err) {
    emit('notify', err?.message || '保存收藏失败')
  }
}

function patrolPost(post) {
  selectedPostId.value = post.id
  props.api.touchFishpondPostChecked(post.id)
  if (post.url && /^https?:\/\//i.test(post.url)) {
    window.open(post.url, '_blank', 'noopener,noreferrer')
  }
  nextTick(() => {
    pasteBoxRef.value?.focus()
    pasteBoxRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  })
  emit('notify', `已选中「${post.title}」，复制最新评论贴到第 2 步即可提取买家`)
}

function removePost(post) {
  props.api.deleteFishpondPost(post.id)
  if (selectedPostId.value === post.id) selectedPostId.value = ''
  emit('notify', `已删除收藏「${post.title}」`)
}

// ==================== 第 1 步：站内搜真客导入与直转需求 ====================
function handleImportDiscoveredLead(item) {
  if (!item) return
  const saved = props.api.saveFishpondLeads([{ ...item, isDemo: false }])
  const target = saved[0] || saved.mergedLeads?.[0]
  if (target) {
    leadStatusTab.value = 'fresh'
    selectLead(target)
  }
  emit('notify', saved.length ? `已将「${item.nickname}」收入待联系名单，右侧已配好联系话术` : `已在名单中，已同步补全「${item.nickname}」最新信息`)
}

function handleImportDiscoveredBatch(items = []) {
  if (!Array.isArray(items) || !items.length) return
  const saved = props.api.saveFishpondLeads(items.map((it) => ({ ...it, isDemo: false })))
  if (saved[0]) {
    leadStatusTab.value = 'fresh'
    selectLead(saved[0])
  }
  emit('notify', `已批量收入 ${saved.length} 条新客户线索${saved.mergedCount ? `，合并更新已有 ${saved.mergedCount} 条` : ''}`)
}

function handleConvertDiscoveredLead(item) {
  if (!item) return
  const saved = props.api.saveFishpondLeads([{ ...item, isDemo: false }])
  const target = saved[0] || saved.mergedLeads?.[0]
  if (target) {
    selectLead(target)
    openConvertModal(target)
  }
}

// ==================== 第 2 步：评论 / 招采提取 ====================
const rawPasteText = ref('')
const isSamplePaste = ref(false)
const aiLoading = ref(false)
const lastParseSummary = ref('')
const lastFilteredNoise = ref([])
const showNoiseModal = ref(false)

function clearPasteBox() {
  rawPasteText.value = ''
  isSamplePaste.value = false
}

function fillSampleComments() {
  isSamplePaste.value = true
  rawPasteText.value = [
    '北京多模态小周',
    '请问 2 台 H200 八卡整机租半年含税包电大概什么价位？我们需要 IB 互联，能先远程测一下吞吐吗？',
    '2小时前 北京 回复',
    '',
    '路过蹲一下',
    '蹲一个',
    '1小时前 江苏 回复',
    '',
    '成都视觉工作室王总',
    '我们团队跑视频推理急找 2 台 4090 整机包月，预算 8 万左右，有靠谱机房推荐吗？',
    '今天 10:15 四川 回复',
    '',
    '博主(作者)',
    '回复 @成都视觉工作室王总 晚点发你参考',
    '今天 10:30 上海 回复'
  ].join('\n')
}

function fillSampleTender() {
  isSamplePaste.value = true
  rawPasteText.value = [
    '【算力租赁询价公告】某重点大学人工智能学院多模态训练算力服务器租赁项目',
    '采购单位：华东某大学人工智能研究院',
    '采购需求：NVIDIA H200 八卡整机 2 台，租期 6 个月，要求含税 13% 专票、包电费与高速互联，支持远程压测验收。',
    '预算金额：29.5 万元/月',
    `报价截止时间：${dateToday()}（请提前提交配置单）`,
    '联系人：李老师 电话：021-65889900 邮箱：li.lab@edu-sample.cn'
  ].join('\n')
}

function fillSampleUpstream() {
  isSamplePaste.value = true
  rawPasteText.value = [
    '【演示样例】甘肃庆阳智算中心-陈经理',
    '自家自持机房直出 8 台 H200 八卡 IB 整机，庆阳节点随时可实地看机房并支持免费远程压测，含 13% 专票包电底价 6.8 万/台/月，欢迎靠谱渠道直签对接（演示数据无真实联系方式）。',
    '',
    '【演示样例】华东算力核心渠道-老吴',
    '杭州机房刚空出 4 台 RTX 4090 八卡整机，未税价 18000 元/台/月，可约远程验卡，支持居间返佣（演示数据无真实联系方式）。',
    '',
    '【演示样例】某运营商省政企分公司',
    '中国移动智算中心有 16 台昇腾 910B 整机可排期，可开专票，政企集采优先。',
    '',
    '个人玩家阿强',
    '自己装机出闲置单卡 4090 二手显卡，平时打黑神话用',
    '',
    '全型号显卡最低价秒发',
    '全型号都有全网最低价欢迎私我'
  ].join('\n')
}

function clearDemoFishpondLeads() {
  const demoIds = (props.state.fishpondLeads || []).filter((l) => l.isDemo).map((l) => l.id)
  if (!demoIds.length) return
  for (const id of demoIds) {
    props.api.deleteFishpondLead?.(id)
  }
  activeLeadId.value = ''
  emit('notify', `已清空 ${demoIds.length} 条演示体验样例`)
}

function runUpstreamDemoShowcase() {
  fillSampleUpstream()
  runUpstreamLocalParse()
}

function runUpstreamLocalParse() {
  if (!rawPasteText.value.trim()) {
    emit('notify', '请先粘贴放盘帖、找卡帖评论区或微信群聊天记录')
    return
  }
  const blockedNames = new Set(
    feedbackItems.value
      .filter((it) => it.direction !== 'positive' && it.reason !== 'wrong_phone')
      .flatMap((it) => [it.buyerName, it.nickname, it.winnerCompany])
      .map((s) => String(s || '').trim().toLowerCase())
      .filter((s) => s.length >= 2)
  )
  const parsed = parseUpstreamSocialInput(rawPasteText.value, {
    platform: '社媒/群聊粘贴',
    today: dateToday(),
    blockedNames
  })
  lastFilteredNoise.value = parsed.filteredNoise || []
  if (!parsed.leads.length) {
    lastParseSummary.value = `已检查 ${parsed.stats.totalBlocks} 条内容，剔除 ${parsed.stats.noiseCount} 条单卡/空壳/噪音，暂未识别到有效上游机房`
    emit('notify', '未识别到有效上游机房，请检查是否包含机型、城市、数量或报价信息')
    return
  }
  const demoFlag = Boolean(isSamplePaste.value)
  const saved = props.api.saveFishpondLeads(parsed.leads.map((l) => ({
    ...l,
    leadRole: 'upstream',
    manualImported: !demoFlag,
    isDemo: demoFlag
  })))
  const mergedCount = Number(saved.mergedCount) || 0
  activeTab.value = 'cockpit'
  activeTrack.value = 'upstream'
  const nonCarrierFirst = (saved.find((x) => !isUpstreamCarrierLead(x) && contactTier(x) >= 1)
    || saved.mergedLeads?.find((x) => !isUpstreamCarrierLead(x) && contactTier(x) >= 1)
    || saved.find((x) => !isUpstreamCarrierLead(x))
    || saved.mergedLeads?.find((x) => !isUpstreamCarrierLead(x))
    || saved[0]
    || saved.mergedLeads?.[0])
  if (nonCarrierFirst && isUpstreamCarrierLead(nonCarrierFirst)) showCarriers.value = true
  leadStatusTab.value = (nonCarrierFirst && contactTier(nonCarrierFirst) === 0) ? 'no_contact' : 'fresh'
  queueSearch.value = ''
  showAllQueueLeads.value = true
  if (nonCarrierFirst) selectLead(nonCarrierFirst)
  lastParseSummary.value = `提取完成：收入 ${saved.length} 条上游机房${mergedCount ? `（补全已有 ${mergedCount} 条）` : ''} · 剔除 ${parsed.stats.noiseCount} 条单卡/空壳噪音${parsed.stats.carrierCount ? ` · 已默认折叠 ${parsed.stats.carrierCount} 家运营商` : ''}`
  emit('notify', `已收入 ${saved.length || mergedCount} 家上游机房线索，并自动踢掉 ${parsed.stats.noiseCount} 条单卡/空壳垃圾`)
  showSocialModal.value = false
}

function runDemoShowcase() {
  fillSampleComments()
  runLocalParse()
}

function runLocalParse() {
  if (!rawPasteText.value.trim()) {
    emit('notify', '请先把复制的评论区文字或招采公告粘贴到第 2 步输入框里')
    return
  }
  const parsed = parseFishpondInput(rawPasteText.value, { post: selectedPost.value, today: dateToday() })
  lastFilteredNoise.value = parsed.filteredNoise || []
  showNoiseModal.value = false
  if (!parsed.leads.length) {
    lastParseSummary.value = `已检查 ${parsed.stats.totalBlocks} 条内容，自动剔除 ${parsed.stats.noiseCount} 条水贴，暂未发现明确租卡买家`
    emit('notify', '这段文字里没发现明确找卡需求，可点开剔除记录核对')
    return
  }
  const demoFlag = Boolean(isSamplePaste.value)
  const payloadLeads = parsed.leads.map((l) => ({
    ...l,
    manualImported: !demoFlag,
    isExpired: false,
    status: 'fresh',
    capturedDate: dateToday(),
    isDemo: demoFlag
  }))
  const saved = props.api.saveFishpondLeads(payloadLeads, { postId: selectedPost.value?.id || '' })
  const mergedCount = Number(saved.mergedCount) || 0
  if (parsed.mode === 'tender') {
    lastParseSummary.value = saved.length
      ? `识别为招采询价公告，已新增 ${saved.length} 条买家记录`
      : `识别为招采询价公告，已合并补全右侧已有买家记录（未重复建卡）`
  } else if (saved.length && mergedCount) {
    lastParseSummary.value = `提取完成：新筛出 ${saved.length} 位买家 · 合并更新已有 ${mergedCount} 位 · 剔除 ${parsed.stats.noiseCount} 条水贴`
  } else if (!saved.length && mergedCount) {
    lastParseSummary.value = `智能合并完成：已补全右侧已有 ${mergedCount} 位买家信息（零重复建卡）`
  } else {
    lastParseSummary.value = `提取完成：新筛出 ${saved.length} 位意向买家 · 自动剔除 ${parsed.stats.noiseCount} 条水贴与自回`
  }
  if (saved.length) {
    activeTab.value = 'cockpit'
    activeTrack.value = 'downstream'
    const firstPick = saved.find((x) => contactTier(x) >= 1) || saved[0]
    leadStatusTab.value = contactTier(firstPick) === 0 ? 'no_contact' : 'fresh'
    queueSearch.value = ''
    showAllQueueLeads.value = true
    selectLead(firstPick)
    showSocialModal.value = false
    emit('notify', `成功筛出 ${saved.length} 位意向买家，右侧已自动备好联系话术`)
  } else if (mergedCount && saved.mergedLeads?.[0]) {
    activeTab.value = 'cockpit'
    activeTrack.value = 'downstream'
    const firstMerged = saved.mergedLeads[0]
    leadStatusTab.value = contactTier(firstMerged) === 0 ? 'no_contact' : 'fresh'
    queueSearch.value = ''
    showAllQueueLeads.value = true
    selectLead(firstMerged)
    showSocialModal.value = false
    emit('notify', '同买家已在右侧名单中，已智能合并补全字段（不重复建卡）')
  } else {
    emit('notify', '这几位买家已经在右侧名单里了（已自动去重）')
  }
}

async function runAiParse() {
  if (!rawPasteText.value.trim()) {
    emit('notify', '请先把复制的评论区文字或招采公告粘贴到第 2 步输入框里')
    return
  }
  aiLoading.value = true
  const demoFlag = Boolean(isSamplePaste.value)
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'fishpond_parse',
        input: rawPasteText.value.trim(),
        context: { post: selectedPost.value ? { title: selectedPost.value.title, platform: selectedPost.value.platform, model: selectedPost.value.model } : null }
      })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok || !Array.isArray(payload.leads) || !payload.leads.length) {
      runLocalParse()
      return
    }
    const enriched = payload.leads.map((l) => ({
      ...l,
      postId: selectedPost.value?.id || '',
      postTitle: selectedPost.value?.title || (l.sourceKind === 'tender' ? '招采公示' : 'AI 识别评论区'),
      platform: selectedPost.value?.platform || (l.sourceKind === 'tender' ? '招采公示' : '小红书'),
      status: 'fresh',
      isDemo: demoFlag
    }))
    const saved = props.api.saveFishpondLeads(enriched, { postId: selectedPost.value?.id || '' })
    const mergedCount = Number(saved.mergedCount) || 0
    if (saved.length && mergedCount) {
      lastParseSummary.value = `AI 深度识别完成：新筛出 ${saved.length} 位买家 · 智能合并更新已有 ${mergedCount} 位`
    } else if (!saved.length && mergedCount) {
      lastParseSummary.value = `AI 深度识别完成：已把精确台数/租期/预算智能补全到已有 ${mergedCount} 张买家卡片（零重卡）`
    } else {
      lastParseSummary.value = `AI 深度识别完成：新筛出 ${saved.length} 位意向买家`
    }
    if (saved.length) {
      activeTab.value = 'cockpit'
      activeTrack.value = 'downstream'
      leadStatusTab.value = 'fresh'
      selectLead(saved[0])
      showSocialModal.value = false
      emit('notify', `AI 识别完成，新筛出 ${saved.length} 位意向买家`)
    } else if (mergedCount && saved.mergedLeads?.[0]) {
      activeTab.value = 'cockpit'
      activeTrack.value = 'downstream'
      leadStatusTab.value = saved.mergedLeads[0].status === 'archived' ? 'archived' : 'fresh'
      selectLead(saved.mergedLeads[0])
      showSocialModal.value = false
      emit('notify', `AI 已把精确参数合并补全到右侧「${saved.mergedLeads[0].nickname}」卡片，未重复建卡`)
    } else {
      emit('notify', 'AI 识别到的买家均已在名单中（已自动去重）')
    }
  } catch {
    runLocalParse()
  } finally {
    aiLoading.value = false
  }
}

// ==================== 第 3 步：买家名单、5 天自动归档与两步话术 ====================
const leadStatusTab = ref('fresh')
const activeLeadId = ref('')
const selectedResourceId = ref('')
const outreachVariant = ref(0)
const undoBanner = ref(null)
let undoTimer = null
const convertedJumpBanner = ref(null)
let convertedJumpTimer = null

function showConvertedJumpHint(label, actionLabel = '') {
  clearTimeout(convertedJumpTimer)
  convertedJumpBanner.value = {
    label,
    actionLabel: actionLabel || (activeTrack.value === 'upstream' ? '查看已入库 →' : '查看已转需求 →')
  }
  convertedJumpTimer = setTimeout(() => { convertedJumpBanner.value = null }, 6000)
}

function jumpToConvertedTab() {
  leadStatusTab.value = 'converted'
  convertedJumpBanner.value = null
  clearTimeout(convertedJumpTimer)
}

function peekNextQueueLeadId(currentId) {
  const list = displayedLeads.value
  const idx = list.findIndex((l) => l.id === currentId)
  if (idx < 0) return list[0]?.id || ''
  return list[idx + 1]?.id || list[idx - 1]?.id || ''
}

const statusTabLabel = computed(() => {
  if (activeTrack.value === 'upstream') {
    return {
      fresh: '待核验',
      contacted: '已联系',
      no_contact: '待补联系方式',
      converted: '已入库',
      archived: '已归档'
    }[leadStatusTab.value] || '待核验'
  }
  return {
    fresh: '待联系',
    contacted: '已联系',
    no_contact: '待补联系方式',
    converted: '已转正式需求',
    archived: '已归档'
  }[leadStatusTab.value] || '待联系'
})

function effectiveLeadStatus(lead) {
  if (!lead) return 'archived'
  if (lead.status === 'converted' || lead.status === 'contacted' || lead.status === 'archived') return lead.status
  // 上游机房与用户手工导入线索不做 5 天过期强归档（避免手工粘贴刚入池却被静默隐藏）
  if (lead.leadRole === 'upstream' || lead.manualImported) return 'fresh'
  if (lead.isExpired) return 'archived'
  if (lead.deadline && lead.deadline < dateToday()) return 'archived'
  if (Number(lead.daysAgo) > 5) return 'archived'
  if (lead.capturedDate) {
    const todayMs = new Date(dateToday() + 'T00:00:00').getTime()
    const capMs = new Date(lead.capturedDate + 'T00:00:00').getTime()
    if (Math.floor((todayMs - capMs) / 86_400_000) > 5) return 'archived'
  }
  return 'fresh'
}

const allVisibleLeads = computed(() =>
  (props.state.fishpondLeads || [])
    .filter(l => !props.state.settings?.hideDemo || !l.isDemo)
    .map(l => ({ ...l, _effectiveStatus: effectiveLeadStatus(l) }))
)

const upstreamAllLeads = computed(() => allVisibleLeads.value.filter(l => l.leadRole === 'upstream'))
const downstreamAllLeads = computed(() => allVisibleLeads.value.filter(l => l.leadRole !== 'upstream'))
const trackScopedLeads = computed(() => activeTrack.value === 'upstream' ? upstreamAllLeads.value : downstreamAllLeads.value)

function upstreamTierBadge(lead) {
  if (isUpstreamCarrierLead(lead)) {
    return { color: 'gray', label: '⚪ 运营商机房' }
  }
  if (lead?.upstreamTier === 'tier_a') {
    const lbl = lead.upstreamTierLabel || '疑似一手实盘'
    return { color: 'teal', label: `🟢 ${lbl}` }
  }
  return { color: 'blue', label: `🔵 ${lead?.upstreamTierLabel || '核心渠道·待验手数'}` }
}

function leadIdentity(lead) {
  return describeLeadIdentityBadge(lead || {})
}

function isUrgentQueueLead(lead) {
  if (!lead) return false
  if (lead.nextFollowAt && lead.nextFollowAt <= todayStr.value && lead.status !== 'converted' && lead.status !== 'archived') return true
  if (lead.daysLeft != null && Number(lead.daysLeft) >= 0 && Number(lead.daysLeft) <= 3) return true
  const mode = resolveLeadPlaybookMode(lead)
  return lead.status === 'fresh' && mode === 'social_comment' && !lead.hostReplied
}

function getLeadInventoryMatch(lead) {
  return matchFishpondLeadToInventory(lead, props.state.resources || [], props.state.deals || [], {
    today: todayStr.value,
    hideDemo: Boolean(props.state.settings?.hideDemo)
  })
}

function isTodayNewLead(lead) {
  if (!lead || lead.status === 'converted' || lead.status === 'archived') return false
  return Boolean(lead.isNewArrival && lead.capturedDate === todayStr.value)
}

const activeDemandCities = computed(() => {
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  const cities = []
  for (const d of (props.state.demands || [])) {
    if (!d || (hideDemo && d.isDemo)) continue
    if (['已转撮合单', '无效·暂停', '已关闭'].includes(d.status || '')) continue
    const city = typeof d.region === 'string' ? d.region : (d.region?.city || d.region?.province || '')
    if (city && !/^(?:不限|全国)$/.test(String(city).trim())) cities.push(city)
  }
  return cities
})

function leadContactTier(lead) {
  return contactTier(lead)
}

function getLeadCuratedReason(lead) {
  if (!lead) return ''
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  if (lead.leadRole === 'upstream') {
    return buildFishpondCuratedReason(lead, {
      demands: props.state.demands || [],
      today: todayStr.value,
      hideDemo
    })
  }
  return buildFishpondCuratedReason(lead, {
    inventoryMatch: getLeadInventoryMatch(lead),
    today: todayStr.value,
    hideDemo
  })
}

function leadMasterHint(lead) {
  if (!lead) return ''
  const bits = []
  if (lead.matchedLibraryName) {
    bits.push(`已有主档：${lead.matchedLibraryName}`)
  }
  const lastDate = lead.contactedAt || lead.followLogs?.[0]?.date || ''
  const lastNote = String(lead.note || lead.followLogs?.[0]?.text || '').trim()
  if (lastDate || lastNote) {
    const datePart = lastDate ? String(lastDate).slice(5, 10) : ''
    const notePart = lastNote ? lastNote.slice(0, 26) : ''
    bits.push(`上次联系：${[datePart, notePart].filter(Boolean).join(' · ')}`)
  }
  return bits.join(' ｜ ')
}

function scoreUpstreamForQueue(lead) {
  const matched = matchUpstreamLeadToActiveDemands(lead, props.state.demands || [], {
    hideDemo: Boolean(props.state.settings?.hideDemo)
  })
  return scoreUpstreamLeadPriority(lead, {
    today: todayStr.value,
    activeDemandCities: activeDemandCities.value,
    matchedDemands: matched
  })
}

const upstreamFreshLeads = computed(() =>
  upstreamAllLeads.value
    .filter(l => l._effectiveStatus === 'fresh' && contactTier(l) >= 1)
    .sort((a, b) => scoreUpstreamForQueue(b) - scoreUpstreamForQueue(a))
)
function leadStaleDays(lead) {
  return computeLeadStaleDays(lead, { today: todayStr.value })
}
const upstreamFreshVisibleCount = computed(() => upstreamFreshLeads.value.filter(l => !isUpstreamCarrierLead(l)).length)
const upstreamContactedVisibleCount = computed(() => contactedLeads.value.filter(l => !isUpstreamCarrierLead(l)).length)
const upstreamNoContactVisibleCount = computed(() => noContactLeads.value.filter(l => !isUpstreamCarrierLead(l)).length)
const upstreamCarrierCount = computed(() => upstreamAllLeads.value.filter(l => l._effectiveStatus === 'fresh' && contactTier(l) >= 1 && isUpstreamCarrierLead(l)).length)

const downstreamFreshLeads = computed(() =>
  downstreamAllLeads.value
    .filter(l => l._effectiveStatus === 'fresh' && contactTier(l) >= 1)
    .sort((a, b) => scoreFishpondLeadPriority(b, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(b).matched })
      - scoreFishpondLeadPriority(a, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(a).matched }))
)

const freshLeads = computed(() => activeTrack.value === 'upstream' ? upstreamFreshLeads.value : downstreamFreshLeads.value)
const contactedLeads = computed(() => {
  const list = trackScopedLeads.value.filter(l => l._effectiveStatus === 'contacted' && contactTier(l) >= 1)
  if (activeTrack.value === 'upstream') {
    return list.sort((a, b) => scoreUpstreamLeadPriority(b, { today: todayStr.value, activeDemandCities: activeDemandCities.value })
      - scoreUpstreamLeadPriority(a, { today: todayStr.value, activeDemandCities: activeDemandCities.value }))
  }
  return list.sort((a, b) => scoreFishpondLeadPriority(b, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(b).matched })
    - scoreFishpondLeadPriority(a, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(a).matched }))
})
const noContactLeads = computed(() => {
  const list = trackScopedLeads.value.filter(l =>
    l._effectiveStatus !== 'converted' && l._effectiveStatus !== 'archived' && contactTier(l) === 0
  )
  if (activeTrack.value === 'upstream') {
    return list.sort((a, b) => scoreUpstreamLeadPriority(b, { today: todayStr.value, activeDemandCities: activeDemandCities.value })
      - scoreUpstreamLeadPriority(a, { today: todayStr.value, activeDemandCities: activeDemandCities.value }))
  }
  return list.sort((a, b) => scoreFishpondLeadPriority(b, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(b).matched })
    - scoreFishpondLeadPriority(a, { today: todayStr.value, inventoryMatched: getLeadInventoryMatch(a).matched }))
})
const convertedLeads = computed(() => trackScopedLeads.value.filter(l => l._effectiveStatus === 'converted'))
const archivedLeads = computed(() => trackScopedLeads.value.filter(l => l._effectiveStatus === 'archived'))
const totalConvertedCount = computed(() => allVisibleLeads.value.filter(l => l._effectiveStatus === 'converted').length)

const todayNewCount = computed(() => freshLeads.value.filter((l) => isTodayNewLead(l)).length)
const matchedInventoryLeadCount = computed(() => downstreamFreshLeads.value.filter((l) => getLeadInventoryMatch(l).matched).length)
const directContactLeadCount = computed(() => freshLeads.value.filter((l) => hasAnyContact(l)).length)
const channelPeerCount = computed(() => downstreamFreshLeads.value.filter((l) => l.leadSubKind === 'channel_peer').length)

const channelFilter = ref('all')

const statusScopedBaseLeads = computed(() => {
  if (leadStatusTab.value === 'contacted') return contactedLeads.value
  if (leadStatusTab.value === 'no_contact') return noContactLeads.value
  if (leadStatusTab.value === 'converted') return convertedLeads.value
  if (leadStatusTab.value === 'archived') return archivedLeads.value
  return freshLeads.value
})

const foldedCarrierCount = computed(() => {
  if (activeTrack.value !== 'upstream') return 0
  return statusScopedBaseLeads.value.filter((l) => isUpstreamCarrierLead(l)).length
})

const filteredQueueLeads = computed(() => {
  let list = statusScopedBaseLeads.value
  const kw = queueSearch.value.trim().toLowerCase()
  if (activeTrack.value === 'upstream') {
    // 搜索框有关键词时自动穿透折叠，确保搜运营商/机房名不会静默搜空
    if (!showCarriers.value && !kw) {
      list = list.filter((l) => !isUpstreamCarrierLead(l))
    }
  } else {
    if (leadStatusTab.value === 'fresh' && onlyTodayNew.value && !kw) {
      list = list.filter((l) => isTodayNewLead(l))
    }
  }
  if (kw) {
    list = list.filter((l) => {
      const hay = [l.nickname, l.winnerCompany, l.modelText, l.regionHint, l.platform, l.summary, l.rawText, l.phone, l.wechat, l.email, l.qq].join(' ').toLowerCase()
      return hay.includes(kw)
    })
  }
  return list
})

const isCuratedCapActive = computed(() =>
  leadStatusTab.value === 'fresh' && !queueSearch.value.trim() && !showAllQueueLeads.value
)

const displayedLeads = computed(() =>
  isCuratedCapActive.value ? filteredQueueLeads.value.slice(0, 10) : filteredQueueLeads.value
)

const curatedHiddenCount = computed(() =>
  Math.max(0, filteredQueueLeads.value.length - displayedLeads.value.length)
)

const activeLead = computed(() =>
  displayedLeads.value.find(l => l.id === activeLeadId.value)
  || displayedLeads.value[0]
  || null
)

const upstreamOutreachPack = computed(() =>
  buildUpstreamOutreachTexts({
    lead: activeLead.value || {},
    variantIndex: outreachVariant.value
  })
)

const upstreamDemandGaps = computed(() =>
  computeUpstreamDemandGaps(props.state.demands || [], props.state.resources || [], {
    hideDemo: Boolean(props.state.settings?.hideDemo)
  })
)

const activeUpstreamMatchedDemands = computed(() =>
  activeLead.value && activeTrack.value === 'upstream'
    ? matchUpstreamLeadToActiveDemands(activeLead.value, props.state.demands || [], { hideDemo: Boolean(props.state.settings?.hideDemo) })
    : []
)

const activeUpstreamPriceBand = computed(() =>
  activeLead.value && activeTrack.value === 'upstream'
    ? computeInternalUpstreamPriceBand(props.state.fishpondLeads || [], props.state.resources || [], {
      modelText: activeLead.value.modelText || '',
      regionHint: activeLead.value.regionHint || ''
    })
    : { ready: false, sampleCount: 0 }
)

const activeUpstreamCorpLinks = computed(() =>
  activeLead.value && activeTrack.value === 'upstream'
    ? buildUpstreamEnterpriseLinks(activeLead.value.winnerCompany || activeLead.value.nickname || '')
    : []
)

const activeUpstreamAllInCalc = computed(() => {
  const lead = activeLead.value
  if (!lead || activeTrack.value !== 'upstream') return { valid: false, additions: [], priceAlerts: [] }
  return calculateUpstreamAllInMonthly({
    quoteAmount: lead.quoteAmount,
    quoteUnit: lead.quoteUnit || '元/台/月',
    priceMode: lead.priceMode || '',
    allInFlags: lead.allInFlags || {},
    modelText: lead.modelText || '',
    regionHint: lead.regionHint || '',
    deliveryType: lead.deliveryType || '现货'
  })
})

const activeUpstreamLiveRiskFlags = computed(() => {
  const lead = activeLead.value
  if (!lead || activeTrack.value !== 'upstream') return []
  const flags = [...(Array.isArray(lead.riskFlags) ? lead.riskFlags : [])]
  const scale = checkCorpScaleMismatch({
    insuredCount: lead.insuredCount,
    claimedCards: lead.claimedCards || lead.totalCards,
    claimedMachines: lead.machineCount
  })
  if (scale.mismatched && !flags.includes(scale.warning)) flags.unshift(scale.warning)
  for (const pa of activeUpstreamAllInCalc.value.priceAlerts || []) {
    if (!flags.includes(pa.text)) flags.push(pa.text)
  }
  return [...new Set(flags)]
})

const activeUpstreamLiveRiskLevel = computed(() => {
  const lead = activeLead.value
  if (!lead || activeTrack.value !== 'upstream') return 'none'
  if (lead.riskLevel === 'red') return 'red'
  const scale = checkCorpScaleMismatch({
    insuredCount: lead.insuredCount,
    claimedCards: lead.claimedCards || lead.totalCards,
    claimedMachines: lead.machineCount
  })
  if (scale.mismatched) return 'red'
  if ((activeUpstreamAllInCalc.value.priceAlerts || []).some((pa) => pa.level === 'red')) return 'red'
  return activeUpstreamLiveRiskFlags.value.length ? 'yellow' : 'none'
})

function toggleUpstreamAllInFlag(key) {
  if (!activeLead.value) return
  const cur = activeLead.value.allInFlags || { tax: false, power: false, ib: false, ops: false }
  const next = { ...cur, [key]: !cur[key] }
  props.api.updateFishpondLeadFields(activeLead.value.id, { allInFlags: next })
}

function updateUpstreamQuickField(field, value) {
  if (!activeLead.value) return
  props.api.updateFishpondLeadFields(activeLead.value.id, { [field]: value })
}

const activeInventoryMatch = computed(() =>
  activeLead.value ? getLeadInventoryMatch(activeLead.value) : { matched: false, badge: '', bestResource: null }
)

function copyAntiBypassSourcing(lead) {
  if (!lead) return
  const txt = buildAntiBypassSourcingText(lead)
  copyText(txt, '已复制防跳单上游调货单（已抹掉客户公司名与联系方式），可直接发上游机房群')
}

const candidateResources = computed(() => {
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  const list = (props.state.resources || []).filter(r =>
    (!hideDemo || !r.isDemo)
    && !['已下架', '下架', '已租出', '已售出'].includes(r.listingStatus || '')
  )
  const leadModel = String(activeLead.value?.modelText || '').toLowerCase()
  return [...list].sort((a, b) => {
    const am = String(a.modelText || a.model || '').toLowerCase()
    const bm = String(b.modelText || b.model || '').toLowerCase()
    const aHit = leadModel && (am.includes(leadModel.slice(0, 4)) || leadModel.includes(am.slice(0, 4))) ? 0 : 1
    const bHit = leadModel && (bm.includes(leadModel.slice(0, 4)) || leadModel.includes(bm.slice(0, 4))) ? 0 : 1
    return aHit - bHit
  }).slice(0, 8)
})

const selectedResource = computed(() =>
  candidateResources.value.find(r => r.id === selectedResourceId.value) || candidateResources.value[0] || null
)

const outreachPack = computed(() =>
  buildFishpondOutreachTexts({
    lead: activeLead.value || {},
    resource: selectedResource.value,
    role: props.state.role,
    variantIndex: outreachVariant.value
  })
)

const step1CopyLabel = computed(() => {
  const m = outreachPack.value.playbookMode
  if (m === 'social_comment') return '复制回复'
  if (m === 'wechat_group') return '复制验证语'
  return '复制电话稿'
})

const quickPhoneDraft = ref('')
const quickEmailDraft = ref('')
const quickWechatDraft = ref('')
const quickQqDraft = ref('')

function saveQuickPhone() {
  if (!activeLead.value) return
  const clean = quickPhoneDraft.value.trim()
  if (!clean) return
  try {
    const wasNoContact = contactTier(activeLead.value) === 0
    props.api.updateFishpondLeadFields(activeLead.value.id, { phone: clean })
    quickPhoneDraft.value = ''
    emit('notify', wasNoContact ? `已保存电话 ${clean}，线索已自动回到原工作队列` : `已保存电话 ${clean}，可直接点击复制拨打`)
  } catch (err) {
    emit('notify', err?.message || '保存电话失败')
  }
}

function saveQuickContact() {
  if (!activeLead.value) return
  const phone = quickPhoneDraft.value.trim()
  const email = quickEmailDraft.value.trim()
  const wechat = quickWechatDraft.value.trim()
  const qq = quickQqDraft.value.trim()
  if (!phone && !email && !wechat && !qq) return
  try {
    const wasNoContact = contactTier(activeLead.value) === 0
    const nextId = wasNoContact ? peekNextQueueLeadId(activeLead.value.id) : ''
    const patch = {}
    if (phone) patch.phone = phone
    if (email) patch.email = email
    if (wechat) patch.wechat = wechat
    if (qq) patch.qq = qq
    props.api.updateFishpondLeadFields(activeLead.value.id, patch)
    quickPhoneDraft.value = ''
    quickEmailDraft.value = ''
    quickWechatDraft.value = ''
    quickQqDraft.value = ''
    if (wasNoContact && nextId) activeLeadId.value = nextId
    emit('notify', wasNoContact ? '联系方式已补全，该线索已自动回到原状态队列' : '联系方式已保存，可直接点击复制对接')
  } catch (err) {
    emit('notify', err?.message || '保存联系方式失败')
  }
}

const leadListRef = ref(null)
const showEditLead = ref(false)
const editLeadForm = ref({
  nickname: '',
  contactName: '',
  modelText: '',
  machineCount: '',
  rentMonths: '',
  budget: '',
  regionHint: '',
  quoteAmount: '',
  priceMode: '',
  phone: '',
  wechat: '',
  email: '',
  qq: ''
})
const noteDraft = ref({ text: '', nextFollowAt: '' })
const followPresets = computed(() => [
  { key: 'tomorrow', label: '明天', date: addDaysIso(todayStr.value, 1) },
  { key: 'plus3', label: '3天后', date: addDaysIso(todayStr.value, 3) },
  { key: 'nextMon', label: '下周一', date: resolveChineseRelativeDate('下周一', todayStr.value).date || addDaysIso(todayStr.value, 7) }
])

function fillEditLeadForm(lead) {
  if (!lead) return
  editLeadForm.value = {
    nickname: lead.nickname || '',
    contactName: lead.contactName || '',
    modelText: lead.modelText || '',
    machineCount: lead.machineCount ?? '',
    rentMonths: lead.rentMonths ?? '',
    budget: lead.budget ?? '',
    regionHint: lead.regionHint || '',
    quoteAmount: lead.quoteAmount ?? '',
    priceMode: lead.priceMode || '',
    phone: lead.phone || '',
    wechat: lead.wechat || '',
    email: lead.email || '',
    qq: lead.qq || ''
  }
}

watch(() => activeLead.value?.id, () => {
  const lead = activeLead.value
  quickPhoneDraft.value = ''
  quickEmailDraft.value = ''
  quickWechatDraft.value = ''
  quickQqDraft.value = ''
  noteDraft.value = {
    text: '',
    nextFollowAt: lead?.nextFollowAt || ''
  }
  if (showEditLead.value && lead) {
    fillEditLeadForm(lead)
  }
}, { immediate: true })

function selectLead(lead) {
  if (!lead) return
  activeLeadId.value = lead.id
  lastSelectedByTrack.value[activeTrack.value] = lead.id
  outreachVariant.value = 0
  const invMatch = getLeadInventoryMatch(lead)
  if (invMatch?.bestResource?.id) {
    selectedResourceId.value = invMatch.bestResource.id
  } else if (candidateResources.value.length) {
    selectedResourceId.value = candidateResources.value[0].id
  }
}

function focusLeadById(rawId) {
  const targetId = String(rawId || '').trim()
  if (!targetId) return false
  const found = allVisibleLeads.value.find(l => l.id === targetId)
  if (!found) return false
  activeTab.value = 'cockpit'
  activeTrack.value = found.leadRole === 'upstream' ? 'upstream' : 'downstream'
  if (isUpstreamCarrierLead(found)) showCarriers.value = true
  leadStatusTab.value = (found._effectiveStatus !== 'converted' && found._effectiveStatus !== 'archived' && contactTier(found) === 0)
    ? 'no_contact'
    : (found._effectiveStatus || 'fresh')
  showAllQueueLeads.value = true
  selectLead(found)
  nextTick(() => {
    const el = leadListRef.value?.querySelector?.(`[data-lead-id="${targetId}"]`)
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  })
  return true
}

function toggleEditLead() {
  if (!showEditLead.value && activeLead.value) {
    fillEditLeadForm(activeLead.value)
  }
  showEditLead.value = !showEditLead.value
}

function submitEditLead() {
  if (!activeLead.value) return
  try {
    props.api.updateFishpondLeadFields(activeLead.value.id, editLeadForm.value)
    showEditLead.value = false
    emit('notify', activeTrack.value === 'upstream'
      ? '机房信息已更新，排雷预警与核验话术已同步刷新'
      : '买家信息已更新，下方联系话术已同步刷新')
  } catch (err) {
    emit('notify', err?.message || '更新买家信息失败')
  }
}

function submitFollowNote() {
  if (!activeLead.value) return
  try {
    const updated = props.api.addFishpondLeadNote(activeLead.value.id, {
      text: noteDraft.value.text,
      nextFollowAt: noteDraft.value.nextFollowAt
    })
    noteDraft.value.text = ''
    noteDraft.value.nextFollowAt = updated.nextFollowAt || ''
    emit('notify', updated.nextFollowAt ? `跟进已记下，将于 ${updated.nextFollowAt} 在工作台提醒回访` : '跟进备注已保存')
  } catch (err) {
    emit('notify', err?.message || '保存跟进失败')
  }
}

function cycleVariant() {
  const len = outreachPack.value?.step1?.angles?.length || OUTREACH_ANGLES.length
  outreachVariant.value = (outreachVariant.value + 1) % Math.max(1, len)
}

function markLeadStatus(lead, nextStatus, label) {
  const prevSnapshot = {
    status: lead.status || 'fresh',
    contactedAt: lead.contactedAt || '',
    nextFollowAt: lead.nextFollowAt || ''
  }
  const prevTab = leadStatusTab.value
  props.api.updateFishpondLeadStatus(lead.id, nextStatus)
  clearTimeout(undoTimer)
  undoBanner.value = { leadId: lead.id, prevSnapshot, prevTab, label }
  undoTimer = setTimeout(() => { undoBanner.value = null }, 5000)
  emit('notify', label)
}

function removeLeadQuick(lead) {
  if (!lead?.id || typeof props.api.deleteFishpondLead !== 'function') return
  const nextId = peekNextQueueLeadId(lead.id)
  props.api.deleteFishpondLead(lead.id)
  if (nextId) activeLeadId.value = nextId
  emit('notify', `已删除「${lead.nickname}」`)
}

function markLeadContactedQuick(lead) {
  const prevTab = leadStatusTab.value
  const res = props.api.markFishpondLeadContacted(lead.id, { followInDays: 2, today: todayStr.value })
  if (!res) return
  activeLeadId.value = lead.id
  leadStatusTab.value = 'contacted'
  noteDraft.value.nextFollowAt = res.lead.nextFollowAt || ''
  const label = `已将「${lead.nickname}」标为已联系，默认约 ${res.lead.nextFollowAt || '2天后'} 回访`
  clearTimeout(undoTimer)
  undoBanner.value = { leadId: lead.id, prevSnapshot: res.prevSnapshot, prevTab, label }
  undoTimer = setTimeout(() => { undoBanner.value = null }, 5000)
  emit('notify', label)
}

function executeUndo() {
  if (!undoBanner.value) return
  const { leadId, prevSnapshot, prevStatus, prevTab } = undoBanner.value
  if (prevSnapshot) {
    const patch = {
      contactedAt: prevSnapshot.contactedAt,
      nextFollowAt: prevSnapshot.nextFollowAt
    }
    if (Object.prototype.hasOwnProperty.call(prevSnapshot, 'lastVerifiedAt')) {
      patch.lastVerifiedAt = prevSnapshot.lastVerifiedAt
    }
    props.api.updateFishpondLeadStatus(leadId, prevSnapshot.status, patch)
  } else {
    props.api.updateFishpondLeadStatus(leadId, prevStatus || 'fresh')
  }
  if (prevTab) leadStatusTab.value = prevTab
  activeLeadId.value = leadId
  clearTimeout(undoTimer)
  undoBanner.value = null
  emit('notify', '已撤销刚才的操作')
}

// ==================== 上游机房转正式货源库 / 转上游合作同行 ====================
const convertResourceModalLead = ref(null)
const convertResourceForm = ref({
  supplierName: '',
  modelText: '',
  rentableMachines: '',
  region: '',
  ownership: '待确认',
  quoteAmount: '',
  quoteUnit: '元/台/月',
  priceMode: '待确认',
  contactName: '',
  phone: '',
  wechat: '',
  email: '',
  qq: '',
  manuallyConfirmed: false
})

function pickCleanPersonContact(lead = {}) {
  const rawName = String(lead.contactName || '').trim()
  const nick = String(lead.nickname || '').trim()
  const looksLikeOrg = (s) => !s || s === nick || s.length > 8 || /(?:有限公司|股份有限公司|有限责任公司|集团|中心|研究院|研究所|大学|学院|医院|科技|算力|网络|实业|通信|信息)/.test(s)
  if (rawName && !looksLikeOrg(rawName)) return rawName
  const hay = `${lead.rawText || ''} ${lead.summary || ''}`
  const m = hay.match(/(?:供应商联系人|中标联系人|项目联系人|联系人|对接人)[:：\s]*([\u4e00-\u9fa5]{2,4})(?![\u4e00-\u9fa5]*?(?:公司|中心|大学|科技))/)
  return m && !looksLikeOrg(m[1]) ? m[1] : ''
}

function openConvertResourceModal(lead) {
  if (!lead) return
  convertResourceModalLead.value = lead
  const normUnit = String(lead.quoteUnit || '元/台/月')
    .replace(/\s+/g, '')
    .replace('元/卡/小时', '元/卡/时')
  const validUnit = ['元/台/月', '元/卡/月', '元/卡/时'].includes(normUnit) ? normUnit : '元/台/月'
  convertResourceForm.value = {
    supplierName: lead.nickname || lead.contactName || '',
    modelText: lead.modelText || '',
    rentableMachines: lead.machineCount ?? '',
    region: lead.regionHint || '',
    ownership: (lead.handTier === '二手' || lead.handTier === '三手') ? '渠道代维' : '待确认',
    quoteAmount: lead.quoteAmount ?? '',
    quoteUnit: validUnit,
    priceMode: lead.priceMode === '未税' ? '未税' : (lead.priceMode === '含税' ? '含税' : '待确认'),
    contactName: pickCleanPersonContact(lead),
    phone: lead.phone || '',
    wechat: lead.wechat || '',
    email: lead.email || '',
    qq: lead.qq || '',
    manuallyConfirmed: false
  }
}

function confirmCreateResource() {
  if (!convertResourceModalLead.value) return
  try {
    const srcLead = convertResourceModalLead.value
    const nextId = peekNextQueueLeadId(srcLead.id)
    const isConfirmed = Boolean(convertResourceForm.value.manuallyConfirmed)
    const resource = props.api.convertFishpondLeadToResource(srcLead.id, {
      ...convertResourceForm.value,
      evidenceBasis: isConfirmed ? '人工已确认' : '公开来源待核',
      manuallyConfirmed: isConfirmed,
      forceNew: true
    })
    recordPositiveFeedbackSilently(srcLead)
    convertResourceModalLead.value = null
    if (nextId) {
      activeLeadId.value = nextId
      lastSelectedByTrack.value[activeTrack.value] = nextId
    }
    const msg = `已转入正式货源库「${resource.supplierName}」${isConfirmed ? '' : '（公开来源待核）'}，已切到下一条继续处理`
    showConvertedJumpHint(msg, '查看已入库 →')
    emit('notify', msg)
  } catch (err) {
    emit('notify', err?.message || '转入正式货源库失败')
  }
}

function saveLeadAsUpstreamPeer(lead) {
  if (!lead) return
  try {
    const nextId = peekNextQueueLeadId(lead.id)
    const peer = props.api.convertFishpondLeadToIntermediary(lead.id, {
      channelRole: '上游找货同行'
    })
    recordPositiveFeedbackSilently(lead)
    if (nextId) {
      activeLeadId.value = nextId
      lastSelectedByTrack.value[activeTrack.value] = nextId
    }
    const msg = `已将「${peer.name}」存入人脉同行，已切到下一条继续处理`
    showConvertedJumpHint(msg, '查看已入库 →')
    emit('notify', msg)
  } catch (err) {
    emit('notify', err?.message || '存入上游合作同行失败')
  }
}

// ==================== 转入正式需求：确认小窗 + 相似老客户防撞单 ====================
const convertModalLead = ref(null)
const convertForm = ref({
  customerName: '',
  modelText: '',
  machineCount: '',
  rentMonths: '',
  budget: '',
  budgetPeriod: '月',
  contactName: '',
  phone: '',
  wechat: '',
  email: '',
  qq: '',
  manuallyConfirmed: false
})

function openConvertModal(lead) {
  if (!lead) return
  convertModalLead.value = lead
  const isProjectTotal = lead.sourceKind === 'tender' || lead.sourceKind === 'web_lead'
  convertForm.value = {
    customerName: lead.nickname || lead.contactName || '',
    modelText: lead.modelText || '',
    machineCount: lead.machineCount ?? '',
    rentMonths: lead.rentMonths ?? '',
    budget: lead.budget ?? '',
    budgetPeriod: isProjectTotal ? '总价' : '月',
    contactName: pickCleanPersonContact(lead),
    phone: lead.phone || '',
    wechat: lead.wechat || '',
    email: lead.email || '',
    qq: lead.qq || '',
    manuallyConfirmed: false
  }
}

const duplicateDemands = computed(() => {
  if (!convertModalLead.value || typeof props.api.findDuplicateRecords !== 'function') return []
  return props.api.findDuplicateRecords(
    'demand',
    {
      customerName: convertForm.value.customerName,
      modelText: convertForm.value.modelText,
      machineCount: convertForm.value.machineCount,
      budget: convertForm.value.budget,
      phone: convertForm.value.phone,
      wechat: convertForm.value.wechat
    },
    { hideDemo: Boolean(props.state.settings?.hideDemo) }
  )
})

function mergeIntoExistingDemand(dup) {
  if (!convertModalLead.value || !dup?.id) return
  try {
    const srcLead = convertModalLead.value
    const nextId = peekNextQueueLeadId(srcLead.id)
    const demand = props.api.linkFishpondLeadToDemand(srcLead.id, dup.id, convertForm.value)
    recordPositiveFeedbackSilently(srcLead)
    convertModalLead.value = null
    if (nextId) {
      activeLeadId.value = nextId
      lastSelectedByTrack.value[activeTrack.value] = nextId
    }
    const msg = `已把本次询价补到老需求「${demand.customerName}」，已切到下一条继续处理`
    showConvertedJumpHint(msg, '查看已转需求 →')
    emit('notify', msg)
  } catch (err) {
    emit('notify', err?.message || '归并到老需求失败')
  }
}

function confirmCreateNewDemand() {
  if (!convertModalLead.value) return
  try {
    const srcLead = convertModalLead.value
    const nextId = peekNextQueueLeadId(srcLead.id)
    const demand = props.api.convertFishpondLeadToDemand(srcLead.id, {
      ...convertForm.value,
      forceNew: true
    })
    recordPositiveFeedbackSilently(srcLead)
    convertModalLead.value = null
    if (nextId) {
      activeLeadId.value = nextId
      lastSelectedByTrack.value[activeTrack.value] = nextId
    }
    const msg = `已转入正式客户需求「${demand.customerName}」，已切到下一条继续处理`
    showConvertedJumpHint(msg, '查看已转需求 →')
    emit('notify', msg)
  } catch (err) {
    emit('notify', err?.message || '转入正式需求失败')
  }
}

function shortRegion(region) {
  if (!region) return '全国'
  if (typeof region === 'string') return region.slice(0, 6)
  return (region.city || region.province || '全国').replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, '')
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text)
    emit('notify', successMsg)
    return true
  } catch {
    emit('notify', '复制失败，请手动选中复制')
    return false
  }
}

async function copyOutreachAndMark(text, baseMsg) {
  const ok = await copyText(text, baseMsg)
  const lead = activeLead.value
  if (!ok || !lead || lead.status === 'converted') return
  const wasFresh = (lead.status || 'fresh') === 'fresh'
  const hadFollow = Boolean(lead.nextFollowAt)
  if (wasFresh || !hadFollow) {
    const prevTab = leadStatusTab.value
    const res = props.api.markFishpondLeadContacted(lead.id, { followInDays: 2, today: todayStr.value })
    if (res) {
      activeLeadId.value = lead.id
      if (wasFresh) leadStatusTab.value = 'contacted'
      noteDraft.value.nextFollowAt = res.lead.nextFollowAt || ''
      const label = `${baseMsg} · 已自动将「${lead.nickname}」标为已联系（约 ${res.lead.nextFollowAt || '2天后'} 回访）`
      clearTimeout(undoTimer)
      undoBanner.value = { leadId: lead.id, prevSnapshot: res.prevSnapshot, prevTab, label }
      undoTimer = setTimeout(() => { undoBanner.value = null }, 5000)
      emit('notify', label)
    }
  }
}

function copyNickname(lead) {
  copyText(lead.nickname || '', `已复制昵称「${lead.nickname}」，去对应 App 搜索框找他主页即可`)
}

// ==================== 模式 2：自家好货 · 生成小红书图文 ====================
const xhsTemplate = ref('memo')
const xhsTheme = ref('paper')
const selectedXhsSourceId = ref('')
const xhsCanvasRef = ref(null)
const xhsTitleCandidates = ref([])
const xhsTemplateLabelMap = {
  weekly_quote: '本周行情表',
  cloud_vs_monthly: '云按量vs包月',
  voucher_pitfall: '算力券避坑',
  memo: '手机备忘录风',
  saving: '成本拆解表风',
  compare: '报价对比清单',
  poster: '醒目大字报'
}
const xhsDraft = ref({
  title: '',
  coverTitle: '',
  coverSubtitle: '',
  bulletsText: '',
  body: ''
})

const xhsSources = computed(() =>
  getXhsRecommendedSources(props.state, {
    today: dateToday(),
    hideDemo: Boolean(props.state.settings?.hideDemo)
  })
)

const visibleXhsLogs = computed(() =>
  (props.state.fishpondXhsLogs || []).filter(item => !props.state.settings?.hideDemo || !item.isDemo)
)

function xhsSourceRepeatLabel(sourceId) {
  if (!sourceId) return ''
  const rep = checkXhsRepeat(visibleXhsLogs.value, { sourceId, template: xhsTemplate.value, today: todayStr.value })
  if (rep.lastDaysAgo === null) return ''
  return rep.lastDaysAgo === 0 ? '今天发过' : `${rep.lastDaysAgo}天前发过`
}

const currentXhsRepeat = computed(() =>
  checkXhsRepeat(visibleXhsLogs.value, {
    sourceId: selectedXhsSourceId.value,
    template: xhsTemplate.value,
    today: todayStr.value,
    withinDays: 7
  })
)

function markXhsPublished() {
  const currSrc = xhsSources.value.find(s => s.id === selectedXhsSourceId.value)
  const fallbackModel = String(xhsDraft.value.coverTitle || '算力整机').split(/\r?\n/)[0].trim()
  props.api.saveXhsPublishLog({
    sourceId: selectedXhsSourceId.value,
    modelText: currSrc?.modelText || fallbackModel || '算力整机',
    template: xhsTemplate.value,
    theme: xhsTheme.value,
    title: xhsDraft.value.title,
    publishedAt: todayStr.value,
    isDemo: false
  })
  emit('notify', '已记入发布记录，后续 7 天内选同批货会自动提示防重样')
}

function removeXhsLog(id) {
  props.api.deleteXhsPublishLog(id)
  emit('notify', '已删除该条小红书发布记录')
}

function applyXhsSource(src) {
  selectedXhsSourceId.value = src?.id || ''
  const pack = buildXhsCopyPack({ source: src || {}, template: xhsTemplate.value })
  xhsTitleCandidates.value = pack.titles
  xhsDraft.value = {
    title: pack.title,
    coverTitle: pack.coverTitle,
    coverSubtitle: pack.coverSubtitle,
    bulletsText: pack.coverBullets.join('\n'),
    body: pack.body
  }
  nextTick(renderXhsCanvas)
}

function switchXhsTemplate(tpl) {
  xhsTemplate.value = tpl
  const curr = xhsSources.value.find(s => s.id === selectedXhsSourceId.value) || xhsSources.value[0] || {}
  applyXhsSource(curr)
}

const xhsFullText = computed(() => [
  xhsDraft.value.title,
  xhsDraft.value.coverTitle,
  xhsDraft.value.coverSubtitle,
  xhsDraft.value.bulletsText,
  xhsDraft.value.body
].join('\n'))

const xhsCompliance = computed(() => scanCopyCompliance(xhsFullText.value))
const xhsHighlightSegments = computed(() => splitCopyHighlightSegments(xhsDraft.value.title + '\n' + xhsDraft.value.body))

function fixAllXhsCopy() {
  xhsDraft.value.title = sanitizePublicCopy(xhsDraft.value.title, { includePublic: true }).text
  xhsDraft.value.coverTitle = sanitizePublicCopy(xhsDraft.value.coverTitle, { includePublic: true }).text
  xhsDraft.value.coverSubtitle = sanitizePublicCopy(xhsDraft.value.coverSubtitle, { includePublic: true }).text
  xhsDraft.value.bulletsText = sanitizePublicCopy(xhsDraft.value.bulletsText, { includePublic: true }).text
  xhsDraft.value.body = sanitizePublicCopy(xhsDraft.value.body, { includePublic: true }).text
  emit('notify', '已自动替换成安全合规词，封面图已同步更新')
}

function copyXhsFullPost() {
  const full = `${xhsDraft.value.title}\n\n${xhsDraft.value.body}`
  copyText(full, '已复制小红书标题与正文')
}

function renderXhsCanvas() {
  renderXhsCoverCanvas(xhsCanvasRef.value, {
    template: xhsTemplate.value,
    theme: xhsTheme.value,
    draft: xhsDraft.value,
    today: todayStr.value
  })
}

async function copyCanvasImage() {
  const canvas = xhsCanvasRef.value
  if (!canvas) return
  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob || typeof navigator.clipboard?.write !== 'function' || typeof window.ClipboardItem === 'undefined') {
      downloadCanvasPng()
      emit('notify', '当前浏览器不支持直接复制图片，已为您自动下载高清 PNG')
      return
    }
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })])
    emit('notify', '已复制 1080×1440 高清封面图，可直接 Ctrl+V 发群或小红书')
  } catch {
    downloadCanvasPng()
    emit('notify', '剪贴板写入受限，已自动为您下载高清 PNG')
  }
}

function downloadCanvasPng() {
  const canvas = xhsCanvasRef.value
  if (!canvas) return
  const link = document.createElement('a')
  link.download = `算力好货封面-${dateToday()}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
  emit('notify', '已导出高清 PNG 封面图')
}

function resolveXhsSourceById(rawSourceId) {
  const sid = String(rawSourceId || '').trim()
  if (!sid) return null
  const hit = xhsSources.value.find((s) => s.id === sid || s.resourceId === sid || s.dealId === sid)
  if (hit) return hit
  const res = (props.state.resources || []).find((r) => r.id === sid)
  if (res) {
    const validQuote = (res.quotes || []).find((q) => Number(q.amount) > 0)
    return {
      id: `inv_${res.id}`,
      sourceType: 'inventory',
      resourceId: res.id,
      modelText: res.modelText || res.model || res.customModel || '算力整机',
      regionLabel: shortRegion(res.region),
      quantity: Number(res.rentableMachines || res.stock?.qty) || 2,
      basePrice: Number(validQuote?.amount) || 0,
      clusterNetwork: res.clusterNetwork || '',
      electricityIncluded: Boolean(res.feeInclusions?.electricityIncluded),
      trialSupported: Boolean(res.trialSupported)
    }
  }
  const deal = (props.state.deals || []).find((d) => d.id === sid)
  if (deal) {
    const linkedRes = (props.state.resources || []).find((r) => r.id === deal.primaryResourceId)
    return {
      id: `exp_${deal.id}`,
      sourceType: 'expiring_lease',
      dealId: deal.id,
      resourceId: linkedRes?.id || '',
      modelText: linkedRes?.modelText || linkedRes?.model || String(deal.title || '').split('·').pop()?.trim() || '算力整机',
      regionLabel: shortRegion(linkedRes?.region),
      quantity: Number(deal.contract?.quantity) || 1,
      basePrice: Number(linkedRes?.quotes?.[0]?.amount || deal.contract?.unitPrice) || 0,
      daysUntilFree: 15
    }
  }
  return null
}

function applyRouteDeepLink() {
  const q = route.query || {}
  if (q.tab === 'xhs') {
    activeTab.value = 'xhs'
    const customSrc = resolveXhsSourceById(q.sourceId)
    if (customSrc) {
      applyXhsSource(customSrc)
      return true
    }
  }
  if (q.campaignResourceId) {
    activeTab.value = 'cockpit'
    openCampaignModal(String(q.campaignResourceId))
    return true
  }
  if (q.tab === 'radar') {
    activeTab.value = 'cockpit'
    showManualRadarModal.value = true
  }
  if (q.kw) {
    activeTab.value = 'cockpit'
    radarKeyword.value = String(q.kw).trim()
    showManualRadarModal.value = true
  }
  const targetLead = q.lead || q.focus || props.selectedId
  if (targetLead) {
    return focusLeadById(targetLead)
  }
  return false
}

watch([() => xhsDraft.value.coverTitle, () => xhsDraft.value.coverSubtitle, () => xhsDraft.value.bulletsText, xhsTheme, xhsTemplate, activeTab], () => {
  if (activeTab.value === 'xhs') nextTick(renderXhsCanvas)
})

watch(() => [props.selectedId, route.query?.lead, route.query?.focus, route.query?.tab, route.query?.sourceId, route.query?.kw, route.query?.campaignResourceId], () => {
  applyRouteDeepLink()
})

watch(() => (props.state.fishpondLeads || []).length, () => {
  props.api.purgeDirtyFishpondLeads?.({ today: todayStr.value })
}, { immediate: true })

function handleQueueKeydown(e) {
  if (activeTab.value !== 'cockpit') return
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  const tag = String(e.target?.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return
  if (showManualRadarModal.value || showWechatImportModal.value || showCampaignModal.value || showSocialModal.value || showMailModal.value || feedbackModal.value || showFeedbackHistory.value || convertModalLead.value || convertResourceModalLead.value) return
  const list = displayedLeads.value
  if (list.length <= 1) return
  e.preventDefault()
  const curIdx = list.findIndex((l) => l.id === activeLead.value?.id)
  const nextIdx = e.key === 'ArrowDown'
    ? (curIdx < 0 || curIdx >= list.length - 1 ? 0 : curIdx + 1)
    : (curIdx <= 0 ? list.length - 1 : curIdx - 1)
  const target = list[nextIdx]
  if (target) {
    selectLead(target)
    nextTick(() => {
      const el = leadListRef.value?.querySelector?.(`[data-lead-id="${target.id}"]`)
      el?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    })
  }
}

onMounted(() => {
  const purged = props.api.purgeDirtyFishpondLeads?.({ today: todayStr.value }) || 0
  if (purged > 0) {
    emit('notify', `已自动清理 ${purged} 条历史无效门户新闻或超期旧闻`)
  }
  if (visiblePosts.value.length) selectedPostId.value = visiblePosts.value[0].id
  applyXhsSource(xhsSources.value[0] || {})
  loadAutoPatrol()
  loadFishpondFeedback()
  loadOutboundCampaigns()
  loadMailStatsQuick()
  patrolPollTimer = setInterval(loadAutoPatrol, 60000)
  window.addEventListener('keydown', handleQueueKeydown)
  document.addEventListener('click', handleDocClickForMore)
  const handled = applyRouteDeepLink()
  if (!handled && activeTab.value === 'cockpit') {
    if (displayedLeads.value.length) selectLead(displayedLeads.value[0])
    else if (contactedLeads.value.length) {
      leadStatusTab.value = 'contacted'
      selectLead(contactedLeads.value[0])
    }
  }
})

onUnmounted(() => {
  clearTimeout(undoTimer)
  clearTimeout(convertedJumpTimer)
  clearInterval(patrolPollTimer)
  window.removeEventListener('keydown', handleQueueKeydown)
  document.removeEventListener('click', handleDocClickForMore)
})
</script>

<style scoped>
.fishpond-page {
  display: grid;
  gap: 16px;
}
.fishpond-page :deep(.page-hero-head) {
  margin-bottom: 2px;
}
.fp-hero-btn {
  min-height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  font-size: 0.9rem;
  white-space: nowrap;
}

.fp-cockpit-wrap, .fp-radar-tab-wrap {
  display: grid;
  gap: 14px;
}

/* 新客收件箱提醒条 */
.fp-inbox-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  border-radius: 12px;
  background: linear-gradient(90deg, #E8F6F4 0%, #EFF8FC 100%);
  border: 1px solid #B7DDD8;
}
.fp-inbox-banner-text {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 0.92rem;
  color: var(--brand-ink);
}
.fp-live-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #10B981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
  flex-shrink: 0;
}

/* 页签 1：极简主从左右双栏（左选客户 38%，右专注跟进 62%） */
.fp-cockpit-grid {
  display: grid;
  grid-template-columns: minmax(270px, 36%) minmax(0, 64%);
  gap: 16px;
  align-items: start;
}
.fp-queue-card {
  padding: 16px;
  display: grid;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
}
.fp-queue-head {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.fp-channel-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-ch-pill {
  border: 1px solid #D5E1EC;
  background: #F8FAFC;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.78rem;
  cursor: pointer;
}
.fp-ch-pill.active {
  background: #E8F4F8;
  border-color: var(--brand);
  color: var(--brand-ink);
  font-weight: 600;
}
.fp-queue-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  max-height: 680px;
  min-width: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 2px;
}
.fp-q-item {
  border: 1px solid #DCE5EE;
  border-radius: 11px;
  background: #FFFFFF;
  padding: 12px 13px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  min-width: 0;
  box-sizing: border-box;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
}
.fp-q-item:hover {
  border-color: #9BBAC7;
}
.fp-q-item.active {
  border-color: var(--brand);
  background: #F1F9FC;
  box-shadow: 0 3px 10px rgba(21, 64, 78, 0.08);
}
.fp-q-item.urgent {
  border-left: 3.5px solid #D9483B;
}
.fp-q-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.fp-q-top > .tag {
  flex-shrink: 0;
  white-space: nowrap;
}
.fp-q-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 0;
}
.fp-q-title-row > .tag {
  flex-shrink: 0;
  white-space: nowrap;
}
.fp-q-name {
  font-size: 0.94rem;
  color: var(--ink);
  min-width: 0;
  flex: 1 1 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fp-q-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  min-width: 0;
  color: var(--ink-2);
}
.fp-q-budget {
  color: #92400E;
  font-weight: 600;
}
.fp-q-phone {
  color: #1D4ED8;
  font-weight: 500;
}
.fp-q-tags {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  min-width: 0;
}
.fp-q-preview {
  margin: 0;
  font-size: 0.82rem;
  color: var(--ink-3);
  line-height: 1.45;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fp-queue-empty {
  padding: 28px 16px;
  border-radius: 12px;
  background: #F7FAFC;
  border: 1px dashed #CBD9E5;
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 10px;
}
.fp-empty-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}

/* 右列：当前买家专注作战卡片 */
.fp-detail-col {
  min-width: 0;
}
.fp-detail-card {
  padding: 20px 22px;
  display: grid;
  gap: 14px;
}
.fp-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.fp-detail-title-block {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.fp-detail-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-detail-name {
  margin: 0;
  font-size: 1.24rem;
  font-weight: 800;
  color: var(--ink);
  line-height: 1.3;
}
.fp-detail-specs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-spec-pill {
  padding: 4px 10px;
  border-radius: 8px;
  background: #F1F6FA;
  border: 1px solid #DCE6EF;
  font-size: 0.84rem;
  color: var(--ink);
}
.fp-spec-pill.budget {
  background: #FEF3C7;
  border-color: #FDE68A;
  color: #92400E;
  font-weight: 600;
}
.fp-contact-btn {
  border: 1px solid #BFDBFE;
  background: #EFF6FF;
  color: #1D4ED8;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}
.fp-contact-btn:hover {
  background: #DBEAFE;
}
.fp-lookup-bridge {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 10px;
  background: #FFFBEB;
  border: 1px solid #FDE68A;
}
.fp-lookup-links {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  color: #78350F;
}
.fp-lookup-btn {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid #FCD34D;
  color: #92400E;
  font-size: 0.81rem;
  font-weight: 600;
  text-decoration: none;
}
.fp-lookup-btn:hover {
  background: #FEF3C7;
  border-color: #F59E0B;
}
.fp-quick-phone-form {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fp-quick-phone-input {
  width: 185px;
  min-height: 32px;
  padding: 4px 9px;
  font-size: 0.83rem;
  background: #FFFFFF;
}
.fp-checklist-strip {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F0F8FA;
  border: 1px solid #CDE2EA;
  color: var(--brand-ink);
}
.fp-check-item {
  color: var(--ink-2);
}
.fp-detail-quote-box {
  display: grid;
  gap: 7px;
}
.fp-detail-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed #DCE6EF;
}
.fp-detail-foot.is-sticky-upstream {
  position: sticky;
  bottom: 0;
  z-index: 6;
  margin: 4px -18px -18px;
  padding: 12px 18px;
  background: #FFFFFF;
  border-top: 1px solid #DCE6EF;
  border-radius: 0 0 12px 12px;
  box-shadow: 0 -4px 12px rgba(15, 23, 42, 0.05);
}
.fp-detail-empty {
  padding: 48px 24px;
  text-align: center;
  display: grid;
  gap: 8px;
}

/* 页签 2：定时自动巡客与收件箱 */
.fp-autopatrol-ctrls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--brand-ink);
  padding: 6px 12px;
  border-radius: 9px;
  background: #EEF7FA;
  border: 1px solid #CCE0EA;
  cursor: pointer;
}
.fp-inbox-wrap {
  display: grid;
  gap: 10px;
}
.fp-inbox-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 9px;
  background: #F1F8FB;
  border: 1px solid #D1E5EE;
}
.fp-inbox-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  max-height: 360px;
  overflow-y: auto;
  padding-right: 2px;
}
.fp-inbox-card {
  border: 1px solid #D7E3ED;
  border-radius: 11px;
  background: #FFFFFF;
  padding: 12px 14px;
  display: grid;
  gap: 6px;
}
.fp-inbox-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: nowrap;
}
.fp-inbox-top .fp-inline-btns {
  flex-shrink: 0;
  white-space: nowrap;
}
.fp-inbox-name {
  font-size: 0.96rem;
  color: var(--ink);
}
.fp-inbox-summary {
  margin: 0;
  font-size: 0.83rem;
  color: var(--ink-2);
  line-height: 1.48;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fp-inbox-empty {
  padding: 14px;
  border-radius: 10px;
  background: #F8FAFC;
  border: 1px dashed #CBD5E1;
  text-align: center;
}

@media (max-width: 1120px) {
  .fp-cockpit-grid, .fp-inbox-grid {
    grid-template-columns: 1fr;
  }
}

.fp-undo-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-radius: 10px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  color: #92400E;
  font-size: 0.9rem;
}

.fp-patrol-wrap, .fp-xhs-wrap {
  display: grid;
  gap: 16px;
}

/* 统一带编号的步骤卡片 */
.fp-step-card {
  padding: 18px 20px;
  display: grid;
  gap: 14px;
}
.fp-step-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.fp-step-title-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
.fp-step-num {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: linear-gradient(180deg, #215F73 0%, #15404E 100%);
  color: #FFFFFF;
  font-size: 0.92rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
  box-shadow: 0 2px 6px rgba(21, 64, 78, 0.22);
}
.fp-step-title {
  display: block;
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.3;
}
.fp-step-sub {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: var(--ink-3);
  line-height: 1.45;
}
.fp-lead-reason {
  color: #0F6E51;
  font-weight: 500;
}
.fp-contact-chip {
  cursor: pointer;
}

/* 可折叠常看热帖夹 */
.fp-bookmark-drawer {
  padding: 14px 16px;
  border-radius: 11px;
  background: #F5F9FC;
  border: 1px solid #D6E2EC;
  display: grid;
  gap: 12px;
}
.fp-bookmark-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-add-post-form {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid #D5E1EA;
}
.fp-form-row-3 {
  display: grid;
  grid-template-columns: 2fr 1fr 1.2fr;
  gap: 8px;
}
.fp-form-row-url {
  display: flex;
  align-items: center;
  gap: 8px;
}
.fp-form-row-url .input { flex: 1; }
.fp-form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.fp-post-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  max-height: 220px;
  overflow-y: auto;
}
.fp-post-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #DCE6EE;
  background: #FFFFFF;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s;
}
.fp-post-row:hover { border-color: #AAC3CF; }
.fp-post-row.active { border-color: var(--brand); background: #EFF8FB; }
.fp-post-main { min-width: 0; flex: 1; display: grid; gap: 4px; }
.fp-post-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.fp-post-title { font-size: 0.9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fp-post-meta { display: flex; gap: 10px; flex-wrap: wrap; }
.fp-post-ops { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
.btn-pri-soft { background: #EBF5F8; color: var(--brand); border-color: #BFD8E0; }
.fp-icon-del {
  border: 0; background: transparent; color: var(--ink-3);
  font-size: 1.1rem; line-height: 1; padding: 2px 6px; border-radius: 6px; cursor: pointer;
}
.fp-icon-del:hover { background: #FDECE9; color: #C43427; }

/* 主双栏：左第 2 步，右第 3 步 */
.fp-main-grid {
  display: grid;
  grid-template-columns: minmax(340px, 40%) minmax(0, 60%);
  gap: 16px;
  align-items: start;
}
.fp-col-left {
  align-content: start;
}
.fp-col-right {
  display: grid;
  gap: 16px;
}
.fp-sample-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F4F8FB;
  border: 1px solid #E1EAF1;
}
.fp-paste-area {
  min-height: 185px;
  font-size: 0.92rem;
  line-height: 1.65;
}
.fp-paste-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-main-btn {
  min-height: 40px;
  padding: 0 18px;
  border-radius: 10px;
  font-size: 0.92rem;
}
.fp-parse-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  background: #EFF7FA;
  border: 1px solid #D2E6EE;
  color: var(--brand-ink);
}
.fp-noise-box {
  max-height: 140px;
  overflow-y: auto;
  display: grid;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #FAFBFB;
  border: 1px dashed #D8E1E6;
  font-size: 0.84rem;
}
.fp-noise-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }

/* 第 3 步：买家列表与清晰引导空状态 */
.fp-lead-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 4px;
}
.fp-status-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fp-lead-list { display: grid; gap: 10px; max-height: 430px; overflow-y: auto; padding-right: 2px; }
.fp-lead-card {
  border: 1px solid #D8E2EB;
  border-radius: 12px;
  background: #FFFFFF;
  padding: 14px 16px;
  display: grid;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
}
.fp-lead-card:hover { border-color: #9EB9C5; }
.fp-lead-card.active {
  border-color: var(--brand);
  background: #F4FAFC;
  box-shadow: 0 3px 10px rgba(27, 77, 92, 0.08);
}
.fp-lead-card.urgent { border-left: 4px solid #D9483B; }
.fp-lead-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-lead-title-group { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.fp-lead-nick { font-size: 0.98rem; color: var(--ink); }
.fp-unreplied-pill {
  font-size: 0.76rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: #FEE2E2;
  color: #B91C1C;
}
.fp-lead-quick-ops { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-lead-specs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--ink-2); }
.fp-contact-chip {
  padding: 2px 8px;
  border-radius: 6px;
  background: #EEF6FF;
  color: #1D4ED8;
  font-weight: 500;
}
.fp-lead-quote {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
  color: var(--ink-2);
  background: #F7FAFC;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid #E6EEF3;
}
.fp-lead-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-lead-state-btns { display: inline-flex; gap: 12px; }

/* 30 秒看懂的引导空状态 */
.fp-guide-empty {
  padding: 24px 20px;
  border-radius: 12px;
  background: linear-gradient(180deg, #F8FBFD 0%, #F2F7FA 100%);
  border: 1px dashed #C7D7E4;
  display: grid;
  justify-items: center;
  gap: 14px;
  text-align: center;
}
.fp-guide-title {
  font-size: 1.04rem;
  font-weight: 700;
  color: var(--ink);
}
.fp-guide-desc {
  margin: -6px 0 0;
  font-size: 0.88rem;
  color: var(--ink-3);
}
.fp-guide-steps {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  text-align: left;
}
.fp-guide-step {
  padding: 12px 14px;
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid #DCE6EF;
  display: grid;
  gap: 4px;
}
.fp-guide-step b {
  font-size: 0.9rem;
  color: var(--brand-ink);
}
.fp-guide-step span {
  font-size: 0.82rem;
  color: var(--ink-3);
  line-height: 1.45;
}
.fp-demo-btn {
  min-height: 40px;
  padding: 0 22px;
  border-radius: 10px;
  font-size: 0.92rem;
}

/* 两步联系话术面板 */
.fp-outreach-panel { background: #FCFEFE; }
.fp-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-inline-btns {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-res-capsules { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-outreach-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.fp-script-box {
  border: 1px solid #DCE5EA;
  border-radius: 11px;
  background: #FFFFFF;
  padding: 14px 15px;
  display: grid;
  gap: 9px;
  align-content: start;
}
.fp-script-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-script-head > div:first-child {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}
.fp-script-head strong {
  line-height: 1.35;
  word-break: keep-all;
}
.fp-angle-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 8px;
  background: #EAF0F4;
  gap: 3px;
  width: fit-content;
}
.fp-script-body {
  font-size: 0.9rem;
  line-height: 1.65;
  color: var(--ink);
  background: #F6FAFC;
  padding: 11px 13px;
  border-radius: 9px;
  border: 1px solid #E2ECF2;
}
.fp-script-body.pre-wrap { white-space: pre-wrap; }
.fp-boss-hint {
  padding: 7px 11px;
  border-radius: 8px;
  background: #F8FAFC;
  color: #475569;
  border: 1px dashed #CBD5E1;
}

/* 模式 2：小红书图文生成 */
.fp-xhs-rec-row {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.fp-xhs-source-pill {
  flex: 0 0 auto;
  min-width: 230px;
  text-align: left;
  padding: 12px 14px;
  border-radius: 11px;
  border: 1px solid #D8E3EC;
  background: #FFFFFF;
  display: grid;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
}
.fp-xhs-source-pill:hover { border-color: #9BBCC7; }
.fp-xhs-source-pill.active {
  border-color: var(--brand);
  background: #F1F8FA;
  box-shadow: 0 3px 10px rgba(27, 77, 92, 0.08);
}
.fp-xhs-source-top { display: flex; align-items: center; gap: 7px; }

.fp-xhs-grid {
  display: grid;
  grid-template-columns: minmax(280px, 43%) minmax(0, 57%);
  gap: 16px;
  align-items: start;
}
.fp-canvas-panel, .fp-copy-panel, .fp-form-stack, .fp-form-row-2, .fp-copy-panel .field {
  min-width: 0;
}
.fp-copy-panel .input, .fp-copy-panel .textarea {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.fp-form-row-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.fp-style-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-canvas-stage {
  display: flex;
  justify-content: center;
  padding: 14px;
  border-radius: 12px;
  background: #EDF2F6;
}
.fp-xhs-canvas {
  width: 100%;
  max-width: 390px;
  height: auto;
  border-radius: 12px;
  box-shadow: 0 12px 28px rgba(15, 28, 36, 0.14);
}
.fp-canvas-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-canvas-actions .fp-main-btn {
  flex: 1 1 112px;
  padding: 0 10px;
  font-size: 0.84rem;
  white-space: nowrap;
}
.fp-compliance-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 11px 14px;
  border-radius: 10px;
  font-size: 0.88rem;
}
.fp-compliance-bar.ok { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
.fp-compliance-bar.warn { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; }
.fp-compliance-left { display: grid; gap: 5px; }
.fp-compliance-tags { display: flex; gap: 6px; flex-wrap: wrap; }
.fp-highlight-preview {
  padding: 10px 12px;
  border-radius: 8px;
  background: #FFFBFB;
  border: 1px dashed #FCA5A5;
  font-size: 0.85rem;
  line-height: 1.65;
  white-space: pre-wrap;
  max-height: 130px;
  overflow-y: auto;
}
.fp-mark { padding: 0 3px; border-radius: 4px; font-weight: 600; }
.fp-mark.business { background: #FEE2E2; color: #B91C1C; }
.fp-mark.public { background: #FEF3C7; color: #B45309; }
.fp-title-picks { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.fp-form-stack { display: grid; gap: 12px; }

.chip-btn {
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid #D4E0EA;
  background: #FFFFFF;
  color: var(--ink-2);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s ease;
}
.chip-btn:hover { border-color: #9CB5C5; background: #F4F9FC; color: var(--brand-ink); }
.chip-btn.chip-active { background: var(--brand); border-color: var(--brand); color: #FFFFFF; font-weight: 600; }
.mini-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: #E4ECF2;
  border: 1px solid #D3DFE9;
  gap: 3px;
}
.mini-seg-btn {
  border: 0;
  background: transparent;
  border-radius: 6px;
  padding: 5px 11px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.14s ease;
}
.mini-seg-btn:hover { color: var(--ink); }
.mini-seg-btn.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(15, 36, 46, 0.10);
}

/* 本周效果一行统计 */
.fp-weekly-stat-line b {
  color: var(--brand-ink);
  font-weight: 700;
}

/* 买家跟进备注行、修改信息面板、跟进区 */
.fp-lead-note-line {
  padding: 6px 10px;
  border-radius: 7px;
  background: #FEF9EC;
  border: 1px solid #F7E2AF;
  color: #85520E;
  line-height: 1.45;
}
.fp-edit-lead-box {
  padding: 13px 15px;
  border-radius: 11px;
  background: #F4F9FC;
  border: 1px solid #CFE0EC;
  display: grid;
  gap: 10px;
}
.fp-edit-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.fp-edit-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.fp-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.fp-followup-box {
  padding: 13px 15px;
  border-radius: 11px;
  background: #F7FAFC;
  border: 1px solid #DCE7F0;
  display: grid;
  gap: 10px;
}
.fp-followup-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-followup-form {
  display: grid;
  gap: 8px;
}
.fp-followup-date-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-follow-log-list {
  display: grid;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed #D8E3EC;
}
.fp-follow-log-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: var(--ink-2);
}

/* 小红书已发提示与发布历史 */
.fp-xhs-pub-tag {
  margin-left: auto;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: #FEF3C7;
  color: #92400E;
}
.fp-xhs-repeat-warn {
  padding: 9px 12px;
  border-radius: 9px;
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
  line-height: 1.5;
}
.fp-tpl-seg {
  flex-wrap: wrap;
}
.fp-xhs-history-box {
  padding: 12px 14px;
  border-radius: 10px;
  background: #F6F9FC;
  border: 1px solid #DCE6EF;
  display: grid;
  gap: 8px;
}
.fp-xhs-history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-xhs-history-list {
  display: grid;
  gap: 6px;
}
.fp-xhs-history-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: 7px;
  background: #FFFFFF;
  border: 1px solid #E4ECF2;
}
.fp-xhs-history-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 转正式需求确认与防撞单弹窗（零静止 transform、零模糊滤镜） */
.fp-clean-modal-backdrop {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.fp-convert-modal {
  width: min(600px, calc(100% - 32px));
  transform: none;
}
.fp-convert-form {
  display: grid;
  gap: 12px;
}
.fp-dup-alert {
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: 10px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  display: grid;
  gap: 8px;
}
.fp-dup-alert-title {
  font-size: 0.9rem;
  color: #92400E;
}
.fp-dup-list {
  display: grid;
  gap: 7px;
}
.fp-dup-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid #FDE68A;
}
.fp-dup-info {
  min-width: 0;
  display: grid;
  gap: 2px;
}

/* 错单一键拉黑按钮与学习库弹窗（零静止 transform、零模糊滤镜） */
.fp-bad-lead-btn {
  border: 1px solid #FECACA;
  background: #FFF5F5;
  color: #B91C1C;
  border-radius: 7px;
  padding: 4px 9px;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.fp-bad-lead-btn:hover {
  background: #FEE2E2;
  border-color: #F87171;
}
.fp-feedback-modal {
  width: min(480px, calc(100% - 32px));
  transform: none;
}
.fp-feedback-reasons {
  display: grid;
  gap: 8px;
}
.fp-feedback-reason-btn {
  text-align: left;
  display: grid;
  gap: 3px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid #DCE5EE;
  background: #FFFFFF;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.fp-feedback-reason-btn:hover:not(:disabled) {
  border-color: #F87171;
  background: #FFF5F5;
}
.fp-feedback-reason-btn strong {
  font-size: 0.92rem;
  color: var(--ink);
}
.fp-feedback-history-modal {
  width: min(560px, calc(100% - 32px));
  transform: none;
}
.fp-fb-history-list {
  display: grid;
  gap: 8px;
  max-height: 380px;
  overflow-y: auto;
}
.fp-fb-history-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  background: #F8FAFC;
  border: 1px solid #E2E8F0;
}
.fp-fb-history-main {
  min-width: 0;
  display: grid;
  gap: 3px;
}
.fp-fb-history-top {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

/* 2A 极简刷客台：顶部 AI 拓客战情条 + 只看今日新到 + Why Now 破冰条 + 3 大轻弹窗 */
.fp-war-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: 12px;
  background: linear-gradient(90deg, #F0F9F7 0%, #F4F8FC 100%);
  border: 1px solid #C8E2DD;
}
.fp-war-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-war-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #FFFFFF;
  border: 1px solid #D5E4EB;
  font-size: 0.82rem;
  color: var(--ink-2);
}
.fp-war-pill b {
  color: var(--brand-ink);
  font-weight: 700;
}
.fp-war-pill.match {
  background: #ECFDF5;
  border-color: #A7F3D0;
  color: #065F46;
}
.fp-war-pill.match b {
  color: #047857;
}
.fp-war-btn {
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.fp-war-btn:hover {
  border-color: var(--brand);
  background: #EFF8FB;
}
.fp-war-btn.hot {
  background: #FEF2F2;
  border-color: #FCA5A5;
  color: #991B1B;
}
.fp-war-btn.hot b {
  color: #B91C1C;
}
.fp-war-toggle {
  font-size: 0.82rem;
  margin-left: 4px;
}
.fp-war-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.fp-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-new-only-pill {
  border: 1px solid #C6DFDA;
  background: #F4FBF9;
  color: #0F6E51;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.fp-new-only-pill.active {
  background: #0F6E51;
  border-color: #0F6E51;
  color: #FFFFFF;
}
.fp-kbd-tip {
  margin-left: auto;
  font-size: 0.74rem;
  opacity: 0.8;
}
.fp-why-now-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F0F9F7;
  border: 1px solid #BEE3DB;
  color: #0F4C45;
  line-height: 1.45;
}
.fp-sourcing-btn {
  background: #FFFBEB;
  border-color: #FCD34D;
  color: #92400E;
  font-weight: 600;
}
.fp-sourcing-btn:hover {
  background: #FEF3C7;
  border-color: #F59E0B;
}
.fp-tpl-seg {
  flex-wrap: wrap;
}
.fp-radar-drawer-modal {
  width: min(1120px, calc(100% - 32px));
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  transform: none;
}
.fp-radar-drawer-body {
  overflow-y: auto;
  padding-right: 2px;
}
.fp-wechat-modal {
  width: min(680px, calc(100% - 32px));
  transform: none;
}
.fp-wechat-form {
  display: grid;
  gap: 10px;
}
.fp-wechat-top-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-wechat-top-row .input {
  flex: 1 1 240px;
}
.fp-file-btn {
  cursor: pointer;
  white-space: nowrap;
}
.fp-wechat-textarea {
  min-height: 180px;
  line-height: 1.5;
}
.fp-wechat-result {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 9px;
  background: #ECFDF5;
  border: 1px solid #A7F3D0;
  color: #065F46;
}
.fp-campaign-modal {
  width: min(760px, calc(100% - 32px));
  max-height: calc(100vh - 56px);
  display: flex;
  flex-direction: column;
  transform: none;
}
.fp-campaign-body {
  display: grid;
  gap: 12px;
  overflow-y: auto;
}
.fp-campaign-picks {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
}
.fp-campaign-pick {
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #D5E1EB;
  background: #FFFFFF;
  display: grid;
  gap: 4px;
  cursor: pointer;
}
.fp-campaign-pick:hover {
  border-color: #96B5C3;
  background: #F7FBFD;
}
.fp-campaign-pick.active {
  border-color: var(--brand);
  background: #EFF8FB;
}
.fp-campaign-pick-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.fp-campaign-launch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 10px;
  background: #F4F8FB;
  border: 1px solid #DCE7F0;
}
.fp-campaign-history {
  display: grid;
  gap: 6px;
}
.fp-campaign-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  background: #F8FAFC;
  border: 1px solid #E2E8F0;
}
.fp-campaign-row-main {
  min-width: 0;
  display: grid;
  gap: 3px;
}

/* ==================== 上游寻源 & 极简布局样式 ==================== */
.fp-more-wrap {
  position: relative;
}
.fp-more-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 60;
  min-width: 268px;
  padding: 6px;
  border-radius: 12px;
  background: #FFFFFF;
  border: 1px solid #D1E0EA;
  box-shadow: 0 12px 32px rgba(15, 36, 46, 0.14);
  display: grid;
  gap: 2px;
}
.fp-more-item {
  width: 100%;
  border: 0;
  background: transparent;
  padding: 8px 11px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.86rem;
  color: var(--ink-1);
  text-align: left;
  cursor: pointer;
}
.fp-more-item:hover:not(:disabled) {
  background: #F1F7FA;
  color: var(--brand-ink);
}
.fp-more-item:disabled {
  opacity: 0.6;
  cursor: wait;
}
.fp-more-toggle {
  cursor: pointer;
  user-select: none;
}
.fp-more-sep {
  height: 1px;
  background: #E7EFF4;
  margin: 4px 6px;
}
.fp-patrol-mini-btn {
  border: 1px solid #C8DCE6;
  background: #F1F8FB;
  color: var(--brand-ink);
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.fp-patrol-mini-btn:hover:not(:disabled) {
  border-color: var(--brand);
  background: #E4F2F7;
}
.fp-patrol-mini-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.fp-queue-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.fp-queue-search-input {
  flex: 1;
  min-width: 0;
  min-height: 34px;
  font-size: 0.85rem;
}
.fp-carrier-fold-bar {
  margin-top: 4px;
  padding: 9px 12px;
  border-radius: 10px;
  background: #F4F7FA;
  border: 1px dashed #CBD9E3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fp-tax-warn-bar {
  padding: 10px 13px;
  border-radius: 10px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  color: #92400E;
  line-height: 1.5;
}
.fp-risk-alert-bar {
  padding: 9px 13px;
  border-radius: 10px;
  line-height: 1.5;
}
.fp-risk-alert-bar.is-red {
  background: #FEF2F2;
  border: 1px solid #FECACA;
  color: #991B1B;
}
.fp-risk-alert-bar.is-yellow {
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
}
.fp-linkage-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 10px;
  background: #F0F9F7;
  border: 1px solid #C6E6DD;
}
.fp-allin-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 11px;
  border-radius: 10px;
  background: #F8FAFC;
  border: 1px solid #E2EAF0;
}
.fp-check-pill {
  border: 1px solid #CBD9E3;
  background: #FFFFFF;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.fp-check-pill.active {
  background: #E8F6F3;
  border-color: #2B8A7E;
  color: #0F594E;
  font-weight: 700;
}
.fp-mini-select {
  min-height: 27px;
  padding: 2px 8px;
  font-size: 0.78rem;
  width: auto;
}
.fp-corp-verify-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.fp-corp-scale-inputs {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}
.fp-tiny-num {
  width: 96px;
  min-height: 28px;
  padding: 2px 8px;
  font-size: 0.78rem;
}
.fp-allin-calc-bar {
  padding: 9px 12px;
  border-radius: 10px;
  background: #F1F8FB;
  border: 1px solid #C8DFEC;
  display: grid;
  gap: 4px;
}
.fp-allin-calc-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-allin-num {
  color: var(--brand-ink);
  font-size: 0.96rem;
}
.fp-pitfall-drawer {
  border-radius: 10px;
  border: 1px solid #DCE7EF;
  background: #F9FBFD;
  padding: 8px 12px;
}
.fp-pitfall-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  list-style: none;
  user-select: none;
}
.fp-pitfall-summary::-webkit-details-marker {
  display: none;
}
.fp-pitfall-body {
  margin-top: 10px;
  display: grid;
  gap: 8px;
}
.fp-trio-box {
  display: grid;
  gap: 3px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #EFF7FA;
  border: 1px solid #CDE0EC;
  color: var(--brand-ink);
}
.fp-pitfall-list {
  display: grid;
  gap: 7px;
}
.fp-pitfall-item {
  padding: 8px 10px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid #E1EAF0;
  display: grid;
  gap: 4px;
}
.fp-pitfall-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.85rem;
}
.fp-pitfall-clause {
  padding: 6px 8px;
  border-radius: 6px;
  background: #F8FAFC;
  color: var(--ink-2);
  line-height: 1.5;
}
.fp-quick-contact-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  background: #F6FAFC;
  border: 1px solid #DCE7EF;
}
.fp-quick-contact-bar .fp-quick-phone-input {
  flex: 1 1 100px;
  min-width: 96px;
  min-height: 32px;
}
.fp-upstream-route-btns {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-curated-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  background: #F4F9F8;
  border: 1px solid #D7E8E4;
}
.fp-curated-label {
  font-weight: 600;
  color: #165B54;
}
.fp-q-reason {
  color: #165B54;
  background: #F2FAF7;
  border: 1px solid #D4EBE4;
  border-radius: 6px;
  padding: 3px 7px;
  line-height: 1.4;
}
.fp-q-master-hint {
  color: #6B5322;
  background: #FFFBF0;
  border: 1px solid #ECD8A8;
  border-radius: 6px;
  padding: 2px 7px;
  line-height: 1.4;
}
.fp-top-gap-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 10px;
  background: #F4FAF8;
  border: 1px solid #CFE6DF;
}
.fp-top-gap-label {
  font-weight: 600;
  color: #165B54;
}
.fp-top-gap-chip {
  background: #FFFFFF;
  border-color: #B8DDD2;
  color: #14534D;
}
.fp-match-warn-chip {
  border-color: #E7C88B;
  background: #FFFBF0;
  color: #7D4E0D;
}
.fp-confirm-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F4F9FC;
  border: 1px solid #D7E6F0;
  font-size: 0.84rem;
  color: var(--ink-1);
  line-height: 1.45;
  cursor: pointer;
}
.fp-confirm-check input {
  margin-top: 2px;
  flex-shrink: 0;
}
.fp-xhs-back-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: #F3F8FB;
  border: 1px solid #DCE7EF;
}

@media (max-width: 1120px) {
  .fp-radar-grid, .fp-edit-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fp-main-grid, .fp-xhs-grid, .fp-outreach-grid, .fp-post-list, .fp-guide-steps { grid-template-columns: 1fr; }
  .fp-form-row-3, .fp-edit-grid-3 { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .fp-radar-grid, .fp-form-row-2, .fp-edit-grid-4 { grid-template-columns: 1fr; }
  .fp-form-row-url, .fp-dup-row { flex-wrap: wrap; }
}
</style>
