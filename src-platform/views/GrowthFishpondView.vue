<template>
  <section class="fishpond-page">
    <!-- 顶部极简模式切换条（砍掉冗余大统计卡，首屏直出作业台） -->
    <div class="fp-topbar">
      <div class="fp-seg" role="tablist" aria-label="拓客模式">
        <button
          type="button"
          :class="['fp-seg-btn', { active: activeTab === 'patrol' }]"
          @click="activeTab = 'patrol'"
        >
          蹲鱼塘截流
          <span v-if="freshLeads.length" class="fp-seg-count">{{ freshLeads.length }}</span>
        </button>
        <button
          type="button"
          :class="['fp-seg-btn', { active: activeTab === 'xhs' }]"
          @click="activeTab = 'xhs'"
        >
          小红书 3 分钟出图
          <span v-if="expiringRecCount" class="fp-seg-count teal">{{ expiringRecCount }}批临期好货</span>
        </button>
      </div>

      <div class="fp-topbar-right">
        <span class="small muted">
          {{ activeTab === 'patrol' ? '免翻搜寻热帖与招采公示 · 复制评论一键洗出真买方' : '挑临期腾空或新上架好货 · 3 分钟生成防限流高清封面与文案' }}
        </span>
      </div>
    </div>

    <!-- 5 秒撤销提示条 -->
    <div v-if="undoBanner" class="fp-undo-bar" role="status">
      <span>{{ undoBanner.label }}</span>
      <button type="button" class="link-button" @click="executeUndo">5 秒内撤销</button>
    </div>

    <!-- ==================== Tab 1：蹲鱼塘截流 ==================== -->
    <div v-if="activeTab === 'patrol'" class="fp-patrol-wrap">
      <!-- 通搜雷达条 -->
      <section class="card fp-radar-card">
        <div class="fp-radar-head">
          <div class="fp-radar-title-wrap">
            <strong>全网找客雷达</strong>
            <span class="small muted">点下方按钮直达高校/政企招采与社媒找卡热帖，把评论或公告复制回来即可收菜</span>
          </div>
          <div class="fp-radar-controls">
            <input
              v-model="radarKeyword"
              class="input fp-kw-input"
              placeholder="可选加词：如 H200 / 910B / 深圳"
            />
            <div class="mini-seg" role="tablist" aria-label="搜索引擎切换">
              <button
                v-for="eng in RADAR_ENGINES"
                :key="eng.id"
                type="button"
                :class="['mini-seg-btn', { active: radarEngine === eng.id }]"
                @click="radarEngine = eng.id"
              >{{ eng.id === 'bing' ? '必应直搜(免翻)' : eng.id === 'baidu' ? '百度' : 'Google' }}</button>
            </div>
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
              <strong>{{ item.title }}</strong>
              <span class="tag teal">{{ item.tag }}</span>
            </div>
            <p class="small muted">{{ item.desc }}</p>
          </a>
        </div>
      </section>

      <!-- 双栏收菜台：左常青鱼塘夹 + 粘贴洗客，右潜客队列 + 双招话术 -->
      <div class="fp-main-grid">
        <!-- 左栏：常青鱼塘夹 & 一键洗评论/招采 -->
        <div class="fp-col-left">
          <!-- 常青鱼塘夹 -->
          <section class="card fp-panel">
            <div class="fp-panel-head">
              <div>
                <strong>常青鱼塘夹（{{ visiblePosts.length }}）</strong>
                <div class="small muted">收藏高回复热帖或招采页，定期点「开帖巡塘」</div>
              </div>
              <button type="button" class="btn btn-sm" @click="showAddPost = !showAddPost">
                {{ showAddPost ? '收起' : '+ 藏新鱼塘' }}
              </button>
            </div>

            <form v-if="showAddPost" class="fp-add-post-form" @submit.prevent="submitNewPost">
              <input v-model="newPost.title" class="input" placeholder="鱼塘帖标题或招采栏目名（必填）" required />
              <div class="fp-form-row-2">
                <select v-model="newPost.platform" class="select">
                  <option>小红书</option>
                  <option>知乎</option>
                  <option>招采公示</option>
                  <option>V2EX / 掘金</option>
                  <option>其他社区</option>
                </select>
                <input v-model="newPost.model" class="input" placeholder="默认卡型，如 H200 8卡" />
              </div>
              <input v-model="newPost.url" class="input" placeholder="帖子/公示网址（选填，点开帖巡塘自动跳转）" />
              <div class="fp-form-actions">
                <button type="button" class="btn btn-sm" @click="showAddPost = false">取消</button>
                <button type="submit" class="btn btn-sm btn-pri">存入鱼塘夹</button>
              </div>
            </form>

            <div v-if="visiblePosts.length" class="fp-post-list">
              <div
                v-for="post in visiblePosts"
                :key="post.id"
                :class="['fp-post-row', { active: selectedPostId === post.id }]"
                @click="selectedPostId = post.id"
              >
                <div class="fp-post-main">
                  <div class="fp-post-top">
                    <span class="tag" :class="post.platform === '招采公示' ? 'blue' : 'gray'">{{ post.platform }}</span>
                    <strong class="fp-post-title">{{ post.title }}</strong>
                  </div>
                  <div class="fp-post-meta small muted">
                    <span v-if="post.model">继承卡型：{{ post.model }}</span>
                    <span>{{ post.lastCheckedAt ? `上次巡塘 ${post.lastCheckedAt}` : '尚未巡塘' }}</span>
                  </div>
                </div>
                <div class="fp-post-ops" @click.stop>
                  <button type="button" class="btn btn-sm btn-pri-soft" @click="patrolPost(post)">开帖巡塘</button>
                  <button type="button" class="fp-icon-del" title="移除鱼塘帖" aria-label="移除鱼塘帖" @click="removePost(post)">×</button>
                </div>
              </div>
            </div>
            <div v-else class="empty compact-empty">暂无收藏鱼塘，可点上方「+ 藏新鱼塘」加入常看热帖。</div>
          </section>

          <!-- 评论 / 招采公告粘贴清洗台 -->
          <section class="card fp-panel">
            <div class="fp-panel-head">
              <div>
                <strong>粘贴评论区 / 招采公告洗潜客</strong>
                <div class="small muted">
                  {{ selectedPost ? `当前挂载：${selectedPost.title}` : '未选鱼塘帖时自动按原文识别平台与卡型' }}
                </div>
              </div>
              <div class="fp-inline-btns">
                <button type="button" class="chip-btn" @click="fillSampleComments">评论示例</button>
                <button type="button" class="chip-btn" @click="fillSampleTender">招采示例</button>
              </div>
            </div>

            <textarea
              ref="pasteBoxRef"
              v-model="rawPasteText"
              class="textarea fp-paste-area"
              rows="6"
              placeholder="直接把小红书/知乎整页评论区，或高校/政企算力询价公告复制贴进来&#10;&#10;• 自动滤掉“蹲/666/求资料”和帖主自回&#10;• 帖主未回的高意向买方自动标红置顶&#10;• 超过 5 天或已过截止期的自动归档"
            ></textarea>

            <div class="fp-paste-actions">
              <button type="button" class="btn btn-pri" :disabled="aiLoading" @click="runLocalParse">
                本地秒洗入池
              </button>
              <button type="button" class="btn" :disabled="aiLoading" @click="runAiParse">
                {{ aiLoading ? 'AI 精洗中…' : 'AI 精洗（DeepSeek）' }}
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
              >{{ showNoiseModal ? '收起已滤水贴' : `查看已滤水贴 (${lastFilteredNoise.length})` }}</button>
            </div>

            <div v-if="showNoiseModal && lastFilteredNoise.length" class="fp-noise-box">
              <div v-for="(n, idx) in lastFilteredNoise" :key="idx" class="fp-noise-row">
                <span class="tag gray">{{ n.reason }}</span>
                <b>{{ n.nickname }}</b>
                <span class="muted">{{ n.text }}</span>
              </div>
            </div>
          </section>
        </div>

        <!-- 右栏：潜客收菜队列 + 选中潜客双招话术台 -->
        <div class="fp-col-right">
          <section class="card fp-panel">
            <div class="fp-panel-head">
              <div class="fp-status-pills" role="tablist" aria-label="潜客状态筛选">
                <button type="button" :class="['chip-btn', { 'chip-active': leadStatusTab === 'fresh' }]" @click="leadStatusTab = 'fresh'">
                  鲜活待搭话 {{ freshLeads.length }}
                </button>
                <button type="button" :class="['chip-btn', { 'chip-active': leadStatusTab === 'contacted' }]" @click="leadStatusTab = 'contacted'">
                  已搭话 {{ contactedLeads.length }}
                </button>
                <button type="button" :class="['chip-btn', { 'chip-active': leadStatusTab === 'converted' }]" @click="leadStatusTab = 'converted'">
                  已转需求 {{ convertedLeads.length }}
                </button>
                <button type="button" :class="['chip-btn', { 'chip-active': leadStatusTab === 'archived' }]" @click="leadStatusTab = 'archived'">
                  归档 / 过期 {{ archivedLeads.length }}
                </button>
              </div>
              <span class="small muted">超过 5 天未动自动归档，保持清单清爽</span>
            </div>

            <!-- 潜客列表 -->
            <div v-if="displayedLeads.length" class="fp-lead-list">
              <article
                v-for="lead in displayedLeads"
                :key="lead.id"
                :class="['fp-lead-card', { active: activeLeadId === lead.id, urgent: lead.status === 'fresh' && !lead.hostReplied }]"
                @click="selectLead(lead)"
              >
                <div class="fp-lead-top">
                  <div class="fp-lead-title-group">
                    <span class="tag" :class="lead.sourceKind === 'tender' ? 'blue' : lead.sourceKind === 'group_warm' ? 'teal' : 'gray'">
                      {{ lead.sourceKind === 'tender' ? '招采询价' : lead.sourceKind === 'group_warm' ? '群聊半熟' : (lead.platform || '社媒评论') }}
                    </span>
                    <strong class="fp-lead-nick">{{ lead.nickname }}</strong>
                    <span v-if="lead.status === 'fresh' && !lead.hostReplied && lead.sourceKind === 'comment'" class="fp-unreplied-pill">帖主未回</span>
                    <span v-if="lead.deadline" :class="['tag', lead.isExpired ? 'gray' : (lead.daysLeft <= 3 ? 'red' : 'amber')]">
                      {{ lead.isExpired ? `已截止 ${lead.deadline}` : `截止 ${lead.deadline}${lead.daysLeft != null ? `（剩${lead.daysLeft}天）` : ''}` }}
                    </span>
                    <span v-if="lead.needLevel === 'high'" class="tag teal">高意向</span>
                  </div>

                  <div class="fp-lead-quick-ops" @click.stop>
                    <button
                      v-if="lead.sourceKind === 'comment'"
                      type="button"
                      class="btn btn-sm"
                      title="复制昵称，去对应 App 搜索框找对方主页"
                      @click="copyNickname(lead)"
                    >复制昵称去搜主页</button>
                    <button
                      v-if="lead.status !== 'converted'"
                      type="button"
                      class="btn btn-sm btn-pri"
                      @click="convertLead(lead)"
                    >转正式需求 →</button>
                    <button
                      v-else-if="lead.convertedDemandId"
                      type="button"
                      class="btn btn-sm"
                      @click="$emit('navigate', 'demand-detail', lead.convertedDemandId)"
                    >查看正式需求</button>
                  </div>
                </div>

                <div class="fp-lead-specs small">
                  <b>{{ lead.modelText || '待沟通卡型' }}</b>
                  <span v-if="lead.inheritedFromPost" class="muted">（继承自鱼塘帖）</span>
                  <span v-if="lead.machineCount">· {{ lead.machineCount }} 台</span>
                  <span v-else-if="lead.totalCards">· {{ lead.totalCards }} 卡</span>
                  <span v-if="lead.rentMonths">· {{ lead.rentMonths }} 个月</span>
                  <span v-if="lead.budget">· 预算 ¥{{ Number(lead.budget).toLocaleString('zh-CN') }}</span>
                  <span v-if="lead.phone" class="fp-contact-chip">电话：{{ lead.phone }}</span>
                  <span v-if="lead.wechat" class="fp-contact-chip">微信：{{ lead.wechat }}</span>
                  <span v-if="lead.email" class="fp-contact-chip">邮箱：{{ lead.email }}</span>
                </div>

                <p class="fp-lead-quote">{{ lead.rawText || lead.summary }}</p>

                <div class="fp-lead-foot" @click.stop>
                  <span class="small muted">
                    {{ lead.postTitle ? `来源：${lead.postTitle}` : '' }}
                    {{ lead.metaTime ? ` · ${lead.metaTime}` : '' }}
                  </span>
                  <div class="fp-lead-state-btns">
                    <button
                      v-if="lead.status === 'fresh'"
                      type="button"
                      class="link-button small"
                      @click="markLeadStatus(lead, 'contacted', `已标记「${lead.nickname}」为已搭话`)"
                    >标为已搭话</button>
                    <button
                      v-if="lead.status !== 'archived' && lead.status !== 'converted'"
                      type="button"
                      class="link-button small muted"
                      @click="markLeadStatus(lead, 'archived', `已归档「${lead.nickname}」`)"
                    >跳过归档</button>
                    <button
                      v-if="lead.status === 'archived' || lead.status === 'contacted'"
                      type="button"
                      class="link-button small"
                      @click="markLeadStatus(lead, 'fresh', `已恢复「${lead.nickname}」到待搭话`)"
                    >放回待搭话</button>
                  </div>
                </div>
              </article>
            </div>

            <div v-else class="empty compact-empty">
              <strong>当前分组暂无潜客</strong>
              <div class="small muted" style="margin-top:4px">可在左侧粘贴一段评论区或高校招采公告，点「本地秒洗入池」马上开工。</div>
            </div>
          </section>

          <!-- 选中潜客：机房胶囊秒换 + 双招合规话术台 -->
          <section v-if="activeLead" class="card fp-panel fp-outreach-panel">
            <div class="fp-panel-head">
              <div>
                <strong>双招搭话台 · 针对「{{ activeLead.nickname }}」</strong>
                <div class="small muted">自动隐去机房真名与拿货底价，评论区 0 数字防吞评，私聊给区间活口价</div>
              </div>
              <button
                v-if="activeLead.status === 'fresh'"
                type="button"
                class="btn btn-sm"
                @click="markLeadStatus(activeLead, 'contacted', `已标记「${activeLead.nickname}」为已搭话`)"
              >发完标为已搭话</button>
            </div>

            <!-- 机房胶囊快切 -->
            <div class="fp-res-capsules">
              <span class="small muted">配货机房（点击秒换话术）：</span>
              <button
                v-for="res in candidateResources"
                :key="res.id"
                type="button"
                :class="['chip-btn', { 'chip-active': selectedResourceId === res.id }]"
                @click="selectedResourceId = res.id"
              >
                {{ res.modelText || res.model }} · {{ shortRegion(res.region) }}（{{ res.rentableMachines || 0 }}台）
              </button>
              <span v-if="!candidateResources.length" class="small muted">当前货盘暂无在架货源，已按通用节点口吻生成</span>
            </div>

            <div class="fp-outreach-grid">
              <!-- 第 1 招：评论区防吞评 -->
              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>第 1 招 · 评论区防吞评回复</strong>
                    <span class="tag teal" style="margin-left:6px">{{ outreachPack.angle }}</span>
                  </div>
                  <div class="fp-inline-btns">
                    <button type="button" class="btn btn-sm" @click="cycleVariant">换一句口吻</button>
                    <button type="button" class="btn btn-sm btn-pri" @click="copyText(outreachPack.commentText, '已复制评论区防吞评话术')">复制评论</button>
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
                <div class="small muted">0 数字 · 0 联系方式 · 不触发平台折叠</div>
              </div>

              <!-- 第 2 招：主页/私聊区间活口报价 -->
              <div class="fp-script-box">
                <div class="fp-script-head">
                  <div>
                    <strong>第 2 招 · 主页 / 私聊活口报价</strong>
                    <span class="tag blue" style="margin-left:6px">{{ outreachPack.liveRange }}</span>
                  </div>
                  <button type="button" class="btn btn-sm btn-pri" @click="copyText(outreachPack.dmQuote, '已复制私聊活口报价')">复制私聊报价</button>
                </div>
                <div class="fp-script-body pre-wrap">{{ outreachPack.dmQuote }}</div>
                <div v-if="outreachPack.internalHint && state.role === 'boss'" class="fp-boss-hint small">
                  仅自己可见：关联货源「{{ outreachPack.internalHint.supplierName }}」底价 ¥{{ outreachPack.internalHint.basePrice.toLocaleString('zh-CN') }}，按此区间预估单台月毛利约 ¥{{ outreachPack.internalHint.estMonthlySpread.toLocaleString('zh-CN') }}+
                </div>
                <div v-else class="small muted">已自动隐藏上游机房名与内部底价</div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>

    <!-- ==================== Tab 2：小红书 3 分钟出图 ==================== -->
    <div v-else class="fp-xhs-wrap">
      <!-- 好货推荐条（纠偏 #1：扫描 state.deals 15天内到期在租机 + 新上架好货） -->
      <section class="card fp-panel">
        <div class="fp-panel-head">
          <div>
            <strong>一键挑好货出图（优先推 15 天内腾空在租机 + 货盘热销货）</strong>
            <div class="small muted">点击下方任意货盘，自动套入脱敏区域与区间活口价，绝不泄露上游名称和拿货底价</div>
          </div>
          <span class="small muted">共找到 {{ xhsSources.length }} 批可推好货</span>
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
            </div>
            <div class="small muted">{{ src.regionNode }} · {{ src.machines }} 台 · {{ src.invoiceType }}</div>
          </button>
        </div>
        <div v-else class="small muted">货盘里暂无在架货源，可直接编辑下方文案并一键出图。</div>
      </section>

      <!-- 双栏：左 Canvas 1080x1440 预览与导出，右文案编辑与双层合规标红 -->
      <div class="fp-xhs-grid">
        <!-- 左栏：封面图实时预览 -->
        <section class="card fp-panel fp-canvas-panel">
          <div class="fp-panel-head">
            <strong>封面图预览（1080 × 1440 高清 3:4）</strong>
            <div class="fp-inline-btns">
              <div class="mini-seg" role="tablist" aria-label="版式切换">
                <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'memo' }]" @click="switchXhsTemplate('memo')">手机备忘录</button>
                <button type="button" :class="['mini-seg-btn', { active: xhsTemplate === 'saving' }]" @click="switchXhsTemplate('saving')">省钱算账表</button>
              </div>
              <div class="mini-seg" role="tablist" aria-label="配色切换">
                <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'paper' }]" @click="xhsTheme = 'paper'">纸感白</button>
                <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'teal' }]" @click="xhsTheme = 'teal'">深墨青</button>
                <button type="button" :class="['mini-seg-btn', { active: xhsTheme === 'warm' }]" @click="xhsTheme = 'warm'">暖米卡</button>
              </div>
            </div>
          </div>

          <div class="fp-canvas-stage">
            <canvas ref="xhsCanvasRef" width="1080" height="1440" class="fp-xhs-canvas"></canvas>
          </div>

          <div class="fp-canvas-actions">
            <button type="button" class="btn btn-pri" @click="copyCanvasImage">一键复制高清图到剪贴板</button>
            <button type="button" class="btn" @click="downloadCanvasPng">下载高清 PNG</button>
          </div>
        </section>

        <!-- 右栏：文案编辑 + 双层违禁/限流词标红替换 -->
        <section class="card fp-panel fp-copy-panel">
          <div class="fp-panel-head">
            <strong>笔记文案 & 封面要点</strong>
            <div class="fp-inline-btns">
              <button type="button" class="btn btn-sm btn-pri" @click="copyXhsFullPost">复制标题 + 正文</button>
            </div>
          </div>

          <!-- 双层合规检测条 -->
          <div :class="['fp-compliance-bar', xhsCompliance.isClean ? 'ok' : 'warn']">
            <div class="fp-compliance-left">
              <strong>{{ xhsCompliance.isClean ? '合规自检通过 · 0 业务红线 / 0 公域限流词' : `检测到 ${xhsCompliance.allHits.length} 类风险词，发布前建议替换` }}</strong>
              <div v-if="!xhsCompliance.isClean" class="fp-compliance-tags">
                <span
                  v-for="hit in xhsCompliance.allHits"
                  :key="hit.layer + hit.word"
                  :class="['tag', hit.layer === 'business' ? 'red' : 'amber']"
                >{{ hit.label }}：{{ hit.matched.join('、') }}</span>
              </div>
            </div>
            <button v-if="!xhsCompliance.isClean" type="button" class="btn btn-sm btn-pri" @click="fixAllXhsCopy">一键合规替换</button>
          </div>

          <!-- 命中高亮可视化预览（仅在有风险词时显示） -->
          <div v-if="!xhsCompliance.isClean" class="fp-highlight-preview">
            <template v-for="(seg, idx) in xhsHighlightSegments" :key="idx">
              <mark v-if="seg.layer !== 'normal'" :class="['fp-mark', seg.layer]">{{ seg.text }}</mark>
              <span v-else>{{ seg.text }}</span>
            </template>
          </div>

          <!-- 备选标题胶囊 -->
          <div v-if="xhsTitleCandidates.length" class="fp-title-picks">
            <span class="small muted">换个标题：</span>
            <button
              v-for="(t, i) in xhsTitleCandidates"
              :key="i"
              type="button"
              class="chip-btn"
              @click="xhsDraft.title = t"
            >备选 {{ i + 1 }}</button>
          </div>

          <div class="fp-form-stack">
            <label class="field">
              <span>小红书标题</span>
              <input v-model="xhsDraft.title" class="input" />
            </label>

            <div class="fp-form-row-2">
              <label class="field">
                <span>封面大标题（可换行）</span>
                <textarea v-model="xhsDraft.coverTitle" class="textarea" rows="2"></textarea>
              </label>
              <label class="field">
                <span>封面副标题</span>
                <textarea v-model="xhsDraft.coverSubtitle" class="textarea" rows="2"></textarea>
              </label>
            </div>

            <label class="field">
              <span>封面核心要点（每行 1 条，建议 4~5 条）</span>
              <textarea v-model="xhsDraft.bulletsText" class="textarea" rows="4"></textarea>
            </label>

            <label class="field">
              <span>笔记正文（可直接发小红书，已脱敏机房名与底价）</span>
              <textarea v-model="xhsDraft.body" class="textarea" rows="7"></textarea>
            </label>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  RADAR_ENGINES,
  OUTREACH_ANGLES,
  buildFishpondRadarLinks,
  parseFishpondInput,
  buildFishpondOutreachTexts,
  getXhsRecommendedSources,
  buildXhsCopyPack,
  scanCopyCompliance,
  sanitizePublicCopy,
  splitCopyHighlightSegments,
  dateToday
} from '../data.js'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['navigate', 'notify'])

const activeTab = ref('patrol')
const radarEngine = ref('bing')
const radarKeyword = ref('')
const radarLinks = computed(() => buildFishpondRadarLinks(radarEngine.value, radarKeyword.value))

// ==================== 常青鱼塘夹 ====================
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
    emit('notify', `已收藏鱼塘「${saved.title}」`)
  } catch (err) {
    emit('notify', err?.message || '保存鱼塘帖失败')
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
  emit('notify', `已选中「${post.title}」，复制评论回到粘贴框即可秒洗`)
}

function removePost(post) {
  props.api.deleteFishpondPost(post.id)
  if (selectedPostId.value === post.id) selectedPostId.value = ''
  emit('notify', `已移除鱼塘「${post.title}」`)
}

// ==================== 评论 / 招采清洗 ====================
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

function runLocalParse() {
  if (!rawPasteText.value.trim()) {
    emit('notify', '请先粘贴评论区文字或招采询价公告')
    return
  }
  const parsed = parseFishpondInput(rawPasteText.value, { post: selectedPost.value, today: dateToday() })
  lastFilteredNoise.value = parsed.filteredNoise || []
  showNoiseModal.value = false
  if (!parsed.leads.length) {
    lastParseSummary.value = `已检查 ${parsed.stats.totalBlocks} 条内容，滤除 ${parsed.stats.noiseCount} 条水贴，未发现明确租卡需求`
    emit('notify', '未提取到有效租卡潜客，可点开已滤水贴复核')
    return
  }
  const saved = props.api.saveFishpondLeads(parsed.leads, { postId: selectedPost.value?.id || '' })
  lastParseSummary.value = parsed.mode === 'tender'
    ? `识别为招采询价公告，已入池 ${saved.length} 条${saved.length === 0 ? '（库中已有同条记录已自动去重）' : ''}`
    : `清洗完成：新入池 ${saved.length} 条潜客 · 滤除 ${parsed.stats.noiseCount} 条水贴/帖主自回`
  if (saved.length) {
    leadStatusTab.value = saved[0].status === 'archived' ? 'archived' : 'fresh'
    selectLead(saved[0])
    emit('notify', `成功洗出 ${saved.length} 位潜客，已置顶帖主未回线索`)
  } else {
    emit('notify', '这批潜客已在鱼塘池中，已自动去重')
  }
}

async function runAiParse() {
  if (!rawPasteText.value.trim()) {
    emit('notify', '请先粘贴评论区文字或招采询价公告')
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
      postTitle: selectedPost.value?.title || (l.sourceKind === 'tender' ? '招采公示' : 'AI 清洗评论区'),
      platform: selectedPost.value?.platform || (l.sourceKind === 'tender' ? '招采公示' : '小红书'),
      status: 'fresh',
      isDemo: false
    }))
    const saved = props.api.saveFishpondLeads(enriched, { postId: selectedPost.value?.id || '' })
    lastParseSummary.value = `AI 精洗完成（${payload.latencyMs || 0}ms）：新入池 ${saved.length} 条潜客`
    if (saved.length) {
      leadStatusTab.value = 'fresh'
      selectLead(saved[0])
      emit('notify', `AI 精洗完成，新入池 ${saved.length} 位潜客`)
    } else {
      emit('notify', 'AI 识别到的线索均已在池中（已自动去重）')
    }
  } catch {
    runLocalParse()
  } finally {
    aiLoading.value = false
  }
}

// ==================== 潜客队列与 5 天自动归档 + 5 秒撤销 ====================
const leadStatusTab = ref('fresh')
const activeLeadId = ref('')
const selectedResourceId = ref('')
const outreachVariant = ref(0)
const undoBanner = ref(null)
let undoTimer = null

function effectiveLeadStatus(lead) {
  if (!lead) return 'archived'
  if (lead.status === 'converted' || lead.status === 'contacted' || lead.status === 'archived') return lead.status
  // 5 天自动归档判断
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

function selectLead(lead) {
  activeLeadId.value = lead.id
  outreachVariant.value = 0
  if (candidateResources.value.length) {
    selectedResourceId.value = candidateResources.value[0].id
  }
}

function cycleVariant() {
  outreachVariant.value = (outreachVariant.value + 1) % OUTREACH_ANGLES.length
}

function markLeadStatus(lead, nextStatus, label) {
  const prevStatus = lead.status || 'fresh'
  props.api.updateFishpondLeadStatus(lead.id, nextStatus)
  clearTimeout(undoTimer)
  undoBanner.value = { leadId: lead.id, prevStatus, label }
  undoTimer = setTimeout(() => { undoBanner.value = null }, 5000)
  emit('notify', label)
}

function executeUndo() {
  if (!undoBanner.value) return
  const { leadId, prevStatus } = undoBanner.value
  props.api.updateFishpondLeadStatus(leadId, prevStatus)
  clearTimeout(undoTimer)
  undoBanner.value = null
  emit('notify', '已撤销上一步状态变更')
}

function convertLead(lead) {
  try {
    const demand = props.api.convertFishpondLeadToDemand(lead.id)
    emit('notify', `已转为正式客户需求「${demand.customerName}」，可前往撮合大厅配货`)
  } catch (err) {
    emit('notify', err?.message || '转为正式需求失败')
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
  } catch {
    emit('notify', '复制失败，请手动选中复制')
  }
}

function copyNickname(lead) {
  copyText(lead.nickname || '', `已复制昵称「${lead.nickname}」，去 App 搜索框即可找对方主页`)
}

// ==================== Tab 2：小红书 3 分钟出图 ====================
const xhsTemplate = ref('memo')
const xhsTheme = ref('paper')
const selectedXhsSourceId = ref('')
const xhsCanvasRef = ref(null)
const xhsTitleCandidates = ref([])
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

const expiringRecCount = computed(() => xhsSources.value.filter(s => s.sourceType === 'expiring_lease').length)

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
  emit('notify', '已一键完成双层合规词替换，封面图已同步更新')
}

function copyXhsFullPost() {
  const full = `${xhsDraft.value.title}\n\n${xhsDraft.value.body}`
  copyText(full, '已复制小红书标题与正文')
}

// Canvas 1080x1440 原生绘制（2 版式 × 3 配色）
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

  // 外框主卡片
  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 36)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = p.border
  ctx.stroke()

  // 顶部栏
  if (xhsTemplate.value === 'memo') {
    // 手机备忘录顶部状态条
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
  } else {
    // 省钱算账表顶部标签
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

  // 主标题
  ctx.fillStyle = p.ink
  ctx.font = '800 66px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
  const titleLines = wrapCanvasLines(ctx, xhsDraft.value.coverTitle || '算力租机实测参考', W - 216).slice(0, 3)
  let y = 285
  for (const line of titleLines) {
    ctx.fillText(line, 108, y)
    y += 88
  }

  // 副标题胶囊
  y += 10
  drawRoundedRect(ctx, 108, y - 42, W - 216, 72, 16)
  ctx.fillStyle = p.accentBg
  ctx.fill()
  ctx.fillStyle = p.badgeInk
  ctx.font = '600 30px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
  const subText = (xhsDraft.value.coverSubtitle || '一线机房直连 · 含税专票 · 支持远程实测').slice(0, 36)
  ctx.fillText(subText, 134, y + 6)
  y += 96

  // 要点列表卡片
  const bullets = String(xhsDraft.value.bulletsText || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 5)

  for (let i = 0; i < bullets.length; i++) {
    const itemLines = wrapCanvasLines(ctx, bullets[i], W - 310).slice(0, 2)
    const boxH = Math.max(108, itemLines.length * 46 + 48)
    drawRoundedRect(ctx, 108, y, W - 216, boxH, 20)
    ctx.fillStyle = xhsTheme.value === 'teal' ? 'rgba(255,255,255,0.05)' : p.bg
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = p.border
    ctx.stroke()

    // 序号圆标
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

  // 底部免责与引导语（0 联系方式 0 违禁词）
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
      emit('notify', '当前浏览器不支持直接复制图片，已为你自动下载高清 PNG')
      return
    }
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })])
    emit('notify', '已复制 1080×1440 高清封面图，可直接 Ctrl+V 发群或小红书')
  } catch {
    downloadCanvasPng()
    emit('notify', '剪贴板写入受限，已自动为你下载高清 PNG')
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

onMounted(() => {
  if (visiblePosts.value.length) selectedPostId.value = visiblePosts.value[0].id
  if (freshLeads.value.length) selectLead(freshLeads.value[0])
  applyXhsSource(xhsSources.value[0] || {})
})

onUnmounted(() => {
  clearTimeout(undoTimer)
})
</script>

<style scoped>
.fishpond-page {
  max-width: 1460px;
  margin: 0 auto;
  padding: 18px 24px 36px;
  display: grid;
  gap: 14px;
}
.fp-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.fp-seg {
  display: inline-flex;
  padding: 4px;
  border-radius: 10px;
  background: #E8EFF2;
  gap: 4px;
}
.fp-seg-btn {
  border: 0;
  background: transparent;
  padding: 7px 16px;
  border-radius: 7px;
  font-size: 0.92rem;
  font-weight: 500;
  color: var(--ink-2);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  transition: background 0.14s, color 0.14s, box-shadow 0.14s;
}
.fp-seg-btn.active {
  background: #FFFFFF;
  color: var(--ink);
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(15, 31, 38, 0.1);
}
.fp-seg-count {
  font-size: 0.78rem;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: #FCECE8;
  color: #C43427;
}
.fp-seg-count.teal {
  background: #E6F7F1;
  color: #047857;
}
.fp-undo-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 14px;
  border-radius: 10px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  color: #92400E;
  font-size: 0.88rem;
}

.fp-patrol-wrap, .fp-xhs-wrap {
  display: grid;
  gap: 14px;
}

/* 通搜雷达 */
.fp-radar-card {
  padding: 14px 16px;
  display: grid;
  gap: 12px;
}
.fp-radar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.fp-radar-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-radar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-kw-input {
  width: 220px;
  min-height: 32px;
  font-size: 0.86rem;
}
.fp-radar-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.fp-radar-item {
  display: grid;
  gap: 5px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid #DCE5EA;
  background: #FAFDFE;
  text-decoration: none;
  color: var(--ink);
  transition: border-color 0.14s, background 0.14s;
}
.fp-radar-item:hover {
  border-color: var(--brand);
  background: #F1F8FA;
}
.fp-radar-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.fp-radar-item p {
  margin: 0;
  line-height: 1.45;
}

/* 主双栏 */
.fp-main-grid {
  display: grid;
  grid-template-columns: minmax(320px, 37%) minmax(0, 63%);
  gap: 14px;
  align-items: start;
}
.fp-col-left, .fp-col-right {
  display: grid;
  gap: 14px;
}
.fp-panel {
  padding: 14px 16px;
  display: grid;
  gap: 12px;
}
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
.fp-add-post-form {
  display: grid;
  gap: 8px;
  padding: 11px 12px;
  border-radius: 10px;
  background: #F7FAFB;
  border: 1px dashed #CBD9DF;
}
.fp-form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.fp-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.fp-post-list {
  display: grid;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
}
.fp-post-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid #E3EBEF;
  background: #FFFFFF;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s;
}
.fp-post-row:hover { border-color: #B4CCD4; }
.fp-post-row.active { border-color: var(--brand); background: #F2F9FB; }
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

.fp-paste-area {
  min-height: 140px;
  font-size: 0.9rem;
  line-height: 1.6;
}
.fp-paste-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-parse-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  background: #F4F8FA;
  color: var(--ink-2);
}
.fp-noise-box {
  max-height: 140px;
  overflow-y: auto;
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #FAFBFB;
  border: 1px dashed #D8E1E6;
  font-size: 0.84rem;
}
.fp-noise-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }

/* 潜客卡片 */
.fp-status-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-lead-list { display: grid; gap: 10px; max-height: 410px; overflow-y: auto; padding-right: 2px; }
.fp-lead-card {
  border: 1px solid #DCE4E8;
  border-radius: 11px;
  background: #FFFFFF;
  padding: 12px 14px;
  display: grid;
  gap: 7px;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s;
}
.fp-lead-card:hover { border-color: #AFC6CF; }
.fp-lead-card.active { border-color: var(--brand); background: #F6FBFC; }
.fp-lead-card.urgent { border-left: 3px solid #D9483B; }
.fp-lead-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-lead-title-group { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.fp-lead-nick { font-size: 0.96rem; color: var(--ink); }
.fp-unreplied-pill {
  font-size: 0.76rem;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: #FEE2E2;
  color: #B91C1C;
}
.fp-lead-quick-ops { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-lead-specs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--ink-2); }
.fp-contact-chip {
  padding: 1px 7px;
  border-radius: 6px;
  background: #EEF6FF;
  color: #1D4ED8;
  font-weight: 500;
}
.fp-lead-quote {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.55;
  color: var(--ink-2);
  background: #F8FAFB;
  padding: 7px 10px;
  border-radius: 7px;
}
.fp-lead-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-lead-state-btns { display: inline-flex; gap: 10px; }

/* 双招话术面板 */
.fp-outreach-panel { background: #FCFEFE; }
.fp-res-capsules { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-outreach-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.fp-script-box {
  border: 1px solid #DCE5EA;
  border-radius: 10px;
  background: #FFFFFF;
  padding: 12px 13px;
  display: grid;
  gap: 8px;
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
  padding: 2px;
  border-radius: 7px;
  background: #EEF2F4;
  gap: 2px;
  width: fit-content;
}
.fp-script-body {
  font-size: 0.88rem;
  line-height: 1.65;
  color: var(--ink);
  background: #F7FAFB;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #E7EFF2;
}
.fp-script-body.pre-wrap { white-space: pre-wrap; }
.fp-boss-hint {
  padding: 6px 10px;
  border-radius: 7px;
  background: #F8FAFC;
  color: #475569;
  border: 1px dashed #CBD5E1;
}

/* 小红书出图 */
.fp-xhs-rec-row {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.fp-xhs-source-pill {
  flex: 0 0 auto;
  min-width: 220px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #DCE5EA;
  background: #FFFFFF;
  display: grid;
  gap: 5px;
  cursor: pointer;
}
.fp-xhs-source-pill:hover { border-color: #9BBCC7; }
.fp-xhs-source-pill.active { border-color: var(--brand); background: #F1F8FA; }
.fp-xhs-source-top { display: flex; align-items: center; gap: 7px; }

.fp-xhs-grid {
  display: grid;
  grid-template-columns: minmax(340px, 44%) minmax(0, 56%);
  gap: 14px;
  align-items: start;
}
.fp-canvas-stage {
  display: flex;
  justify-content: center;
  padding: 12px;
  border-radius: 12px;
  background: #EEF2F5;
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
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 0.86rem;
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
.fp-title-picks { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fp-form-stack { display: grid; gap: 10px; }

.chip-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: #EEF2F4;
  color: var(--ink-2);
  font-size: 0.83rem;
  font-weight: 500;
  cursor: pointer;
}
.chip-btn:hover { background: #E3EAEE; color: var(--ink); }
.chip-btn.chip-active { background: var(--brand); color: #FFFFFF; font-weight: 600; }
.mini-seg { display: inline-flex; padding: 2px; border-radius: 6px; background: #EEF2F4; gap: 2px; }
.mini-seg-btn {
  border: 0; background: transparent; border-radius: 5px; padding: 3px 8px;
  font-size: 0.8rem; color: var(--ink-3); cursor: pointer; white-space: nowrap;
}
.mini-seg-btn.active { background: #FFFFFF; color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }

@media (max-width: 1080px) {
  .fp-radar-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fp-main-grid, .fp-xhs-grid, .fp-outreach-grid { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .fp-radar-grid { grid-template-columns: 1fr; }
  .fp-form-row-2 { grid-template-columns: 1fr; }
}
</style>
