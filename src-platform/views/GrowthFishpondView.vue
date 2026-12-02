<template>
  <section class="page fishpond-page">
    <PageHeader title="找客鱼塘" tabs-label="拓客方式切换">
      <template #subtitle>
        <span v-if="hasWeeklyActivity" class="fp-weekly-stat-line">
          本周筛出 <b>{{ weeklyStats.captured }}</b> 人 · 已联系 <b>{{ weeklyStats.contacted }}</b> 人 · 转正式需求 <b>{{ weeklyStats.converted }}</b> 单<template v-if="weeklyStats.topChannel"> · 最出客渠道：<b>{{ weeklyStats.topChannel }}</b></template>
        </span>
        <template v-else>
          从招采公告、小红书与知乎热帖里挑出正在找卡的买家，或把自家好货一键做成小红书宣传图
        </template>
      </template>
      <template #tabs>
        <button
          type="button"
          :class="['ph-tab', { active: activeTab === 'patrol' }]"
          @click="activeTab = 'patrol'"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M11 8v6M8 11h6"/></svg>
          去外网搜帖 · 筛找卡买家
          <span v-if="freshLeads.length" class="ph-tab-badge red">待联系 {{ freshLeads.length }}</span>
        </button>
        <button
          type="button"
          :class="['ph-tab', { active: activeTab === 'xhs' }]"
          @click="activeTab = 'xhs'"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          自家好货 · 生成小红书图文
          <span v-if="xhsSources.length" class="ph-tab-badge teal">{{ xhsSources.length }} 批好货可发</span>
        </button>
      </template>
    </PageHeader>

    <!-- 5 秒撤销提示条 -->
    <div v-if="undoBanner" class="fp-undo-bar" role="status">
      <span>{{ undoBanner.label }}</span>
      <button type="button" class="link-button" @click="executeUndo">5 秒内撤销</button>
    </div>

    <!-- ==================== 模式 1：去外网搜帖 · 筛找卡买家 ==================== -->
    <div v-if="activeTab === 'patrol'" class="fp-patrol-wrap">
      <!-- 第 1 步：去哪找买家 -->
      <section class="card fp-step-card">
        <div class="fp-step-head">
          <div class="fp-step-title-row">
            <span class="fp-step-num">1</span>
            <div>
              <strong class="fp-step-title">去哪找正在问卡的买家？</strong>
              <p class="fp-step-sub">点下面任意入口直接打开外网搜索结果，看到有人问卡或发招标，把评论区或公告文字复制回来</p>
            </div>
          </div>

          <div class="fp-radar-controls">
            <input
              v-model="radarKeyword"
              class="input fp-kw-input"
              placeholder="加筛型号或城市：如 H200 / 深圳"
            />
            <div class="mini-seg" role="tablist" aria-label="发布时间范围">
              <button
                v-for="tr in RADAR_TIME_RANGES"
                :key="tr.id"
                type="button"
                :class="['mini-seg-btn', { active: radarTimeRange === tr.id }]"
                @click="radarTimeRange = tr.id"
              >{{ tr.label }}</button>
            </div>
            <div class="mini-seg" role="tablist" aria-label="搜索引擎切换">
              <button
                v-for="eng in RADAR_ENGINES"
                :key="eng.id"
                type="button"
                :class="['mini-seg-btn', { active: radarEngine === eng.id }]"
                @click="radarEngine = eng.id"
              >{{ eng.id === 'bing' ? '必应(免翻)' : eng.id === 'baidu' ? '百度' : 'Google' }}</button>
            </div>
            <button
              type="button"
              :class="['btn', 'btn-sm', showBookmarkDrawer ? 'btn-pri' : '']"
              @click="showBookmarkDrawer = !showBookmarkDrawer"
            >
              常看帖子收藏夹 ({{ visiblePosts.length }})
            </button>
          </div>
        </div>

        <div class="fp-radar-grid">
          <a
            v-for="item in radarLinks"
            :key="item.id"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="fp-radar-item"
          >
            <div class="fp-radar-item-top">
              <span class="fp-radar-tag">{{ item.tag }}</span>
              <span class="fp-open-pill">去搜索 ↗</span>
            </div>
            <strong class="fp-radar-item-title">{{ item.title }}</strong>
            <p class="fp-radar-desc">{{ item.desc }}</p>
          </a>
        </div>

        <!-- 可折叠：常看热帖收藏夹（平时收起不添乱，有常看的帖子随时存下来反复跟进） -->
        <div v-if="showBookmarkDrawer" class="fp-bookmark-drawer">
          <div class="fp-bookmark-head">
            <div>
              <strong>常看热帖 / 招采栏目收藏夹</strong>
              <span class="small muted" style="margin-left:8px">把经常有人回帖问卡的网址存下来，下次一键打开查看新评论</span>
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
                <option>招采公示</option>
                <option>V2EX / 掘金</option>
                <option>其他社区</option>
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
                  <span>{{ post.lastCheckedAt ? `上次查看：${post.lastCheckedAt}` : '尚未打开查看' }}</span>
                </div>
              </div>
              <div class="fp-post-ops" @click.stop>
                <button type="button" class="btn btn-sm btn-pri-soft" @click="patrolPost(post)">打开网页</button>
                <button type="button" class="fp-icon-del" title="删除收藏" aria-label="删除收藏" @click="removePost(post)">×</button>
              </div>
            </div>
          </div>
          <div v-else-if="!showAddPost" class="small muted">还没有收藏常看网页，遇到评论活跃的找卡热帖可点右上角「+ 添加常看网址」存起来。</div>
        </div>
      </section>

      <!-- 下方双栏：左边第 2 步粘贴提取，右边第 3 步查看买家与复制回复话术 -->
      <div class="fp-main-grid">
        <!-- 左栏：第 2 步 -->
        <section class="card fp-step-card fp-col-left">
          <div class="fp-step-head">
            <div class="fp-step-title-row">
              <span class="fp-step-num">2</span>
              <div>
                <strong class="fp-step-title">粘贴网页文字，自动挑出真买家</strong>
                <p class="fp-step-sub">
                  {{ selectedPost ? `当前关联帖子：${selectedPost.title}` : '支持整段粘贴小红书/知乎评论区或招采询价公告' }}
                </p>
              </div>
            </div>
          </div>

          <div class="fp-sample-bar">
            <span class="small muted">想先试试效果？点一下自动填入：</span>
            <button type="button" class="chip-btn" @click="fillSampleComments">小红书评论样例</button>
            <button type="button" class="chip-btn" @click="fillSampleTender">高校招采公告样例</button>
          </div>

          <textarea
            ref="pasteBoxRef"
            v-model="rawPasteText"
            class="textarea fp-paste-area"
            rows="8"
            placeholder="把网页上复制的整段评论区或招标公告直接粘贴到这里……&#10;&#10;系统会自动帮你做 3 件事：&#10;1. 自动剔除“蹲一个 / 666 / 博主自回”等无关水贴&#10;2. 把还没人回复的高意向买家标红置顶&#10;3. 自动识别型号、台数、预算和老师的电话邮箱"
          ></textarea>

          <div class="fp-paste-actions">
            <button type="button" class="btn btn-pri fp-main-btn" :disabled="aiLoading" @click="runLocalParse">
              立即筛出找卡买家
            </button>
            <button type="button" class="btn fp-main-btn" :disabled="aiLoading" @click="runAiParse">
              {{ aiLoading ? '正在用 AI 深度识别…' : '用 AI 深度识别' }}
            </button>
            <button v-if="rawPasteText" type="button" class="link-button small" @click="rawPasteText = ''">清空</button>
          </div>

          <div v-if="lastParseSummary" class="fp-parse-hint small">
            <span>{{ lastParseSummary }}</span>
            <button
              v-if="lastFilteredNoise.length"
              type="button"
              class="link-button small"
              @click="showNoiseModal = !showNoiseModal"
            >{{ showNoiseModal ? '收起剔除记录' : `查看被剔除的水贴 (${lastFilteredNoise.length})` }}</button>
          </div>

          <div v-if="showNoiseModal && lastFilteredNoise.length" class="fp-noise-box">
            <div v-for="(n, idx) in lastFilteredNoise" :key="idx" class="fp-noise-row">
              <span class="tag gray">{{ n.reason }}</span>
              <b>{{ n.nickname }}</b>
              <span class="muted">{{ n.text }}</span>
            </div>
          </div>
        </section>

        <!-- 右栏：第 3 步 -->
        <div class="fp-col-right">
          <section class="card fp-step-card">
            <div class="fp-step-head">
              <div class="fp-step-title-row">
                <span class="fp-step-num">3</span>
                <div>
                  <strong class="fp-step-title">筛出的意向买家名单</strong>
                  <p class="fp-step-sub">点选任意买家，下方自动配好「评论区防屏蔽回复」和「私聊区间参考价」，谈成可一键转入需求库</p>
                </div>
              </div>
            </div>

            <div class="fp-lead-toolbar">
              <div class="fp-status-pills" role="tablist" aria-label="买家跟进状态">
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'fresh' }]" @click="leadStatusTab = 'fresh'">
                  待联系 <span class="qv-count">{{ freshLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'contacted' }]" @click="leadStatusTab = 'contacted'">
                  已联系 <span class="qv-count">{{ contactedLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'converted' }]" @click="leadStatusTab = 'converted'">
                  已转正式需求 <span class="qv-count">{{ convertedLeads.length }}</span>
                </button>
                <button type="button" :class="['qv-pill', { active: leadStatusTab === 'archived' }]" @click="leadStatusTab = 'archived'">
                  已归档 <span class="qv-count">{{ archivedLeads.length }}</span>
                </button>
              </div>
              <span class="small muted">超过 5 天未联系自动归入已归档</span>
            </div>

            <!-- 买家列表 -->
            <div v-if="displayedLeads.length" ref="leadListRef" class="fp-lead-list">
              <article
                v-for="lead in displayedLeads"
                :key="lead.id"
                :data-lead-id="lead.id"
                :class="['fp-lead-card', { active: activeLeadId === lead.id, urgent: lead.status === 'fresh' && !lead.hostReplied }]"
                @click="selectLead(lead)"
              >
                <div class="fp-lead-top">
                  <div class="fp-lead-title-group">
                    <span class="tag" :class="lead.sourceKind === 'tender' ? 'blue' : lead.sourceKind === 'group_warm' ? 'teal' : 'gray'">
                      {{ lead.sourceKind === 'tender' ? '招采公告' : lead.sourceKind === 'group_warm' ? '群聊买家' : (lead.platform || '帖子评论') }}
                    </span>
                    <strong class="fp-lead-nick">{{ lead.nickname }}</strong>
                    <span v-if="lead.status === 'fresh' && !lead.hostReplied && lead.sourceKind === 'comment'" class="fp-unreplied-pill">还没人回他 · 优先联系</span>
                    <span
                      v-if="lead.nextFollowAt && lead.status !== 'converted' && lead.status !== 'archived'"
                      :class="['tag', lead.nextFollowAt < todayStr ? 'red' : (lead.nextFollowAt === todayStr ? 'amber' : 'blue')]"
                    >
                      {{ lead.nextFollowAt < todayStr ? `回访超期 ${lead.nextFollowAt.slice(5)}` : (lead.nextFollowAt === todayStr ? '今日回访' : `${lead.nextFollowAt.slice(5)} 回访`) }}
                    </span>
                    <span v-if="lead.deadline" :class="['tag', lead.isExpired ? 'gray' : (lead.daysLeft <= 3 ? 'red' : 'amber')]">
                      {{ lead.isExpired ? `已截止 ${lead.deadline}` : `报价截止 ${lead.deadline}${lead.daysLeft != null ? `（剩${lead.daysLeft}天）` : ''}` }}
                    </span>
                    <span v-if="lead.needLevel === 'high'" class="tag teal">高意向</span>
                  </div>

                  <div class="fp-lead-quick-ops" @click.stop>
                    <button
                      v-if="lead.sourceKind === 'comment'"
                      type="button"
                      class="btn btn-sm"
                      title="复制他的昵称，去小红书或知乎搜索主页私信他"
                      @click="copyNickname(lead)"
                    >复制昵称找他</button>
                    <button
                      v-if="lead.status !== 'converted'"
                      type="button"
                      class="btn btn-sm btn-pri"
                      @click="openConvertModal(lead)"
                    >转入正式需求 →</button>
                    <button
                      v-else-if="lead.convertedDemandId"
                      type="button"
                      class="btn btn-sm"
                      @click="$emit('navigate', 'demand-detail', lead.convertedDemandId)"
                    >查看正式需求</button>
                  </div>
                </div>

                <div class="fp-lead-specs small">
                  <b>{{ lead.modelText || '待确认卡型' }}</b>
                  <span v-if="lead.inheritedFromPost" class="muted">（按原帖型号识别）</span>
                  <span v-if="lead.machineCount">· {{ lead.machineCount }} 台</span>
                  <span v-else-if="lead.totalCards">· {{ lead.totalCards }} 卡</span>
                  <span v-if="lead.rentMonths">· 租 {{ lead.rentMonths }} 个月</span>
                  <span v-if="lead.budget">· 预算 ¥{{ Number(lead.budget).toLocaleString('zh-CN') }}</span>
                  <span v-if="lead.contactName && lead.contactName !== lead.nickname" class="fp-contact-chip">联系人：{{ lead.contactName }}</span>
                  <span v-if="lead.phone" class="fp-contact-chip">电话：{{ lead.phone }}</span>
                  <span v-if="lead.wechat" class="fp-contact-chip">微信：{{ lead.wechat }}</span>
                  <span v-if="lead.email" class="fp-contact-chip">邮箱：{{ lead.email }}</span>
                </div>

                <p class="fp-lead-quote">{{ lead.rawText || lead.summary }}</p>

                <div v-if="lead.note" class="fp-lead-note-line small">
                  <b>最新备注：</b>{{ lead.note }}
                </div>

                <div class="fp-lead-foot" @click.stop>
                  <span class="small muted">
                    {{ lead.postTitle ? `来源：${lead.postTitle}` : '' }}
                    {{ lead.metaTime ? ` · ${lead.metaTime}` : '' }}
                    {{ lead.contactedAt ? ` · 已联系 ${lead.contactedAt.slice(5)}` : '' }}
                  </span>
                  <div class="fp-lead-state-btns">
                    <button
                      v-if="lead.status === 'fresh'"
                      type="button"
                      class="link-button small"
                      @click="markLeadContactedQuick(lead)"
                    >标为已联系</button>
                    <button
                      v-if="lead.status !== 'archived' && lead.status !== 'converted'"
                      type="button"
                      class="link-button small muted"
                      @click="markLeadStatus(lead, 'archived', `已归档「${lead.nickname}」`)"
                    >暂不跟进（归档）</button>
                    <button
                      v-if="lead.status === 'archived' || lead.status === 'contacted'"
                      type="button"
                      class="link-button small"
                      @click="markLeadStatus(lead, 'fresh', `已将「${lead.nickname}」放回待联系`)"
                    >放回待联系</button>
                  </div>
                </div>
              </article>
            </div>

            <!-- 一眼看懂的引导空状态 -->
            <div v-else class="fp-guide-empty">
              <div class="fp-guide-title">目前「{{ statusTabLabel }}」里还没有买家</div>
              <p class="fp-guide-desc">只需要简单 3 步就能把外网正在找卡的客户抓进来：</p>
              <div class="fp-guide-steps">
                <div class="fp-guide-step">
                  <b>① 点上方入口搜帖子</b>
                  <span>打开小红书找卡帖或学校招采公告</span>
                </div>
                <div class="fp-guide-step">
                  <b>② 粘贴到左边输入框</b>
                  <span>整段复制评论区或公告，不用手工删水贴</span>
                </div>
                <div class="fp-guide-step">
                  <b>③ 自动生成回复话术</b>
                  <span>直接复制防屏蔽评论与脱敏报价去联系</span>
                </div>
              </div>
              <button v-if="leadStatusTab === 'fresh'" type="button" class="btn btn-pri fp-demo-btn" @click="runDemoShowcase">
                一键载入演示评论，马上看看效果
              </button>
            </div>
          </section>

          <!-- 选中买家：现成两步联系话术 + 跟进提醒 + 改信息 -->
          <section v-if="activeLead" class="card fp-step-card fp-outreach-panel">
            <div class="fp-panel-head">
              <div>
                <strong class="fp-step-title">给「{{ activeLead.nickname }}」准备好的两步联系话术</strong>
                <p class="fp-step-sub">复制任意话术后自动标为已联系并默认约 2 天后回访；已自动隐去机房真名与拿货底价</p>
              </div>
              <div class="fp-inline-btns">
                <button
                  type="button"
                  :class="['btn', 'btn-sm', showEditLead ? 'btn-pri' : '']"
                  @click="toggleEditLead"
                >{{ showEditLead ? '收起修改' : '识别不准？改一下信息' }}</button>
                <button
                  v-if="activeLead.status !== 'converted'"
                  type="button"
                  class="btn btn-sm btn-pri"
                  @click="openConvertModal(activeLead)"
                >转入正式需求 →</button>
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
                  <span>微信号 / 邮箱</span>
                  <div style="display:flex;gap:6px">
                    <input v-model="editLeadForm.wechat" class="input" placeholder="微信号" />
                    <input v-model="editLeadForm.email" class="input" placeholder="邮箱" />
                  </div>
                </label>
              </div>
              <div class="fp-edit-actions">
                <button type="button" class="btn btn-sm" @click="showEditLead = false">取消</button>
                <button type="submit" class="btn btn-sm btn-pri">保存修改（同步刷新话术）</button>
              </div>
            </form>

            <!-- 机房胶囊快切 -->
            <div class="fp-res-capsules">
              <span class="small muted">选择要拿来配货的自家货源（点一下自动切换话术）：</span>
              <button
                v-for="res in candidateResources"
                :key="res.id"
                type="button"
                :class="['chip-btn', { 'chip-active': selectedResourceId === res.id }]"
                @click="selectedResourceId = res.id"
              >
                {{ res.modelText || res.model }} · {{ shortRegion(res.region) }}（{{ res.rentableMachines || 0 }}台）
              </button>
              <span v-if="!candidateResources.length" class="small muted">货源库暂无在架机器，已按通用口吻生成</span>
            </div>

            <div class="fp-outreach-grid">
              <!-- 第一步：评论区回复 -->
              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>① 先回帖子评论区</strong>
                    <span class="tag teal" style="margin-left:6px">{{ outreachPack.angle }}</span>
                  </div>
                  <div class="fp-inline-btns">
                    <button type="button" class="btn btn-sm" @click="cycleVariant">换个说法</button>
                    <button type="button" class="btn btn-sm btn-pri" @click="copyOutreachAndMark(outreachPack.commentText, '已复制评论回复')">复制评论回复</button>
                  </div>
                </div>
                <div class="fp-angle-tabs">
                  <button
                    v-for="(ang, idx) in OUTREACH_ANGLES"
                    :key="ang.id"
                    type="button"
                    :class="['mini-seg-btn', { active: outreachVariant === idx }]"
                    @click="outreachVariant = idx"
                  >{{ ang.label }}</button>
                </div>
                <div class="fp-script-body">{{ outreachPack.commentText }}</div>
                <div class="small muted">不含任何数字与微信号，不会被小红书/知乎吞评折叠</div>
              </div>

              <!-- 第二步：私信/微信活口报价 -->
              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>② 加私信 / 微信后发参考价</strong>
                    <span class="tag blue" style="margin-left:6px">{{ outreachPack.liveRange }}</span>
                  </div>
                  <button type="button" class="btn btn-sm btn-pri" @click="copyOutreachAndMark(outreachPack.dmQuote, '已复制私聊参考报价')">复制私聊报价</button>
                </div>
                <div class="fp-script-body pre-wrap">{{ outreachPack.dmQuote }}</div>
                <div v-if="outreachPack.internalHint && state.role === 'boss'" class="fp-boss-hint small">
                  内部核算（仅自己可见）：对应「{{ outreachPack.internalHint.supplierName }}」底价 ¥{{ outreachPack.internalHint.basePrice.toLocaleString('zh-CN') }}，预估单台月差价约 ¥{{ outreachPack.internalHint.estMonthlySpread.toLocaleString('zh-CN') }}+
                </div>
                <div v-else class="small muted">已自动隐藏上游机房名称与内部拿货底价</div>
              </div>
            </div>

            <!-- 跟进备注与下次回访提醒（到期自动出现在工作台「今天要干的事」） -->
            <div class="fp-followup-box">
              <div class="fp-followup-head">
                <strong>跟进记录 & 下次回访提醒</strong>
                <span class="small muted">设好回访日期后，当天会自动出现在工作台「今天要干的事」里提醒你</span>
              </div>
              <div class="fp-followup-form">
                <input
                  v-model="noteDraft.text"
                  class="input fp-note-input"
                  placeholder="记一句进展（可选），如：已私信发参考价，对方说明天跟技术负责人商量"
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
                  <button
                    v-if="noteDraft.nextFollowAt"
                    type="button"
                    class="link-button small muted"
                    @click="noteDraft.nextFollowAt = ''"
                  >清除日期</button>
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
          </section>
        </div>
      </div>
    </div>

    <!-- ==================== 模式 2：自家好货 · 生成小红书图文 ==================== -->
    <div v-else class="fp-xhs-wrap">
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
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'memo' }]" @click="switchXhsTemplate('memo')">手机备忘录风</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'saving' }]" @click="switchXhsTemplate('saving')">成本拆解表风</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'compare' }]" @click="switchXhsTemplate('compare')">报价对比清单</button>
              <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'poster' }]" @click="switchXhsTemplate('poster')">醒目大字报</button>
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
                <span>月预算（元）</span>
                <input v-model="convertForm.budget" type="number" min="0" step="100" class="input" placeholder="选填" />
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

            <div class="modal-actions" style="margin-top:6px">
              <button type="button" class="btn" @click="convertModalLead = null">取消</button>
              <button type="submit" class="btn btn-pri">{{ duplicateDemands.length ? '仍然新建独立需求' : '确认新建正式需求' }}</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DatePicker from '../components/DatePicker.vue'
import PageHeader from '../components/PageHeader.vue'
import {
  RADAR_ENGINES,
  RADAR_TIME_RANGES,
  OUTREACH_ANGLES,
  buildFishpondRadarLinks,
  parseFishpondInput,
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
  resolveChineseRelativeDate
} from '../data.js'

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
    hideDemo: Boolean(props.state.settings?.hideDemo)
  })
)
const hasWeeklyActivity = computed(() =>
  weeklyStats.value.captured > 0 || weeklyStats.value.contacted > 0 || weeklyStats.value.converted > 0
)

const activeTab = ref('patrol')
const radarEngine = ref('bing')
const radarTimeRange = ref('month')
const radarKeyword = ref('')
const radarLinks = computed(() =>
  buildFishpondRadarLinks(radarEngine.value, radarKeyword.value, { timeRange: radarTimeRange.value })
)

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

// ==================== 第 2 步：评论 / 招采提取 ====================
const rawPasteText = ref('')
const aiLoading = ref(false)
const lastParseSummary = ref('')
const lastFilteredNoise = ref([])
const showNoiseModal = ref(false)

function fillSampleComments() {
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
  rawPasteText.value = [
    '【算力租赁询价公告】某重点大学人工智能学院多模态训练算力服务器租赁项目',
    '采购单位：华东某大学人工智能研究院',
    '采购需求：NVIDIA H200 八卡整机 2 台，租期 6 个月，要求含税 13% 专票、包电费与高速互联，支持远程压测验收。',
    '预算金额：29.5 万元/月',
    `报价截止时间：${dateToday()}（请提前提交配置单）`,
    '联系人：李老师 电话：021-65889900 邮箱：li.lab@edu-sample.cn'
  ].join('\n')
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
  const saved = props.api.saveFishpondLeads(parsed.leads, { postId: selectedPost.value?.id || '' })
  lastParseSummary.value = parsed.mode === 'tender'
    ? `识别为招采询价公告，已加入买家名单 ${saved.length} 条${saved.length === 0 ? '（名单里已有同条记录，自动去重）' : ''}`
    : `提取完成：新筛出 ${saved.length} 位意向买家 · 自动剔除 ${parsed.stats.noiseCount} 条水贴与自回`
  if (saved.length) {
    leadStatusTab.value = saved[0].status === 'archived' ? 'archived' : 'fresh'
    selectLead(saved[0])
    emit('notify', `成功筛出 ${saved.length} 位意向买家，下方已自动备好联系话术`)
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
      isDemo: false
    }))
    const saved = props.api.saveFishpondLeads(enriched, { postId: selectedPost.value?.id || '' })
    lastParseSummary.value = `AI 深度识别完成：新筛出 ${saved.length} 位意向买家`
    if (saved.length) {
      leadStatusTab.value = 'fresh'
      selectLead(saved[0])
      emit('notify', `AI 识别完成，新筛出 ${saved.length} 位意向买家`)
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

const statusTabLabel = computed(() => ({
  fresh: '待联系',
  contacted: '已联系',
  converted: '已转正式需求',
  archived: '已归档'
}[leadStatusTab.value] || '待联系'))

function effectiveLeadStatus(lead) {
  if (!lead) return 'archived'
  if (lead.status === 'converted' || lead.status === 'contacted' || lead.status === 'archived') return lead.status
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

const freshLeads = computed(() =>
  allVisibleLeads.value
    .filter(l => l._effectiveStatus === 'fresh')
    .sort((a, b) => {
      if (a.hostReplied !== b.hostReplied) return a.hostReplied ? 1 : -1
      if (a.needLevel !== b.needLevel) return a.needLevel === 'high' ? -1 : 1
      return (a.daysAgo || 0) - (b.daysAgo || 0)
    })
)
const contactedLeads = computed(() => allVisibleLeads.value.filter(l => l._effectiveStatus === 'contacted'))
const convertedLeads = computed(() => allVisibleLeads.value.filter(l => l._effectiveStatus === 'converted'))
const archivedLeads = computed(() => allVisibleLeads.value.filter(l => l._effectiveStatus === 'archived'))

const displayedLeads = computed(() => {
  if (leadStatusTab.value === 'contacted') return contactedLeads.value
  if (leadStatusTab.value === 'converted') return convertedLeads.value
  if (leadStatusTab.value === 'archived') return archivedLeads.value
  return freshLeads.value
})

const activeLead = computed(() =>
  allVisibleLeads.value.find(l => l.id === activeLeadId.value) || displayedLeads.value[0] || null
)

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

const leadListRef = ref(null)
const showEditLead = ref(false)
const editLeadForm = ref({
  nickname: '',
  contactName: '',
  modelText: '',
  machineCount: '',
  rentMonths: '',
  budget: '',
  phone: '',
  wechat: '',
  email: ''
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
    phone: lead.phone || '',
    wechat: lead.wechat || '',
    email: lead.email || ''
  }
}

watch(() => activeLead.value?.id, () => {
  const lead = activeLead.value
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
  outreachVariant.value = 0
  if (candidateResources.value.length) {
    selectedResourceId.value = candidateResources.value[0].id
  }
}

function focusLeadById(rawId) {
  const targetId = String(rawId || '').trim()
  if (!targetId) return false
  const found = allVisibleLeads.value.find(l => l.id === targetId)
  if (!found) return false
  activeTab.value = 'patrol'
  leadStatusTab.value = found._effectiveStatus || 'fresh'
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
    emit('notify', '买家信息已更新，下方联系话术已同步刷新')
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
  outreachVariant.value = (outreachVariant.value + 1) % OUTREACH_ANGLES.length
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
    props.api.updateFishpondLeadStatus(leadId, prevSnapshot.status, {
      contactedAt: prevSnapshot.contactedAt,
      nextFollowAt: prevSnapshot.nextFollowAt
    })
  } else {
    props.api.updateFishpondLeadStatus(leadId, prevStatus || 'fresh')
  }
  if (prevTab) leadStatusTab.value = prevTab
  activeLeadId.value = leadId
  clearTimeout(undoTimer)
  undoBanner.value = null
  emit('notify', '已撤销刚才的操作')
}

// ==================== 转入正式需求：确认小窗 + 相似老客户防撞单 ====================
const convertModalLead = ref(null)
const convertForm = ref({
  customerName: '',
  modelText: '',
  machineCount: '',
  rentMonths: '',
  budget: '',
  contactName: '',
  phone: '',
  wechat: ''
})

function openConvertModal(lead) {
  if (!lead) return
  convertModalLead.value = lead
  convertForm.value = {
    customerName: lead.nickname || lead.contactName || '',
    modelText: lead.modelText || '',
    machineCount: lead.machineCount ?? '',
    rentMonths: lead.rentMonths ?? '',
    budget: lead.budget ?? '',
    contactName: lead.contactName || lead.nickname || '',
    phone: lead.phone || '',
    wechat: lead.wechat || ''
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
    const demand = props.api.linkFishpondLeadToDemand(convertModalLead.value.id, dup.id, convertForm.value)
    convertModalLead.value = null
    leadStatusTab.value = 'converted'
    emit('notify', `已把本次询价补到老需求「${demand.customerName}」，避免重复建单`)
  } catch (err) {
    emit('notify', err?.message || '归并到老需求失败')
  }
}

function confirmCreateNewDemand() {
  if (!convertModalLead.value) return
  try {
    const demand = props.api.convertFishpondLeadToDemand(convertModalLead.value.id, {
      ...convertForm.value,
      forceNew: true
    })
    convertModalLead.value = null
    leadStatusTab.value = 'converted'
    emit('notify', `已转入正式客户需求「${demand.customerName}」，可前往撮合大厅配货`)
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

// Canvas 1080x1440 原生绘制（4 版式 × 3 配色）
function wrapCanvasLines(ctx, text, maxWidth) {
  const result = []
  for (const para of String(text || '').split(/\r?\n/)) {
    if (!para) { result.push(''); continue }
    let line = ''
    for (const ch of para) {
      const test = line + ch
      if (ctx.measureText(test).width > maxWidth && line) {
        result.push(line)
        line = ch
      } else {
        line = test
      }
    }
    if (line) result.push(line)
  }
  return result
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function renderXhsCanvas() {
  const canvas = xhsCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const W = 1080
  const H = 1440
  const palettes = {
    paper: { bg: '#F7F8FA', card: '#FFFFFF', border: '#E2E8F0', ink: '#0F172A', sub: '#475569', accent: '#134E5E', accentBg: '#EBF5F7', badgeInk: '#134E5E' },
    teal: { bg: '#0E262E', card: '#143540', border: '#245261', ink: '#F8FAFC', sub: '#B8D4DC', accent: '#5EEAD4', accentBg: 'rgba(94, 234, 212, 0.14)', badgeInk: '#5EEAD4' },
    warm: { bg: '#FBF7F0', card: '#FFFDF9', border: '#EADFCC', ink: '#292118', sub: '#6E5E4E', accent: '#9A4B16', accentBg: '#F9ECE0', badgeInk: '#9A4B16' }
  }
  const p = palettes[xhsTheme.value] || palettes.paper

  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)

  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 36)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = p.border
  ctx.stroke()

  const bullets = String(xhsDraft.value.bulletsText || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 5)

  // 版式 4：醒目大字报风（冲击力主视觉 + 双列大号卖点卡）
  if (xhsTemplate.value === 'poster') {
    drawRoundedRect(ctx, 96, 98, W - 192, 92, 24)
    ctx.fillStyle = p.accent
    ctx.fill()
    ctx.fillStyle = xhsTheme.value === 'teal' ? '#0E262E' : '#FFFFFF'
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('算力整机排期速报', 136, 156)
    ctx.font = '600 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(dateToday(), 790, 155)

    ctx.fillStyle = p.ink
    ctx.font = '900 80px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    const posterTitleLines = wrapCanvasLines(ctx, xhsDraft.value.coverTitle || '算力整机可排期', W - 216).slice(0, 3)
    let py = 320
    for (const line of posterTitleLines) {
      ctx.fillText(line, 108, py)
      py += 104
    }

    py += 16
    drawRoundedRect(ctx, 108, py - 46, W - 216, 82, 18)
    ctx.fillStyle = p.accentBg
    ctx.fill()
    ctx.fillStyle = p.badgeInk
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText((xhsDraft.value.coverSubtitle || '供需直签 · 正规开票 · 支持实测').slice(0, 34), 138, py + 6)
    py += 92

    const posterItems = bullets.slice(0, 4)
    const colW = (W - 244) / 2
    const rowH = 200
    for (let i = 0; i < posterItems.length; i++) {
      const col = i % 2
      const row = Math.floor(i / 2)
      const bx = 108 + col * (colW + 28)
      const by = py + row * (rowH + 26)
      drawRoundedRect(ctx, bx, by, colW, rowH, 24)
      ctx.fillStyle = xhsTheme.value === 'teal' ? 'rgba(255,255,255,0.06)' : p.bg
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = p.border
      ctx.stroke()

      ctx.fillStyle = p.accent
      ctx.font = '800 26px "Noto Sans SC", sans-serif'
      ctx.fillText(`重点 0${i + 1}`, bx + 32, by + 56)

      ctx.fillStyle = p.ink
      ctx.font = '700 34px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
      const lines = wrapCanvasLines(ctx, posterItems[i], colW - 64).slice(0, 2)
      let ly = by + 114
      for (const l of lines) {
        ctx.fillText(l, bx + 32, ly)
        ly += 48
      }
    }

    ctx.fillStyle = p.sub
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('供需直签 · 正规开票 · 实时核实排期，欢迎评论区交流配置', 108, H - 108)
    return
  }

  // 版式 1 / 2 / 3 顶栏区
  if (xhsTemplate.value === 'memo') {
    ctx.fillStyle = p.accent
    ctx.font = '600 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('‹ 算力排期备忘录', 108, 146)
    ctx.fillStyle = p.sub
    ctx.font = '400 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(dateToday() + ' 实时整理', 750, 144)

    ctx.beginPath()
    ctx.moveTo(104, 182)
    ctx.lineTo(W - 104, 182)
    ctx.strokeStyle = p.border
    ctx.lineWidth = 2
    ctx.stroke()
  } else if (xhsTemplate.value === 'compare') {
    drawRoundedRect(ctx, 104, 112, 332, 56, 28)
    ctx.fillStyle = p.accentBg
    ctx.fill()
    ctx.fillStyle = p.badgeInk
    ctx.font = '700 28px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('租机口径对比核对表', 134, 150)

    ctx.fillStyle = p.sub
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(dateToday() + ' 避坑清单', 735, 148)
  } else {
    drawRoundedRect(ctx, 104, 112, 310, 56, 28)
    ctx.fillStyle = p.accentBg
    ctx.fill()
    ctx.fillStyle = p.badgeInk
    ctx.font = '700 28px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('算力真实成本拆解表', 132, 150)

    ctx.fillStyle = p.sub
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(dateToday(), 820, 148)
  }

  ctx.fillStyle = p.ink
  ctx.font = '800 66px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
  const titleLines = wrapCanvasLines(ctx, xhsDraft.value.coverTitle || '算力租机实测参考', W - 216).slice(0, 3)
  let y = 285
  for (const line of titleLines) {
    ctx.fillText(line, 108, y)
    y += 88
  }

  y += 10
  drawRoundedRect(ctx, 108, y - 42, W - 216, 72, 16)
  ctx.fillStyle = p.accentBg
  ctx.fill()
  ctx.fillStyle = p.badgeInk
  ctx.font = '600 30px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
  const subText = (xhsDraft.value.coverSubtitle || '一线机房直连 · 含税专票 · 支持远程实测').slice(0, 36)
  ctx.fillText(subText, 134, y + 6)
  y += 88

  // 版式 3：报价对比清单双列结构化表格样式
  if (xhsTemplate.value === 'compare') {
    drawRoundedRect(ctx, 108, y, W - 216, 60, 14)
    ctx.fillStyle = p.accent
    ctx.fill()
    ctx.fillStyle = xhsTheme.value === 'teal' ? '#0E262E' : '#FFFFFF'
    ctx.font = '700 26px "Noto Sans SC", sans-serif'
    ctx.fillText('核对项', 142, y + 39)
    ctx.fillText('真实口径与实测建议', 376, y + 39)
    y += 76

    for (let i = 0; i < bullets.length; i++) {
      const raw = bullets[i]
      const sepIdx = raw.search(/[：:]/)
      const leftLabel = sepIdx > 0 && sepIdx <= 8 ? raw.slice(0, sepIdx) : `要点 ${i + 1}`
      const rightText = sepIdx > 0 && sepIdx <= 8 ? raw.slice(sepIdx + 1).trim() : raw
      const itemLines = wrapCanvasLines(ctx, rightText, W - 520).slice(0, 2)
      const boxH = Math.max(102, itemLines.length * 44 + 42)

      drawRoundedRect(ctx, 108, y, W - 216, boxH, 16)
      ctx.fillStyle = i % 2 === 0
        ? (xhsTheme.value === 'teal' ? 'rgba(255,255,255,0.06)' : p.bg)
        : p.card
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = p.border
      ctx.stroke()

      ctx.fillStyle = p.badgeInk
      ctx.font = '700 30px "Noto Sans SC", sans-serif'
      ctx.fillText(leftLabel, 138, y + boxH / 2 + 11)

      ctx.beginPath()
      ctx.moveTo(348, y + 20)
      ctx.lineTo(348, y + boxH - 20)
      ctx.strokeStyle = p.border
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.fillStyle = p.ink
      ctx.font = '600 31px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
      let ly = y + (itemLines.length === 1 ? boxH / 2 + 11 : 48)
      for (const line of itemLines) {
        ctx.fillText(line, 376, ly)
        ly += 44
      }
      y += boxH + 18
      if (y > H - 210) break
    }
  } else {
    for (let i = 0; i < bullets.length; i++) {
      const itemLines = wrapCanvasLines(ctx, bullets[i], W - 310).slice(0, 2)
      const boxH = Math.max(108, itemLines.length * 46 + 48)
      drawRoundedRect(ctx, 108, y, W - 216, boxH, 20)
      ctx.fillStyle = xhsTheme.value === 'teal' ? 'rgba(255,255,255,0.05)' : p.bg
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = p.border
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(154, y + boxH / 2, 22, 0, Math.PI * 2)
      ctx.fillStyle = p.accent
      ctx.fill()
      ctx.fillStyle = xhsTheme.value === 'teal' ? '#0E262E' : '#FFFFFF'
      ctx.font = '700 24px "Noto Sans SC", sans-serif'
      ctx.fillText(String(i + 1), 147, y + boxH / 2 + 9)

      ctx.fillStyle = p.ink
      ctx.font = '600 33px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
      let ly = y + (itemLines.length === 1 ? boxH / 2 + 12 : 52)
      for (const line of itemLines) {
        ctx.fillText(line, 198, ly)
        ly += 46
      }
      y += boxH + 24
      if (y > H - 220) break
    }
  }

  ctx.fillStyle = p.sub
  ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('供需直签 · 正规开票 · 实时核实排期，具体按租期配置沟通', 108, H - 108)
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

watch([() => xhsDraft.value.coverTitle, () => xhsDraft.value.coverSubtitle, () => xhsDraft.value.bulletsText, xhsTheme, xhsTemplate, activeTab], () => {
  if (activeTab.value === 'xhs') nextTick(renderXhsCanvas)
})

watch(() => [props.selectedId, route.query?.lead], ([propId, queryLead]) => {
  const target = queryLead || propId
  if (target) focusLeadById(target)
})

onMounted(() => {
  if (visiblePosts.value.length) selectedPostId.value = visiblePosts.value[0].id
  const initialTarget = route.query?.lead || props.selectedId
  if (!focusLeadById(initialTarget)) {
    if (freshLeads.value.length) selectLead(freshLeads.value[0])
    else if (contactedLeads.value.length) {
      leadStatusTab.value = 'contacted'
      selectLead(contactedLeads.value[0])
    }
  }
  applyXhsSource(xhsSources.value[0] || {})
})

onUnmounted(() => {
  clearTimeout(undoTimer)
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

/* 第 1 步：搜索渠道入口 */
.fp-radar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-kw-input {
  width: 215px;
  min-height: 34px;
  font-size: 0.86rem;
}
.fp-radar-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.fp-radar-item {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid #D5E1EB;
  background: linear-gradient(180deg, #FFFFFF 0%, #F8FBFD 100%);
  text-decoration: none;
  color: var(--ink);
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}
.fp-radar-item:hover {
  border-color: var(--brand);
  background: #F2F9FC;
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(19, 61, 75, 0.08);
}
.fp-radar-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fp-radar-item-title {
  display: block;
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.35;
}
.fp-open-pill {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--brand);
  background: #E7F2F6;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.fp-radar-desc {
  margin: 0;
  font-size: 0.86rem;
  color: var(--ink-2);
  line-height: 1.5;
}
.fp-radar-tag {
  align-self: flex-start;
  font-size: 0.76rem;
  font-weight: 600;
  color: #0F6E51;
  background: #E6F6F0;
  padding: 2px 8px;
  border-radius: 6px;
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
  grid-template-columns: minmax(340px, 44%) minmax(0, 56%);
  gap: 16px;
  align-items: start;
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
  gap: 10px;
  flex-wrap: wrap;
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
