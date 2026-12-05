<template>
  <div class="pp-wrap">
    <!-- 顶部渠道概览与筛选栏 -->
    <section class="card pp-filter-card">
      <div class="pp-head-row">
        <div class="pp-dir-seg" role="tablist" aria-label="公开项目方向切换">
          <button
            type="button"
            :class="['pp-dir-btn', { active: direction === 'upstream' }]"
            @click="switchDirection('upstream')"
          >上游公开项目</button>
          <button
            type="button"
            :class="['pp-dir-btn', { active: direction === 'downstream' }]"
            @click="switchDirection('downstream')"
          >下游公开需求</button>
        </div>

        <div class="pp-summary-line small muted">
          <span>独立项目 <b>{{ summaryStats.canonicalProjectCount }}</b> 个</span>
          <span>· 关联资源方 <b>{{ summaryStats.independentPartyCount }}</b> 家</span>
          <span v-if="summaryStats.pendingMergeCount" class="text-amber">· 待确认归并 <b>{{ summaryStats.pendingMergeCount }}</b> 组</span>
          <span v-if="channelConfig.patrolScheduleText" class="pp-tz-hint">· {{ channelConfig.patrolScheduleText }}（{{ channelConfig.patrolTimezone || 'Asia/Shanghai' }}）</span>
        </div>

        <div class="pp-head-actions">
          <button
            type="button"
            class="btn btn-sm btn-pri-soft"
            :disabled="patrolRunning"
            @click="runPatrolNow"
          >{{ patrolRunning ? '全国轮换巡源中…' : (filters.province ? `巡「${filters.province.slice(0, 4)}」` : '全国轮换巡源') }}</button>
          <button type="button" class="btn btn-sm" @click="openSeedImportModal">批量导入种子</button>
          <button type="button" class="btn btn-sm btn-pri" @click="openCreateModal">+ 新建项目主档</button>
        </div>
      </div>

      <div v-if="patrolSummaryText" class="pp-patrol-banner small muted">
        <span>{{ patrolSummaryText }}</span>
      </div>

      <div class="pp-filter-row">
        <input v-model.trim="filters.q" class="input pp-search-inp" placeholder="搜项目名、企业、园区、电话/邮箱或卡型…" @keyup.enter="loadProjects" />
        <select v-model="filters.province" class="select pp-sel" aria-label="按省份筛选" @change="filters.city = ''; loadProjects()">
          <option value="">全国省份</option>
          <option v-for="p in provinceOptions" :key="p" :value="p">{{ p }}</option>
        </select>
        <input v-model.trim="filters.city" class="input pp-city-inp" placeholder="城市/园区" @keyup.enter="loadProjects" />
        <select v-model="filters.stage" class="select pp-sel" aria-label="按项目阶段筛选" @change="loadProjects">
          <option value="">全部阶段</option>
          <option value="operating_public">公开投运（待核现货）</option>
          <option value="commissioning">进场 / 上架调试</option>
          <option value="construction">在建 / 招标中标</option>
          <option value="planned">备案 / 规划</option>
          <option value="unknown">阶段待查</option>
        </select>
        <select v-model="filters.contactType" class="select pp-sel" aria-label="按联系方式筛选" @change="loadProjects">
          <option value="">全部联系类型</option>
          <option value="phone">有电话</option>
          <option value="email">有邮箱</option>
          <option value="wechat">有微信</option>
          <option value="qq">有 QQ</option>
        </select>
        <select v-model="filters.riskLevel" class="select pp-sel" aria-label="按风险状态筛选" @change="loadProjects">
          <option value="">全部风险</option>
          <option value="none">无公开高风险</option>
          <option value="notice">仅核验提示</option>
          <option value="high">高风险隔离</option>
        </select>
        <select v-model="filters.verifyStatus" class="select pp-sel" aria-label="按核验状态筛选" @change="loadProjects">
          <option value="">全部核验状态</option>
          <option value="uncontacted">未联系</option>
          <option value="contacting">已尝试联系</option>
          <option value="verifying">核验中</option>
          <option value="verified_available">人工已核可推进</option>
          <option value="stale">核验已过期·待复核</option>
          <option value="verified_unavailable">已核暂不可租</option>
          <option value="unreachable">未触达</option>
        </select>
        <button type="button" class="btn btn-sm" @click="loadProjects">查询</button>
        <button v-if="hasActiveFilter" type="button" class="link-button small" @click="resetFilters">清空筛选</button>
      </div>
    </section>

    <!-- 独立开关关闭态提示 -->
    <section v-if="channelDisabled" class="card pp-empty-panel">
      <strong>全国公开项目渠道当前已关闭</strong>
      <p class="small muted">当前已隔离暂停该渠道，不影响原找客鱼塘。如需继续使用，可在右上角「更多工具」重新开启。</p>
    </section>

    <!-- 主工作区：左列 5 队列卡片（优先联系默认精选 10 条） + 右列单页一屏 6 视觉区（无四段折叠） -->
    <div v-else class="pp-grid">
      <!-- 左列 -->
      <section class="card pp-list-col">
        <div class="pp-queue-tabs" role="tablist" aria-label="项目队列分流">
          <button
            v-for="qt in queueTabs"
            :key="qt.key"
            type="button"
            :class="['qv-pill', { active: activeQueue === qt.key }]"
            @click="switchQueue(qt.key)"
          >
            {{ qt.label }} <span class="qv-count">{{ queueCounts[qt.key] || 0 }}</span>
          </button>
        </div>

        <div v-if="loadingList" class="pp-empty-box small muted">正在加载公开项目队列…</div>

        <div v-else-if="projects.length" class="pp-card-list">
          <article
            v-for="item in projects"
            :key="item.id"
            :class="['pp-item-card', { active: activeProjectId === item.id, 'is-risk': item.riskLevel === 'high' }]"
            @click="selectProject(item.id)"
          >
            <div class="pp-item-top">
              <strong class="pp-item-title">{{ item.projectName }}</strong>
              <span :class="['tag', item.direction === 'upstream' ? 'teal' : 'blue']">
                {{ item.direction === 'upstream' ? '上游' : '下游' }} · {{ roleText(item.resourceRole) }}
              </span>
            </div>

            <div class="pp-item-meta small muted">
              <span>{{ [item.province, item.city, item.park].filter(Boolean).join(' · ') || '地区待补' }}</span>
              <span>· {{ item.stageDisplayText }}</span>
            </div>

            <div class="pp-item-tags">
              <span :class="['pp-ct-pill', { on: item.contactSummary?.availableTypes?.phone }]">电</span>
              <span :class="['pp-ct-pill', { on: item.contactSummary?.availableTypes?.email }]">邮</span>
              <span :class="['pp-ct-pill', { on: item.contactSummary?.availableTypes?.wechat }]">微</span>
              <span :class="['pp-ct-pill', { on: item.contactSummary?.availableTypes?.qq }]">Q</span>
              <span v-if="item.contactSummary?.isDirectProject" class="tag teal">直联</span>
              <span v-else-if="item.contactSummary?.bestLevel === 'switchboard'" class="tag gray">总机转接</span>
              <span v-else-if="!item.contactSummary?.hasValidContact" class="tag amber">无可用联系</span>
              <span v-if="item.riskLevel === 'high'" class="tag red">高风险隔离</span>
              <span v-else-if="item.riskLevel === 'notice'" class="tag amber">需核提示</span>
              <span v-if="item.stageConflict" class="tag red">阶段冲突</span>
              <span v-if="item.isExpiredSpot" class="tag amber">现货待复核</span>
              <span v-else-if="item.isOverdue14d" class="tag amber">{{ item.unverifiedDays }}天未核</span>
              <span v-if="item.demandMatchLevel >= 3" class="tag teal">匹配在谈卡型+同城</span>
              <span v-else-if="item.demandMatchLevel === 2" class="tag teal">匹配在谈卡型</span>
              <span v-else-if="item.demandMatchLevel === 1" class="tag blue">匹配在谈地域</span>
              <span v-if="item.pendingMergeCandidates?.length" class="tag blue">待归并 {{ item.pendingMergeCandidates.length }}</span>
            </div>

            <div class="pp-item-foot small muted">
              <span>{{ item.verifyStatusLabel }}{{ item.lastVerifiedAt ? `（核于 ${item.lastVerifiedAt}）` : (item.lastContactedAt ? `（联于 ${item.lastContactedAt}）` : '') }}</span>
              <span v-if="item.nextAction" class="pp-next-cut">下一步：{{ item.nextAction }}</span>
            </div>
          </article>

          <div v-if="activeQueue === 'priority' && hiddenCount > 0 && !includeAllPriority" class="pp-cap-bar">
            <span class="small muted">优先联系每日精选最多展示 {{ dailyPriorityLimit }} 条，其余 {{ hiddenCount }} 条留在原队列未丢失</span>
            <button type="button" class="link-button small" @click="includeAllPriority = true; loadProjects()">查看全部 ({{ totalMatched }})</button>
          </div>
        </div>

        <div v-else class="pp-empty-box">
          <strong>「{{ queueLabel(activeQueue) }}」暂无公开项目</strong>
          <p class="small muted" style="margin:4px 0 10px">可点上方「+ 新建项目主档」录入真实公开项目，或点「批量导入种子」导入整理好的新疆/全国项目名单。</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-pri" @click="openCreateModal">+ 新建项目主档</button>
            <button type="button" class="btn btn-sm" @click="openSeedImportModal">批量导入种子</button>
          </div>
        </div>
      </section>

      <!-- 右列：单页一屏 6 视觉区（不做四段折叠） -->
      <section v-if="activeProject" class="card pp-detail-col">
        <div class="pp-detail-scroll">
          <!-- 视觉区 1：项目与关联主体 -->
          <div class="pp-section">
            <div class="pp-detail-head">
              <div>
                <h3 class="pp-detail-title">{{ activeProject.projectName }}</h3>
                <div class="small muted pp-sub-meta">
                  <span>{{ [activeProject.province, activeProject.city, activeProject.district, activeProject.park].filter(Boolean).join(' / ') || '地域待补' }}</span>
                  <span>· {{ activeProject.stageDisplayText }}</span>
                  <span>· 核验态：<b>{{ activeProject.verifyStatusLabel }}</b></span>
                  <span v-if="activeProject.isOverdue14d" class="text-amber">· {{ activeProject.unverifiedDays }} 天未人工核验（已自动降权）</span>
                </div>
              </div>
              <div class="pp-head-badges">
                <span :class="['tag', activeProject.queue === 'risk' ? 'red' : (activeProject.queue === 'priority' ? 'teal' : 'gray')]">
                  {{ queueLabel(activeProject.queue) }}
                </span>
                <span v-if="activeProject.convertedResourceId || activeProject.convertedDemandId" class="tag teal">已转正式库</span>
              </div>
            </div>

            <div v-if="activeProject.stageConflict" class="pp-alert-bar red small">
              <b>阶段证据冲突：</b>{{ activeProject.stageConflictReason }}
            </div>

            <!-- 归并候选提示条 -->
            <div v-if="activeProject.pendingMergeCandidates?.length" class="pp-merge-box">
              <div class="small" style="font-weight:600;margin-bottom:6px">检测到 {{ activeProject.pendingMergeCandidates.length }} 组待确认归并候选（人工确认前绝不自动删除任一方）</div>
              <div v-for="mc in activeProject.pendingMergeCandidates" :key="mc.candidateId" class="pp-merge-row small">
                <span>原因：{{ (mc.reasons || []).join('；') }}</span>
                <div class="pp-merge-btns">
                  <button type="button" class="btn btn-sm btn-pri" @click="confirmMergeCandidate(mc)">确认归并为一主档</button>
                  <button type="button" class="btn btn-sm" @click="dismissMergeCandidate(mc)">非同一项目</button>
                </div>
              </div>
            </div>

            <!-- 已归并撤销记录 -->
            <div v-if="activeProject.confirmedMerges?.length" class="pp-merged-history small muted">
              <span>已归并 {{ activeProject.confirmedMerges.length }} 条关联项目（保留全部主体、联系人与证据）：</span>
              <button
                v-for="mr in activeProject.confirmedMerges"
                :key="mr.auditId"
                type="button"
                class="link-button small"
                @click="undoMerge(mr.auditId)"
              >撤销归并（{{ mr.at?.slice(0, 10) }}）</button>
            </div>

            <div class="pp-sec-h">
              <b>1. 关联主体（{{ activeProject.entities?.length || 0 }} 家，不重复计作项目数）</b>
              <button type="button" class="link-button small" @click="showAddEntity = !showAddEntity">{{ showAddEntity ? '收起' : '+ 添加关联主体' }}</button>
            </div>
            <form v-if="showAddEntity" class="pp-inline-form" @submit.prevent="submitAddEntity">
              <input v-model.trim="entityForm.name" class="input" required placeholder="企业全称 *" />
              <select v-model="entityForm.role" class="select">
                <option value="业主">业主</option>
                <option value="项目公司">项目公司 / SPV</option>
                <option value="运营方">运营方</option>
                <option value="运维方">运维方</option>
                <option value="集成商">集成商</option>
                <option value="需求方">需求方</option>
                <option value="代理方">代理方</option>
                <option value="未知">未知</option>
              </select>
              <input v-model.trim="entityForm.creditCode" class="input" placeholder="统一社会信用代码（选填）" />
              <input v-model.trim="entityForm.parentCompany" class="input" placeholder="母公司/控股方（选填）" />
              <button type="submit" class="btn btn-sm btn-pri">保存主体</button>
            </form>
            <div v-if="activeProject.entities?.length" class="pp-entity-list">
              <div v-for="ent in activeProject.entities" :key="ent.entityId" class="pp-entity-row">
                <div>
                  <b>{{ ent.name }}</b>
                  <span class="tag gray" style="margin-left:6px">{{ ent.role || '未知' }}</span>
                  <span v-if="ent.operatingStatus && ent.operatingStatus !== '存续'" class="tag amber" style="margin-left:4px">{{ ent.operatingStatus }}</span>
                  <div class="small muted">
                    <span v-if="ent.creditCode">信用代码：{{ ent.creditCode }}</span>
                    <span v-if="ent.parentCompany">{{ ent.creditCode ? ' · ' : '' }}控股/母公司：{{ ent.parentCompany }}</span>
                    <span v-if="ent.insuredCount !== null && ent.insuredCount !== undefined"> · 参保 {{ ent.insuredCount }} 人</span>
                  </div>
                </div>
                <div class="pp-ext-links small">
                  <a :href="`https://www.tianyancha.com/search?key=${encodeURIComponent(ent.name)}`" target="_blank" rel="noopener">天眼查 ↗</a>
                  <a :href="`https://www.qcc.com/web/search?key=${encodeURIComponent(ent.name)}`" target="_blank" rel="noopener">企查查 ↗</a>
                </div>
              </div>
            </div>
            <div v-else class="small muted">暂未挂载企业主体，可点击右侧添加。</div>
          </div>

          <!-- 视觉区 2：联系方式 -->
          <div class="pp-section">
            <div class="pp-sec-h">
              <b>2. 公开联系方式（{{ activeProject.contacts?.length || 0 }} 条 · 任一有效即满足联系准入）</b>
              <button type="button" class="link-button small" @click="showAddContact = !showAddContact">{{ showAddContact ? '收起' : '+ 补充联系方式' }}</button>
            </div>
            <form v-if="showAddContact" class="pp-inline-form" @submit.prevent="submitAddContact">
              <select v-model="contactForm.contactType" class="select">
                <option value="phone">电话</option>
                <option value="email">邮箱</option>
                <option value="wechat">微信</option>
                <option value="qq">QQ</option>
              </select>
              <input v-model.trim="contactForm.contactValue" class="input" required placeholder="公开原文（掩码请原样填写，勿猜补）*" />
              <select v-model="contactForm.contactLevel" class="select">
                <option value="direct_project">项目直联</option>
                <option value="official_business">官网商务</option>
                <option value="public_registry">工商/年报公开</option>
                <option value="public_social">社媒公开账号</option>
                <option value="switchboard">通用总机/客服</option>
              </select>
              <input v-model.trim="contactForm.sourceContext" class="input" placeholder="来源语境（如 2025年报 / 官网商务）" />
              <input v-model.trim="contactForm.sourcePublishedAt" class="input" placeholder="来源日期/年度" />
              <button type="submit" class="btn btn-sm btn-pri">保存联系方式</button>
            </form>
            <div v-if="activeProject.contacts?.length" class="pp-contact-list">
              <div v-for="ct in activeProject.contacts" :key="ct.contactId" class="pp-contact-row">
                <div class="pp-contact-main">
                  <span class="tag blue">{{ contactTypeLabel(ct.contactType) }}</span>
                  <b class="num">{{ ct.contactValue }}</b>
                  <span v-if="ct.isMasked" class="tag amber">掩码原文·禁止猜补</span>
                  <span v-else-if="ct.contactLevel === 'switchboard'" class="tag gray">总机转接·非项目直联</span>
                  <span v-else-if="ct.contactLevel === 'direct_project' || ct.contactLevel === 'official_business'" class="tag teal">{{ contactLevelLabel(ct.contactLevel) }}</span>
                  <span v-else class="tag gray">{{ contactLevelLabel(ct.contactLevel) }}</span>
                  <span v-if="ct.verifiedAt" class="tag teal">已人工触达 {{ ct.verifiedAt }}</span>
                </div>
                <div class="pp-contact-sub small muted">
                  <span>{{ ct.sourceContext || '公开来源' }}<template v-if="ct.sourcePublishedAt">（{{ ct.sourcePublishedAt }}）</template></span>
                  <button v-if="!ct.isMasked" type="button" class="link-button small" @click="copyText(ct.contactValue, '已复制联系方式')">复制</button>
                </div>
              </div>
            </div>
            <div v-else class="small muted">四类联系方式均为空，已自动归入「待补联系方式」不占主队列。</div>
          </div>

          <!-- 视觉区 3：项目证据 -->
          <div class="pp-section">
            <div class="pp-sec-h">
              <b>3. 项目证据（{{ activeProject.evidences?.length || 0 }} 条 · 独立记录发布与抓取日期）</b>
              <button type="button" class="link-button small" @click="showAddEvidence = !showAddEvidence">{{ showAddEvidence ? '收起' : '+ 添加项目证据' }}</button>
            </div>
            <form v-if="showAddEvidence" class="pp-inline-form pp-ev-form" @submit.prevent="submitAddEvidence">
              <input v-model.trim="evidenceForm.title" class="input" required placeholder="证据标题 *" />
              <select v-model="evidenceForm.sourceType" class="select">
                <option value="authoritative_media">政府/权威媒体报道</option>
                <option value="gov_filing">政府备案/项目清单（最高规划）</option>
                <option value="tender_epc">招标/中标/EPC/施工（最高建设）</option>
                <option value="official_site">企业官网自述</option>
                <option value="miit_license">工信部许可</option>
                <option value="public_registry">公开工商/司法页</option>
                <option value="social_public">社媒公开内容</option>
              </select>
              <select v-model="evidenceForm.purpose" class="select">
                <option value="stage">项目阶段</option>
                <option value="existence">项目存在</option>
                <option value="demand">采购/算力需求</option>
                <option value="contact">联系方式</option>
                <option value="risk">风险记录</option>
                <option value="qualification">资质许可</option>
                <option value="business">业务介绍</option>
              </select>
              <input v-model="evidenceForm.publishedAt" type="date" class="input" aria-label="证据发布日期" />
              <input v-model.trim="evidenceForm.sourceUrl" class="input" placeholder="原始来源 URL" />
              <input v-model.trim="evidenceForm.excerpt" class="input" placeholder="原文关键摘要" />
              <button type="submit" class="btn btn-sm btn-pri">保存证据</button>
            </form>
            <div v-if="activeProject.evidences?.length" class="pp-ev-list">
              <div v-for="ev in activeProject.evidences" :key="ev.evidenceId" class="pp-ev-row">
                <div class="pp-ev-top">
                  <b>{{ ev.title || '公开证据' }}</b>
                  <div class="pp-ev-badges">
                    <span class="tag gray">{{ sourceTypeLabel(ev.sourceType) }}</span>
                    <span v-if="ev.isSelfClaimed" class="tag amber">企业自述·不等同独立投运</span>
                    <a v-if="ev.sourceUrl" :href="ev.sourceUrl" target="_blank" rel="noopener" class="link-button small">打开原文 ↗</a>
                  </div>
                </div>
                <p v-if="ev.excerpt" class="small pp-ev-excerpt">{{ ev.excerpt }}</p>
                <div class="small muted">
                  发布日期：{{ ev.publishedAt || '未标明' }} · 抓取日期：{{ ev.fetchedAt || '未记录' }} · 用途：{{ purposeLabel(ev.purpose) }}
                </div>
              </div>
            </div>
            <div v-else class="small muted">暂无证据记录。</div>
          </div>

          <!-- 视觉区 4：风险提示 -->
          <div class="pp-section">
            <div class="pp-sec-h"><b>4. 风险与核验提示</b></div>
            <div v-if="activeProject.riskItems?.length" class="pp-risk-list">
              <div v-for="(rk, idx) in activeProject.riskItems" :key="idx" class="pp-alert-bar red small">
                <b>高风险（禁直入现货库）：</b>{{ rk.label }} — {{ rk.title }}（日期：{{ rk.publishedAt || '未知' }}）
                <a v-if="rk.sourceUrl" :href="rk.sourceUrl" target="_blank" rel="noopener" style="margin-left:6px">查看来源 ↗</a>
              </div>
            </div>
            <div v-if="activeProject.verifyTips?.length" class="pp-tip-list">
              <div v-for="(tip, idx) in activeProject.verifyTips" :key="idx" class="pp-alert-bar amber small">
                <b>仅核验提示（不误杀）：</b>{{ tip }}
              </div>
            </div>
            <div v-if="!activeProject.riskItems?.length && !activeProject.verifyTips?.length" class="small muted">
              暂无公开高风险记录；签约前仍需人工核验权属/授权与收款主体。
            </div>
          </div>

          <!-- 视觉区 5：联系与人工核验记录（附统一首轮话术） -->
          <div class="pp-section">
            <div class="pp-sec-h">
              <b>5. 联系与人工核验记录（{{ activeProject.verificationLogs?.length || 0 }} 条 · 只追加不覆盖）</b>
              <button type="button" class="link-button small" @click="copyOutreachScript">复制统一首轮核验话术</button>
            </div>
            <div class="pp-script-box small muted">
              {{ activeOutreachScript }}
            </div>
            <div v-if="activeProject.verificationLogs?.length" class="pp-log-list">
              <div v-for="lg in activeProject.verificationLogs" :key="lg.logId" class="pp-log-row small">
                <div class="pp-log-head">
                  <b>{{ lg.verifiedAt ? `人工核验 ${lg.verifiedAt}` : `联系记录 ${lg.contactedAt}` }}</b>
                  <span class="tag blue">{{ verifyStatusText(lg.verifyConclusion) }}</span>
                  <span class="muted">{{ lg.contactMethod }} · {{ lg.contactReached ? '已实际触达' : '暂未接通' }} · 操作人 {{ lg.operator }}</span>
                </div>
                <div v-if="lg.contactResult" style="margin-top:3px">结果：{{ lg.contactResult }}</div>
                <div v-if="lg.modelText || lg.machineCount || lg.datacenterName || lg.demandUsageType" class="muted" style="margin-top:2px">
                  <template v-if="activeProject.direction === 'upstream'">
                    角色：{{ lg.counterpartRole || '待补' }} · 卡型：{{ lg.modelText || '待补' }} {{ lg.machineCount ? `${lg.machineCount}台` : '' }} · 机房：{{ lg.datacenterName || '待补' }} · 权属：{{ lg.ownershipOrAuth || '待补' }} · 报价：{{ lg.quoteAmount ? `¥${lg.quoteAmount}${lg.quoteUnit}(${lg.priceMode})` : '待报价/面议' }}
                  </template>
                  <template v-else>
                    性质：{{ lg.demandUsageType || '待补' }} · 卡型：{{ lg.modelText || '待补' }} {{ lg.machineCount ? `${lg.machineCount}台` : '' }} · 租期：{{ lg.rentMonths ? `${lg.rentMonths}月` : '待补' }} · 预算：{{ lg.budgetStatus || '待补' }}
                  </template>
                </div>
              </div>
            </div>
            <div v-else class="small muted">尚未记录人工联系与核验。</div>
          </div>
        </div>

        <!-- 视觉区 6：底部吸底操作栏 -->
        <div class="pp-sticky-actions">
          <button type="button" class="btn btn-sm" @click="openVerifyModal(false)">记录联系结果</button>
          <button type="button" class="btn btn-sm btn-pri-soft" @click="openVerifyModal(true)">开始人工核验</button>
          <button type="button" class="btn btn-sm" @click="openQueueModal">调队列 / 标无效</button>
          <button
            type="button"
            class="btn btn-sm btn-pri"
            :disabled="converting"
            @click="attemptConvertToFormal"
          >{{ converting ? '校验中…' : (activeProject.direction === 'upstream' ? '转正式货源库' : '转正式需求库') }}</button>
        </div>
      </section>

      <section v-else class="card pp-empty-panel">
        <strong>请从左侧选择一个公开项目</strong>
        <p class="small muted">右侧一屏展示项目主档、关联主体、联系方式、独立证据、风险提示与人工核验记录。</p>
      </section>
    </div>

    <!-- 弹窗 1：新建项目主档 -->
    <Teleport to="body">
      <div v-if="showCreateModal" class="modal-backdrop" @click.self="showCreateModal = false">
        <section class="modal-card pp-modal" role="dialog" aria-modal="true" aria-label="新建公开项目主档">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
            <b>新建公开项目主档</b>
            <button type="button" class="drawer-close" @click="showCreateModal = false">×</button>
          </div>
          <form class="pp-form-grid" @submit.prevent="submitCreateProject">
            <label class="field">
              <span>方向 *</span>
              <select v-model="createForm.direction" class="select">
                <option value="upstream">上游公开项目</option>
                <option value="downstream">下游公开需求</option>
              </select>
            </label>
            <label class="field">
              <span>标准项目名称 *</span>
              <input v-model.trim="createForm.projectName" class="input" required placeholder="无正式名请填：地区+主体+算力项目" />
            </label>
            <label class="field">
              <span>省份</span>
              <select v-model="createForm.province" class="select">
                <option value="">请选择省份</option>
                <option v-for="p in provinceOptions" :key="p" :value="p">{{ p }}</option>
              </select>
            </label>
            <label class="field">
              <span>城市</span>
              <input v-model.trim="createForm.city" class="input" placeholder="如：克拉玛依 / 庆阳 / 杭州" />
            </label>
            <label class="field">
              <span>园区 / 机房位置</span>
              <input v-model.trim="createForm.park" class="input" placeholder="选填" />
            </label>
            <label class="field">
              <span>已知卡型线索</span>
              <input v-model.trim="createForm.modelHints" class="input" placeholder="如：H200 / 910B（选填）" />
            </label>
            <label class="field">
              <span>关联企业主体名称</span>
              <input v-model.trim="createForm.entityName" class="input" placeholder="业主/运营方/需求方全称" />
            </label>
            <label class="field">
              <span>主体角色</span>
              <select v-model="createForm.entityRole" class="select">
                <option value="业主">业主</option>
                <option value="运营方">运营方</option>
                <option value="项目公司">项目公司 / SPV</option>
                <option value="集成商">集成商</option>
                <option value="需求方">需求方</option>
                <option value="未知">未知</option>
              </select>
            </label>
            <label class="field">
              <span>公开联系方式类型</span>
              <select v-model="createForm.contactType" class="select">
                <option value="phone">电话</option>
                <option value="email">邮箱</option>
                <option value="wechat">微信</option>
                <option value="qq">QQ</option>
              </select>
            </label>
            <label class="field">
              <span>公开联系方式原文（选填）</span>
              <input v-model.trim="createForm.contactValue" class="input" placeholder="四类均无自动入「待补联系方式」" />
            </label>
            <label class="field">
              <span>首条证据来源类型</span>
              <select v-model="createForm.evidenceSourceType" class="select">
                <option value="authoritative_media">政府/权威媒体报道</option>
                <option value="gov_filing">政府备案/规划（最高 planned）</option>
                <option value="tender_epc">招标/中标/EPC（最高 construction）</option>
                <option value="official_site">企业官网自述</option>
                <option value="social_public">社媒公开内容</option>
              </select>
            </label>
            <label class="field">
              <span>证据发布日期</span>
              <input v-model="createForm.evidencePublishedAt" type="date" class="input" />
            </label>
            <label class="field pp-span-2">
              <span>首条证据标题与原文摘要 *</span>
              <input v-model.trim="createForm.evidenceTitle" class="input" required placeholder="如：XX智算中心一期正式投运点亮报道" />
            </label>
            <label class="field pp-span-2">
              <span>证据链接 URL</span>
              <input v-model.trim="createForm.evidenceUrl" class="input" placeholder="https://..." />
            </label>
            <div class="modal-actions pp-span-2">
              <button type="button" class="btn" @click="showCreateModal = false">取消</button>
              <button type="submit" class="btn btn-pri">保存项目主档</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>

    <!-- 弹窗 2：记录联系 / 结构化人工核验 -->
    <Teleport to="body">
      <div v-if="showVerifyModal && activeProject" class="modal-backdrop" @click.self="showVerifyModal = false">
        <section class="modal-card pp-modal" role="dialog" aria-modal="true" aria-label="人工联系与业务核验">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
            <b>{{ verifyForm.isFullVerification ? '结构化人工核验' : '记录联系结果' }} · {{ activeProject.projectName }}</b>
            <button type="button" class="drawer-close" @click="showVerifyModal = false">×</button>
          </div>
          <form class="pp-form-grid" @submit.prevent="submitVerification">
            <label class="field">
              <span>联系渠道</span>
              <select v-model="verifyForm.contactMethod" class="select">
                <option value="电话">电话</option>
                <option value="微信">微信</option>
                <option value="邮箱">邮箱</option>
                <option value="QQ">QQ</option>
                <option value="现场/视频">现场/视频</option>
              </select>
            </label>
            <label class="field">
              <span>本次核验结论 *</span>
              <select v-model="verifyForm.verifyConclusion" class="select">
                <option value="contacting">已尝试联系·待回复</option>
                <option value="verifying">已接通·正在核验</option>
                <option value="verified_available">人工确认当前可租 / 真实需求</option>
                <option value="verified_unavailable">已确认暂无可租 / 无有效需求</option>
                <option value="unreachable">未触达·需补联系方式</option>
              </select>
            </label>
            <label class="field">
              <span>实际使用的号码/账号</span>
              <input v-model.trim="verifyForm.contactValueUsed" class="input" placeholder="选填" />
            </label>
            <label class="field" style="justify-content:flex-end">
              <label class="checkline"><input v-model="verifyForm.contactReached" type="checkbox" />已实际触达对接人</label>
            </label>
            <label class="field pp-span-2">
              <span>结构化联系结果 *（不得只写“已沟通”）</span>
              <input v-model.trim="verifyForm.contactResult" class="input" required placeholder="例如：已接通运营方陈经理，确认目前一期已投运，本月可释出 4 台 H200" />
            </label>

            <!-- 上游核验 8 要素 -->
            <template v-if="activeProject.direction === 'upstream'">
              <label class="field">
                <span>对方角色 *</span>
                <select v-model="verifyForm.counterpartRole" class="select">
                  <option value="">待确认</option>
                  <option value="业主">业主</option>
                  <option value="运营方">运营方</option>
                  <option value="业主兼运营">业主兼运营</option>
                  <option value="集成商">集成商</option>
                  <option value="代理">代理</option>
                </select>
              </label>
              <label class="field">
                <span>在运及可交付时间 *</span>
                <input v-model.trim="verifyForm.deliverySchedule" class="input" placeholder="如：已投运，3天内可上架" />
              </label>
              <label class="field">
                <span>可租卡型 *</span>
                <input v-model.trim="verifyForm.modelText" class="input" placeholder="如：H200 141G 8卡整机" />
              </label>
              <label class="field">
                <span>可租台数 *</span>
                <input v-model.number="verifyForm.machineCount" type="number" min="0" class="input" placeholder="台" />
              </label>
              <label class="field">
                <span>所在机房 *</span>
                <input v-model.trim="verifyForm.datacenterName" class="input" placeholder="具体机房/园区" />
              </label>
              <label class="field">
                <span>设备权属或合法授权 *</span>
                <input v-model.trim="verifyForm.ownershipOrAuth" class="input" placeholder="自有产权 / 融资租赁 / 业主书面授权" />
              </label>
              <label class="field">
                <span>合同及收款主体 *</span>
                <input v-model.trim="verifyForm.contractEntity" class="input" placeholder="签约开票公司全称" />
              </label>
              <label class="field">
                <span>验机或试机条件 *</span>
                <input v-model.trim="verifyForm.trialCondition" class="input" placeholder="支持视频验机+远程测卡24h" />
              </label>
              <label class="field">
                <span>报价（选填，不填记“待报价/面议”）</span>
                <input v-model.number="verifyForm.quoteAmount" type="number" min="0" class="input" placeholder="元" />
              </label>
              <label class="field">
                <span>税费口径（有报价时单独确认）</span>
                <select v-model="verifyForm.priceMode" class="select">
                  <option value="待确认">待确认（不自动标专票）</option>
                  <option value="含税">含税</option>
                  <option value="未税">未税</option>
                </select>
              </label>
            </template>

            <!-- 下游核验 5 要素 -->
            <template v-else>
              <label class="field">
                <span>需求性质 *</span>
                <select v-model="verifyForm.demandUsageType" class="select">
                  <option value="">待确认</option>
                  <option value="自用">自用</option>
                  <option value="集成">集成项目外采</option>
                  <option value="转售">转售</option>
                </select>
              </label>
              <label class="field">
                <span>卡型 *</span>
                <input v-model.trim="verifyForm.modelText" class="input" placeholder="如：H200 8卡 / 910B2" />
              </label>
              <label class="field">
                <span>需求台数 *</span>
                <input v-model.number="verifyForm.machineCount" type="number" min="0" class="input" placeholder="台" />
              </label>
              <label class="field">
                <span>租期（月）*</span>
                <input v-model.number="verifyForm.rentMonths" type="number" min="1" class="input" placeholder="月" />
              </label>
              <label class="field">
                <span>交付地域 *</span>
                <input v-model.trim="verifyForm.deliveryRegion" class="input" placeholder="如：新疆 / 长三角 / 全国不限" />
              </label>
              <label class="field">
                <span>预计启用时间 *</span>
                <input v-model.trim="verifyForm.startTime" class="input" placeholder="如：本月内 / 2027-01" />
              </label>
              <label class="field pp-span-2">
                <span>预算状态及采购决策角色 *</span>
                <input v-model.trim="verifyForm.budgetStatus" class="input" placeholder="如：预算15万/月已立项，对接人为技术总监" />
              </label>
            </template>

            <label class="field pp-span-2">
              <span>下一步动作</span>
              <input v-model.trim="verifyForm.nextStep" class="input" placeholder="例如：周五前安排远程测试窗口" />
            </label>

            <div class="modal-actions pp-span-2">
              <button type="button" class="btn" @click="showVerifyModal = false">取消</button>
              <button type="submit" class="btn btn-pri">保存核验记录</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>

    <!-- 弹窗 3：人工带原因调整队列 -->
    <Teleport to="body">
      <div v-if="showQueueModal && activeProject" class="modal-backdrop" @click.self="showQueueModal = false">
        <section class="modal-card" style="width:min(460px,calc(100vw - 32px))" role="dialog" aria-modal="true" aria-label="人工调整项目队列">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
            <b>调整项目队列（保留审计记录）</b>
            <button type="button" class="drawer-close" @click="showQueueModal = false">×</button>
          </div>
          <form class="pp-form-single" @submit.prevent="submitQueueAdjust">
            <label class="field">
              <span>目标队列 *</span>
              <select v-model="queueForm.queue" class="select">
                <option value="priority">优先联系</option>
                <option value="reserve">项目储备</option>
                <option value="needs_contact">待补联系方式</option>
                <option value="risk">风险备查</option>
                <option value="invalid">无效</option>
              </select>
            </label>
            <label class="field">
              <span>调整原因 *（必填）</span>
              <input v-model.trim="queueForm.reason" class="input" required placeholder="如：项目设备尚未进场，先转项目储备下月复跟" />
            </label>
            <div class="modal-actions">
              <button type="button" class="btn" @click="showQueueModal = false">取消</button>
              <button type="submit" class="btn btn-pri">确认调整</button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>

    <!-- 弹窗 4：种子批量导入与统计报表 -->
    <Teleport to="body">
      <div v-if="showSeedModal" class="modal-backdrop" @click.self="showSeedModal = false">
        <section class="modal-card pp-modal" role="dialog" aria-modal="true" aria-label="批量导入公开项目种子">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
            <b>批量导入新疆 / 全国项目种子（强制待人工核验）</b>
            <button type="button" class="drawer-close" @click="showSeedModal = false">×</button>
          </div>
          <p class="small muted" style="margin:0 0 8px">
            严格执行导入铁律：默认 <code>lastVerifiedAt=空</code> 不标已核现货、掩码号码绝不还原、在建规划自动入储备、高风险入风险备查、自动生成归并候选与导入统计报告。支持粘贴 JSON 数组。
          </p>
          <textarea
            v-model="seedJsonText"
            class="textarea"
            rows="7"
            placeholder='粘贴项目 JSON 数组，例如：[{"projectName":"克拉玛依某智算中心一期","direction":"upstream","province":"新疆维吾尔自治区","city":"克拉玛依市","entities":[{"name":"某某算力有限公司","role":"运营方"}],"contacts":[{"contactType":"email","contactValue":"bd@example.com","sourceContext":"官网商务"}],"evidences":[{"title":"正式投运报道","sourceType":"authoritative_media","publishedAt":"2026-08-12","purpose":"stage"}]}]'
          ></textarea>
          <div v-if="seedReport" class="pp-seed-report small">
            <b>导入统计报告</b>
            <div>项目数：导入前 {{ seedReport.beforeProjects }} → 导入后 <b>{{ seedReport.afterProjects }}</b>（新增 {{ seedReport.createdProjects }} · 幂等更新 {{ seedReport.mergedOrUpdatedProjects }}）</div>
            <div>关联主体：<b>{{ seedReport.totalEntities }}</b> 家 · 联系方式覆盖率：<b>{{ seedReport.contactCoverageRate }}%</b>（{{ seedReport.withContactCount }}/{{ seedReport.afterProjects }}）</div>
            <div>各阶段：投运 {{ seedReport.stageBreakdown?.operating_public || 0 }} / 调试 {{ seedReport.stageBreakdown?.commissioning || 0 }} / 建设 {{ seedReport.stageBreakdown?.construction || 0 }} / 规划 {{ seedReport.stageBreakdown?.planned || 0 }} / 待查 {{ seedReport.stageBreakdown?.unknown || 0 }}</div>
            <div>待确认归并候选：<b>{{ seedReport.pendingMergeCandidates }}</b> 组 · 高风险隔离：<b>{{ seedReport.riskCount }}</b> 个</div>
          </div>
          <div class="modal-actions" style="margin-top:10px">
            <button type="button" class="btn" @click="showSeedModal = false">关闭</button>
            <button type="button" class="btn btn-pri" :disabled="seedImporting" @click="submitSeedImport">{{ seedImporting ? '导入中…' : '执行导入并出统计报告' }}</button>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- 后端转库硬校验拦截提示弹窗 -->
    <Teleport to="body">
      <div v-if="convertBlockedErrors.length" class="modal-backdrop" @click.self="convertBlockedErrors = []">
        <section class="modal-card" style="width:min(500px,calc(100vw - 32px))" role="dialog" aria-modal="true" aria-label="转正式库校验未通过">
          <div class="card-h" style="padding:0 0 10px;margin-bottom:10px">
            <b class="text-red">转正式库已被服务端硬校验拦截</b>
            <button type="button" class="drawer-close" @click="convertBlockedErrors = []">×</button>
          </div>
          <p class="small muted" style="margin:0 0 8px">公开线索不得未经人工核验直接进入正式现货库/需求库，请先补齐以下核验项：</p>
          <ul class="pp-err-list small">
            <li v-for="(err, idx) in convertBlockedErrors" :key="idx">{{ err }}</li>
          </ul>
          <div class="modal-actions">
            <button type="button" class="btn" @click="convertBlockedErrors = []">知道了</button>
            <button type="button" class="btn btn-pri" @click="convertBlockedErrors = []; openVerifyModal(true)">去补录人工核验</button>
          </div>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { REGION_TREE, dateToday } from '../data.js'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['notify'])

const provinceOptions = computed(() => (
  Array.isArray(REGION_TREE)
    ? REGION_TREE.map((p) => p?.name).filter(Boolean)
    : Object.keys(REGION_TREE || {}).filter(Boolean)
))

const direction = ref('upstream')
const activeQueue = ref('priority')
const includeAllPriority = ref(false)
const loadingList = ref(false)
const channelDisabled = ref(false)
const projects = ref([])
const totalMatched = ref(0)
const hiddenCount = ref(0)
const dailyPriorityLimit = ref(10)
const queueCounts = reactive({ priority: 0, reserve: 0, needs_contact: 0, risk: 0, invalid: 0 })
const summaryStats = reactive({ canonicalProjectCount: 0, independentPartyCount: 0, pendingMergeCount: 0 })
const channelConfig = reactive({ enabled: true, patrolTimezone: 'Asia/Shanghai', patrolScheduleText: '' })
const patrolRunning = ref(false)
const lastPatrolSummary = ref(null)
const outreachScripts = reactive({ upstream: '', downstream: '' })

const patrolSummaryText = computed(() => {
  const s = lastPatrolSummary.value
  if (!s) return ''
  const provs = Array.isArray(s.provinces) && s.provinces.length ? s.provinces.join('、') : '全国轮换'
  const datePart = s.executedDateBeijing || String(s.executedAt || '').slice(0, 10)
  return `上次轮换巡源（北京时间 ${datePart} · ${provs}）：扫 ${s.scannedItems || 0} 条 · 新增项目 ${s.createdProjects || 0} · 新增证据 ${s.addedEvidences || 0} · 幂等跳过 ${s.idempotentSkipped || 0}`
})

// 上下游分别记住上次停留位置
const rememberedIds = reactive({ upstream: '', downstream: '' })
const activeProjectId = ref('')
const activeProjectDetail = ref(null)

const filters = reactive({
  q: '',
  province: '',
  city: '',
  stage: '',
  contactType: '',
  riskLevel: '',
  verifyStatus: ''
})

const queueTabs = [
  { key: 'priority', label: '优先联系' },
  { key: 'reserve', label: '项目储备' },
  { key: 'needs_contact', label: '待补联系方式' },
  { key: 'risk', label: '风险备查' },
  { key: 'invalid', label: '无效' }
]

const hasActiveFilter = computed(() => Boolean(
  filters.q || filters.province || filters.city || filters.stage || filters.contactType || filters.riskLevel || filters.verifyStatus
))

const activeProject = computed(() => {
  if (activeProjectDetail.value && activeProjectDetail.value.id === activeProjectId.value) {
    return activeProjectDetail.value
  }
  return projects.value.find((p) => p.id === activeProjectId.value) || projects.value[0] || null
})

const activeOutreachScript = computed(() => {
  const dir = activeProject.value?.direction || direction.value
  return outreachScripts[dir] || ''
})

function queueLabel(key) {
  return queueTabs.find((q) => q.key === key)?.label || key
}
function roleText(role) {
  const m = {
    owner: '公开业主',
    operator: '公开运营方',
    owner_operator: '公开业主兼运营',
    integrator: '公开集成方',
    demand_owner: '公开需求方',
    agency: '公开代理方',
    unknown: '角色待核'
  }
  return m[role] || role || '角色待核'
}
function contactTypeLabel(t) {
  return { phone: '电话', email: '邮箱', wechat: '微信', qq: 'QQ' }[t] || t
}
function contactLevelLabel(lv) {
  return {
    direct_project: '项目直联',
    official_business: '官网商务',
    public_registry: '工商/年报',
    public_social: '社媒公开',
    switchboard: '总机转接'
  }[lv] || '公开联系'
}
function sourceTypeLabel(st) {
  return {
    official_site: '企业官网',
    gov_filing: '政府备案/清单',
    tender_epc: '招标/中标/EPC',
    authoritative_media: '政府/权威报道',
    miit_license: '工信部许可',
    public_registry: '公开工商页',
    social_public: '社媒公开'
  }[st] || st
}
function purposeLabel(p) {
  return {
    existence: '项目存在',
    stage: '项目阶段',
    business: '业务介绍',
    contact: '联系方式',
    qualification: '资质许可',
    risk: '风险证据',
    demand: '算力需求'
  }[p] || p
}
function verifyStatusText(st) {
  return {
    uncontacted: '未联系',
    contacting: '已尝试联系',
    verifying: '核验中',
    verified_available: '人工确认可推进',
    verified_unavailable: '已确认暂不可推进',
    stale: '核验已过期',
    unreachable: '未触达'
  }[st] || st
}

async function copyText(txt, tip = '已复制') {
  if (!txt) return
  try {
    await navigator.clipboard.writeText(txt)
    emit('notify', tip)
  } catch {
    emit('notify', '复制受限，请手动选中复制')
  }
}
function copyOutreachScript() {
  copyText(activeOutreachScript.value, '已复制统一首轮核验话术')
}

async function loadProjects({ keepSelection = true, preferNextFromId = '' } = {}) {
  loadingList.value = true
  try {
    const params = new URLSearchParams()
    params.set('direction', direction.value)
    params.set('queue', activeQueue.value)
    if (filters.q) params.set('q', filters.q)
    if (filters.province) params.set('province', filters.province)
    if (filters.city) params.set('city', filters.city)
    if (filters.stage) params.set('stage', filters.stage)
    if (filters.contactType) params.set('contactType', filters.contactType)
    if (filters.riskLevel) params.set('riskLevel', filters.riskLevel)
    if (filters.verifyStatus) params.set('verifyStatus', filters.verifyStatus)
    if (includeAllPriority.value) params.set('includeAllPriority', '1')

    const prevList = projects.value.slice()
    const res = await fetch(`/api/public-projects?${params.toString()}`)
    const data = await res.json().catch(() => ({}))
    if (res.status === 503 && data.disabled) {
      channelDisabled.value = true
      projects.value = []
      return
    }
    channelDisabled.value = false
    if (!res.ok) {
      emit('notify', data.error || '加载公开项目失败')
      return
    }
    projects.value = Array.isArray(data.items) ? data.items : []
    totalMatched.value = Number(data.totalMatched) || 0
    hiddenCount.value = Number(data.hiddenCount) || 0
    dailyPriorityLimit.value = Number(data.dailyPriorityLimit) || 10
    Object.assign(queueCounts, { priority: 0, reserve: 0, needs_contact: 0, risk: 0, invalid: 0 }, data.queueCounts || {})
    Object.assign(summaryStats, data.summaryStats || {})
    if (data.config) Object.assign(channelConfig, data.config)
    if (data.patrolState?.lastRunSummary) lastPatrolSummary.value = data.patrolState.lastRunSummary
    if (data.outreachScripts) Object.assign(outreachScripts, data.outreachScripts)

    // 选人定位：支持操作后自动切到下一条 + 上下游分别记忆位置
    let nextId = ''
    if (preferNextFromId) {
      const oldIdx = prevList.findIndex((p) => p.id === preferNextFromId)
      const neighbor = prevList[oldIdx + 1]?.id || prevList[oldIdx - 1]?.id || ''
      if (neighbor && projects.value.some((p) => p.id === neighbor)) nextId = neighbor
    }
    if (!nextId && keepSelection && activeProjectId.value && projects.value.some((p) => p.id === activeProjectId.value)) {
      nextId = activeProjectId.value
    }
    if (!nextId && rememberedIds[direction.value] && projects.value.some((p) => p.id === rememberedIds[direction.value])) {
      nextId = rememberedIds[direction.value]
    }
    if (!nextId) nextId = projects.value[0]?.id || ''
    activeProjectId.value = nextId
    rememberedIds[direction.value] = nextId
    if (nextId) {
      activeProjectDetail.value = projects.value.find((p) => p.id === nextId) || null
    } else {
      activeProjectDetail.value = null
    }
  } finally {
    loadingList.value = false
  }
}

async function selectProject(id) {
  activeProjectId.value = id
  rememberedIds[direction.value] = id
  const localHit = projects.value.find((p) => p.id === id)
  if (localHit) activeProjectDetail.value = localHit
  try {
    const res = await fetch(`/api/public-projects/${encodeURIComponent(id)}`)
    if (res.ok) {
      const d = await res.json().catch(() => ({}))
      if (d.project) activeProjectDetail.value = d.project
    }
  } catch {}
}

async function runPatrolNow() {
  if (patrolRunning.value) return
  patrolRunning.value = true
  try {
    const body = {
      direction: direction.value,
      province: filters.province || '',
      keyword: filters.q || '',
      batchSize: 2
    }
    const res = await fetch('/api/public-projects/patrol/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      emit('notify', d.error || '轮换巡源失败')
      return
    }
    lastPatrolSummary.value = d.summary || null
    const provText = (d.summary?.provinces || []).join('、') || '全国'
    emit('notify', `已完成「${provText}」巡源：扫描 ${d.summary?.scannedItems || 0} 条，新增项目 ${d.summary?.createdProjects || 0} 个，幂等去重 ${d.summary?.idempotentSkipped || 0} 条`)
    await loadProjects({ keepSelection: true })
  } finally {
    patrolRunning.value = false
  }
}

function switchDirection(dir) {
  if (direction.value === dir) return
  direction.value = dir
  includeAllPriority.value = false
  loadProjects({ keepSelection: false })
}
function switchQueue(q) {
  activeQueue.value = q
  includeAllPriority.value = false
  loadProjects({ keepSelection: false })
}
function resetFilters() {
  Object.assign(filters, { q: '', province: '', city: '', stage: '', contactType: '', riskLevel: '', verifyStatus: '' })
  includeAllPriority.value = false
  loadProjects()
}

// ===== 新建项目 =====
const showCreateModal = ref(false)
const createForm = reactive({
  direction: 'upstream',
  projectName: '',
  province: '',
  city: '',
  park: '',
  modelHints: '',
  entityName: '',
  entityRole: '运营方',
  contactType: 'phone',
  contactValue: '',
  evidenceSourceType: 'authoritative_media',
  evidencePublishedAt: dateToday(),
  evidenceTitle: '',
  evidenceUrl: ''
})
function openCreateModal() {
  Object.assign(createForm, {
    direction: direction.value,
    projectName: '',
    province: filters.province || '',
    city: filters.city || '',
    park: '',
    modelHints: '',
    entityName: '',
    entityRole: direction.value === 'upstream' ? '运营方' : '需求方',
    contactType: 'phone',
    contactValue: '',
    evidenceSourceType: 'authoritative_media',
    evidencePublishedAt: dateToday(),
    evidenceTitle: '',
    evidenceUrl: ''
  })
  showCreateModal.value = true
}
async function submitCreateProject() {
  const payload = {
    direction: createForm.direction,
    projectName: createForm.projectName,
    province: createForm.province,
    city: createForm.city,
    park: createForm.park,
    modelHints: createForm.modelHints,
    entities: createForm.entityName ? [{ name: createForm.entityName, role: createForm.entityRole }] : [],
    contacts: createForm.contactValue ? [{ contactType: createForm.contactType, contactValue: createForm.contactValue, sourceContext: '人工建档公开来源' }] : [],
    evidences: [{
      title: createForm.evidenceTitle,
      sourceType: createForm.evidenceSourceType,
      publishedAt: createForm.evidencePublishedAt,
      sourceUrl: createForm.evidenceUrl,
      purpose: createForm.direction === 'downstream' ? 'demand' : 'stage'
    }]
  }
  const res = await fetch('/api/public-projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    emit('notify', data.error || '创建失败')
    return
  }
  showCreateModal.value = false
  direction.value = data.project.direction
  activeQueue.value = data.project.queue
  activeProjectId.value = data.project.id
  emit('notify', data.isNew ? `已建立项目主档，归入「${queueLabel(data.project.queue)}」` : '已幂等合并到已有项目主档')
  await loadProjects({ keepSelection: true })
}

// ===== 增量添加主体 / 联系方式 / 证据 =====
const showAddEntity = ref(false)
const entityForm = reactive({ name: '', role: '运营方', creditCode: '', parentCompany: '' })
async function submitAddEntity() {
  if (!activeProject.value) return
  const res = await fetch(`/api/public-projects/${encodeURIComponent(activeProject.value.id)}/entities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...entityForm })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '添加主体失败')
  Object.assign(entityForm, { name: '', role: '运营方', creditCode: '', parentCompany: '' })
  showAddEntity.value = false
  activeProjectDetail.value = d.project
  emit('notify', '已添加关联主体')
  loadProjects({ keepSelection: true })
}

const showAddContact = ref(false)
const contactForm = reactive({ contactType: 'phone', contactValue: '', contactLevel: 'direct_project', sourceContext: '', sourcePublishedAt: '' })
async function submitAddContact() {
  if (!activeProject.value) return
  const res = await fetch(`/api/public-projects/${encodeURIComponent(activeProject.value.id)}/contacts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...contactForm })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '补充联系方式失败')
  Object.assign(contactForm, { contactType: 'phone', contactValue: '', contactLevel: 'direct_project', sourceContext: '', sourcePublishedAt: '' })
  showAddContact.value = false
  activeProjectDetail.value = d.project
  emit('notify', '已保存公开联系方式')
  loadProjects({ keepSelection: true })
}

const showAddEvidence = ref(false)
const evidenceForm = reactive({ title: '', sourceType: 'authoritative_media', purpose: 'stage', publishedAt: dateToday(), sourceUrl: '', excerpt: '' })
async function submitAddEvidence() {
  if (!activeProject.value) return
  const res = await fetch(`/api/public-projects/${encodeURIComponent(activeProject.value.id)}/evidences`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...evidenceForm })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '添加证据失败')
  Object.assign(evidenceForm, { title: '', sourceType: 'authoritative_media', purpose: 'stage', publishedAt: dateToday(), sourceUrl: '', excerpt: '' })
  showAddEvidence.value = false
  activeProjectDetail.value = d.project
  emit('notify', d.addedEvidences ? '已追加独立项目证据' : '相同来源或内容证据已去重')
  loadProjects({ keepSelection: true })
}

// ===== 归并候选操作 =====
async function confirmMergeCandidate(mc) {
  const res = await fetch('/api/public-projects/merge/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      candidateId: mc.candidateId,
      primaryProjectId: mc.primaryProjectId,
      secondaryProjectId: mc.secondaryProjectId,
      reason: (mc.reasons || []).join('；')
    })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '归并失败')
  emit('notify', '已归并为一个项目主档，所有主体、联系人与证据已完整保留（可随时撤销）')
  activeProjectId.value = mc.primaryProjectId
  await loadProjects({ keepSelection: true })
}
async function dismissMergeCandidate(mc) {
  const res = await fetch('/api/public-projects/merge/dismiss', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ candidateId: mc.candidateId, reason: '人工确认非同一项目' })
  })
  if (res.ok) {
    emit('notify', '已忽略该归并候选')
    await loadProjects({ keepSelection: true })
  }
}
async function undoMerge(mergeAuditId) {
  const res = await fetch('/api/public-projects/merge/undo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mergeAuditId, reason: '人工撤销归并' })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '撤销失败')
  emit('notify', '已撤销归并并恢复原项目主档')
  await loadProjects({ keepSelection: true })
}

// ===== 联系与结构化人工核验 =====
const showVerifyModal = ref(false)
const verifyForm = reactive({
  isFullVerification: false,
  contactMethod: '电话',
  contactValueUsed: '',
  contactReached: true,
  contactResult: '',
  verifyConclusion: 'contacting',
  counterpartRole: '',
  deliverySchedule: '',
  modelText: '',
  machineCount: null,
  datacenterName: '',
  ownershipOrAuth: '',
  contractEntity: '',
  trialCondition: '',
  quoteAmount: null,
  quoteUnit: '元/台/月',
  priceMode: '待确认',
  demandUsageType: '',
  rentMonths: null,
  deliveryRegion: '',
  startTime: '',
  budgetStatus: '',
  nextStep: ''
})
function openVerifyModal(full = false) {
  if (!activeProject.value) return
  const firstValid = (activeProject.value.contacts || []).find((c) => !c.isMasked)
  Object.assign(verifyForm, {
    isFullVerification: Boolean(full),
    contactMethod: firstValid ? contactTypeLabel(firstValid.contactType) : '电话',
    contactValueUsed: firstValid?.contactValue || '',
    contactReached: true,
    contactResult: '',
    verifyConclusion: full ? 'verified_available' : 'contacting',
    counterpartRole: '',
    deliverySchedule: '',
    modelText: activeProject.value.modelHints || '',
    machineCount: null,
    datacenterName: activeProject.value.park || activeProject.value.city || '',
    ownershipOrAuth: '',
    contractEntity: activeProject.value.entities?.[0]?.name || '',
    trialCondition: '',
    quoteAmount: null,
    quoteUnit: '元/台/月',
    priceMode: '待确认',
    demandUsageType: '',
    rentMonths: null,
    deliveryRegion: [activeProject.value.province, activeProject.value.city].filter(Boolean).join(' '),
    startTime: '',
    budgetStatus: '',
    nextStep: ''
  })
  showVerifyModal.value = true
}
async function submitVerification() {
  if (!activeProject.value) return
  const res = await fetch(`/api/public-projects/${encodeURIComponent(activeProject.value.id)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...verifyForm })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '保存核验失败')
  showVerifyModal.value = false
  activeProjectDetail.value = d.project
  emit('notify', verifyForm.verifyConclusion === 'verified_available' ? '人工核验已保存（7 天有效期已起算）' : '联系记录已追加保存')
  await loadProjects({ keepSelection: true })
}

// ===== 人工调队列 =====
const showQueueModal = ref(false)
const queueForm = reactive({ queue: 'reserve', reason: '' })
function openQueueModal() {
  if (!activeProject.value) return
  queueForm.queue = activeProject.value.queue === 'priority' ? 'reserve' : 'invalid'
  queueForm.reason = ''
  showQueueModal.value = true
}
async function submitQueueAdjust() {
  if (!activeProject.value) return
  const prevId = activeProject.value.id
  const res = await fetch(`/api/public-projects/${encodeURIComponent(prevId)}/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...queueForm })
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) return emit('notify', d.error || '调整队列失败')
  showQueueModal.value = false
  emit('notify', `已调整至「${queueLabel(queueForm.queue)}」并保留审计记录`)
  await loadProjects({ keepSelection: false, preferNextFromId: prevId })
}

// ===== 服务端硬校验转正式库 =====
const converting = ref(false)
const convertBlockedErrors = ref([])
async function attemptConvertToFormal() {
  if (!activeProject.value || converting.value) return
  converting.value = true
  const prevId = activeProject.value.id
  try {
    const res = await fetch(`/api/public-projects/${encodeURIComponent(prevId)}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      convertBlockedErrors.value = Array.isArray(d.errors) && d.errors.length ? d.errors : [d.error || '未通过服务端核验校验']
      return
    }
    const draft = d.formalDraft
    if (draft?.kind === 'resource') {
      const created = props.api.saveResource({
        supplierName: draft.supplierName,
        sourceTier: draft.sourceTier,
        ownership: draft.ownership,
        assetOwnership: draft.assetOwnership,
        modelText: draft.modelText,
        region: draft.region,
        rentableMachines: draft.rentableMachines,
        rentableCards: draft.rentableCards,
        stockConfirmMethod: draft.stockConfirmMethod,
        stock: {
          qty: draft.rentableMachines ? `${draft.rentableMachines}台` : '待补',
          confirmedAt: draft.confirmedAt,
          validUntil: draft.validUntil,
          sourceType: '人工确认',
          note: `${draft.datacenterName} · ${draft.deliverySchedule} · ${draft.trialCondition}`
        },
        quotes: draft.quoteAmount ? [{
          amount: draft.quoteAmount,
          unit: draft.quoteUnit,
          priceMode: draft.priceMode,
          taxIncluded: draft.priceMode === '含税',
          sourceType: '人工确认',
          validUntil: draft.validUntil,
          note: draft.quoteStatusLabel
        }] : [],
        contacts: (draft.contacts || []).map((c) => ({
          name: c.sourceContext || '',
          phone: c.contactType === 'phone' ? c.contactValue : '',
          email: c.contactType === 'email' ? c.contactValue : '',
          wechat: c.contactType === 'wechat' ? c.contactValue : '',
          qq: c.contactType === 'qq' ? c.contactValue : ''
        })),
        trialSupported: draft.trialSupported,
        sourceGroup: '全国公开项目'
      })
      await fetch(`/api/public-projects/${encodeURIComponent(prevId)}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ convertedResourceId: created.id })
      })
      emit('notify', `已通过核验并转入正式货源库「${created.supplierName}」`)
    } else if (draft?.kind === 'demand') {
      const created = props.api.saveDemand({
        customerName: draft.customerName,
        source: '公开采购',
        sourceGroup: '全国公开项目',
        modelText: draft.modelText,
        machineCount: draft.machineCount,
        totalCards: draft.totalCards,
        rentMonths: draft.rentMonths,
        budget: draft.budget,
        purpose: `${draft.demandUsageType} · 启用 ${draft.startTime} · ${draft.budgetStatus}`,
        contacts: (draft.contacts || []).map((c) => ({
          name: '',
          phone: c.contactType === 'phone' ? c.contactValue : '',
          email: c.contactType === 'email' ? c.contactValue : '',
          wechat: c.contactType === 'wechat' ? c.contactValue : '',
          qq: c.contactType === 'qq' ? c.contactValue : ''
        }))
      })
      await fetch(`/api/public-projects/${encodeURIComponent(prevId)}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ convertedDemandId: created.id })
      })
      emit('notify', `已通过核验并转入正式需求库「${created.customerName}」`)
    }
    await loadProjects({ keepSelection: false, preferNextFromId: prevId })
  } finally {
    converting.value = false
  }
}

// ===== 种子批量导入 =====
const showSeedModal = ref(false)
const seedJsonText = ref('')
const seedImporting = ref(false)
const seedReport = ref(null)
function openSeedImportModal() {
  seedReport.value = null
  showSeedModal.value = true
}
async function submitSeedImport() {
  let rows
  try {
    rows = JSON.parse(seedJsonText.value)
    if (!Array.isArray(rows) || !rows.length) throw new Error('请输入非空 JSON 数组')
  } catch (err) {
    return emit('notify', `JSON 格式不正确：${err.message}`)
  }
  seedImporting.value = true
  try {
    const res = await fetch('/api/public-projects/import-seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows })
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) return emit('notify', d.error || '导入失败')
    seedReport.value = d.report
    emit('notify', `种子导入完成：新增 ${d.report.createdProjects} 个项目主档`)
    await loadProjects({ keepSelection: false })
  } finally {
    seedImporting.value = false
  }
}

onMounted(() => {
  loadProjects()
})
</script>

<style scoped>
.pp-wrap { display: grid; gap: 12px; min-width: 0; }
.pp-filter-card { padding: 12px 14px; display: grid; gap: 10px; }
.pp-head-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pp-dir-seg { display: inline-flex; padding: 3px; border-radius: 9px; background: var(--surface-tint); border: 1px solid var(--line); }
.pp-dir-btn { border: 0; background: transparent; padding: 5px 12px; border-radius: 6px; font-size: 0.86rem; font-weight: 500; color: var(--ink-2); white-space: nowrap; }
.pp-dir-btn.active { background: var(--card); color: var(--brand); font-weight: 600; box-shadow: 0 1px 2px rgba(16, 38, 46, 0.08); }
.pp-summary-line { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; flex: 1; min-width: 220px; }
.pp-head-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.pp-filter-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pp-patrol-banner { padding: 6px 10px; border-radius: 7px; background: var(--surface-soft); border: 1px dashed var(--line); }
.pp-search-inp { flex: 1 1 200px; min-width: 170px; height: 34px; }
.pp-city-inp { width: 108px; height: 34px; }
.pp-sel { width: auto; min-width: 112px; height: 34px; }

.pp-grid { display: grid; grid-template-columns: minmax(320px, 410px) minmax(0, 1fr); gap: 12px; align-items: start; }
.pp-list-col { padding: 10px; display: grid; gap: 10px; min-width: 0; }
.pp-queue-tabs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pp-queue-tabs .qv-pill.active { background: var(--brand); color: #FFFFFF; border-color: var(--brand); }
.pp-queue-tabs .qv-pill.active .qv-count { background: rgba(255, 255, 255, 0.22); color: #FFFFFF; }
.pp-card-list { display: grid; gap: 8px; max-height: calc(100vh - 280px); overflow-y: auto; padding-right: 2px; }
.pp-item-card {
  border: 1px solid var(--line-soft); border-radius: 10px; padding: 10px 11px; background: var(--card);
  display: grid; gap: 6px; cursor: pointer; transition: border-color 0.14s, background 0.14s;
}
.pp-item-card:hover { border-color: var(--brand); background: #FAFCFE; }
.pp-item-card.active { border-color: var(--brand); background: #F1F7F9; box-shadow: 0 0 0 1px rgba(27, 77, 92, 0.16); }
.pp-item-card.is-risk { border-left: 3px solid var(--red); }
.pp-item-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }
.pp-item-title { font-size: 0.92rem; line-height: 1.35; color: var(--ink); word-break: break-word; }
.pp-item-meta { display: flex; gap: 4px; flex-wrap: wrap; }
.pp-item-tags { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.pp-ct-pill {
  display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
  border-radius: 5px; font-size: 11px; font-weight: 600;
  background: var(--surface-tint); color: var(--ink-3); opacity: 0.45;
}
.pp-ct-pill.on { background: var(--teal-soft); color: var(--teal); opacity: 1; }
.pp-item-foot { display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.pp-next-cut { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-cap-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  padding: 8px 10px; border-radius: 8px; background: var(--surface-soft); border: 1px dashed var(--line);
}
.pp-empty-box { padding: 28px 14px; text-align: center; }
.pp-empty-panel { padding: 36px 20px; text-align: center; }

.pp-detail-col { display: flex; flex-direction: column; min-width: 0; max-height: calc(100vh - 220px); overflow: hidden; }
.pp-detail-scroll { flex: 1; overflow-y: auto; padding: 14px 16px; display: grid; gap: 14px; }
.pp-section { display: grid; gap: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft); }
.pp-section:last-child { border-bottom: 0; padding-bottom: 0; }
.pp-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pp-detail-title { margin: 0; font-size: 1.06rem; color: var(--ink); }
.pp-sub-meta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 3px; }
.pp-head-badges { display: flex; gap: 6px; flex-shrink: 0; }
.pp-sec-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.9rem; color: var(--ink); }
.pp-alert-bar { padding: 7px 10px; border-radius: 8px; border: 1px solid; }
.pp-alert-bar.red { background: var(--red-soft); border-color: rgba(214, 69, 58, 0.3); color: #9A2B22; }
.pp-alert-bar.amber { background: var(--amber-soft); border-color: rgba(196, 127, 23, 0.3); color: #8A5608; }
.pp-merge-box { padding: 9px 11px; border-radius: 8px; background: #F0F6FC; border: 1px solid #C5DCF4; }
.pp-merge-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
.pp-merge-btns { display: flex; gap: 6px; }
.pp-merged-history { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pp-entity-list, .pp-contact-list, .pp-ev-list, .pp-log-list { display: grid; gap: 6px; }
.pp-entity-row, .pp-contact-row, .pp-ev-row, .pp-log-row {
  padding: 8px 10px; border-radius: 8px; background: var(--surface-soft); border: 1px solid var(--line-soft);
}
.pp-entity-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.pp-ext-links { display: flex; gap: 8px; flex-shrink: 0; }
.pp-ext-links a { color: var(--brand); text-decoration: none; }
.pp-contact-main { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pp-contact-sub { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 3px; }
.pp-ev-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.pp-ev-badges { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pp-ev-excerpt { margin: 4px 0; color: var(--ink-2); }
.pp-script-box { padding: 8px 10px; border-radius: 8px; background: #F7FAFC; border: 1px dashed var(--line); line-height: 1.5; }
.pp-log-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pp-inline-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 6px; padding: 8px; border-radius: 8px; background: #F6F9FB; border: 1px solid var(--line); }
.pp-sticky-actions {
  display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap;
  padding: 10px 16px; border-top: 1px solid var(--line); background: var(--card);
}

.pp-modal { width: min(680px, calc(100vw - 32px)); max-height: 88vh; overflow: auto; }
.pp-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.pp-form-single { display: grid; gap: 10px; }
.pp-span-2 { grid-column: 1 / -1; }
.pp-seed-report { margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: var(--teal-soft); border: 1px solid rgba(31, 122, 97, 0.28); display: grid; gap: 4px; }
.pp-err-list { margin: 0 0 12px; padding-left: 18px; display: grid; gap: 4px; color: #9A2B22; }
.text-amber { color: var(--amber); }

@media (max-width: 1020px) {
  .pp-grid { grid-template-columns: 1fr; }
  .pp-card-list { max-height: 360px; }
  .pp-detail-col { max-height: none; }
  .pp-form-grid { grid-template-columns: 1fr; }
}
</style>
