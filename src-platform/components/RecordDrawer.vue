<template>
  <div class="record-modal-backdrop" @click.self="requestClose">
    <aside
      class="record-modal"
      :class="{ 'manual-single': entryMode === 'manual' || Boolean(matchPreview) || Boolean(batchSavedSummary) }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-title"
    >
      <!-- 顶部 Header -->
      <header class="record-header">
        <div class="record-header-brand">
          <span class="record-header-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="8" y1="13" x2="16" y2="13"/>
              <line x1="8" y1="17" x2="13" y2="17"/>
            </svg>
          </span>
          <div class="record-header-title">
            <h2 id="record-title">{{ headerTitle }}</h2>
            <span class="muted small">{{ headerSubtitle }}</span>
          </div>
        </div>

        <div class="record-header-actions">
          <div v-if="!matchPreview && !batchSavedSummary && !quickPickOnly" class="mode-seg" role="tablist" aria-label="录入方式">
            <button
              :class="['mode-seg-btn', { active: entryMode === 'paste' }]"
              type="button"
              @click="switchEntryMode('paste', true)"
            >单条粘贴拆</button>
            <button
              v-if="!dealId"
              :class="['mode-seg-btn', { active: entryMode === 'batch' }]"
              type="button"
              @click="switchEntryMode('batch')"
            >群聊批量筛</button>
            <button
              :class="['mode-seg-btn', { active: entryMode === 'manual' }]"
              type="button"
              @click="switchEntryMode('manual')"
            >直接手填</button>
          </div>
          <button
            v-if="!matchPreview && !batchSavedSummary"
            class="btn btn-sm"
            :class="{ 'btn-pri-soft': showConverter }"
            type="button"
            @click="showConverter = !showConverter"
          >{{ showConverter ? '收起换算' : '单价换算' }}</button>
          <button class="drawer-close" aria-label="关闭" @click="requestClose">×</button>
        </div>
      </header>

      <!-- 上次未保存草稿一键恢复条 -->
      <div v-if="restorableDraft && !matchPreview && !batchSavedSummary" class="draft-restore-bar" role="status">
        <span class="small">
          <b>检测到上次未保存的录单草稿</b>（{{ restorableDraftSummary }}），可一键恢复继续填完
        </span>
        <div class="draft-restore-actions">
          <button class="btn btn-sm btn-pri" type="button" @click="restoreSavedDraft">恢复上次草稿</button>
          <button class="btn btn-sm" type="button" @click="discardSavedDraft">丢弃</button>
        </div>
      </div>

      <!-- ==================== 状态二 B：群聊批量入库成功 & 可配对商机直通车 ==================== -->
      <div v-if="batchSavedSummary" class="match-result-workspace">
        <div class="match-saved-banner">
          <div class="match-saved-left">
            <span class="tag teal">✓ 批量处理完成</span>
            <strong>{{ batchSavedSummary.title }}</strong>
            <span v-if="batchSavedSummary.subtitle" class="muted small">{{ batchSavedSummary.subtitle }}</span>
          </div>
        </div>

        <div class="match-rec-head">
          <div>
            <strong>本次群聊线索擦出的现成商机配对（{{ batchSavedSummary.pairs.length }} 组）</strong>
            <p class="muted small" style="margin:2px 0 0">包含刚入库线索与库内老记录的互补配对，也包含同一批群聊里一买一卖直接对上的组合。</p>
          </div>
        </div>

        <div v-if="batchSavedSummary.pairs.length" class="match-rec-list">
          <article v-for="pair in batchSavedSummary.pairs" :key="pair.key" class="match-rec-card">
            <div class="match-rec-main">
              <div class="match-rec-top">
                <span class="tag blue">买方</span>
                <strong>{{ pair.demandName }}</strong>
                <span class="muted">↔</span>
                <span class="tag green">卖方</span>
                <strong>{{ pair.resourceName }}</strong>
                <span class="tag" :class="pair.conclusion === '符合' ? 'teal' : 'amber'">{{ pair.conclusion }}</span>
              </div>
              <div class="match-rec-meta">
                <span>{{ pair.specSummary }}</span>
                <span v-if="pair.spreadHint" class="small" :class="/超出/.test(pair.spreadHint) ? 'text-red' : 'text-teal'">· {{ pair.spreadHint }}</span>
              </div>
            </div>
            <div class="match-rec-actions">
              <button class="btn btn-sm" type="button" @click="createDealFromRecommendation(pair, false)">直接立项</button>
              <button class="btn btn-sm btn-pri" type="button" @click="createDealFromRecommendation(pair, true)">立项并发报价 →</button>
            </div>
          </article>
        </div>

        <div v-else class="empty" style="margin-top:10px">
          <strong>所选群聊线索已全部入库</strong>
          <div class="small muted" style="margin-top:4px">当前暂未撞上同型号现成对手盘，后续有新货源或新客户进来时会自动纳入匹配。</div>
        </div>
      </div>

      <!-- ==================== 状态二 A：单条入库后同屏智能配货推荐 ==================== -->
      <div v-else-if="matchPreview" class="match-result-workspace">
        <div class="match-saved-banner">
          <div class="match-saved-left">
            <span class="tag teal">✓ 已入库</span>
            <strong>{{ matchPreview.title }}</strong>
            <span class="muted small">{{ matchPreview.subtitle }}</span>
          </div>
          <button class="link-button" type="button" @click="continueNextRecord">+ 继续录下一单</button>
        </div>

        <div class="match-rec-head">
          <div>
            <strong>{{ matchPreview.side === 'demand' ? '为你挑出最匹配的机房货源（前 3 批）' : '为你挑出最匹配的待配客户（前 3 位）' }}</strong>
            <p class="muted small" style="margin:2px 0 0">按型号、数量、地域与毛利空间综合排序，点右侧按钮一步建单开谈。</p>
          </div>
          <button class="btn btn-sm" type="button" @click="goMatchHall">去撮合大厅细挑 →</button>
        </div>

        <div v-if="matchRecommendations.length" class="match-rec-list">
          <article v-for="rec in matchRecommendations" :key="rec.key" class="match-rec-card">
            <div class="match-rec-main">
              <div class="match-rec-top">
                <strong>{{ rec.name }}</strong>
                <span class="tag" :class="rec.conclusion === '符合' ? 'teal' : rec.conclusion === '部分符合' ? 'amber' : 'gray'">{{ rec.conclusion }}</span>
                <span v-if="rec.spreadHint" class="small" :class="/超出/.test(rec.spreadHint) ? 'text-red' : 'text-teal'">{{ rec.spreadHint }}</span>
              </div>
              <div class="match-rec-meta">
                <span>{{ rec.specText }}</span>
                <span class="muted">·</span>
                <strong class="num">{{ rec.priceText }}</strong>
                <span v-if="rec.regionText" class="muted">· {{ rec.regionText }}</span>
              </div>
            </div>
            <div class="match-rec-actions">
              <button class="btn btn-sm" type="button" @click="createDealFromRecommendation(rec, false)">直接立项</button>
              <button class="btn btn-sm btn-pri" type="button" @click="createDealFromRecommendation(rec, true)">立项并发报价 →</button>
            </div>
          </article>
        </div>

        <div v-else class="empty" style="margin-top:10px">
          <strong>暂无高匹配度{{ matchPreview.side === 'demand' ? '机房货源' : '待配客户' }}</strong>
          <div class="small muted" style="margin-top:4px">记录已安全入库，可前往撮合大厅放宽条件筛选，或继续录下一单。</div>
        </div>
      </div>

      <!-- ==================== 状态一：粘贴拆单 / 群聊批量筛 / 手填表单工作台 ==================== -->
      <div v-else class="record-workspace" :class="{ 'single-pane': entryMode === 'manual' }">
        <!-- 左栏：在「单条粘贴拆」或「群聊批量筛」模式下显示 -->
        <section v-if="entryMode === 'paste' || entryMode === 'batch'" class="record-pane-left" aria-label="原文输入区">
          <div v-if="entryMode === 'batch'" class="group-source-bar">
            <span class="group-source-label">来源群名</span>
            <input
              v-model="sourceGroup"
              class="input group-source-input"
              placeholder="选填，如：华南算力交流3群（自动记住，方便回群找人）"
              @change="saveIntakePrefs({ sourceGroup: sourceGroup.trim() })"
            />
          </div>

          <div
            class="editor-shell"
            :class="{ 'drop-active': batchDragOver && entryMode === 'batch' }"
            @dragover.prevent="onEditorDragOver"
            @dragleave="batchDragOver = false"
            @drop.prevent="onEditorDrop"
          >
            <div class="editor-shell-head">
              <div class="editor-head-left">
                <button class="paste-pill" type="button" @click="pasteAndPrepare">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="8" y="2" width="8" height="4" rx="1"/>
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
                  </svg>
                  读取剪贴板
                </button>
                <button
                  v-if="entryMode === 'batch'"
                  class="paste-pill"
                  type="button"
                  title="支持一次多选或直接拖入多个微信/QQ导出的 .txt 聊天记录，自动防乱码"
                  @click="triggerTxtUpload"
                >导入 .txt</button>
                <input
                  ref="txtFileInputRef"
                  type="file"
                  accept=".txt,text/plain"
                  multiple
                  style="display:none"
                  @change="onTxtFileSelected"
                />
              </div>
              <div class="editor-quick-pills">
                <template v-if="entryMode === 'batch'">
                  <button class="chip-btn" type="button" @click="loadGroupDemo">群聊示例</button>
                </template>
                <template v-else>
                  <button class="chip-btn" type="button" @click="sourceText = DEMO">聊天示例</button>
                  <button class="chip-btn" type="button" @click="sourceText = SPEC_DEMO">配置表示例</button>
                  <button v-if="!dealId" class="chip-btn" type="button" @click="loadGroupDemo">群聊示例</button>
                </template>
                <button v-if="sourceText" class="chip-btn danger-chip" type="button" @click="clearSourceText">清空</button>
              </div>
            </div>
            <textarea
              ref="textareaRef"
              v-model="sourceText"
              class="editor-textarea"
              spellcheck="false"
              :placeholder="entryMode === 'batch'
                ? '直接把微信群 / QQ群多选复制的几十上百条聊天记录贴进来，或直接把导出的多个 .txt 文件拖到这里（自动识别 UTF-8 / GB18030 防乱码）\n\n自动踢掉表情水贴与单卡短时散客，标出带客同行与未税假低价'
                : '粘贴微信聊天记录、1对1跟进私聊或机房参数配置单（品牌、型号、CPU、内存、存储、IB/RoCE、付款方式、报价等）\n\n若粘贴的是正在谈的老客户私聊，会自动认出对应商机供一键记进展'"
              @keydown.ctrl.enter.prevent="onMainParseTrigger"
              @keydown.meta.enter.prevent="onMainParseTrigger"
            ></textarea>
          </div>

          <button class="btn btn-pri parse-main-btn" type="button" :disabled="aiParsing" @click="onMainParseTrigger">
            <span>{{ aiParsing ? (entryMode === 'batch' ? '智能筛群聊中…' : '智能拆单中…') : (entryMode === 'batch' ? '智能筛群聊线索' : '智能拆单') }}</span>
            <kbd class="kbd-hint">Ctrl+Enter</kbd>
          </button>

          <div class="pane-left-subbar">
            <template v-if="entryMode === 'batch'">
              <span class="small muted">支持拖入多份 .txt · 踢单卡散客 · 拆未税假低价</span>
              <button class="btn btn-sm" type="button" :disabled="aiParsing" title="不调用 AI，按本地规则瞬间筛完" @click="prepareBatch(false)">本地秒筛（不耗 AI）</button>
            </template>
            <template v-else>
              <div class="deal-link-box" v-if="targetMode === 'new'">
                <button v-if="!showDealLink" class="link-button subbar-link" type="button" @click="showDealLink = true">
                  + 同步写入在谈商机
                </button>
                <div v-else class="deal-link-inline">
                  <select v-model="dealId" class="select select-sm">
                    <option value="">不关联在谈商机</option>
                    <option v-for="deal in state.deals" :key="deal.id" :value="deal.id">{{ deal.title }}（{{ String(deal.createdAt || '').slice(0, 10) || '编号 ' + String(deal.id).slice(-4) }}{{ deal.status === '已关闭' ? ' · 已关闭' : '' }}）</option>
                  </select>
                  <button class="link-button" type="button" @click="dealId = ''; showDealLink = false">取消</button>
                </div>
              </div>
              <div v-else class="small muted">当前为补充老记录模式</div>
              <button class="btn btn-sm" type="button" :disabled="aiParsing" title="不调用 AI，按本地规则瞬间拆单" @click="prepare()">本地规则秒拆（不耗 AI）</button>
            </template>
          </div>
        </section>

        <!-- 右栏 / 主栏：群聊批量清单 或 单条核对编辑表单 -->
        <section class="record-pane-right" aria-label="草稿核对区">
          <PriceUnitConverter v-if="showConverter && entryMode === 'batch'" :open-by-default="true" style="margin-bottom:12px" @notify="$emit('notify', $event)" />

          <!-- ==================== 群聊批量筛模式右栏 ==================== -->
          <template v-if="entryMode === 'batch'">
            <div v-if="!batchResult" class="right-empty-guide">
              <div class="guide-head">
                <strong>把群里大段聊天贴到左边，或直接拖入多份微信 .txt 导出记录</strong>
                <span class="muted small">自动剔除水贴和单卡小时散客，标出带客同行对缝话术、拆穿未税假低价，半熟买方可先存鱼塘</span>
              </div>
              <div class="guide-preview-grid cols-3-cards">
                <div class="guide-preview-card blue">
                  <div class="guide-card-top"><span class="guide-dot blue"></span><b>找卡需求</b></div>
                  <p>提取买方、机型、台数与预算；半熟问价客可一键先存鱼塘不污染主账本</p>
                </div>
                <div class="guide-preview-card green">
                  <div class="guide-card-top"><span class="guide-dot green"></span><b>机房放盘</b></div>
                  <p>一贴多卖自动拆卡，未税报价自动按 13% 专票折算真实含税成本</p>
                </div>
                <div class="guide-preview-card">
                  <div class="guide-card-top"><span class="guide-dot gray"></span><b>带客同行</b></div>
                  <p>高亮识别带客同行，一键复制防跳单对缝保护话术并归档「人脉同行」</p>
                </div>
              </div>
            </div>

            <template v-else>
              <!-- 筛查统计条 -->
              <div class="batch-summary-bar">
                <div class="batch-summary-left">
                  <span class="tag" :class="batchParseSource === 'ai' ? 'blue' : 'muted'">
                    {{ batchParseSource === 'ai' ? `AI 精筛 · ${batchLatencyMs}ms` : '本地秒筛' }}
                  </span>
                  <span class="small">
                    共识别 <b>{{ batchResult.stats.processedMessages }}</b> 条 · 滤除 <b>{{ batchResult.stats.noiseCount }}</b> 条<template v-if="batchResult.stats.retailNoiseCount">（含 {{ batchResult.stats.retailNoiseCount }} 条单卡散客）</template> · 筛出 <b>{{ batchLeads.length }}</b> 条线索
                  </span>
                </div>
                <button
                  v-if="batchResult.noiseItems.length"
                  type="button"
                  class="link-button small"
                  @click="showNoiseList = !showNoiseList"
                >{{ showNoiseList ? '收起已滤闲聊 ▴' : `查看已滤闲聊/散客 (${batchResult.noiseItems.length})` }}</button>
              </div>

              <div v-if="batchResult.truncated" class="banner" style="margin-bottom:10px">
                <span>本次共粘贴 {{ batchResult.stats.totalRawMessages }} 条群消息，已优先筛出前 {{ batchResult.maxMessages }} 条；剩余内容可分下一批粘贴。</span>
              </div>

              <!-- 折叠查看被过滤的噪音（防误杀） -->
              <div v-if="showNoiseList && batchResult.noiseItems.length" class="noise-drawer-box">
                <div v-for="(n, idx) in batchResult.noiseItems" :key="idx" class="noise-row">
                  <span class="noise-reason">{{ n.reason }}</span>
                  <strong class="noise-speaker">{{ n.speaker }}</strong>
                  <span class="noise-text">{{ n.text }}</span>
                </div>
              </div>

              <div v-if="!batchLeads.length" class="empty compact-empty" style="margin-top:12px">
                <strong>这段群聊里没有筛出有效的找卡、放盘或同行名片</strong>
                <div class="small muted" style="margin-top:4px">可点上方「查看已滤闲聊/散客」核对原文，或粘贴另一段群聊记录。</div>
              </div>

              <template v-else>
                <!-- 分类快筛与全选栏 -->
                <div class="batch-filter-bar">
                  <div class="batch-filter-pills" role="tablist" aria-label="线索分类筛选">
                    <button type="button" :class="['chip-btn', { 'chip-active': batchFilter === 'all' }]" @click="batchFilter = 'all'">全部 {{ batchLeads.length }}</button>
                    <button v-if="batchCounts.demand" type="button" :class="['chip-btn', { 'chip-active': batchFilter === 'demand' }]" @click="batchFilter = 'demand'">找卡需求 {{ batchCounts.demand }}</button>
                    <button v-if="batchCounts.resource" type="button" :class="['chip-btn', { 'chip-active': batchFilter === 'resource' }]" @click="batchFilter = 'resource'">机房放盘 {{ batchCounts.resource }}</button>
                    <button v-if="batchCounts.intermediary" type="button" :class="['chip-btn', { 'chip-active': batchFilter === 'intermediary' }]" @click="batchFilter = 'intermediary'">同行名片 {{ batchCounts.intermediary }}</button>
                    <button v-if="batchCounts.matchable" type="button" :class="['chip-btn match-chip', { 'chip-active': batchFilter === 'matchable' }]" @click="batchFilter = 'matchable'">能现成配单 {{ batchCounts.matchable }}</button>
                  </div>
                  <div class="batch-select-actions">
                    <button type="button" class="link-button small" @click="selectRecommendedBatchLeads">全选有效</button>
                    <span class="muted">·</span>
                    <button type="button" class="link-button small" @click="clearBatchSelection">全不选</button>
                  </div>
                </div>

                <!-- 线索卡片列表 -->
                <div class="batch-card-list">
                  <article
                    v-for="lead in filteredBatchLeads"
                    :key="lead.id"
                    class="batch-lead-card"
                    :class="{ unchecked: !lead.checked }"
                  >
                    <div class="batch-lead-main">
                      <label class="batch-check-wrap">
                        <input v-model="lead.checked" type="checkbox" />
                      </label>

                      <div class="batch-lead-content">
                        <div class="batch-lead-top">
                          <span class="tag" :class="lead.kind === 'demand' ? 'blue' : lead.kind === 'resource' ? 'green' : 'gray'">
                            {{ lead.kind === 'demand' ? '找卡需求' : lead.kind === 'resource' ? '机房放盘' : '同行名片' }}
                          </span>
                          <strong class="batch-lead-title">{{ getLeadTitle(lead) }}</strong>

                          <span v-if="lead.isClientCarryingPeer" class="lead-state-pill peer-highlight">带客同行</span>

                          <!-- 查重与改价状态提示 -->
                          <span v-if="!lead.dupInfo" class="lead-state-pill fresh">新线索</span>
                          <span v-else-if="lead.dupInfo.priceChanged && lead.dupInfo.qtyChanged" class="lead-state-pill changed">
                            库内已有 · 报价与台数更新
                          </span>
                          <span v-else-if="lead.dupInfo.priceChanged" class="lead-state-pill changed">
                            库内已有 · {{ lead.kind === 'demand' ? '预算变动' : '报价更新' }}{{ lead.dupInfo.currentAmount ? `（原 ¥${Number(lead.dupInfo.currentAmount).toLocaleString('zh-CN')}）` : '' }}
                          </span>
                          <span v-else-if="lead.dupInfo.qtyChanged" class="lead-state-pill changed">
                            库内已有 · 台数更新{{ lead.dupInfo.currentQty ? `（原 ${lead.dupInfo.currentQty} 台）` : '' }}
                          </span>
                          <span v-else-if="lead.dupInfo.exactSame" class="lead-state-pill repeat">
                            库内已有 · 重复刷屏
                          </span>
                          <span v-else class="lead-state-pill similar">
                            库内已有同主体
                          </span>

                          <span v-if="lead.needsRoleConfirm" class="lead-state-pill role-confirm">待确认方向</span>
                          <span v-if="lead.repeatCount > 1" class="muted small">群内连刷×{{ lead.repeatCount }}已合并</span>

                          <!-- 当场试算配货火花提示 -->
                          <span v-if="lead.matchInfo" class="lead-match-badge">
                            {{ lead.matchInfo.label }}
                          </span>
                        </div>

                        <div class="batch-lead-sub">
                          <span>{{ getLeadSpecLine(lead) }}</span>
                          <span v-if="getLeadContactLine(lead)" class="muted">· {{ getLeadContactLine(lead) }}</span>
                        </div>

                        <!-- 未税假低价 13% 同口径拆穿条 -->
                        <div v-if="lead.kind === 'resource' && lead.priceTruth?.isUntaxed" class="batch-truth-warn">
                          {{ lead.priceTruth.warningLabel }}
                        </div>

                        <!-- 带客同行一键复制对缝话术 -->
                        <div v-if="lead.isClientCarryingPeer && lead.peerMatchText" class="batch-peer-bar">
                          <span class="small muted">带客同行可对缝合作</span>
                          <button type="button" class="link-button small" @click="copyBatchPeerText(lead)">复制对缝保护话术</button>
                        </div>

                        <!-- 撞单处理动作小切换（仅在库内已有匹配且被勾选时显示） -->
                        <div v-if="lead.dupInfo && lead.checked && lead.dupInfo.sameModel" class="batch-dup-action-row">
                          <span class="small muted">入库方式：</span>
                          <button
                            type="button"
                            :class="['mini-seg-btn', { active: lead.saveAction === 'update' }]"
                            @click="lead.saveAction = 'update'"
                          >更新老记录「{{ lead.dupInfo.title }}」</button>
                          <button
                            type="button"
                            :class="['mini-seg-btn', { active: lead.saveAction === 'create' }]"
                            @click="lead.saveAction = 'create'"
                          >另存为新记录</button>
                        </div>
                      </div>

                      <button
                        type="button"
                        class="link-button small batch-edit-toggle"
                        @click="toggleExpandBatchLead(lead.id, $event)"
                      >{{ expandedLeadId === lead.id ? '收起 ▴' : '微调 ▾' }}</button>
                    </div>

                    <!-- 点开微调区 -->
                    <div v-if="expandedLeadId === lead.id" class="batch-lead-editor">
                      <div v-if="lead.kind === 'demand' || lead.kind === 'resource'" class="batch-role-switch">
                        <span class="small muted">线索类型：</span>
                        <button
                          type="button"
                          :class="['mini-seg-btn', { active: lead.kind === 'demand' }]"
                          @click="switchBatchLeadKind(lead, 'demand')"
                        >找卡需求（买方）</button>
                        <button
                          type="button"
                          :class="['mini-seg-btn', { active: lead.kind === 'resource' }]"
                          @click="switchBatchLeadKind(lead, 'resource')"
                        >机房放盘（卖方）</button>
                      </div>

                      <template v-if="lead.kind === 'demand'">
                        <div class="form-grid cols-3">
                          <label class="field"><span>客户称呼</span><input v-model="lead.demand.customerName" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>显卡规格</span><input v-model="lead.demand.modelText" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>需要台数</span><input v-model.number="lead.demand.machineCount" type="number" min="0" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>整单月预算（元）</span><input v-model.number="lead.demand.budget" type="number" min="0" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>租期（月）</span><input v-model.number="lead.demand.rentMonths" type="number" min="0" class="input" /></label>
                          <label class="field"><span>所在地域</span><input :value="getLeadRegionInput(lead)" class="input" placeholder="如：深圳 / 宁夏" @input="setLeadRegionInput(lead, $event.target.value)" /></label>
                          <label class="field"><span>微信 / 手机号</span><input :value="getLeadContactWayInput(lead)" class="input" placeholder="微信号或11位手机号" @input="setLeadContactWayInput(lead, $event.target.value)" /></label>
                        </div>
                      </template>

                      <template v-else-if="lead.kind === 'resource'">
                        <div class="form-grid cols-3">
                          <label class="field"><span>供应方名称</span><input v-model="lead.resource.supplierName" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>显卡规格</span><input v-model="lead.resource.modelText" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>可租台数</span><input v-model.number="lead.resource.rentableMachines" type="number" min="0" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>上游底价（元）</span><input v-model.number="lead.resource.quoteAmount" type="number" min="0" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>计价单位</span><select v-model="lead.resource.quoteUnit" class="select"><option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option></select></label>
                          <label class="field"><span>税票口径</span>
                            <select :value="getResourceTaxMode(lead)" class="select" @change="setResourceTaxMode(lead, $event.target.value)">
                              <option value="待确认">税票待确认</option>
                              <option value="含税">含税</option>
                              <option value="未税">未税</option>
                            </select>
                          </label>
                          <label class="field"><span>所在地域</span><input :value="getLeadRegionInput(lead)" class="input" placeholder="如：宁夏 / 内蒙古" @input="setLeadRegionInput(lead, $event.target.value)" /></label>
                          <label class="field"><span>微信 / 手机号</span><input :value="getLeadContactWayInput(lead)" class="input" placeholder="微信号或11位手机号" @input="setLeadContactWayInput(lead, $event.target.value)" /></label>
                        </div>
                      </template>

                      <template v-else>
                        <div class="form-grid cols-3">
                          <label class="field"><span>同行称呼 / 公司</span><input v-model="lead.intermediary.name" class="input" @input="refreshBatchMeta(false)" /></label>
                          <label class="field"><span>合作角色</span>
                            <select v-model="lead.intermediary.channelRole" class="select">
                              <option value="上游找货同行">上游找货 · 卖方</option>
                              <option value="下游带客同行">下游带客 · 买方</option>
                              <option value="双向合作同行">双向合作</option>
                            </select>
                          </label>
                          <label class="field"><span>主营标签</span><input v-model="lead.intermediary.specialtyTags" class="input" placeholder="如：H200, 内蒙" /></label>
                          <label class="field"><span>微信号</span><input v-model="lead.intermediary.wechat" class="input" @input="syncIntermediaryContactStr(lead)" /></label>
                          <label class="field"><span>手机号</span><input v-model="lead.intermediary.phone" class="input" @input="syncIntermediaryContactStr(lead)" /></label>
                          <label class="field"><span>备注</span><input v-model="lead.intermediary.notes" class="input" /></label>
                        </div>
                      </template>

                      <div class="batch-raw-quote">原话：{{ lead.rawText }}</div>
                    </div>
                  </article>
                </div>
              </template>
            </template>
          </template>

          <!-- ==================== 单条粘贴 / 手填模式右栏（保持原有逻辑不变） ==================== -->
          <template v-else>
          <!-- 1对1微信私聊精准认出在谈老单（不挡正常录新单） -->
          <div v-if="entryMode === 'paste' && matchedActiveDeal && !dismissedMatchedDeal && !dealId" class="matched-deal-card">
            <div class="matched-deal-head">
              <div class="matched-deal-title">
                <span class="tag teal">已认出在谈商机</span>
                <strong>{{ matchedActiveDeal.dealTitle }}</strong>
                <span class="small muted">{{ matchedActiveDeal.reasons.join(' · ') }}</span>
              </div>
              <button type="button" class="link-button small muted" @click="dismissedMatchedDeal = true">不是这单 · 忽略</button>
            </div>

            <div class="matched-deal-body">
              <div class="matched-deal-row">
                <label class="field" style="flex:1">
                  <span>一句话进展（可直接改）</span>
                  <input v-model="matchedFollowUpNote" class="input" placeholder="简述本次微信沟通进展" />
                </label>
                <div class="field" style="width:190px;flex-shrink:0">
                  <span>下次跟进日期<template v-if="matchedActiveDeal.matchedDateWord">（{{ matchedActiveDeal.matchedDateWord }}）</template></span>
                  <DatePicker v-model="matchedFollowUpDate" preset="followup" aria-label="下次跟进日期" />
                </div>
              </div>

              <div v-if="matchedActiveDeal.counterOfferAnalysis && state.role === 'boss'" class="matched-reverse-box">
                <div>
                  <strong>客户还价反推上游底价：</strong>
                  <span>客户意向 <b>¥{{ matchedActiveDeal.counterOfferAnalysis.customerOfferPrice.toLocaleString('zh-CN') }}</b>/台/月（{{ matchedActiveDeal.counterOfferAnalysis.unitCount }}台 × {{ matchedActiveDeal.counterOfferAnalysis.rentMonths }}月）</span>
                  <span>→ 保底税后净赚 ¥{{ matchedActiveDeal.counterOfferAnalysis.targetMinNetIncome.toLocaleString('zh-CN') }}，上游最高可接 <b>¥{{ matchedActiveDeal.counterOfferAnalysis.maxAcceptableUpstreamPrice.toLocaleString('zh-CN') }}</b></span>
                </div>
                <div v-if="matchedActiveDeal.counterOfferAnalysis.currentUpstreamPrice > 0" class="small" :class="matchedActiveDeal.counterOfferAnalysis.feasibleWithCurrentUpstream ? 'text-teal' : 'text-red'">
                  {{ matchedActiveDeal.counterOfferAnalysis.feasibleWithCurrentUpstream
                    ? `当前机房底价 ¥${matchedActiveDeal.counterOfferAnalysis.currentUpstreamPrice.toLocaleString('zh-CN')}，空间够用可直接接`
                    : `当前机房底价 ¥${matchedActiveDeal.counterOfferAnalysis.currentUpstreamPrice.toLocaleString('zh-CN')}，需向上游再砍 ¥${Math.ceil(matchedActiveDeal.counterOfferAnalysis.gapToUpstream).toLocaleString('zh-CN')}/台/月` }}
                </div>
              </div>

              <div class="matched-deal-actions">
                <button type="button" class="btn btn-sm btn-pri" @click="commitMatchedDealFollowUp">一键记入该商机时间线 →</button>
                <button type="button" class="btn btn-sm" :disabled="aiFollowUpLoading" @click="polishMatchedFollowUpWithAi">
                  {{ aiFollowUpLoading ? 'AI 提炼中…' : 'AI 提炼进展' }}
                </button>
                <button type="button" class="link-button small" @click="bindMatchedDealFull">切到完整商机同步</button>
              </div>
            </div>
          </div>

          <!-- 粘贴模式下的入库方式栏 -->
          <div v-if="entryMode === 'paste'" class="save-mode-bar">
            <span class="save-mode-label">入库方式</span>
            <div class="mode-seg" role="tablist" aria-label="入库方式">
              <button :class="['mode-seg-btn', { active: targetMode === 'new' }]" type="button" @click="targetMode = 'new'">存为新单</button>
              <button :class="['mode-seg-btn', { active: targetMode === 'resource' }]" type="button" @click="targetMode = 'resource'">补到老货源</button>
              <button :class="['mode-seg-btn', { active: targetMode === 'demand' }]" type="button" @click="targetMode = 'demand'">补到老需求</button>
            </div>
          </div>

          <!-- 手填模式下的记录类型栏 -->
          <div v-else-if="!quickPickOnly" class="save-mode-bar">
            <span class="save-mode-label">我要录入</span>
            <div class="mode-seg" role="tablist" aria-label="手动录入类型">
              <button :class="['mode-seg-btn', { active: manualTab === 'demand' }]" type="button" @click="setManualTab('demand')">新客户需求</button>
              <button :class="['mode-seg-btn', { active: manualTab === 'resource' }]" type="button" @click="setManualTab('resource')">新机房货源</button>
              <button :class="['mode-seg-btn', { active: manualTab === 'both' }]" type="button" @click="setManualTab('both')">供需一起录</button>
            </div>
          </div>

          <!-- 补到老货源 / 补到老需求 选择条 -->
          <div v-if="entryMode === 'paste' && targetMode === 'resource'" class="target-picker-bar">
            <label class="field">
              <span>选择要补充更新的老货源（仅非空字段会增量覆盖）</span>
              <select v-model="targetResourceId" class="select">
                <option value="">请选择老货源…</option>
                <option v-for="r in state.resources" :key="r.id" :value="r.id">{{ r.supplierName }} · {{ r.modelText || r.model || '待补型号' }}</option>
              </select>
            </label>
          </div>
          <div v-else-if="entryMode === 'paste' && targetMode === 'demand'" class="target-picker-bar">
            <label class="field">
              <span>选择要补充更新的老需求（仅非空字段会增量覆盖）</span>
              <select v-model="targetDemandId" class="select">
                <option value="">请选择老需求…</option>
                <option v-for="d in state.demands" :key="d.id" :value="d.id">{{ d.customerName }} · {{ d.modelText || d.model || '待补型号' }}</option>
              </select>
            </label>
          </div>

          <PriceUnitConverter v-if="showConverter" :open-by-default="true" style="margin-bottom:12px" @notify="$emit('notify', $event)" />

          <!-- 未拆单空态（仅粘贴模式未拆时出现） -->
          <div v-if="entryMode === 'paste' && !draft" class="right-empty-guide">
            <div class="guide-head">
              <strong>拆单结果将显示在这里</strong>
              <span class="muted small">左边粘贴微信聊天或参数表，点「智能拆单」；不想粘贴也可以点右上角「直接手填」</span>
            </div>
            <div class="guide-preview-grid">
              <div class="guide-preview-card blue">
                <div class="guide-card-top">
                  <span class="guide-dot blue"></span>
                  <b>客户需求</b>
                </div>
                <p>自动提取：客户名称 · 型号 · 台数/卡数 · 预算 · 联系方式</p>
              </div>
              <div class="guide-preview-card green">
                <div class="guide-card-top">
                  <span class="guide-dot green"></span>
                  <b>机房货源</b>
                </div>
                <p>自动提取：供应方 · 型号 · 可租台数 · 上游底价 · 硬件配置</p>
              </div>
            </div>
          </div>

          <!-- 已拆单 / 手填编辑区 -->
          <template v-else-if="draft">
            <div v-if="entryMode === 'paste'" class="draft-status-bar">
              <span class="tag" :class="parseSource === 'ai' ? 'blue' : 'muted'">
                {{ parseSource === 'ai' ? `DeepSeek AI · ${parseLatencyMs}ms` : '本地规则' }}
              </span>
              <span class="muted small">口述与文本信息默认按「待确认 / 待书面」入库，不会标为已核验</span>
            </div>

            <!-- 补到老货源 -->
            <template v-if="entryMode === 'paste' && targetMode === 'resource'">
              <div v-if="draft.resource" class="draft-card resource-card">
                <div class="draft-card-head green-head">
                  <strong>将增量补到所选老货源的字段</strong>
                  <span class="tag green">货源补充</span>
                </div>
                <div class="draft-card-body">
                  <div class="form-grid">
                    <label class="field"><span>精确型号</span><input v-model="draft.resource.model" class="input" placeholder="未识别则保持原值" /></label>
                    <label class="field"><span>显存</span><input v-model="draft.resource.vram" class="input" placeholder="如 141G" /></label>
                    <label class="field"><span>付款方式</span><select v-model="draft.resource.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
                    <label class="field"><span>交付状态</span><select v-model="draft.resource.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
                    <label class="field"><span>跨节点组网</span><select v-model="draft.resource.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
                    <label class="field"><span>最小起租 / 租期</span><input v-model="draft.resource.rentTerm" class="input" placeholder="如 6个月起" /></label>
                    <label class="field"><span>CPU</span><input v-model="draft.resource.machineSpec.cpu" class="input" /></label>
                    <label class="field"><span>内存</span><input v-model="draft.resource.machineSpec.memory" class="input" /></label>
                    <label class="field"><span>存储</span><input v-model="draft.resource.machineSpec.storage" class="input" /></label>
                    <label class="field"><span>网络带宽</span><input v-model="draft.resource.machineSpec.bandwidth" class="input" /></label>
                    <label class="field"><span>新报价（元）</span><input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input" /></label>
                    <label class="field"><span>报价单位</span><select v-model="draft.resource.quoteUnit" class="select"><option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option></select></label>
                  </div>
                  <div class="form-grid cols-3" style="margin-top:8px">
                    <label class="checkline"><input v-model="draft.resource.feeInclusions.electricityIncluded" type="checkbox" />含电费</label>
                    <label class="checkline"><input v-model="draft.resource.feeInclusions.bandwidthIncluded" type="checkbox" />含基础带宽</label>
                    <label class="checkline"><input v-model="draft.resource.trialSupported" type="checkbox" />支持试机</label>
                  </div>
                </div>
              </div>
              <div v-else class="empty compact-empty">未从左侧原文中识别出货源规格，可修改原文后重新点击「智能拆单」或切回「存为新单」。</div>
            </template>

            <!-- 补到老需求 -->
            <template v-else-if="entryMode === 'paste' && targetMode === 'demand'">
              <div v-if="draft.demand" class="draft-card demand-card">
                <div class="draft-card-head blue-head">
                  <strong>将增量补到所选老需求的字段</strong>
                  <span class="tag blue">需求补充</span>
                </div>
                <div class="draft-card-body">
                  <div class="form-grid">
                    <label class="field"><span>用途</span><input v-model="draft.demand.purpose" class="input" /></label>
                    <label class="field"><span>组网需求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                    <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                    <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input" /></label>
                    <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" /></label>
                    <label class="field"><span>整单月预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input" /></label>
                  </div>
                </div>
              </div>
              <div v-else class="empty compact-empty">未从左侧原文中识别出需求字段，可修改原文后重新点击「智能拆单」或切回「存为新单」。</div>
            </template>

            <!-- 存为新单（含手填模式） -->
            <template v-else>
              <div v-if="!draft.demand && !draft.resource && !dealId" class="empty compact-empty">
                未从左侧原文中识别到算力需求或货源信息，可调整左侧内容后重试，或点右上角「直接手填」。
              </div>

              <!-- 客户需求卡：核心 5 项直出 + 联动计算 + 折叠选填 -->
              <div class="draft-card demand-card" v-if="draft.demand && (entryMode === 'paste' || manualTab === 'demand' || manualTab === 'both')">
                <div class="draft-card-head blue-head">
                  <label class="checkline">
                    <input v-if="entryMode === 'paste' && draft.resource" v-model="selected.demand" type="checkbox" />
                    <strong>客户需求</strong>
                  </label>
                  <span class="tag blue">买方找卡</span>
                </div>
                <div class="draft-card-body">
                  <div v-if="duplicateDemandDrafts.length" class="banner" style="margin-bottom:10px">
                    <div>
                      <strong>防重提醒：库中已有相似客户需求</strong>
                      <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                        <button v-for="dup in duplicateDemandDrafts" :key="dup.id" type="button" class="link-button" @click="switchToBackfill('demand', dup.id)">
                          改为补到老需求：{{ dup.title }}（{{ dup.subtitle }}）
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- 1. 客户名称 -->
                  <label class="field required">
                    <span>1. 客户名称（必填）</span>
                    <input ref="demandNameInputRef" v-model="draft.demand.customerName" class="input" placeholder="公司、实验室或老板称呼，如：深圳智语科技" />
                  </label>

                  <!-- 2. 显卡型号 / 规格 -->
                  <div class="field" style="margin-top:10px">
                    <span>2. 显卡型号 / 规格</span>
                    <ModelSpecPicker
                      v-model="draft.demand.modelText"
                      :benchmarks="mergedBenchmarks"
                      :cards-per-machine="draft.demand.cardsPerMachine"
                      placeholder="搜型号或直接输入，如：H200 / 5090 / 910B"
                      @select="onDemandModelPicked"
                    />
                  </div>

                  <!-- 3. 台数 <-> 卡数联动 + 4. 预算口径切换 -->
                  <div class="form-grid" style="margin-top:10px">
                    <div class="field">
                      <span>3. 需要数量（台 / 卡自动换算）</span>
                      <div class="pair-input-row">
                        <div class="input-with-unit">
                          <input
                            :value="draft.demand.machineCount ?? ''"
                            type="number"
                            min="0"
                            class="input"
                            placeholder="台数"
                            @input="onDemandMachinesInput($event.target.value)"
                          />
                          <span class="unit-suffix">台</span>
                        </div>
                        <span class="pair-eq">≈</span>
                        <div class="input-with-unit">
                          <input
                            :value="draft.demand.totalCards ?? ''"
                            type="number"
                            min="0"
                            class="input"
                            placeholder="总卡数"
                            @input="onDemandCardsInput($event.target.value)"
                          />
                          <span class="unit-suffix">卡</span>
                        </div>
                      </div>
                    </div>

                    <div class="field">
                      <div class="field-label-between">
                        <span>4. 客户月预算（元）</span>
                        <div class="mini-seg">
                          <button type="button" :class="['mini-seg-btn', { active: budgetScope === 'single' }]" @click="switchBudgetScope('single')">单台月价</button>
                          <button type="button" :class="['mini-seg-btn', { active: budgetScope === 'total' }]" @click="switchBudgetScope('total')">整单月价</button>
                        </div>
                      </div>
                      <input
                        v-if="budgetScope === 'single'"
                        :value="unitBudgetInput ?? ''"
                        type="number"
                        min="0"
                        class="input"
                        placeholder="如：145000（可留空）"
                        @input="onUnitBudgetInput($event.target.value)"
                      />
                      <input
                        v-else
                        :value="draft.demand.budget ?? ''"
                        type="number"
                        min="0"
                        class="input"
                        placeholder="整单每月总预算（可留空）"
                        @input="onTotalBudgetInput($event.target.value)"
                      />
                      <small v-if="budgetConversionHint" class="muted">{{ budgetConversionHint }}</small>
                    </div>
                  </div>

                  <!-- 5. 联系人 -->
                  <div class="form-grid" style="margin-top:10px">
                    <label class="field">
                      <span>5. 联系人姓名</span>
                      <input :value="demandContact.name" class="input" placeholder="如：张总" @input="setDemandContactField('name', $event.target.value)" />
                    </label>
                    <label class="field">
                      <span>微信 / 手机号</span>
                      <input :value="demandContactWay" class="input" placeholder="填微信号或手机号" @input="setDemandContactWay($event.target.value)" />
                    </label>
                  </div>

                  <!-- 折叠区：租期、地域、发票、来源、组网等 -->
                  <div class="extra-toggle-wrap">
                    <button class="extra-toggle-btn" type="button" @click="demandExtraOpen = !demandExtraOpen">
                      <span>{{ demandExtraOpen ? '收起租期、地域与更多条件 ▴' : `展开补充租期、地域与发票等（已填 ${demandExtraCount} 项）▾` }}</span>
                    </button>
                    <div v-if="demandExtraOpen" style="display:grid;gap:10px;margin-top:10px">
                      <div class="form-grid cols-3">
                        <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input" placeholder="如：6" /></label>
                        <label class="field"><span>发票要求</span><select v-model="draft.demand.invoiceRequirement" class="select"><option>不限</option><option>专票</option><option>普票</option></select></label>
                        <label class="field"><span>预算口径</span><select v-model="draft.demand.budgetTaxIncluded" class="select"><option :value="true">含税</option><option :value="false">未税（不含税）</option></select></label>
                      </div>
                      <div class="form-grid">
                        <label class="field"><span>客户来源</span>
                          <select v-model="draft.demand.source" class="select">
                            <option value="手动">直客对接</option>
                            <option value="公开采购">公开采购</option>
                            <option value="中介介绍">同行转介</option>
                            <option value="转介绍">老客转介绍</option>
                            <option value="聊天文本">聊天整理</option>
                            <option value="AI解析">AI 解析</option>
                          </select>
                        </label>
                        <label v-if="draft.demand.source === '中介介绍'" class="field"><span>带客同行</span>
                          <select v-model="draft.demand.intermediaryId" class="select">
                            <option value="">选择同行 / 渠道</option>
                            <option v-for="item in visibleIntermediaries" :key="item.id" :value="item.id">{{ item.name }}</option>
                          </select>
                        </label>
                        <label v-else class="field"><span>客户说的品牌</span><select v-model="draft.demand.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
                        <label class="field"><span>组网硬性要求</span><select v-model="draft.demand.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
                        <label class="field"><span>付款偏好</span><select v-model="draft.demand.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
                      </div>
                      <div class="field"><span>要求机房地域</span><RegionPicker v-model="draft.demand.region" /></div>
                      <label class="field"><span>用途 / 一句话备注</span><input v-model="draft.demand.purpose" class="input" placeholder="如：千亿大模型预训练 / 需先远程试机 2 天" /></label>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 机房货源卡：核心 5 项直出 + 折叠选填 -->
              <div class="draft-card resource-card" v-if="draft.resource && (entryMode === 'paste' || manualTab === 'resource' || manualTab === 'both')">
                <div class="draft-card-head green-head">
                  <label class="checkline">
                    <input v-if="entryMode === 'paste' && draft.demand" v-model="selected.resource" type="checkbox" />
                    <strong>机房货源</strong>
                  </label>
                  <span class="tag green">卖方出货</span>
                </div>
                <div class="draft-card-body">
                  <div v-if="duplicateResourceDrafts.length" class="banner" style="margin-bottom:10px">
                    <div>
                      <strong>防重提醒：库中已有相似供应方货源</strong>
                      <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                        <button v-for="dup in duplicateResourceDrafts" :key="dup.id" type="button" class="link-button" @click="switchToBackfill('resource', dup.id)">
                          改为补到老货源：{{ dup.title }}（{{ dup.subtitle }}）
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- 1. 供应方名称 -->
                  <label class="field required">
                    <span>1. 机房 / 供应方名称（必填）</span>
                    <input ref="resourceNameInputRef" v-model="draft.resource.supplierName" class="input" placeholder="机房公司或上游名称，如：克拉玛依智算中心" />
                  </label>

                  <!-- 2. 显卡型号 / 规格 -->
                  <div class="field" style="margin-top:10px">
                    <span>2. 显卡型号 / 规格</span>
                    <ModelSpecPicker
                      v-model="draft.resource.modelText"
                      :benchmarks="mergedBenchmarks"
                      :cards-per-machine="draft.resource.cardsPerMachine"
                      placeholder="搜型号或直接输入，如：H200 SXM / 4090 / 910B"
                      @select="onResourceModelPicked"
                    />
                  </div>

                  <!-- 3. 可租台数 + 4. 上游底价与单位 -->
                  <div class="form-grid" style="margin-top:10px">
                    <div class="field">
                      <span>3. 可租台数与单机卡数</span>
                      <div class="pair-input-row">
                        <div class="input-with-unit">
                          <input v-model.number="draft.resource.rentableMachines" type="number" min="0" class="input" placeholder="可租台数" />
                          <span class="unit-suffix">台</span>
                        </div>
                        <div class="input-with-unit" style="max-width:110px">
                          <input v-model.number="draft.resource.cardsPerMachine" type="number" min="1" class="input" placeholder="8" />
                          <span class="unit-suffix">卡/台</span>
                        </div>
                      </div>
                    </div>

                    <div class="field">
                      <span>4. 上游底价与计价单位</span>
                      <div class="pair-input-row">
                        <input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input" placeholder="如：132000" />
                        <select v-model="draft.resource.quoteUnit" class="select" style="max-width:136px">
                          <option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <!-- 5. 联系人 -->
                  <div class="form-grid" style="margin-top:10px">
                    <label class="field">
                      <span>5. 联系人姓名</span>
                      <input :value="resourceContact.name" class="input" placeholder="如：陈工" @input="setResourceContactField('name', $event.target.value)" />
                    </label>
                    <label class="field">
                      <span>微信 / 手机号</span>
                      <input :value="resourceContactWay" class="input" placeholder="填微信号或手机号" @input="setResourceContactWay($event.target.value)" />
                    </label>
                  </div>

                  <!-- 折叠区：地域、发票、硬件配置、商务条款 -->
                  <div class="extra-toggle-wrap">
                    <button class="extra-toggle-btn" type="button" @click="resourceExtraOpen = !resourceExtraOpen">
                      <span>{{ resourceExtraOpen ? '收起地域、硬件配置与商务条款 ▴' : `展开补充地域、发票与硬件配置（已填 ${resourceExtraCount} 项）▾` }}</span>
                    </button>
                    <div v-if="resourceExtraOpen" style="display:grid;gap:10px;margin-top:10px">
                      <div class="form-grid cols-3">
                        <label class="field"><span>发票类型</span><select v-model="draft.resource.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
                        <label class="field"><span>含税口径</span><select v-model="draft.resource.priceMode" class="select"><option>含税</option><option>未税</option></select></label>
                        <div class="field"><span>报价有效期</span><DatePicker v-model="draft.resource.validUntil" preset="validity" aria-label="报价有效期" /></div>
                        <label class="field"><span>货源层级</span><select v-model="draft.resource.sourceTier" class="select"><option>一手直签</option><option>同行转介</option></select></label>
                        <label class="field"><span>交付状态</span><select v-model="draft.resource.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
                        <label class="field"><span>跨节点组网</span><select v-model="draft.resource.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
                      </div>
                      <div class="form-grid">
                        <label class="field"><span>精确型号</span><input v-model="draft.resource.model" class="input" placeholder="自动映射" /></label>
                        <label class="field"><span>整机品牌</span><select v-model="draft.resource.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
                        <label class="field"><span>付款方式</span><select v-model="draft.resource.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
                        <label class="field"><span>CPU</span><input v-model="draft.resource.machineSpec.cpu" class="input" /></label>
                        <label class="field"><span>内存</span><input v-model="draft.resource.machineSpec.memory" class="input" /></label>
                        <label class="field"><span>存储</span><input v-model="draft.resource.machineSpec.storage" class="input" /></label>
                        <label class="field"><span>网络带宽</span><input v-model="draft.resource.machineSpec.bandwidth" class="input" /></label>
                      </div>
                      <div class="field"><span>机房所在地</span><RegionPicker v-model="draft.resource.region" /></div>
                      <div class="form-grid cols-3">
                        <label class="checkline"><input v-model="draft.resource.feeInclusions.electricityIncluded" type="checkbox" />报价含电费</label>
                        <label class="checkline"><input v-model="draft.resource.feeInclusions.bandwidthIncluded" type="checkbox" />含基础带宽</label>
                        <label class="checkline"><input v-model="draft.resource.trialSupported" type="checkbox" />支持远程试机</label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 关联商机同步项（仅在关联了商机时展示） -->
              <template v-if="dealId">
                <div class="section-title"><h2>同步到商机：{{ activeDeal?.title }}</h2><span class="tag blue">需确认</span></div>
                <div class="draft-card" style="padding:12px"><textarea v-model="draft.summary" class="textarea"></textarea><label class="checkline" style="margin-top:8px"><input v-model="selected.summary" type="checkbox" />保存为跟进记录</label></div>
                <div class="draft-card" style="padding:12px">
                  <label class="checkline"><input v-model="selected.next" type="checkbox" /><strong>下一步</strong></label>
                  <div class="form-grid" style="margin-top:8px"><label class="field"><span>下一步内容</span><input v-model="draft.next" class="input" /></label><div class="field"><span>下次跟进日期</span><DatePicker v-model="draft.due" preset="followup" aria-label="下次跟进日期" /></div></div>
                </div>
                <div class="draft-card" style="padding:12px" v-if="draft.stockQty!==null">
                  <label class="checkline"><input v-model="selected.stock" type="checkbox" /><strong>库存变动 · 待书面确认</strong></label>
                  <label class="field" style="margin-top:8px"><span>登记到资源</span><select v-model="draft.resourceId" class="select"><option value="">选择关联资源</option><option v-for="resource in resourcesForDeal" :key="resource.id" :value="resource.id">{{ resource.supplierName }} · {{ resource.modelText || resource.model }}</option></select></label>
                  <div class="form-grid" style="margin-top:8px"><label class="field"><span>聊天中提及的剩余数量</span><input v-model.number="draft.stockQty" type="number" min="0" class="input" /></label><label class="field"><span>状态</span><div class="static-field"><span class="tag amber">待确认</span>未提供有效书面材料</div></label></div>
                </div>
                <div class="draft-card" style="padding:12px" v-if="draft.quoteAmount!==null">
                  <label class="checkline"><input v-model="selected.quote" type="checkbox" /><strong>报价记录 · 待书面确认</strong></label>
                  <div class="form-grid" style="margin-top:8px"><label class="field"><span>报价方向</span><select v-model="draft.quoteSide" class="select"><option value="upstream">上游报价</option><option value="customer">对客报价</option></select></label><label class="field"><span>报价金额（元）</span><input v-model.number="draft.quoteAmount" type="number" min="0" class="input" /></label><label class="field"><span>单位</span><input v-model="draft.quoteUnit" class="input" /></label></div>
                </div>
                <div class="draft-card" style="padding:12px" v-if="draft.intent">
                  <label class="checkline"><input v-model="selected.intent" type="checkbox" /><strong>意向事件</strong></label>
                  <div class="form-grid" style="margin-top:8px"><label class="field"><span>事项</span><select v-model="draft.intentType" class="select"><option>要报价</option><option>看机房</option><option>试机</option></select></label><label class="field"><span>状态</span><select v-model="draft.intentStatus" class="select"><option>提出</option><option>预约</option><option>已完成</option><option>已取消</option><option>客户取消</option></select></label></div>
                </div>
              </template>
            </template>
          </template>
          </template>
        </section>
      </div>

      <!-- 底部全局保存栏 -->
      <footer class="record-footer">
        <div class="footer-status">
          <span class="status-dot" :class="{ ready: Boolean(draft || matchPreview || batchSavedSummary || checkedBatchLeads.length) }"></span>
          <span class="drawer-save-meta">{{ footerMetaText }}</span>
        </div>

        <div v-if="batchSavedSummary" class="drawer-save-actions">
          <button class="btn" type="button" @click="continueNextBatch">继续筛下一个群</button>
          <button class="btn" type="button" @click="goMatchHallFromBatch">去撮合大厅细挑 →</button>
          <button class="btn btn-pri" type="button" @click="$emit('close')">完成关闭</button>
        </div>

        <div v-else-if="matchPreview" class="drawer-save-actions">
          <button class="btn" type="button" @click="continueNextRecord">继续录下一单</button>
          <button class="btn" type="button" @click="goMatchHall">去撮合大厅细挑 →</button>
          <button class="btn btn-pri" type="button" @click="$emit('close')">完成关闭</button>
        </div>

        <div v-else-if="entryMode === 'batch'" class="drawer-save-actions">
          <button v-if="batchResult || sourceText" class="btn" type="button" @click="resetToInput">清空重来</button>
          <button class="btn" type="button" @click="requestClose">取消</button>
          <button
            v-if="checkedBatchDemandCount > 0 && api.saveFishpondLeads"
            class="btn"
            type="button"
            title="把勾选的买方线索先放进「找客鱼塘」，聊响后再转正式需求，不污染正式需求全表"
            @click="saveCheckedDemandsToFishpond"
          >半熟买方先存鱼塘（{{ checkedBatchDemandCount }}）</button>
          <button
            class="btn btn-pri"
            type="button"
            :disabled="!checkedBatchLeads.length"
            @click="saveBatchLeads"
          >批量入库已勾选（{{ checkedBatchLeads.length }} 条） →</button>
        </div>

        <div v-else class="drawer-save-actions">
          <button v-if="entryMode === 'paste' && (draft || sourceText)" class="btn" type="button" @click="resetToInput">清空重来</button>
          <button class="btn" type="button" @click="requestClose">取消</button>

          <!-- 当场新建并回填（供新建商机页使用） -->
          <button
            v-if="quickPickOnly"
            class="btn btn-pri"
            type="button"
            :disabled="!canSaveCurrent"
            @click="saveAndPick"
          >保存并选入本单 →</button>

          <!-- 供需双边都有：支持直接立项与发报价 -->
          <template v-else-if="hasBothSidesToCreate">
            <button class="btn" type="button" @click="save(false)">仅入库保存</button>
            <button class="btn" type="button" @click="saveBothAndCreateDeal(false)">入库并直接立项</button>
            <button class="btn btn-pri" type="button" @click="saveBothAndCreateDeal(true)">入库立项并发报价 →</button>
          </template>

          <!-- 单边新录入（客户或机房，且非关联商机补充） -->
          <template v-else-if="isSingleSideNewCreate">
            <button class="btn" type="button" @click="save(false)">仅保存关闭</button>
            <button class="btn btn-pri" type="button" @click="saveAndShowMatches">保存并看匹配 →</button>
          </template>

          <!-- 其他场景（补到老记录 / 仅同步商机） -->
          <template v-else>
            <button class="btn btn-pri" type="button" :disabled="!draft" @click="save(false)">确认入库</button>
          </template>
        </div>
      </footer>
    </aside>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { DEMO, SPEC_DEMO, GROUP_DEMO, analyzeChat, detectGroupChatPaste, analyzeGroupChat, decodeChatFileBuffer, evaluateBatchResourcePriceTruth } from '../chatparse.js'
import {
  CUSTOMER_BRANDS, SERVER_BRANDS, PAYMENT_METHODS, DELIVERY_MODES,
  CLUSTER_NETWORK_TYPES, DEMAND_NETWORK_NEEDS, DEMAND_PAYMENT_PREFS, QUOTE_UNITS, getMergedBenchmarks,
  matchActiveDealFromPrivateChat, dateToday
} from '../data.js'
import RegionPicker from './RegionPicker.vue'
import PriceUnitConverter from './PriceUnitConverter.vue'
import DatePicker from './DatePicker.vue'
import ModelSpecPicker from './ModelSpecPicker.vue'

const PREFS_KEY = 'suanli_intake_prefs_v1'
const RECORD_DRAFT_KEY = '算力整合平台-v2.2:record-drawer-draft'
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000
const MODEL_CHIPS = ['H200 8卡', 'H100 8卡', 'H800 8卡', 'A100 8卡', 'RTX 4090 8卡', '昇腾 910B']

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  dealId: { type: String, default: '' },
  initialText: { type: String, default: '' },
  autoParse: { type: Boolean, default: false },
  initialMode: { type: String, default: 'paste' },
  initialManualTab: { type: String, default: 'demand' },
  quickPickOnly: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'saved', 'saved-and-match', 'deal-created', 'record-created', 'notify'])

function loadIntakePrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}
function saveIntakePrefs(patch) {
  try {
    const cur = loadIntakePrefs()
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...cur, ...patch }))
  } catch {}
}

const prefs = loadIntakePrefs()
const resolveInitialMode = () => {
  if (props.initialMode === 'manual') return 'manual'
  if (props.initialMode === 'batch') return 'batch'
  if (props.initialText && !props.dealId && detectGroupChatPaste(props.initialText)) return 'batch'
  return 'paste'
}
const entryMode = ref(resolveInitialMode())
const manualTab = ref(['demand', 'resource', 'both'].includes(props.initialManualTab) ? props.initialManualTab : 'demand')
const targetMode = ref('new')
const targetResourceId = ref('')
const targetDemandId = ref('')
const sourceText = ref(props.initialText || '')
const sourceGroup = ref(prefs.sourceGroup || '')
const manualSingleOverride = ref(false)
const dealId = ref(props.dealId)
const draft = ref(null)
const aiParsing = ref(false)
const parseSource = ref('')
const parseLatencyMs = ref(0)
const showDealLink = ref(Boolean(props.dealId))
const showConverter = ref(false)
const demandExtraOpen = ref(false)
const resourceExtraOpen = ref(false)
const textareaRef = ref(null)
const demandNameInputRef = ref(null)
const resourceNameInputRef = ref(null)

const budgetScope = ref(prefs.budgetScope === 'total' ? 'total' : 'single')
const unitBudgetInput = ref(null)
const matchPreview = ref(null)

// 群聊批量筛选状态
const batchResult = ref(null)
const batchLeads = ref([])
const batchParseSource = ref('')
const batchLatencyMs = ref(0)
const batchFilter = ref('all')
const showNoiseList = ref(false)
const expandedLeadId = ref('')
const batchSavedSummary = ref(null)
const txtFileInputRef = ref(null)
const batchDragOver = ref(false)

// 单条私聊精准认在谈老单快捷状态
const dismissedMatchedDeal = ref(false)
const matchedFollowUpNote = ref('')
const matchedFollowUpDate = ref('')
const aiFollowUpLoading = ref(false)

const selected = ref({ summary: true, next: true, stock: true, quote: true, intent: true, demand: true, resource: true })
const restorableDraft = ref(null)
let draftSaveTimer = null

const isBossRole = computed(() => props.state.role === 'boss')

const hasUnsavedInput = computed(() => {
  if (matchPreview.value || batchSavedSummary.value) return false
  if (String(sourceText.value || '').trim().length > 0) return true
  if (batchLeads.value.length > 0) return true
  const d = draft.value
  if (!d) return false
  if (String(d.summary || '').trim()) return true
  if (d.demand && (
    String(d.demand.customerName || '').trim()
    || String(d.demand.modelText || '').trim()
    || Number(d.demand.budget) > 0
    || Number(d.demand.machineCount) > 0
    || String(d.demand.purpose || '').trim()
  )) return true
  if (d.resource && (
    String(d.resource.supplierName || '').trim()
    || String(d.resource.modelText || '').trim()
    || Number(d.resource.quoteAmount) > 0
    || Number(d.resource.rentableMachines) > 0
  )) return true
  return false
})

const restorableDraftSummary = computed(() => {
  const rd = restorableDraft.value
  if (!rd) return ''
  if (rd.entryMode === 'batch') return `群聊文本 ${String(rd.sourceText || '').trim().length} 字`
  if (rd.entryMode === 'manual') {
    const name = rd.draft?.demand?.customerName || rd.draft?.resource?.supplierName || ''
    const model = rd.draft?.demand?.modelText || rd.draft?.resource?.modelText || ''
    return [name, model].filter(Boolean).join(' · ') || '手填表单'
  }
  const snippet = String(rd.sourceText || '').trim().slice(0, 18)
  return snippet ? `「${snippet}${String(rd.sourceText || '').trim().length > 18 ? '…' : ''}」` : '拆单草稿'
})

function loadSavedDraftFromStorage() {
  try {
    const raw = localStorage.getItem(RECORD_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    if (!parsed.savedAt || Date.now() - Number(parsed.savedAt) > DRAFT_TTL_MS) {
      localStorage.removeItem(RECORD_DRAFT_KEY)
      return null
    }
    const hasContent = Boolean(
      String(parsed.sourceText || '').trim()
      || parsed.draft?.demand?.customerName
      || parsed.draft?.demand?.modelText
      || parsed.draft?.resource?.supplierName
      || parsed.draft?.resource?.modelText
    )
    return hasContent ? parsed : null
  } catch {
    return null
  }
}

function saveDraftNow() {
  clearTimeout(draftSaveTimer)
  if (props.dealId || props.quickPickOnly || matchPreview.value || batchSavedSummary.value) return
  try {
    if (!hasUnsavedInput.value) {
      localStorage.removeItem(RECORD_DRAFT_KEY)
      return
    }
    const payload = {
      savedAt: Date.now(),
      entryMode: entryMode.value,
      manualTab: manualTab.value,
      sourceText: String(sourceText.value || '').slice(0, 30000),
      sourceGroup: String(sourceGroup.value || '').slice(0, 80),
      draft: entryMode.value === 'manual' && draft.value ? cloneJson(draft.value) : null
    }
    localStorage.setItem(RECORD_DRAFT_KEY, JSON.stringify(payload))
  } catch {}
}

function clearSavedDraft() {
  clearTimeout(draftSaveTimer)
  restorableDraft.value = null
  try { localStorage.removeItem(RECORD_DRAFT_KEY) } catch {}
}

function restoreSavedDraft() {
  const rd = restorableDraft.value
  if (!rd) return
  entryMode.value = ['paste', 'batch', 'manual'].includes(rd.entryMode) ? rd.entryMode : 'paste'
  if (['demand', 'resource', 'both'].includes(rd.manualTab)) manualTab.value = rd.manualTab
  sourceGroup.value = rd.sourceGroup || ''
  sourceText.value = rd.sourceText || ''
  if (entryMode.value === 'manual' && rd.draft) {
    draft.value = cloneJson(rd.draft)
    ensureManualDraft()
    syncUnitBudgetFromDraft()
  } else if (entryMode.value === 'paste' && sourceText.value.trim()) {
    prepare(true)
  } else if (entryMode.value === 'batch' && sourceText.value.trim()) {
    prepareBatch(true)
  }
  restorableDraft.value = null
  emit('notify', '已恢复上次未保存的录单草稿')
}

function discardSavedDraft() {
  clearSavedDraft()
  emit('notify', '已清理上次暂存草稿')
}

function requestClose() {
  if (hasUnsavedInput.value) {
    const confirmed = window.confirm('当前还有未入库的录单内容，确定要关闭吗？\n点「确定」将先帮你暂存草稿再关闭（下次打开可一键恢复）；点「取消」继续编辑。')
    if (!confirmed) return
    saveDraftNow()
  }
  emit('close')
}

defineExpose({ requestClose })

function makeBlankDemand() {
  const p = loadIntakePrefs()
  return {
    customerName: '',
    source: '手动',
    intermediaryId: '',
    customerBrand: '',
    modelText: '',
    model: '',
    machineCount: null,
    totalCards: null,
    rentMonths: null,
    budget: null,
    budgetPeriod: '月',
    budgetTaxIncluded: (p.priceMode || '含税') !== '未税',
    region: p.region || props.state.settings?.defaultRegion || '',
    networkNeed: '待确认',
    invoiceRequirement: p.invoiceRequirement || '专票',
    paymentPreference: '待确认',
    purpose: '',
    contacts: [{ name: '', phone: '', wechat: '', preferredChannel: '微信' }],
    status: '待核验'
  }
}

function makeBlankResource() {
  const p = loadIntakePrefs()
  return {
    supplierName: '',
    sourceTier: '一手直签',
    machineBrand: '',
    modelText: '',
    model: '',
    vram: '',
    cardsPerMachine: 8,
    rentableMachines: null,
    stockQty: null,
    region: p.region || props.state.settings?.defaultRegion || '',
    quoteAmount: null,
    quoteUnit: p.quoteUnit || '元 / 台 / 月',
    priceMode: p.priceMode || '含税',
    taxRate: null,
    invoiceType: p.invoiceType || '专票',
    deliveryMode: '待确认',
    clusterNetwork: '待确认',
    paymentMethod: '待确认',
    rentTerm: '',
    validUntil: '',
    trialSupported: false,
    feeInclusions: { electricityIncluded: false, bandwidthIncluded: false },
    machineSpec: { cpu: '', memory: '', storage: '', bandwidth: '' },
    contacts: [{ name: '', phone: '', wechat: '' }]
  }
}

function ensureManualDraft() {
  if (!draft.value) {
    draft.value = {
      summary: '', next: '', due: '', stockQty: null, quoteAmount: null, quoteUnit: '元 / 台 / 月',
      intent: false, intentType: '要报价', intentStatus: '提出',
      demand: null, resource: null, resourceId: '', quoteSide: 'upstream'
    }
  }
  if ((manualTab.value === 'demand' || manualTab.value === 'both') && !draft.value.demand) {
    draft.value.demand = makeBlankDemand()
  }
  if ((manualTab.value === 'resource' || manualTab.value === 'both') && !draft.value.resource) {
    draft.value.resource = makeBlankResource()
  }
  selected.value.demand = manualTab.value === 'demand' || manualTab.value === 'both'
  selected.value.resource = manualTab.value === 'resource' || manualTab.value === 'both'
}

function syncUnitBudgetFromDraft() {
  const b = Number(draft.value?.demand?.budget)
  if (!Number.isFinite(b) || b <= 0) {
    unitBudgetInput.value = null
    return
  }
  const machines = Math.max(1, Number(draft.value?.demand?.machineCount) || 1)
  unitBudgetInput.value = Math.round(b / machines)
}

function switchEntryMode(mode, explicitSingle = false) {
  if (mode === 'paste' && explicitSingle && entryMode.value === 'batch' && sourceText.value.trim()) {
    manualSingleOverride.value = true
  }
  entryMode.value = mode
  matchPreview.value = null
  batchSavedSummary.value = null
  if (mode === 'manual') {
    targetMode.value = 'new'
    ensureManualDraft()
    nextTick(() => {
      if (manualTab.value === 'resource') resourceNameInputRef.value?.focus()
      else demandNameInputRef.value?.focus()
    })
  } else {
    nextTick(() => textareaRef.value?.focus())
  }
}

function setManualTab(tab) {
  manualTab.value = tab
  ensureManualDraft()
  nextTick(() => {
    if (tab === 'resource') resourceNameInputRef.value?.focus()
    else demandNameInputRef.value?.focus()
  })
}

watch(() => [props.initialMode, props.initialManualTab], ([m, t]) => {
  entryMode.value = m === 'manual' ? 'manual' : (m === 'batch' ? 'batch' : (props.initialText && !props.dealId && detectGroupChatPaste(props.initialText) ? 'batch' : 'paste'))
  manualTab.value = ['demand', 'resource', 'both'].includes(t) ? t : 'demand'
  if (entryMode.value === 'manual') ensureManualDraft()
}, { immediate: true })

watch(sourceText, (next, prev) => {
  if (next !== prev) manualSingleOverride.value = false
})

const headerTitle = computed(() => {
  if (batchSavedSummary.value) return '批量入库完成 · 商机配对'
  if (matchPreview.value) return '入库成功 · 智能配货'
  if (entryMode.value === 'batch') return '群聊批量筛线索'
  if (entryMode.value === 'manual') {
    if (manualTab.value === 'resource') return '录新机房货源'
    if (manualTab.value === 'both') return '供需一起录单'
    return '录新客户需求'
  }
  return '万能录单'
})
const headerSubtitle = computed(() => {
  if (batchSavedSummary.value) return '刚入库的群线索已自动和库内供需做完碰撞，有合适组合可直接开谈'
  if (matchPreview.value) return '同屏直接挑最合适的供需立项，不用再切页面'
  if (entryMode.value === 'batch') return '一次贴入微信/QQ群多条记录，自动滤除闲聊、拆成独立卡片并防重'
  if (entryMode.value === 'manual') return '核心 5 项直出，填完直接看匹配或立项'
  return '贴一段微信聊天或机房配置表，也可右上角切换群聊批量筛或直接手填'
})

const visibleIntermediaries = computed(() => (props.state.intermediaries || []).filter(i => !props.state.settings?.hideDemo || !i.isDemo))
const activeDeal = computed(() => props.state.deals.find(d => d.id === dealId.value))
const resourcesForDeal = computed(() => {
  const deal = activeDeal.value
  const ids = new Set([deal?.primaryResourceId, ...(deal?.candidateResourceIds || [])].filter(Boolean))
  return props.state.resources.filter(r => !ids.size || ids.has(r.id))
})
const duplicateDemandDrafts = computed(() => (targetMode.value === 'new' && draft.value?.demand && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('demand', draft.value.demand, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
const duplicateResourceDrafts = computed(() => (targetMode.value === 'new' && draft.value?.resource && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('resource', draft.value.resource, { hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])

const demandExtraCount = computed(() => {
  const d = draft.value?.demand
  if (!d) return 0
  return [
    d.rentMonths,
    d.region && (typeof d.region === 'string' ? d.region : (d.region.province || d.region.city || d.region.label)),
    d.customerBrand,
    d.purpose,
    d.networkNeed && d.networkNeed !== '待确认' ? d.networkNeed : '',
    d.paymentPreference && d.paymentPreference !== '待确认' ? d.paymentPreference : ''
  ].filter(Boolean).length
})

const resourceExtraCount = computed(() => {
  const r = draft.value?.resource
  if (!r) return 0
  return [
    r.region && (typeof r.region === 'string' ? r.region : (r.region.province || r.region.city || r.region.label)),
    r.model,
    r.machineBrand,
    r.paymentMethod && r.paymentMethod !== '待确认' ? r.paymentMethod : '',
    r.clusterNetwork && r.clusterNetwork !== '待确认' ? r.clusterNetwork : '',
    r.machineSpec?.cpu,
    r.machineSpec?.memory,
    r.machineSpec?.storage,
    r.machineSpec?.bandwidth
  ].filter(Boolean).length
})

const hasBothSidesToCreate = computed(() => (
  (entryMode.value === 'manual' ? manualTab.value === 'both' : targetMode.value === 'new')
  && Boolean(selected.value.demand && draft.value?.demand)
  && Boolean(selected.value.resource && draft.value?.resource)
))

const isSingleSideNewCreate = computed(() => (
  (entryMode.value === 'manual' || targetMode.value === 'new')
  && !dealId.value
  && !hasBothSidesToCreate.value
  && Boolean((selected.value.demand && draft.value?.demand) || (selected.value.resource && draft.value?.resource))
))

const canSaveCurrent = computed(() => {
  if (!draft.value) return false
  if (manualTab.value === 'demand' || (selected.value.demand && draft.value.demand)) return Boolean(String(draft.value.demand?.customerName || '').trim())
  if (manualTab.value === 'resource' || (selected.value.resource && draft.value.resource)) return Boolean(String(draft.value.resource?.supplierName || '').trim())
  return false
})

const checkedBatchLeads = computed(() => batchLeads.value.filter(l => l.checked))

const footerMetaText = computed(() => {
  if (batchSavedSummary.value) return `已批量入库，筛出 ${batchSavedSummary.value.pairs.length} 组可立项配对`
  if (matchPreview.value) return `已入库，已为你找出 ${matchRecommendations.value.length} 条推荐匹配`
  if (entryMode.value === 'batch') {
    if (!batchResult.value) return '左侧粘贴多条群聊记录，点「智能筛群聊线索」或「本地秒筛」'
    if (!checkedBatchLeads.value.length) return '请勾选至少 1 条需要入库的线索卡片'
    const updCount = checkedBatchLeads.value.filter(l => l.saveAction === 'update' && l.dupTargetId).length
    const newCount = checkedBatchLeads.value.length - updCount
    return updCount > 0
      ? `已选 ${checkedBatchLeads.value.length} 条（新入库 ${newCount} · 更新老记录 ${updCount}）`
      : `已选 ${checkedBatchLeads.value.length} 条新线索待入库`
  }
  if (!draft.value) return '左侧拆单或右上角切换「直接手填」后即可保存'
  if (entryMode.value === 'paste' && targetMode.value === 'resource') return '将增量补到所选老货源'
  if (entryMode.value === 'paste' && targetMode.value === 'demand') return '将增量补到所选老需求'
  const parts = []
  if (selected.value.demand && draft.value?.demand) parts.push('客户需求')
  if (selected.value.resource && draft.value?.resource) parts.push('机房货源')
  if (dealId.value) parts.push('商机同步')
  return parts.length ? `即将保存：${parts.join(' + ')}` : '未勾选入库项'
})

// 型号推断默认单机卡数 & 台/卡双向联动
function inferCardsPerMachine(modelText) {
  const text = String(modelText || '')
  if (/(?:单卡|1卡|1x)/i.test(text)) return 1
  if (/(?:2卡|双卡|2x)/i.test(text)) return 2
  if (/(?:4卡|四卡|4x)/i.test(text)) return 4
  return 8
}
const mergedBenchmarks = computed(() => getMergedBenchmarks(props.state.settings?.specBenchmarks))

function onDemandModelPicked({ modelText, spec, cardsPerMachine }) {
  if (!draft.value?.demand) return
  if (modelText !== undefined) draft.value.demand.modelText = modelText
  if (spec) {
    draft.value.demand.category = spec.category || 'GPU'
    draft.value.demand.brand = spec.brand || ''
    draft.value.demand.productLine = spec.productLine || ''
    draft.value.demand.model = spec.model || ''
    if (!draft.value.demand.customerBrand) draft.value.demand.customerBrand = spec.brand || ''
  }
  const c = Number(cardsPerMachine) || inferCardsPerMachine(draft.value.demand.modelText)
  draft.value.demand.cardsPerMachine = c
  const mc = Number(draft.value.demand.machineCount)
  if (mc > 0) draft.value.demand.totalCards = mc * c
}

function onResourceModelPicked({ modelText, spec, cardsPerMachine }) {
  if (!draft.value?.resource) return
  if (modelText !== undefined) draft.value.resource.modelText = modelText
  if (spec) {
    draft.value.resource.category = spec.category || 'GPU'
    draft.value.resource.brand = spec.brand || ''
    draft.value.resource.productLine = spec.productLine || ''
    draft.value.resource.model = spec.model || ''
    if (spec.vramGb) draft.value.resource.vram = `${spec.vramGb}G`
  }
  draft.value.resource.cardsPerMachine = Number(cardsPerMachine) || inferCardsPerMachine(draft.value.resource.modelText)
}

function pickDemandModelChip(chip) {
  onDemandModelPicked({ modelText: chip, spec: null, cardsPerMachine: inferCardsPerModelText(chip) })
}
function pickResourceModelChip(chip) {
  onResourceModelPicked({ modelText: chip, spec: null, cardsPerMachine: inferCardsFromModelText(chip) })
}
function onDemandMachinesInput(raw) {
  if (!draft.value?.demand) return
  const num = raw === '' ? null : Math.max(0, Number(raw) || 0)
  draft.value.demand.machineCount = num
  if (num > 0) {
    draft.value.demand.totalCards = num * inferCardsPerMachine(draft.value.demand.modelText)
    if (budgetScope.value === 'single' && Number(unitBudgetInput.value) > 0) {
      draft.value.demand.budget = Math.round(Number(unitBudgetInput.value) * num)
      draft.value.demand.budgetPeriod = '月'
    }
  } else if (num === null) {
    draft.value.demand.totalCards = null
  }
}
function onDemandCardsInput(raw) {
  if (!draft.value?.demand) return
  const num = raw === '' ? null : Math.max(0, Number(raw) || 0)
  draft.value.demand.totalCards = num
  if (num > 0) {
    const unitCards = inferCardsPerMachine(draft.value.demand.modelText)
    const machines = Math.max(1, Math.ceil(num / unitCards))
    draft.value.demand.machineCount = machines
    if (budgetScope.value === 'single' && Number(unitBudgetInput.value) > 0) {
      draft.value.demand.budget = Math.round(Number(unitBudgetInput.value) * machines)
      draft.value.demand.budgetPeriod = '月'
    }
  } else if (num === null) {
    draft.value.demand.machineCount = null
  }
}

// 预算单台 / 整单口径切换
function switchBudgetScope(scope) {
  budgetScope.value = scope
  saveIntakePrefs({ budgetScope: scope })
  if (scope === 'single') {
    syncUnitBudgetFromDraft()
  }
}
function onUnitBudgetInput(raw) {
  const num = raw === '' ? null : Math.max(0, Number(raw) || 0)
  unitBudgetInput.value = num
  if (!draft.value?.demand) return
  if (num === null || num <= 0) {
    draft.value.demand.budget = num
    return
  }
  const machines = Math.max(1, Number(draft.value.demand.machineCount) || 1)
  draft.value.demand.budgetPeriod = '月'
  draft.value.demand.budget = Math.round(num * machines)
}
function onTotalBudgetInput(raw) {
  if (!draft.value?.demand) return
  const num = raw === '' ? null : Math.max(0, Number(raw) || 0)
  draft.value.demand.budgetPeriod = '月'
  draft.value.demand.budget = num
  syncUnitBudgetFromDraft()
}
const budgetConversionHint = computed(() => {
  const d = draft.value?.demand
  if (!d) return ''
  const machines = Math.max(1, Number(d.machineCount) || 1)
  const total = Number(d.budget)
  if (!Number.isFinite(total) || total <= 0) return ''
  if (budgetScope.value === 'single') {
    return machines > 1 ? `按 ${machines} 台折算，整单月预算 ¥${total.toLocaleString('zh-CN')}/月` : `整单月预算 ¥${total.toLocaleString('zh-CN')}/月`
  }
  const per = Math.round(total / machines)
  return machines > 1 ? `按 ${machines} 台折合单台约 ¥${per.toLocaleString('zh-CN')}/台/月` : ''
})

function switchToBackfill(mode, id) {
  entryMode.value = 'paste'
  targetMode.value = mode
  if (mode === 'demand') targetDemandId.value = id
  else targetResourceId.value = id
  emit('notify', '已切换为补充老记录，可核对后直接保存')
}

function resetToInput() {
  clearSavedDraft()
  sourceText.value = ''
  manualSingleOverride.value = false
  draft.value = null
  parseSource.value = ''
  parseLatencyMs.value = 0
  demandExtraOpen.value = false
  resourceExtraOpen.value = false
  unitBudgetInput.value = null
  matchPreview.value = null
  batchResult.value = null
  batchLeads.value = []
  batchParseSource.value = ''
  batchLatencyMs.value = 0
  batchFilter.value = 'all'
  showNoiseList.value = false
  expandedLeadId.value = ''
  batchSavedSummary.value = null
  if (entryMode.value === 'manual') ensureManualDraft()
  else nextTick(() => textareaRef.value?.focus())
}

function clearSourceText() {
  sourceText.value = ''
  if (entryMode.value === 'batch') {
    batchResult.value = null
    batchLeads.value = []
    expandedLeadId.value = ''
    showNoiseList.value = false
  }
}

function loadGroupDemo() {
  entryMode.value = 'batch'
  manualSingleOverride.value = false
  sourceText.value = GROUP_DEMO
  prepareBatch(false)
}

function onMainParseTrigger() {
  if (!sourceText.value.trim()) {
    emit('notify', entryMode.value === 'batch' ? '请先在左侧粘贴群聊记录' : '请先在左侧粘贴沟通内容或参数表')
    return
  }
  if (entryMode.value === 'batch') {
    smartBatchParse()
    return
  }
  if (!dealId.value && targetMode.value === 'new' && !manualSingleOverride.value && detectGroupChatPaste(sourceText.value)) {
    entryMode.value = 'batch'
    smartBatchParse()
    return
  }
  smartParse()
}

watch(() => props.dealId, value => {
  dealId.value = value || ''
  if (value) {
    showDealLink.value = true
    if (entryMode.value === 'batch') entryMode.value = 'paste'
  }
})
watch(() => props.initialText, value => {
  if (value) {
    sourceText.value = value
    if (!props.dealId && detectGroupChatPaste(value)) {
      entryMode.value = 'batch'
    }
    if (props.autoParse) onMainParseTrigger()
  }
})
onMounted(() => {
  if (!props.dealId && !props.quickPickOnly) {
    const saved = loadSavedDraftFromStorage()
    if (saved) {
      const initTrim = String(props.initialText || '').trim()
      const savedTrim = String(saved.sourceText || '').trim()
      if (!initTrim || initTrim !== savedTrim) {
        restorableDraft.value = saved
      }
    }
  }
  if (props.initialText && props.autoParse) {
    onMainParseTrigger()
  } else if (entryMode.value === 'manual') {
    ensureManualDraft()
    nextTick(() => {
      if (manualTab.value === 'resource') resourceNameInputRef.value?.focus()
      else demandNameInputRef.value?.focus()
    })
  } else {
    nextTick(() => textareaRef.value?.focus())
  }
})

watch(
  [entryMode, manualTab, sourceText, sourceGroup, draft],
  () => {
    if (props.dealId || props.quickPickOnly || matchPreview.value || batchSavedSummary.value) return
    // 若用户正在查看"上次草稿"恢复条且尚未主动编辑（或仅由初始剪贴板填入），不覆盖旧草稿
    if (restorableDraft.value && String(sourceText.value || '').trim() === String(props.initialText || '').trim()) {
      return
    }
    if (hasUnsavedInput.value && restorableDraft.value) {
      restorableDraft.value = null
    }
    clearTimeout(draftSaveTimer)
    draftSaveTimer = setTimeout(() => saveDraftNow(), 300)
  },
  { deep: true }
)

onUnmounted(() => {
  clearTimeout(draftSaveTimer)
})

async function pasteAndPrepare() {
  try {
    const text = (await navigator.clipboard?.readText()) || ''
    if (!text.trim()) {
      emit('notify', '剪贴板里暂时没有文本，请先复制后再试')
      return
    }
    sourceText.value = text
    onMainParseTrigger()
  } catch {
    emit('notify', '浏览器未授权读取剪贴板，请直接 Ctrl+V 粘贴到文本框')
  }
}

function prepare(isFallback = false) {
  if (!sourceText.value.trim()) { emit('notify', '请先在左侧粘贴沟通内容或参数表'); return }
  if (!isFallback && !dealId.value && targetMode.value === 'new' && !manualSingleOverride.value && detectGroupChatPaste(sourceText.value)) {
    entryMode.value = 'batch'
    prepareBatch(false)
    return
  }
  const parsed = analyzeChat(sourceText.value)
  draft.value = {
    ...parsed,
    demand: parsed.demandDraft ? cloneJson(parsed.demandDraft) : null,
    resource: parsed.resourceDraft ? cloneJson(parsed.resourceDraft) : null,
    resourceId: resourcesForDeal.value[0]?.id || '',
    quoteSide: 'upstream',
    intentStatus: '提出'
  }
  syncUnitBudgetFromDraft()
  selected.value = { summary: true, next: Boolean(parsed.next || parsed.due), stock: Boolean(parsed.stockQty), quote: Boolean(parsed.quoteAmount), intent: parsed.intent, demand: Boolean(parsed.demandDraft), resource: Boolean(parsed.resourceDraft) }
  parseSource.value = 'local'
  parseLatencyMs.value = 0
  if (!isFallback && !parsed.demandDraft && !parsed.resourceDraft && !dealId.value) {
    emit('notify', '未识别到明显算力参数，可调整原文后重试或切到「直接手填」')
  }
}

async function smartParse() {
  if (!sourceText.value.trim()) { emit('notify', '请先在左侧粘贴沟通内容或参数表'); return }
  aiParsing.value = true
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'parse', input: sourceText.value.trim() })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      prepare(true)
      emit('notify', res.status === 400 ? '未配置 AI Key，已自动使用本地规则拆单' : (payload.error || 'AI 暂不可用，已自动切换本地规则拆单'))
      return
    }
    const base = analyzeChat(sourceText.value)
    const aiData = payload.data || {}
    let demandObj = base.demandDraft ? cloneJson(base.demandDraft) : null
    if (aiData.demand && typeof aiData.demand === 'object') {
      const d = aiData.demand
      const contacts = (d.contactName || d.contactPhone || d.contactWechat)
        ? [{ name: d.contactName || '客户联系人', phone: d.contactPhone || '', wechat: d.contactWechat || '', preferredChannel: '微信' }]
        : (demandObj?.contacts || [])
      demandObj = {
        customerName: d.customerName || demandObj?.customerName || '',
        source: 'AI解析',
        customerBrand: d.customerBrand || demandObj?.customerBrand || '',
        modelText: d.modelText || d.model || demandObj?.modelText || '',
        model: d.model || demandObj?.model || '',
        machineCount: d.machineCount ?? demandObj?.machineCount ?? null,
        totalCards: d.totalCards ?? demandObj?.totalCards ?? null,
        rentMonths: d.rentMonths ?? demandObj?.rentMonths ?? null,
        budget: d.budget ?? demandObj?.budget ?? null,
        budgetPeriod: d.budgetPeriod || demandObj?.budgetPeriod || '月',
        budgetTaxIncluded: typeof d.budgetTaxIncluded === 'boolean' ? d.budgetTaxIncluded : (demandObj?.budgetTaxIncluded ?? true),
        region: d.region || demandObj?.region || '',
        networkNeed: d.networkNeed || demandObj?.networkNeed || '待确认',
        invoiceRequirement: d.invoiceRequirement || demandObj?.invoiceRequirement || '不限',
        paymentPreference: d.paymentPreference || demandObj?.paymentPreference || '待确认',
        purpose: d.purpose || demandObj?.purpose || '',
        contacts,
        status: '待核验'
      }
    }
    let resourceObj = base.resourceDraft ? cloneJson(base.resourceDraft) : null
    if (aiData.resource && typeof aiData.resource === 'object') {
      const r = aiData.resource
      const contacts = (r.contactName || r.contactPhone || r.contactWechat)
        ? [{ name: r.contactName || '供应方联系人', phone: r.contactPhone || '', wechat: r.contactWechat || '' }]
        : (resourceObj?.contacts || [])
      resourceObj = {
        supplierName: r.supplierName || resourceObj?.supplierName || '',
        machineBrand: r.machineBrand || resourceObj?.machineBrand || '',
        modelText: r.modelText || r.model || resourceObj?.modelText || '',
        model: r.model || resourceObj?.model || '',
        vram: r.vram || resourceObj?.vram || '',
        cardsPerMachine: r.cardsPerMachine ?? resourceObj?.cardsPerMachine ?? 8,
        rentableMachines: r.rentableMachines ?? resourceObj?.rentableMachines ?? null,
        stockQty: r.stockQty ?? r.rentableMachines ?? resourceObj?.stockQty ?? null,
        region: r.region || resourceObj?.region || '',
        quoteAmount: r.quoteAmount ?? resourceObj?.quoteAmount ?? null,
        quoteUnit: r.quoteUnit || resourceObj?.quoteUnit || '元 / 台 / 月',
        priceMode: r.priceMode || resourceObj?.priceMode || '含税',
        taxRate: r.taxRate ?? resourceObj?.taxRate ?? null,
        invoiceType: r.invoiceType || resourceObj?.invoiceType || '专票',
        deliveryMode: r.deliveryMode || resourceObj?.deliveryMode || '待确认',
        clusterNetwork: r.clusterNetwork || resourceObj?.clusterNetwork || '待确认',
        paymentMethod: r.paymentMethod || resourceObj?.paymentMethod || '待确认',
        rentTerm: r.rentTerm || resourceObj?.rentTerm || '',
        trialSupported: Boolean(r.trialSupported ?? resourceObj?.trialSupported),
        feeInclusions: {
          electricityIncluded: Boolean(r.electricityIncluded ?? resourceObj?.feeInclusions?.electricityIncluded),
          bandwidthIncluded: Boolean(r.bandwidthIncluded ?? resourceObj?.feeInclusions?.bandwidthIncluded)
        },
        machineSpec: {
          cpu: r.cpu || resourceObj?.machineSpec?.cpu || '',
          memory: r.memory || resourceObj?.machineSpec?.memory || '',
          storage: r.storage || resourceObj?.machineSpec?.storage || '',
          bandwidth: r.bandwidth || resourceObj?.machineSpec?.bandwidth || ''
        },
        contacts
      }
    }
    draft.value = {
      ...base,
      demand: demandObj,
      resource: resourceObj,
      resourceId: resourcesForDeal.value[0]?.id || '',
      quoteSide: 'upstream',
      intentStatus: '提出'
    }
    syncUnitBudgetFromDraft()
    selected.value = {
      summary: true,
      next: Boolean(base.next || base.due),
      stock: Boolean(base.stockQty),
      quote: Boolean(base.quoteAmount || resourceObj?.quoteAmount),
      intent: base.intent,
      demand: Boolean(demandObj),
      resource: Boolean(resourceObj)
    }
    parseSource.value = 'ai'
    parseLatencyMs.value = Number(payload.latencyMs) || 0
    emit('notify', `DeepSeek AI 拆单完成（${payload.latencyMs || 0}ms），请在右侧对照核对`)
  } catch {
    prepare(true)
    emit('notify', '网络暂不可用，已自动切换本地规则拆单')
  } finally {
    aiParsing.value = false
  }
}

function mergeIntoResource() {
  if (!targetResourceId.value) { emit('notify', '请先选择要补充的老货源'); return false }
  if (!draft.value?.resource) { emit('notify', '没有可补充的货源字段'); return false }
  const old = props.state.resources.find(r => r.id === targetResourceId.value)
  if (!old) return false
  const patch = cloneJson(draft.value.resource)
  const merged = cloneJson(old)
  if (patch.model) merged.model = patch.model
  if (patch.category) merged.category = patch.category
  if (patch.brand) merged.brand = patch.brand
  if (patch.productLine) merged.productLine = patch.productLine
  if (patch.vram) merged.vram = patch.vram
  if (patch.paymentMethod && patch.paymentMethod !== '待确认') merged.paymentMethod = patch.paymentMethod
  if (patch.deliveryMode && patch.deliveryMode !== '待确认') merged.deliveryMode = patch.deliveryMode
  if (patch.clusterNetwork && patch.clusterNetwork !== '待确认') merged.clusterNetwork = patch.clusterNetwork
  if (patch.minRentalUnit) merged.minRentalUnit = patch.minRentalUnit
  if (patch.rentTerm) merged.rentTerm = patch.rentTerm
  if (patch.trialSupported) merged.trialSupported = true
  if (patch.siteVisitAllowed) merged.siteVisitAllowed = true
  merged.machineSpec = { ...(merged.machineSpec || {}) }
  Object.entries(patch.machineSpec || {}).forEach(([k, v]) => { if (v) merged.machineSpec[k] = v })
  merged.feeInclusions = { ...(merged.feeInclusions || {}) }
  if (patch.feeInclusions?.electricityIncluded) merged.feeInclusions.electricityIncluded = true
  if (patch.feeInclusions?.bandwidthIncluded) merged.feeInclusions.bandwidthIncluded = true
  if (patch.feeInclusions?.idleNoCharge) merged.feeInclusions.idleNoCharge = true
  if (patch.feeInclusions?.note) merged.feeInclusions.note = patch.feeInclusions.note
  if (patch.quoteAmount > 0) {
    const nowIso = new Date().toISOString()
    merged.quotes = cloneJson(merged.quotes || [])
    merged.quotes.forEach(q => { if (!q.supersededAt && q.status !== '已过期') { q.status = '已被新版本取代'; q.supersededAt = nowIso } })
    const maxVer = merged.quotes.reduce((m, q) => Math.max(m, Number(q.version) || 0), 0)
    merged.quotes.push({
      id: props.api.makeId('quote_'),
      amount: Number(patch.quoteAmount),
      unit: patch.quoteUnit || '元 / 台 / 月',
      priceMode: patch.priceMode || '含税',
      taxRate: patch.taxRate ?? (props.state.taxConfig.defaults.serverRental ?? 13),
      invoiceType: patch.invoiceType || '待补',
      sourceType: '人工确认',
      validUntil: patch.validUntil || '',
      version: maxVer + 1,
      status: '草稿',
      createdAt: nowIso
    })
  }
  props.api.saveResource(merged)
  return true
}

function mergeIntoDemand() {
  if (!targetDemandId.value) { emit('notify', '请先选择要补充的老需求'); return false }
  if (!draft.value?.demand) { emit('notify', '没有可补充的需求字段'); return false }
  const old = props.state.demands.find(d => d.id === targetDemandId.value)
  if (!old) return false
  const patch = cloneJson(draft.value.demand)
  const merged = cloneJson(old)
  if (patch.purpose) merged.purpose = patch.purpose
  if (patch.networkNeed && patch.networkNeed !== '待确认') merged.networkNeed = patch.networkNeed
  if (patch.paymentPreference && patch.paymentPreference !== '待确认') merged.paymentPreference = patch.paymentPreference
  if (patch.machineCount) merged.machineCount = patch.machineCount
  if (patch.totalCards) merged.totalCards = patch.totalCards
  if (patch.rentMonths) merged.rentMonths = patch.rentMonths
  if (patch.budget) merged.budget = patch.budget
  if (patch.invoiceRequirement && patch.invoiceRequirement !== '不限') merged.invoiceRequirement = patch.invoiceRequirement
  props.api.saveDemand(merged)
  return true
}

function cleanContacts(list) {
  return (list || []).filter(c => c && (String(c.phone || '').trim() || String(c.wechat || '').trim() || (String(c.name || '').trim() && c.name !== '联系人')))
}

function persistNewEntities() {
  const changes = []
  let savedDemand = null
  let savedResource = null

  const wantDemand = Boolean(selected.value.demand && draft.value?.demand && (entryMode.value === 'paste' || manualTab.value === 'demand' || manualTab.value === 'both'))
  const wantResource = Boolean(selected.value.resource && draft.value?.resource && (entryMode.value === 'paste' || manualTab.value === 'resource' || manualTab.value === 'both'))

  if (wantDemand && !String(draft.value.demand.customerName || '').trim()) {
    throw new Error('请填写客户名称')
  }
  if (wantResource && !String(draft.value.resource.supplierName || '').trim()) {
    throw new Error('请填写机房 / 供应方名称')
  }

  if (wantDemand) {
    const dPayload = cloneJson(draft.value.demand)
    dPayload.contacts = cleanContacts(dPayload.contacts)
    savedDemand = props.api.saveDemand({ ...dPayload, isDemo: false, status: '待核验' })
    changes.push('新客户需求')
    saveIntakePrefs({
      invoiceRequirement: dPayload.invoiceRequirement || '专票',
      budgetScope: budgetScope.value,
      ...(dPayload.region ? { region: dPayload.region } : {})
    })
  }

  if (wantResource) {
    const r = cloneJson(draft.value.resource)
    r.contacts = cleanContacts(r.contacts)
    const quotes = Number(r.quoteAmount) > 0 ? [{
      id: props.api.makeId('quote_'),
      amount: Number(r.quoteAmount),
      unit: r.quoteUnit || '元 / 台 / 月',
      priceMode: r.priceMode || '含税',
      taxRate: r.taxRate ?? (props.state.taxConfig.defaults.serverRental ?? 13),
      invoiceType: r.invoiceType || '待补',
      sourceType: '人工确认',
      validUntil: r.validUntil || '',
      version: 1,
      status: '草稿',
      createdAt: new Date().toISOString()
    }] : []
    const stockQty = r.stockQty ?? r.rentableMachines ?? 0
    const rentableMachines = r.rentableMachines
    const cardsPerMachine = Math.max(1, Number(r.cardsPerMachine) || 8)
    const rentableCards = rentableMachines > 0 ? rentableMachines * cardsPerMachine : 0
    const quoteUnit = r.quoteUnit || '元 / 台 / 月'
    const invoiceType = r.invoiceType || '专票'
    const priceMode = r.priceMode || '含税'
    delete r.quoteAmount; delete r.quoteUnit; delete r.stockQty; delete r.priceMode; delete r.taxRate; delete r.validUntil
    savedResource = props.api.saveResource({
      ...r,
      rentableCards,
      listingStatus: '上架',
      stock: { qty: Number(stockQty) || 0, confirmedAt: '', validUntil: '', note: entryMode.value === 'manual' ? '手动建档，待书面确认' : '参数/聊天导入，待书面确认', status: '' },
      stockConfirmMethod: '待确认',
      quotes,
      isDemo: false
    })
    changes.push('新机房货源')
    saveIntakePrefs({
      quoteUnit,
      invoiceType,
      priceMode,
      ...(r.region ? { region: r.region } : {})
    })
  }

  return { changes, savedDemand, savedResource }
}

function save(goMatch = false) {
  try {
    if (entryMode.value === 'paste' && targetMode.value === 'resource') {
      if (mergeIntoResource()) { clearSavedDraft(); emit('saved', '已将解析字段补充到所选老货源') }
      return
    }
    if (entryMode.value === 'paste' && targetMode.value === 'demand') {
      if (mergeIntoDemand()) { clearSavedDraft(); emit('saved', '已将解析字段补充到所选老需求') }
      return
    }

    const { changes, savedDemand, savedResource } = persistNewEntities()
    const entityId = dealId.value
    if (entityId) {
      if (selected.value.summary && draft.value.summary.trim()) {
        props.api.addFollowUp('deal', entityId, { content: draft.value.summary, channel: '聊天整理', nextFollowUpAt: selected.value.next ? draft.value.due : '', by: activeDeal.value?.owner || '', origin: 'chat整理·已确认' })
        changes.push('跟进')
      }
      if (selected.value.next && (draft.value.next || draft.value.due)) props.api.saveDeal({ ...cloneJson(activeDeal.value), nextStep: draft.value.next || activeDeal.value.nextStep, nextStepDue: draft.value.due || activeDeal.value.nextStepDue })
      if (selected.value.stock && draft.value.stockQty !== null && draft.value.resourceId) {
        const resource = props.state.resources.find(r => r.id === draft.value.resourceId)
        props.api.saveResource({ ...cloneJson(resource), stock: { ...resource.stock, qty: Number(draft.value.stockQty), confirmedAt: '', sourceType: '人工确认', note: '聊天口述库存，待书面确认' }, stockConfirmMethod: '口头确认' })
        changes.push('库存待确认')
      }
      if (selected.value.quote && draft.value.quoteAmount) {
        props.api.saveQuote(entityId, draft.value.quoteSide, { amount: Number(draft.value.quoteAmount), unit: draft.value.quoteUnit || '待补', priceMode: '含税', sourceType: '人工确认', taxRate: null, invoiceType: '待补', validUntil: '', changeReason: '聊天整理，待补书面依据' })
        changes.push('报价待书面')
      }
      if (selected.value.intent && draft.value.intent) {
        const event = { id: props.api.makeId('intent_'), type: draft.value.intentType, status: draft.value.intentStatus, createdAt: new Date().toISOString(), origin: 'chat整理·已确认', note: '聊天整理草稿，经人工确认' }
        props.api.saveDeal({ ...cloneJson(activeDeal.value), intentEvents: [...(activeDeal.value.intentEvents || []), event] })
        changes.push('意向事件')
      }
    }
    const msg = changes.length ? '已保存：' + changes.join('、') : '没有勾选要保存的内容'
    clearSavedDraft()
    emit('record-created', { demandId: savedDemand?.id || '', resourceId: savedResource?.id || '', demand: savedDemand, resource: savedResource })
    if (goMatch && (savedDemand?.id || savedResource?.id)) {
      emit('saved-and-match', { message: msg + '，已直达快速配货', demandId: savedDemand?.id || '', resourceId: savedResource?.id || '' })
    } else {
      emit('saved', msg)
    }
  } catch (error) { emit('notify', error.message || '保存失败，可检查必填项后重试') }
}

function saveAndPick() {
  try {
    const { savedDemand, savedResource } = persistNewEntities()
    clearSavedDraft()
    emit('record-created', { demandId: savedDemand?.id || '', resourceId: savedResource?.id || '', demand: savedDemand, resource: savedResource })
    emit('notify', savedDemand ? `已创建并选中客户「${savedDemand.customerName}」` : `已创建并选中机房「${savedResource.supplierName}」`)
    emit('close')
  } catch (error) {
    emit('notify', error.message || '保存失败')
  }
}

function createDealPair(demandItem, resourceItem, evalResult, openQuote = false) {
  const match = props.api.saveMatch({
    demandId: demandItem.id,
    resourceId: resourceItem.id,
    hardFilterResult: evalResult.hardReasons?.length ? '需核对' : '符合硬条件',
    dimensions: evalResult.dimensions || [],
    conclusion: evalResult.conclusion || '待补资料',
    diffReasons: evalResult.diffReasons || [],
    missingFields: [],
    isDemo: Boolean(demandItem.isDemo || resourceItem.isDemo)
  })
  const tomorrow = props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate('tomorrow') : ''
  const deal = props.api.createDealFromMatch(match.id, {
    title: `${demandItem.customerName || '客户'} · ${demandItem.modelText || demandItem.model || resourceItem.modelText || '算力需求'}`,
    primaryResourceId: resourceItem.id,
    candidateResourceIds: [resourceItem.id],
    nextStepDue: tomorrow,
    nextFollowUpAt: tomorrow,
    isDemo: Boolean(match.isDemo)
  })
  emit('deal-created', {
    dealId: deal.id,
    openQuote,
    message: openQuote ? '已立项建单，正在打开对客报价卡' : `已立项建单：${deal.title}`
  })
}

function saveBothAndCreateDeal(openQuote = false) {
  try {
    const { savedDemand, savedResource } = persistNewEntities()
    if (!savedDemand || !savedResource) return
    clearSavedDraft()
    emit('record-created', { demandId: savedDemand.id, resourceId: savedResource.id, demand: savedDemand, resource: savedResource })
    const evalRes = props.api.evaluateMatch(savedDemand, savedResource, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
    createDealPair(savedDemand, savedResource, evalRes, openQuote)
  } catch (error) {
    emit('notify', error.message || '立项失败，请检查必填项')
  }
}

function saveAndShowMatches() {
  try {
    const { savedDemand, savedResource } = persistNewEntities()
    clearSavedDraft()
    emit('record-created', { demandId: savedDemand?.id || '', resourceId: savedResource?.id || '', demand: savedDemand, resource: savedResource })
    if (savedDemand) {
      const qty = savedDemand.machineCount ? `${savedDemand.machineCount} 台` : (savedDemand.totalCards ? `${savedDemand.totalCards} 卡` : '数量待补')
      matchPreview.value = {
        side: 'demand',
        entity: savedDemand,
        title: `${savedDemand.customerName} · ${savedDemand.modelText || savedDemand.model || '规格待补'}`,
        subtitle: `${qty}${savedDemand.budget ? ' · 预算 ¥' + Number(savedDemand.budget).toLocaleString('zh-CN') + '/月' : ''}`
      }
      emit('notify', `已保存「${savedDemand.customerName}」，已为你挑出匹配货源`)
    } else if (savedResource) {
      const q = [...(savedResource.quotes || [])].reverse().find(x => Number(x.amount) > 0)
      matchPreview.value = {
        side: 'resource',
        entity: savedResource,
        title: `${savedResource.supplierName} · ${savedResource.modelText || savedResource.model || '型号待补'}`,
        subtitle: `可租 ${savedResource.rentableMachines || 0} 台${q ? ' · ¥' + Number(q.amount).toLocaleString('zh-CN') + ' ' + q.unit : ''}`
      }
      emit('notify', `已保存「${savedResource.supplierName}」，已为你挑出匹配客户`)
    }
  } catch (error) {
    emit('notify', error.message || '保存失败')
  }
}

function regionDisplay(v) {
  if (!v) return ''
  if (typeof v === 'string') return v
  return [v.province, v.city, v.customTag, v.label].filter(Boolean).join(' · ')
}

const matchRecommendations = computed(() => {
  if (!matchPreview.value) return []
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }

  if (matchPreview.value.side === 'demand') {
    const dem = matchPreview.value.entity
    const pool = props.state.resources.filter(r => (!hideDemo || !r.isDemo) && !['已下架', '下架', '已租出', '已售出'].includes(r.listingStatus || ''))
    return pool
      .map(resource => {
        const evalRes = props.api.evaluateMatch(dem, resource, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        const q = [...(resource.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代' && Number(x.amount) > 0)
        return {
          key: resource.id,
          demand: dem,
          resource,
          evalRes,
          conclusion: evalRes.conclusion,
          hardCount: evalRes.hardReasons?.length || 0,
          name: resource.supplierName || '未命名机房',
          specText: `${resource.modelText || resource.model || '型号待补'} · 可租 ${resource.rentableMachines || 0} 台`,
          priceText: isBossRole.value ? (q?.amount ? `¥${Number(q.amount).toLocaleString('zh-CN')} ${q.unit}` : '待报价') : '底价已隐藏',
          regionText: regionDisplay(resource.region),
          spreadHint: isBossRole.value && props.api.computeSpreadHint ? props.api.computeSpreadHint(dem, resource) : '',
          quoteAmount: Number(q?.amount) || Infinity
        }
      })
      .sort((a, b) => a.hardCount - b.hardCount || (rank[a.conclusion] ?? 9) - (rank[b.conclusion] ?? 9) || a.quoteAmount - b.quoteAmount)
      .slice(0, 3)
  }

  const res = matchPreview.value.entity
  const pool = props.state.demands.filter(d => (!hideDemo || !d.isDemo) && d.status !== '无效·暂停' && d.status !== '已转撮合单')
  return pool
    .map(demand => {
      const evalRes = props.api.evaluateMatch(demand, res, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
      return {
        key: demand.id,
        demand,
        resource: res,
        evalRes,
        conclusion: evalRes.conclusion,
        hardCount: evalRes.hardReasons?.length || 0,
        name: demand.customerName || '未命名客户',
        specText: `${demand.modelText || demand.model || '规格待补'} · ${demand.machineCount ? demand.machineCount + ' 台' : (demand.totalCards ? demand.totalCards + ' 卡' : '数量待补')}`,
        priceText: demand.budget ? `预算 ¥${Number(demand.budget).toLocaleString('zh-CN')}/${demand.budgetPeriod || '月'}` : '预算待补',
        regionText: regionDisplay(demand.region),
        spreadHint: isBossRole.value && props.api.computeSpreadHint ? props.api.computeSpreadHint(demand, res) : '',
        budgetNum: Number(demand.budget) || 0
      }
    })
    .sort((a, b) => a.hardCount - b.hardCount || (rank[a.conclusion] ?? 9) - (rank[b.conclusion] ?? 9) || b.budgetNum - a.budgetNum)
    .slice(0, 3)
})

function createDealFromRecommendation(rec, openQuote) {
  try {
    createDealPair(rec.demand, rec.resource, rec.evalRes, openQuote)
  } catch (error) {
    emit('notify', error.message || '立项失败')
  }
}

function goMatchHall() {
  const id = matchPreview.value?.entity?.id || ''
  emit('saved-and-match', { message: '已进入撮合大厅', demandId: matchPreview.value?.side === 'demand' ? id : '', resourceId: matchPreview.value?.side === 'resource' ? id : '' })
}

function continueNextRecord() {
  matchPreview.value = null
  resetToInput()
}

function cloneJson(value) { return JSON.parse(JSON.stringify(value)) }
const demandContact = computed(() => draft.value?.demand?.contacts?.[0] || { name: '', phone: '', wechat: '' })
const demandContactWay = computed(() => demandContact.value.wechat || demandContact.value.phone || '')
function setDemandContactField(key, val) {
  if (!draft.value?.demand) return
  if (!Array.isArray(draft.value.demand.contacts) || !draft.value.demand.contacts.length) {
    draft.value.demand.contacts = [{ name: draft.value.demand.customerName || '联系人', phone: '', wechat: '', preferredChannel: '微信' }]
  }
  draft.value.demand.contacts[0][key] = val
}
function setDemandContactWay(val) {
  const trimmed = String(val || '').trim()
  if (/^1\d{10}$/.test(trimmed)) {
    setDemandContactField('phone', trimmed)
    setDemandContactField('wechat', '')
  } else {
    setDemandContactField('wechat', val)
    setDemandContactField('phone', '')
  }
}

const resourceContact = computed(() => draft.value?.resource?.contacts?.[0] || { name: '', phone: '', wechat: '' })
const resourceContactWay = computed(() => resourceContact.value.wechat || resourceContact.value.phone || '')
function setResourceContactField(key, val) {
  if (!draft.value?.resource) return
  if (!Array.isArray(draft.value.resource.contacts) || !draft.value.resource.contacts.length) {
    draft.value.resource.contacts = [{ name: draft.value.resource.supplierName || '供应方联系人', phone: '', wechat: '' }]
  }
  draft.value.resource.contacts[0][key] = val
}
function setResourceContactWay(val) {
  const trimmed = String(val || '').trim()
  if (/^1\d{10}$/.test(trimmed)) {
    setResourceContactField('phone', trimmed)
    setResourceContactField('wechat', '')
  } else {
    setResourceContactField('wechat', val)
    setResourceContactField('phone', '')
  }
}

// ==================== 群聊批量筛线索核心逻辑 ====================
const batchCounts = computed(() => {
  let demand = 0; let resource = 0; let intermediary = 0; let matchable = 0
  for (const l of batchLeads.value) {
    if (l.kind === 'demand') demand += 1
    else if (l.kind === 'resource') resource += 1
    else intermediary += 1
    if (l.matchInfo) matchable += 1
  }
  return { demand, resource, intermediary, matchable }
})

const filteredBatchLeads = computed(() => {
  if (batchFilter.value === 'demand') return batchLeads.value.filter(l => l.kind === 'demand')
  if (batchFilter.value === 'resource') return batchLeads.value.filter(l => l.kind === 'resource')
  if (batchFilter.value === 'intermediary') return batchLeads.value.filter(l => l.kind === 'intermediary')
  if (batchFilter.value === 'matchable') return batchLeads.value.filter(l => Boolean(l.matchInfo))
  return batchLeads.value
})

function refreshBatchMeta(resetDefaults = false) {
  const shouldReset = resetDefaults === true
  const hideDemo = Boolean(props.state.settings?.hideDemo)
  const activeResources = props.state.resources.filter(r => (!hideDemo || !r.isDemo) && !['已下架', '下架', '已租出', '已售出'].includes(r.listingStatus || ''))
  const activeDemands = props.state.demands.filter(d => (!hideDemo || !d.isDemo) && d.status !== '无效·暂停' && d.status !== '已转撮合单')

  // 第一遍：先计算每条线索的查重状态与默认入库动作（防止后面统计可配数时把已在库的老记录算重）
  for (const lead of batchLeads.value) {
    if (lead.kind === 'resource' && lead.resource) {
      lead.priceTruth = evaluateBatchResourcePriceTruth(lead.resource)
    } else {
      lead.priceTruth = null
    }
    const payload = lead[lead.kind] || {}
    const dupList = props.api.findDuplicateRecords
      ? props.api.findDuplicateRecords(lead.kind, payload, { hideDemo })
      : []
    const topDup = dupList[0] || null
    lead.dupInfo = topDup
    lead.dupTargetId = topDup?.id || ''

    if (shouldReset) {
      if (!topDup) {
        lead.checked = true
        lead.saveAction = 'create'
      } else if (topDup.priceChanged || topDup.qtyChanged) {
        lead.checked = true
        lead.saveAction = 'update'
      } else if (topDup.exactSame) {
        lead.checked = false
        lead.saveAction = 'update'
      } else {
        lead.checked = true
        lead.saveAction = 'create'
      }
    } else if (topDup?.sameModel && !lead.saveAction) {
      lead.saveAction = 'update'
    }
  }

  // 同批群聊内尚未入库的新线索也参与互配预判（已与库内同型号撞单的不再重复计数）
  const virtualBatchResources = batchLeads.value
    .filter(l => l.kind === 'resource' && (l.resource?.model || l.resource?.modelText) && !(l.dupInfo?.sameModel && l.dupTargetId))
    .map(l => ({
      ...l.resource,
      id: `virt_${l.id}`,
      quotes: Number(l.resource.quoteAmount) > 0 ? [{ amount: Number(l.resource.quoteAmount), unit: l.resource.quoteUnit || '元 / 台 / 月', status: '草稿' }] : []
    }))
  const virtualBatchDemands = batchLeads.value
    .filter(l => l.kind === 'demand' && (l.demand?.model || l.demand?.modelText) && !(l.dupInfo?.sameModel && l.dupTargetId))
    .map(l => ({ ...l.demand, id: `virt_${l.id}` }))

  // 第二遍：计算每条线索的可配对数量提示
  for (const lead of batchLeads.value) {
    const payload = lead[lead.kind] || {}
    if (lead.kind === 'demand' && (payload.model || payload.modelText)) {
      const libHits = activeResources.filter(r => {
        const res = props.api.evaluateMatch(payload, r, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        return !res.hardReasons?.length && ['符合', '部分符合', '待补资料'].includes(res.conclusion)
      }).length
      const batchHits = virtualBatchResources.filter(r => {
        const res = props.api.evaluateMatch(payload, r, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        return !res.hardReasons?.length && ['符合', '部分符合', '待补资料'].includes(res.conclusion)
      }).length
      const totalHits = libHits + batchHits
      lead.matchInfo = totalHits > 0
        ? { count: totalHits, label: batchHits > 0 && libHits === 0 ? `同群有 ${batchHits} 批货源可配` : `可配 ${totalHits} 批现成货源` }
        : null
    } else if (lead.kind === 'resource' && (payload.model || payload.modelText)) {
      const tempRes = {
        ...payload,
        quotes: Number(payload.quoteAmount) > 0 ? [{ amount: Number(payload.quoteAmount), unit: payload.quoteUnit || '元 / 台 / 月', status: '草稿' }] : []
      }
      const libHits = activeDemands.filter(d => {
        const res = props.api.evaluateMatch(d, tempRes, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        return !res.hardReasons?.length && ['符合', '部分符合', '待补资料'].includes(res.conclusion)
      }).length
      const batchHits = virtualBatchDemands.filter(d => {
        const res = props.api.evaluateMatch(d, tempRes, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        return !res.hardReasons?.length && ['符合', '部分符合', '待补资料'].includes(res.conclusion)
      }).length
      const totalHits = libHits + batchHits
      lead.matchInfo = totalHits > 0
        ? { count: totalHits, label: batchHits > 0 && libHits === 0 ? `同群有 ${batchHits} 位买方找此卡` : `可接 ${totalHits} 位待配客户` }
        : null
    } else {
      lead.matchInfo = null
    }
  }
}

function hydrateBatchResult(parsed, source = 'local', latency = 0) {
  batchResult.value = parsed
  batchLeads.value = cloneJson(parsed.items || []).map((item, idx) => ({
    ...item,
    id: item.id || `lead_${idx + 1}`,
    checked: true,
    saveAction: 'create',
    dupInfo: null,
    dupTargetId: '',
    matchInfo: null
  }))
  batchFilter.value = 'all'
  expandedLeadId.value = ''
  showNoiseList.value = false
  batchParseSource.value = source
  batchLatencyMs.value = latency
  refreshBatchMeta(true)
}

function prepareBatch(isFallback = false) {
  if (!sourceText.value.trim()) {
    emit('notify', '请先在左侧粘贴群聊记录')
    return
  }
  const cleanGroup = sourceGroup.value.trim()
  if (cleanGroup) saveIntakePrefs({ sourceGroup: cleanGroup })
  const parsed = analyzeGroupChat(sourceText.value, { sourceGroup: cleanGroup })
  hydrateBatchResult(parsed, 'local', 0)
  if (!isFallback) {
    emit('notify', parsed.items.length
      ? `已筛出 ${parsed.items.length} 条有效线索，滤除 ${parsed.stats.noiseCount} 条闲聊`
      : '未在这段群聊中筛出算力供需线索')
  }
}

function buildLeadFromAiItem(aiItem, idx, cleanGroup) {
  const speaker = aiItem.speaker || ''
  if (aiItem.kind === 'demand' && aiItem.demand) {
    const d = aiItem.demand
    const fallback = analyzeChat(`${speaker ? speaker + '：' : ''}${d.modelText || d.model || ''} ${d.region || ''}`)
    const contacts = (d.contactName || d.contactPhone || d.contactWechat || d.contactQq || speaker)
      ? [{
          name: d.contactName || speaker || '客户联系人',
          phone: d.contactPhone || '',
          wechat: d.contactWechat || '',
          qq: d.contactQq || '',
          preferredChannel: d.contactWechat ? '微信' : (d.contactQq ? 'QQ' : '微信')
        }]
      : []
    const machines = d.machineCount ?? null
    const unitCards = inferCardsPerMachine(d.modelText || d.model)
    return {
      id: `ai_lead_${idx + 1}`,
      kind: 'demand',
      speaker: speaker || d.customerName,
      time: '',
      rawText: [speaker, d.modelText || d.model, d.purpose].filter(Boolean).join(' · '),
      repeatCount: 1,
      demand: {
        customerName: d.customerName || speaker || '群内找卡客户',
        source: 'AI解析',
        sourceGroup: cleanGroup,
        customerBrand: d.customerBrand || fallback.demandDraft?.customerBrand || '',
        category: fallback.catalogMatch?.category || 'GPU',
        brand: fallback.catalogMatch?.brand || '',
        productLine: fallback.catalogMatch?.productLine || '',
        modelText: d.modelText || d.model || '',
        model: fallback.catalogMatch?.model || d.model || '',
        serviceType: '服务器租赁',
        machineCount: machines,
        cardsPerMachine: machines ? unitCards : null,
        totalCards: d.totalCards ?? (machines ? machines * unitCards : null),
        rentMonths: d.rentMonths ?? null,
        budget: d.budget ?? null,
        budgetPeriod: d.budgetPeriod || '月',
        budgetTaxIncluded: typeof d.budgetTaxIncluded === 'boolean' ? d.budgetTaxIncluded : true,
        region: fallback.demandDraft?.region || d.region || '',
        networkNeed: d.networkNeed || '待确认',
        invoiceRequirement: d.invoiceRequirement || '不限',
        paymentPreference: d.paymentPreference || '待确认',
        purpose: d.purpose || (cleanGroup ? `来自群聊「${cleanGroup}」` : ''),
        contacts,
        status: '待核验'
      }
    }
  }
  if (aiItem.kind === 'resource' && aiItem.resource) {
    const r = aiItem.resource
    const fallback = analyzeChat(`${speaker ? speaker + '：' : ''}${r.modelText || r.model || ''} ${r.region || ''}`)
    const contacts = (r.contactName || r.contactPhone || r.contactWechat || r.contactQq || speaker)
      ? [{
          name: r.contactName || speaker || '供应方联系人',
          phone: r.contactPhone || '',
          wechat: r.contactWechat || '',
          qq: r.contactQq || ''
        }]
      : []
    return {
      id: `ai_lead_${idx + 1}`,
      kind: 'resource',
      speaker: speaker || r.supplierName,
      time: '',
      rawText: [speaker, r.modelText || r.model, r.region].filter(Boolean).join(' · '),
      repeatCount: 1,
      resource: {
        supplierName: r.supplierName || speaker || '群内机房货源',
        sourceTier: '同行转介',
        sourceGroup: cleanGroup,
        machineBrand: r.machineBrand || fallback.resourceDraft?.machineBrand || '',
        category: fallback.catalogMatch?.category || 'GPU',
        brand: fallback.catalogMatch?.brand || '',
        productLine: fallback.catalogMatch?.productLine || '',
        modelText: r.modelText || r.model || '',
        model: fallback.catalogMatch?.model || r.model || '',
        vram: r.vram || fallback.catalogMatch?.vram || '',
        cardsPerMachine: r.cardsPerMachine ?? inferCardsPerMachine(r.modelText || r.model),
        rentableMachines: r.rentableMachines ?? null,
        stockQty: r.rentableMachines ?? null,
        region: fallback.resourceDraft?.region || r.region || '',
        quoteAmount: r.quoteAmount ?? null,
        quoteUnit: r.quoteUnit || '元 / 台 / 月',
        priceMode: r.priceMode || '含税',
        taxRate: r.taxRate ?? null,
        invoiceType: r.invoiceType || '专票',
        deliveryMode: r.deliveryMode || '待确认',
        clusterNetwork: r.clusterNetwork || '待确认',
        paymentMethod: r.paymentMethod || '待确认',
        rentTerm: r.rentTerm || '',
        trialSupported: Boolean(r.trialSupported),
        feeInclusions: {
          electricityIncluded: Boolean(r.electricityIncluded),
          bandwidthIncluded: Boolean(r.bandwidthIncluded)
        },
        machineSpec: { cpu: '', memory: '', storage: '', bandwidth: '' },
        contacts
      }
    }
  }
  if (aiItem.kind === 'intermediary' && aiItem.intermediary) {
    const p = aiItem.intermediary
    return {
      id: `ai_lead_${idx + 1}`,
      kind: 'intermediary',
      speaker: speaker || p.name,
      time: '',
      rawText: p.notes || p.name,
      repeatCount: 1,
      intermediary: {
        ...p,
        sourceGroup: cleanGroup
      }
    }
  }
  return null
}

async function smartBatchParse() {
  if (!sourceText.value.trim()) {
    emit('notify', '请先在左侧粘贴群聊记录')
    return
  }
  const cleanGroup = sourceGroup.value.trim()
  if (cleanGroup) saveIntakePrefs({ sourceGroup: cleanGroup })
  const localParsed = analyzeGroupChat(sourceText.value, { sourceGroup: cleanGroup })

  // 如果整段全是表情包/水贴，无需浪费 AI 请求
  if (!localParsed.items.length && localParsed.stats.noiseCount >= localParsed.stats.processedMessages) {
    hydrateBatchResult(localParsed, 'local', 0)
    emit('notify', `已滤除 ${localParsed.stats.noiseCount} 条闲聊水贴，未发现算力供需线索`)
    return
  }

  aiParsing.value = true
  try {
    const condensedInput = localParsed.items.length
      ? localParsed.items.map(it => `${it.speaker ? it.speaker + '：' : ''}${it.rawText}`).join('\n\n')
      : sourceText.value.trim().slice(0, 12000)
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'parse_batch', input: condensedInput })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      hydrateBatchResult(localParsed, 'local', 0)
      emit('notify', res.status === 400 ? '未配置 AI Key，已按本地规则秒筛完成' : 'AI 暂不可用，已自动使用本地秒筛结果')
      return
    }
    const rawAiItems = Array.isArray(payload.data?.items) ? payload.data.items : []
    const builtAiItems = rawAiItems
      .map((item, idx) => buildLeadFromAiItem(item, idx, cleanGroup))
      .filter(Boolean)

    if (!builtAiItems.length) {
      hydrateBatchResult(localParsed, 'local', 0)
      emit('notify', '已按本地规则完成群聊筛查')
      return
    }

    // 将原话回填给对应发言人卡片，保留本地噪音统计
    builtAiItems.forEach((aiLead, i) => {
      const matchedLocal = localParsed.items.find(l => l.speaker && l.speaker === aiLead.speaker) || localParsed.items[i]
      if (matchedLocal?.rawText) aiLead.rawText = matchedLocal.rawText
    })
    hydrateBatchResult({
      ...localParsed,
      items: builtAiItems,
      stats: {
        ...localParsed.stats,
        leadCount: builtAiItems.length,
        demandCount: builtAiItems.filter(i => i.kind === 'demand').length,
        resourceCount: builtAiItems.filter(i => i.kind === 'resource').length,
        intermediaryCount: builtAiItems.filter(i => i.kind === 'intermediary').length
      }
    }, 'ai', Number(payload.latencyMs) || 0)
    emit('notify', `智能筛查完成：筛出 ${builtAiItems.length} 条线索，滤除 ${localParsed.stats.noiseCount} 条闲聊`)
  } catch {
    hydrateBatchResult(localParsed, 'local', 0)
    emit('notify', '网络暂不可用，已自动按本地规则秒筛完成')
  } finally {
    aiParsing.value = false
  }
}

function selectRecommendedBatchLeads() {
  for (const lead of batchLeads.value) {
    lead.checked = !(lead.dupInfo && lead.dupInfo.exactSame)
  }
}
function clearBatchSelection() {
  for (const lead of batchLeads.value) lead.checked = false
}

function getLeadTitle(lead) {
  if (lead.kind === 'demand') return lead.demand?.customerName || '未命名客户'
  if (lead.kind === 'resource') return lead.resource?.supplierName || '未命名供应方'
  return lead.intermediary?.name || '未命名同行'
}

function getLeadSpecLine(lead) {
  if (lead.kind === 'demand') {
    const d = lead.demand || {}
    const qty = d.machineCount ? `${d.machineCount} 台` : (d.totalCards ? `${d.totalCards} 卡` : '数量待补')
    let bud = '预算待聊'
    if (d.budget) {
      if (d.machineCount > 1 && (d.budgetPeriod || '月') === '月') {
        const per = Math.round(Number(d.budget) / Number(d.machineCount))
        bud = `整单 ¥${Number(d.budget).toLocaleString('zh-CN')}/月（约 ¥${per.toLocaleString('zh-CN')}/台）`
      } else {
        bud = `预算 ¥${Number(d.budget).toLocaleString('zh-CN')}/${d.budgetPeriod || '月'}`
      }
    }
    const reg = regionDisplay(d.region)
    return [d.modelText || d.model || '型号待补', qty, bud, reg].filter(Boolean).join(' · ')
  }
  if (lead.kind === 'resource') {
    const r = lead.resource || {}
    const qty = r.rentableMachines ? `可租 ${r.rentableMachines} 台` : '台数待确认'
    const taxLabel = r.taxMentioned === false ? '税票待确认' : (r.priceMode || '含税')
    const price = r.quoteAmount ? `¥${Number(r.quoteAmount).toLocaleString('zh-CN')} ${r.quoteUnit || '元 / 台 / 月'}（${taxLabel}）` : '待报价'
    const reg = regionDisplay(r.region)
    return [r.modelText || r.model || '型号待补', qty, price, reg].filter(Boolean).join(' · ')
  }
  const p = lead.intermediary || {}
  return [p.channelRole || '双向合作同行', p.specialtyTags || '算力渠道对接'].filter(Boolean).join(' · ')
}

function getLeadContactLine(lead) {
  const groupTag = sourceGroup.value.trim() ? `来源：${sourceGroup.value.trim()}` : ''
  if (lead.kind === 'intermediary') {
    const p = lead.intermediary || {}
    const way = [p.wechat ? `微信 ${p.wechat}` : '', p.phone || '', p.qq ? `QQ ${p.qq}` : ''].filter(Boolean).join(' / ')
    return [way, groupTag].filter(Boolean).join(' · ')
  }
  const obj = lead[lead.kind] || {}
  const c = (obj.contacts || [])[0] || {}
  const way = [c.wechat ? `微信 ${c.wechat}` : '', c.phone || '', c.qq ? `QQ ${c.qq}` : ''].filter(Boolean).join(' / ')
  return [way || (lead.speaker ? `群昵称：${lead.speaker}` : ''), groupTag].filter(Boolean).join(' · ')
}

function getLeadContactWayInput(lead) {
  const obj = lead[lead.kind]
  const c = obj?.contacts?.[0] || {}
  return c.wechat || c.phone || c.qq || ''
}
function setLeadContactWayInput(lead, val) {
  const obj = lead[lead.kind]
  if (!obj) return
  if (!Array.isArray(obj.contacts) || !obj.contacts.length) {
    obj.contacts = [{ name: lead.speaker || '联系人', phone: '', wechat: '', qq: '', preferredChannel: '微信' }]
  }
  const trimmed = String(val || '').trim()
  if (/^1[3-9]\d{9}$/.test(trimmed)) {
    obj.contacts[0].phone = trimmed
    obj.contacts[0].wechat = ''
  } else {
    obj.contacts[0].wechat = trimmed
    obj.contacts[0].phone = ''
  }
  refreshBatchMeta(false)
}
function syncIntermediaryContactStr(lead) {
  const p = lead.intermediary
  if (!p) return
  p.contact = [p.contactName || p.name || '', p.wechat ? `微信 ${p.wechat}` : '', p.phone || '', p.qq ? `QQ ${p.qq}` : ''].filter(Boolean).join(' · ')
  refreshBatchMeta(false)
}

function toggleExpandBatchLead(id, event) {
  const nextId = expandedLeadId.value === id ? '' : id
  expandedLeadId.value = nextId
  if (nextId && event?.currentTarget) {
    const cardEl = event.currentTarget.closest('.batch-lead-card')
    nextTick(() => cardEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }
}

function getLeadRegionInput(lead) {
  const obj = lead[lead.kind]
  if (!obj) return ''
  return regionDisplay(obj.region)
}
function setLeadRegionInput(lead, val) {
  const obj = lead[lead.kind]
  if (!obj) return
  const clean = String(val || '').trim()
  obj.region = clean ? { province: clean, city: '', county: '', customTag: '' } : ''
  refreshBatchMeta(false)
}

function getResourceTaxMode(lead) {
  const r = lead.resource || {}
  if (r.taxMentioned === false) return '待确认'
  return r.priceMode === '未税' ? '未税' : '含税'
}
function setResourceTaxMode(lead, val) {
  if (!lead.resource) return
  if (val === '待确认') {
    lead.resource.taxMentioned = false
  } else {
    lead.resource.taxMentioned = true
    lead.resource.priceMode = val
  }
  refreshBatchMeta(false)
}

function switchBatchLeadKind(lead, targetKind) {
  if (!lead || lead.kind === targetKind) return
  const src = lead[lead.kind] || {}
  const contacts = cloneJson(src.contacts || [])
  const cleanGroup = sourceGroup.value.trim() || src.sourceGroup || ''
  if (targetKind === 'resource') {
    const machines = src.machineCount ?? null
    lead.resource = {
      supplierName: src.customerName || lead.speaker || '群内机房货源',
      sourceTier: '同行转介',
      sourceGroup: cleanGroup,
      machineBrand: src.customerBrand || src.brand || '',
      category: src.category || 'GPU',
      brand: src.brand || '',
      productLine: src.productLine || '',
      modelText: src.modelText || src.model || '',
      model: src.model || '',
      vram: '',
      serviceType: src.serviceType || '服务器租赁',
      rentableMachines: machines,
      cardsPerMachine: src.cardsPerMachine || 8,
      stockQty: machines,
      quoteAmount: src.budget && machines > 1 ? Math.round(src.budget / machines) : (src.budget || null),
      quoteUnit: '元 / 台 / 月',
      priceMode: '含税',
      taxMentioned: false,
      taxRate: null,
      invoiceType: src.invoiceRequirement && src.invoiceRequirement !== '不限' ? src.invoiceRequirement : '专票',
      deliveryMode: '待确认',
      clusterNetwork: '待确认',
      paymentMethod: '待确认',
      feeInclusions: { electricityIncluded: false, bandwidthIncluded: false },
      machineSpec: { cpu: '', memory: '', storage: '', bandwidth: '' },
      contacts,
      region: src.region || ''
    }
    delete lead.demand
  } else {
    const machines = src.rentableMachines ?? null
    lead.demand = {
      customerName: src.supplierName || lead.speaker || '群内找卡客户',
      source: '聊天文本',
      sourceGroup: cleanGroup,
      customerBrand: src.machineBrand || src.brand || '',
      category: src.category || 'GPU',
      brand: src.brand || '',
      productLine: src.productLine || '',
      modelText: src.modelText || src.model || '',
      model: src.model || '',
      serviceType: src.serviceType || '服务器租赁',
      machineCount: machines,
      cardsPerMachine: src.cardsPerMachine || 8,
      totalCards: machines ? machines * (src.cardsPerMachine || 8) : null,
      rentMonths: null,
      budget: src.quoteAmount && machines > 1 ? Math.round(src.quoteAmount * machines) : (src.quoteAmount || null),
      budgetPeriod: '月',
      budgetTaxIncluded: src.priceMode !== '未税',
      region: src.region || '',
      networkNeed: '待确认',
      invoiceRequirement: src.invoiceType === '专票' || src.invoiceType === '普票' ? src.invoiceType : '不限',
      paymentPreference: '待确认',
      purpose: cleanGroup ? `来自群聊「${cleanGroup}」` : '',
      contacts,
      status: '待核验'
    }
    delete lead.resource
  }
  lead.kind = targetKind
  lead.needsRoleConfirm = false
  lead.saveAction = 'create'
  refreshBatchMeta(false)
}

function saveBatchLeads() {
  const toSave = checkedBatchLeads.value
  if (!toSave.length) {
    emit('notify', '请至少勾选 1 条要入库的线索')
    return
  }
  try {
    const cleanGroup = sourceGroup.value.trim()
    if (cleanGroup) saveIntakePrefs({ sourceGroup: cleanGroup })

    let createdDemands = 0
    let createdResources = 0
    let createdPeers = 0
    let updatedRecords = 0
    const touchedDemandIds = new Set()
    const touchedResourceIds = new Set()

    for (const lead of toSave) {
      if (lead.saveAction === 'update' && lead.dupTargetId && props.api.mergeBatchLeadIntoExisting) {
        const merged = props.api.mergeBatchLeadIntoExisting(lead.kind, lead.dupTargetId, lead[lead.kind], { sourceGroup: cleanGroup })
        if (merged) {
          updatedRecords += 1
          if (lead.kind === 'demand') touchedDemandIds.add(merged.id)
          if (lead.kind === 'resource') touchedResourceIds.add(merged.id)
          continue
        }
      }

      if (lead.kind === 'demand' && lead.demand) {
        const dPayload = cloneJson(lead.demand)
        delete dPayload.unitBudgetHint
        dPayload.customerName = String(dPayload.customerName || lead.speaker || '群内找卡客户').trim()
        dPayload.contacts = cleanContacts(dPayload.contacts)
        if (cleanGroup) {
          dPayload.sourceGroup = cleanGroup
          if (!dPayload.purpose) dPayload.purpose = `来自群聊「${cleanGroup}」`
        }
        const saved = props.api.saveDemand({ ...dPayload, isDemo: false, status: '待核验' })
        createdDemands += 1
        touchedDemandIds.add(saved.id)
        emit('record-created', { demandId: saved.id, resourceId: '', demand: saved, resource: null })
      } else if (lead.kind === 'resource' && lead.resource) {
        const r = cloneJson(lead.resource)
        r.supplierName = String(r.supplierName || lead.speaker || '群内机房货源').trim()
        r.contacts = cleanContacts(r.contacts)
        const quotes = Number(r.quoteAmount) > 0 ? [{
          id: props.api.makeId('quote_'),
          amount: Number(r.quoteAmount),
          unit: r.quoteUnit || '元 / 台 / 月',
          priceMode: r.priceMode || '含税',
          taxRate: r.taxRate ?? (props.state.taxConfig.defaults.serverRental ?? 13),
          invoiceType: r.invoiceType || '专票',
          sourceType: '人工确认',
          validUntil: r.validUntil || '',
          version: 1,
          status: '草稿',
          createdAt: new Date().toISOString()
        }] : []
        const stockQty = r.stockQty ?? r.rentableMachines ?? 0
        const rentableMachines = r.rentableMachines
        const cardsPerMachine = Math.max(1, Number(r.cardsPerMachine) || 8)
        const rentableCards = rentableMachines > 0 ? rentableMachines * cardsPerMachine : 0
        const noteStr = cleanGroup ? `来自群聊「${cleanGroup}」，待书面确认` : '群聊筛选导入，待书面确认'
        delete r.quoteAmount; delete r.quoteUnit; delete r.stockQty; delete r.priceMode; delete r.taxRate; delete r.validUntil; delete r.taxMentioned
        const saved = props.api.saveResource({
          ...r,
          sourceGroup: cleanGroup || r.sourceGroup || '',
          rentableCards,
          listingStatus: '上架',
          stock: { qty: Number(stockQty) || 0, confirmedAt: '', validUntil: '', note: noteStr, status: '' },
          stockConfirmMethod: '待确认',
          quotes,
          isDemo: false
        })
        createdResources += 1
        touchedResourceIds.add(saved.id)
        emit('record-created', { demandId: '', resourceId: saved.id, demand: null, resource: saved })
      } else if (lead.kind === 'intermediary' && lead.intermediary) {
        const p = cloneJson(lead.intermediary)
        const name = String(p.name || lead.speaker || '群内同行').trim()
        const noteParts = [cleanGroup ? `来源群：${cleanGroup}` : '', p.notes || ''].filter(Boolean)
        props.api.saveIntermediary({
          name,
          type: p.type || '个人',
          channelRole: p.channelRole || '双向合作同行',
          contact: p.contact || [p.contactName || '', p.wechat ? `微信 ${p.wechat}` : '', p.phone || '', p.qq ? `QQ ${p.qq}` : ''].filter(Boolean).join(' · '),
          phone: p.phone || '',
          wechat: p.wechat || '',
          qq: p.qq || '',
          specialtyTags: p.specialtyTags || '',
          notes: noteParts.join(' · '),
          sourceGroup: cleanGroup,
          reliability: '一般观察',
          isDemo: false
        })
        createdPeers += 1
      }
    }

    // 汇总所有刚刚触达的需求/货源与现存库内的最佳配对组合
    const hideDemo = Boolean(props.state.settings?.hideDemo)
    const activeResources = props.state.resources.filter(r => (!hideDemo || !r.isDemo) && !['已下架', '下架', '已租出', '已售出'].includes(r.listingStatus || ''))
    const activeDemands = props.state.demands.filter(d => (!hideDemo || !d.isDemo) && d.status !== '无效·暂停' && d.status !== '已转撮合单')
    const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }
    const pairMap = new Map()

    for (const d of activeDemands) {
      for (const r of activeResources) {
        if (!touchedDemandIds.has(d.id) && !touchedResourceIds.has(r.id)) continue
        if (!(d.model || d.modelText) || !(r.model || r.modelText)) continue
        const evalRes = props.api.evaluateMatch(d, r, { model: true, quantity: true, region: true, invoice: true }, props.state.role)
        if (evalRes.hardReasons?.length || evalRes.conclusion === '不符合') continue
        const key = `${d.id}:${r.id}`
        if (pairMap.has(key)) continue
        const q = [...(r.quotes || [])].reverse().find(x => !x.supersededAt && x.status !== '已被新版本取代' && Number(x.amount) > 0)
        pairMap.set(key, {
          key,
          demand: d,
          resource: r,
          evalRes,
          conclusion: evalRes.conclusion,
          demandName: d.customerName || '买方客户',
          resourceName: r.supplierName || '卖方机房',
          specSummary: `${d.modelText || d.model} · 需 ${d.machineCount ? d.machineCount + ' 台' : (d.totalCards ? d.totalCards + ' 卡' : '待定')} ↔ 可租 ${r.rentableMachines || 0} 台${isBossRole.value && q?.amount ? `（底价 ¥${Number(q.amount).toLocaleString('zh-CN')}）` : ''}`,
          spreadHint: isBossRole.value && props.api.computeSpreadHint ? props.api.computeSpreadHint(d, r) : '',
          scoreRank: rank[evalRes.conclusion] ?? 9
        })
      }
    }

    const pairs = [...pairMap.values()]
      .sort((a, b) => a.scoreRank - b.scoreRank)
      .slice(0, 6)

    const summaryParts = []
    if (createdDemands) summaryParts.push(`新增 ${createdDemands} 条找卡需求`)
    if (createdResources) summaryParts.push(`新增 ${createdResources} 条机房货源`)
    if (createdPeers) summaryParts.push(`归档 ${createdPeers} 位同行名片`)
    if (updatedRecords) summaryParts.push(`更新 ${updatedRecords} 条老记录`)

    clearSavedDraft()
    batchSavedSummary.value = {
      title: summaryParts.join('、') || '已完成入库',
      subtitle: cleanGroup ? `来源群：${cleanGroup}` : '',
      pairs,
      firstDemandId: [...touchedDemandIds][0] || '',
      firstResourceId: [...touchedResourceIds][0] || ''
    }
    emit('notify', `批量处理完成：${summaryParts.join('、')}`)
  } catch (error) {
    emit('notify', error.message || '批量入库失败，请检查必填项')
  }
}

function continueNextBatch() {
  batchSavedSummary.value = null
  resetToInput()
  entryMode.value = 'batch'
}

function goMatchHallFromBatch() {
  const dId = batchSavedSummary.value?.firstDemandId || ''
  const rId = batchSavedSummary.value?.firstResourceId || ''
  emit('saved-and-match', { message: '已进入撮合大厅', demandId: dId, resourceId: dId ? '' : rId })
}

// ==================== 拓客升级：多 .txt 防乱码 / 半熟买方存鱼塘 / 私聊认老单 ====================
const checkedBatchDemandCount = computed(() =>
  checkedBatchLeads.value.filter(l => l.kind === 'demand').length
)

function triggerTxtUpload() {
  txtFileInputRef.value?.click()
}

function onEditorDragOver() {
  if (entryMode.value === 'batch') batchDragOver.value = true
}

async function onEditorDrop(event) {
  batchDragOver.value = false
  if (entryMode.value !== 'batch') return
  const files = [...(event.dataTransfer?.files || [])].filter(f => /\.txt$/i.test(f.name) || f.type === 'text/plain')
  if (!files.length) {
    emit('notify', '请拖入 .txt 格式的微信/QQ群导出聊天记录')
    return
  }
  await loadChatTxtFiles(files)
}

async function onTxtFileSelected(event) {
  const files = [...(event.target?.files || [])]
  if (event.target) event.target.value = ''
  if (!files.length) return
  await loadChatTxtFiles(files)
}

async function loadChatTxtFiles(files) {
  try {
    const chunks = []
    for (const file of files) {
      const buf = await file.arrayBuffer()
      const decoded = decodeChatFileBuffer(buf).trim()
      if (decoded) chunks.push(decoded)
    }
    if (!chunks.length) {
      emit('notify', '所选 .txt 文件内容为空')
      return
    }
    if (!sourceGroup.value.trim() && files.length === 1) {
      sourceGroup.value = files[0].name.replace(/\.txt$/i, '').slice(0, 30)
    }
    sourceText.value = sourceText.value.trim()
      ? `${sourceText.value.trim()}\n\n${chunks.join('\n\n')}`
      : chunks.join('\n\n')
    prepareBatch(false)
    emit('notify', `已无乱码读入 ${chunks.length} 份 .txt 记录并完成初筛`)
  } catch {
    emit('notify', '读取 .txt 文件失败，请检查文件权限后重试')
  }
}

async function copyBatchPeerText(lead) {
  if (!lead?.peerMatchText) return
  try {
    await navigator.clipboard.writeText(lead.peerMatchText)
    emit('notify', '已复制带客同行对缝保护话术')
  } catch {
    emit('notify', '复制失败，请手动复制')
  }
}

function saveCheckedDemandsToFishpond() {
  const demandLeads = checkedBatchLeads.value.filter(l => l.kind === 'demand' && l.demand)
  if (!demandLeads.length || !props.api.saveFishpondLeads) return
  const cleanGroup = sourceGroup.value.trim()
  const payload = demandLeads.map(l => {
    const d = l.demand
    const c = (d.contacts || [])[0] || {}
    return {
      sourceKind: 'group_warm',
      platform: cleanGroup ? `微信群·${cleanGroup}` : '微信群聊',
      postTitle: cleanGroup ? `群聊「${cleanGroup}」` : '群聊批量筛分流',
      nickname: d.customerName || l.speaker || '群内问价买方',
      contactName: c.name || d.customerName || l.speaker || '',
      phone: c.phone || '',
      wechat: c.wechat || '',
      modelText: d.modelText || d.model || '待沟通卡型',
      machineCount: d.machineCount || null,
      totalCards: d.totalCards || null,
      rentMonths: d.rentMonths || null,
      budget: d.budget || null,
      hostReplied: false,
      needLevel: d.budget || d.machineCount ? 'high' : 'normal',
      status: 'fresh',
      sourceGroup: cleanGroup,
      rawText: l.rawText || d.purpose || '',
      summary: `${d.customerName || l.speaker || '群内买方'} · ${d.modelText || d.model || '待定型号'}${d.machineCount ? ' · ' + d.machineCount + '台' : ''}${d.budget ? ' · 预算¥' + Number(d.budget).toLocaleString('zh-CN') : ''}`,
      isDemo: false
    }
  })
  const saved = props.api.saveFishpondLeads(payload)
  // 把已转入鱼塘的买方卡片取消勾选，避免重复塞进正式需求全表
  for (const l of demandLeads) l.checked = false
  emit('notify', `已把 ${saved.length || demandLeads.length} 位半熟买方先存进「找客鱼塘」，未污染正式需求全表`)
}

const matchedActiveDeal = computed(() => {
  if (entryMode.value !== 'paste' || targetMode.value !== 'new' || dealId.value) return null
  if (!sourceText.value.trim() || detectGroupChatPaste(sourceText.value)) return null
  return matchActiveDealFromPrivateChat(sourceText.value, props.state, {
    today: dateToday(),
    role: props.state.role
  })
})

watch(matchedActiveDeal, (hit, prev) => {
  if (!hit) {
    dismissedMatchedDeal.value = false
    return
  }
  if (!prev || hit.dealId !== prev.dealId) {
    dismissedMatchedDeal.value = false
  }
  matchedFollowUpNote.value = hit.progressSummary || ''
  matchedFollowUpDate.value = hit.nextFollowUpDate || ''
}, { immediate: true })

async function polishMatchedFollowUpWithAi() {
  if (!matchedActiveDeal.value || !sourceText.value.trim()) return
  aiFollowUpLoading.value = true
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'followup_summary',
        input: sourceText.value.trim(),
        context: { today: dateToday(), dealTitle: matchedActiveDeal.value.dealTitle }
      })
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok || !payload.data) {
      emit('notify', res.status === 400 ? '未配置 AI Key，已保留本地提炼进展' : 'AI 暂不可用，已保留本地提炼进展')
      return
    }
    if (payload.data.summary) matchedFollowUpNote.value = payload.data.summary
    if (payload.data.nextDate) matchedFollowUpDate.value = payload.data.nextDate
    emit('notify', `AI 已提炼进展摘要（${payload.latencyMs || 0}ms）`)
  } catch {
    emit('notify', '网络暂不可用，已保留本地提炼进展')
  } finally {
    aiFollowUpLoading.value = false
  }
}

function commitMatchedDealFollowUp() {
  const hit = matchedActiveDeal.value
  if (!hit) return
  const targetDeal = props.state.deals.find(d => d.id === hit.dealId)
  if (!targetDeal) {
    emit('notify', '未找到对应商机，请刷新重试')
    return
  }
  const content = String(matchedFollowUpNote.value || hit.progressSummary || '').trim()
  if (!content) {
    emit('notify', '请填写一句话进展内容')
    return
  }
  props.api.addFollowUp('deal', hit.dealId, {
    content,
    channel: '微信私聊',
    nextFollowUpAt: matchedFollowUpDate.value || '',
    by: targetDeal.owner || '',
    origin: '私聊快记'
  })
  if (matchedFollowUpDate.value) {
    props.api.saveDeal({
      ...cloneJson(targetDeal),
      nextStepDue: matchedFollowUpDate.value,
      nextFollowUpAt: matchedFollowUpDate.value
    })
  }
  clearSavedDraft()
  emit('saved', `已记入商机「${hit.dealTitle}」时间线${matchedFollowUpDate.value ? '，下次跟进 ' + matchedFollowUpDate.value : ''}`)
}

function bindMatchedDealFull() {
  if (!matchedActiveDeal.value) return
  dealId.value = matchedActiveDeal.value.dealId
  showDealLink.value = true
  if (!draft.value) prepare(true)
  emit('notify', `已关联商机「${matchedActiveDeal.value.dealTitle}」`)
}
</script>

<style scoped>
.record-modal-backdrop {
  position: fixed; inset: 0; z-index: 90;
  background: rgba(15, 28, 36, 0.48);
  display: flex; align-items: center; justify-content: center;
  padding: 16px;
  animation: backdropFadeIn 0.16s ease-out backwards;
}
.record-modal {
  width: min(1080px, 96vw);
  height: min(790px, 90vh);
  background: #FFFFFF;
  border-radius: 16px;
  border: 1px solid #DCE4E8;
  box-shadow: 0 24px 64px rgba(10, 28, 36, 0.25);
  display: flex; flex-direction: column;
  overflow: hidden;
  overscroll-behavior: contain;
  animation: modalPopIn 0.16s ease-out backwards;
}
.record-header {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 14px 22px; border-bottom: 1px solid var(--line);
  background: #FFFFFF;
  flex-shrink: 0;
}
.record-header-brand { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
.record-header-icon {
  width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0;
  display: grid; place-items: center;
  background: #EDF5F7; color: var(--brand);
}
.record-header-title { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.record-header-title h2 { margin: 0; font-size: 1.12rem; font-weight: 700; color: var(--ink); line-height: 1.25; }
.record-header-title .muted { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.record-header-actions { display: inline-flex; align-items: center; gap: 10px; flex-shrink: 0; }
.btn-pri-soft { background: var(--surface-tint); color: var(--brand); border-color: #BDD7DF; }

.record-workspace {
  flex: 1; min-height: 0;
  display: grid; grid-template-columns: minmax(320px, 40%) minmax(0, 60%);
}
.record-workspace.single-pane {
  grid-template-columns: minmax(0, 1fr);
}
.record-workspace.single-pane .record-pane-right {
  padding: 20px 32px;
  background: #FAFBFB;
}
.record-workspace.single-pane .record-pane-right > * {
  width: 100%;
  max-width: 840px;
  margin-left: auto;
  margin-right: auto;
}
.record-pane-left {
  display: flex; flex-direction: column; gap: 10px;
  padding: 16px 18px;
  background: #F6F8F9;
  border-right: 1px solid var(--line);
  min-height: 0;
}
.editor-shell {
  flex: 1; min-height: 220px;
  display: flex; flex-direction: column;
  background: #FFFFFF;
  border: 1px solid #DCE4E8;
  border-radius: 12px;
  overflow: hidden;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.editor-shell:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(19, 78, 94, 0.08);
}
.editor-shell-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid #EEF2F4;
  background: #FAFBFB;
  flex-wrap: wrap;
}
.paste-pill {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 5px 11px; border-radius: 7px;
  border: 1px solid #D3E1E6; background: #FFFFFF;
  color: var(--brand); font-size: 0.86rem; font-weight: 600;
  transition: border-color 0.14s, background 0.14s;
}
.paste-pill:hover { background: #F0F7F9; border-color: var(--brand); }
.editor-quick-pills, .quick-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
.chip-btn {
  padding: 4px 10px; border-radius: 6px;
  border: 1px solid transparent; background: #EEF2F4;
  color: var(--ink-2); font-size: 0.84rem; font-weight: 500;
  cursor: pointer;
}
.chip-btn:hover { background: #E3EAEE; color: var(--ink); }
.chip-btn.danger-chip:hover { background: #FDECE9; color: #C43427; }
.editor-textarea {
  flex: 1; width: 100%; border: 0; outline: 0; resize: none;
  padding: 12px 14px; background: transparent;
  font-family: inherit; font-size: 0.92rem; line-height: 1.65; color: var(--ink);
}
.editor-textarea::placeholder { color: #7B8C96; }

.parse-main-btn {
  width: 100%; min-height: 40px;
  display: flex; align-items: center; justify-content: center; gap: 8px;
  font-weight: 600; border-radius: 10px;
}
.kbd-hint {
  font-family: var(--font-mono); font-size: 0.78rem; font-weight: 500;
  padding: 1px 6px; border-radius: 5px;
  background: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.9);
}
.pane-left-subbar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 0 2px; min-height: 28px;
}
.subbar-link { font-size: 0.85rem; color: var(--ink-3); }
.subbar-link:hover { color: var(--brand); }
.deal-link-box { flex: 1; min-width: 0; }
.deal-link-inline { display: flex; align-items: center; gap: 6px; }
.select-sm { min-height: 28px; padding: 3px 8px; font-size: 0.84rem; max-width: 210px; }

.record-pane-right {
  padding: 16px 22px;
  overflow-y: auto;
  background: #FFFFFF;
  min-height: 0;
}
.save-mode-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 12px; margin-bottom: 12px;
  border-radius: 10px; background: #F6F8F9; border: 1px solid #E5ECEF;
}
.save-mode-label { font-size: 0.88rem; font-weight: 600; color: var(--ink-2); }
.mode-seg {
  display: inline-flex; gap: 3px; padding: 3px;
  border-radius: 8px; background: #E9EFF2;
}
.mode-seg-btn {
  border: 0; border-radius: 6px; background: transparent;
  padding: 5px 12px; font-size: 0.86rem; font-weight: 500; color: var(--ink-2);
  white-space: nowrap; transition: background 0.14s, color 0.14s, box-shadow 0.14s;
  cursor: pointer;
}
.mode-seg-btn.active {
  background: #FFFFFF; color: var(--ink); font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 31, 38, 0.1);
}
.target-picker-bar {
  padding: 10px 12px; margin-bottom: 12px;
  border-radius: 10px; background: #FBFDFE; border: 1px solid #DCE7EC;
}

.pair-input-row { display: flex; align-items: center; gap: 6px; }
.input-with-unit { position: relative; flex: 1; display: flex; align-items: center; }
.input-with-unit .input { padding-right: 42px; width: 100%; }
.unit-suffix {
  position: absolute; right: 10px; font-size: 0.82rem; color: var(--ink-3);
  pointer-events: none;
}
.pair-eq { color: var(--ink-3); font-size: 0.85rem; flex-shrink: 0; }

.field-label-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mini-seg { display: inline-flex; padding: 2px; border-radius: 6px; background: #EEF2F4; gap: 2px; }
.mini-seg-btn {
  border: 0; background: transparent; border-radius: 5px; padding: 2px 7px;
  font-size: 0.78rem; color: var(--ink-3); cursor: pointer;
}
.mini-seg-btn.active { background: #FFFFFF; color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }

.right-empty-guide {
  min-height: 300px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 18px; padding: 28px 16px; text-align: center;
}
.guide-head { display: grid; gap: 6px; }
.guide-head strong { font-size: 1.04rem; color: var(--ink); }
.guide-preview-grid {
  width: 100%; max-width: 520px;
  display: grid; grid-template-columns: 1fr 1fr; gap: 12px; text-align: left;
}
.guide-preview-card {
  padding: 13px 15px; border-radius: 10px; border: 1px dashed #D8E1E6;
  background: #FAFBFB;
}
.guide-preview-card.blue { background: #F7FAFF; border-color: #C7D9F8; }
.guide-preview-card.green { background: #F6FBF8; border-color: #BCE3CE; }
.guide-card-top { display: flex; align-items: center; gap: 7px; margin-bottom: 6px; font-size: 0.92rem; color: var(--ink); }
.guide-dot { width: 7px; height: 7px; border-radius: 999px; }
.guide-dot.blue { background: #2563EB; }
.guide-dot.green { background: #059669; }
.guide-preview-card p { margin: 0; font-size: 0.86rem; color: var(--ink-2); line-height: 1.6; }

.draft-status-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  flex-wrap: wrap; margin-bottom: 10px;
}
.draft-status-bar .tag { flex-shrink: 0; white-space: nowrap; }
.draft-card {
  margin: 10px 0; border: 1px solid #DCE4E8; border-radius: 12px;
  background: #FFFFFF; overflow: hidden;
  box-shadow: 0 2px 8px rgba(15, 31, 38, 0.03);
}
.draft-card.demand-card { border-left: 3px solid #2563EB; }
.draft-card.resource-card { border-left: 3px solid #059669; }
.draft-card-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 10px 14px; border-bottom: 1px solid #EEF2F4;
}
.draft-card-head.blue-head { background: #F4F8FF; }
.draft-card-head.green-head { background: #F2FBF6; }
.draft-card-body { padding: 14px 16px; }
.draft-card-body :deep(.field > span), .field-label-between > span { font-size: 0.86rem; color: var(--ink-2); font-weight: 500; }

.extra-toggle-wrap {
  margin-top: 12px; padding-top: 10px; border-top: 1px dashed #E5ECEF;
}
.extra-toggle-btn {
  border: 0; background: transparent; padding: 2px 0;
  font-size: 0.86rem; font-weight: 500; color: var(--brand); cursor: pointer;
}
.extra-toggle-btn:hover { text-decoration: underline; }

/* 录完同屏智能配货推荐 */
.match-result-workspace {
  flex: 1; min-height: 0; overflow-y: auto;
  padding: 20px 24px; background: #FAFBFB;
  display: flex; flex-direction: column; gap: 14px;
}
.match-saved-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 16px; border-radius: 12px;
  background: #ECFDF5; border: 1px solid #A7E3CA;
}
.match-saved-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.match-rec-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 2px 2px;
}
.match-rec-list { display: grid; gap: 10px; }
.match-rec-card {
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  padding: 14px 16px; border-radius: 12px;
  background: #FFFFFF; border: 1px solid #DCE4E8;
  box-shadow: 0 1px 4px rgba(15, 31, 38, 0.04);
}
.match-rec-main { display: grid; gap: 5px; min-width: 0; flex: 1; }
.match-rec-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.match-rec-top strong { font-size: 0.98rem; color: var(--ink); }
.match-rec-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.86rem; color: var(--ink-2); }
.match-rec-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

.record-footer {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 22px; border-top: 1px solid var(--line); background: #FFFFFF;
  flex-shrink: 0;
}
.footer-status { display: inline-flex; align-items: center; gap: 8px; }
.status-dot { width: 8px; height: 8px; border-radius: 999px; background: #CBD5E1; }
.status-dot.ready { background: #10B981; }
.drawer-save-meta { font-size: 0.86rem; color: var(--ink-2); }
.drawer-save-actions { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.static-field { min-height: 32px; display: flex; align-items: center; gap: 8px; color: var(--ink-3); font-size: 0.86rem; }

/* 群聊批量筛线索工作区样式 */
.group-source-bar {
  display: flex; align-items: center; gap: 8px;
  background: #FFFFFF; border: 1px solid #DCE4E8; border-radius: 10px;
  padding: 5px 10px;
}
.group-source-label { font-size: 0.86rem; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.group-source-input { border: 0 !important; box-shadow: none !important; min-height: 26px !important; padding: 2px 4px !important; font-size: 0.88rem; flex: 1; background: transparent; }
.guide-preview-grid.cols-3-cards { max-width: 580px; grid-template-columns: repeat(3, 1fr); }
.guide-dot.gray { background: #64748B; }

.batch-summary-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 12px; margin-bottom: 10px;
  border-radius: 10px; background: #F6F8F9; border: 1px solid #E5ECEF;
}
.batch-summary-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.noise-drawer-box {
  max-height: 136px; overflow-y: auto;
  margin-bottom: 10px; padding: 8px 12px;
  border-radius: 9px; background: #FAFBFB; border: 1px dashed #D8E1E6;
  display: grid; gap: 5px; font-size: 0.84rem;
}
.noise-row { display: flex; align-items: baseline; gap: 8px; color: var(--ink-3); }
.noise-reason { padding: 1px 6px; border-radius: 4px; background: #EEF2F4; color: var(--ink-2); font-size: 0.78rem; flex-shrink: 0; }
.noise-speaker { color: var(--ink-2); flex-shrink: 0; }
.noise-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.batch-filter-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  margin-bottom: 10px;
}
.batch-filter-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.chip-btn.chip-active { background: var(--brand); color: #FFFFFF; font-weight: 600; }
.chip-btn.match-chip:not(.chip-active) { background: #ECFDF5; color: #047857; border-color: #A7F3D0; }
.batch-select-actions { display: inline-flex; align-items: center; gap: 6px; }

.batch-card-list { display: grid; gap: 9px; }
.batch-lead-card {
  border: 1px solid #DCE4E8; border-radius: 11px; background: #FFFFFF;
  padding: 11px 13px; transition: border-color 0.14s, opacity 0.14s;
}
.batch-lead-card:hover { border-color: #B8C9D1; }
.batch-lead-card.unchecked { opacity: 0.62; background: #FAFBFB; }
.batch-lead-main { display: flex; align-items: flex-start; gap: 10px; }
.batch-check-wrap { padding-top: 3px; cursor: pointer; flex-shrink: 0; }
.batch-lead-content { flex: 1; min-width: 0; display: grid; gap: 5px; }
.batch-lead-top { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.batch-lead-title { font-size: 0.95rem; color: var(--ink); }
.batch-lead-sub { font-size: 0.86rem; color: var(--ink-2); line-height: 1.55; word-break: break-word; }
.batch-edit-toggle { flex-shrink: 0; white-space: nowrap; padding-top: 2px; }

.lead-state-pill {
  font-size: 0.78rem; font-weight: 600; padding: 1px 7px; border-radius: 999px; white-space: nowrap;
}
.lead-state-pill.fresh { background: #EEF6FF; color: #1D4ED8; }
.lead-state-pill.changed { background: #FEF3C7; color: #B45309; }
.lead-state-pill.repeat { background: #F1F5F9; color: #64748B; }
.lead-state-pill.similar { background: #F3F4F6; color: #475569; }
.lead-state-pill.role-confirm { background: #FFF7ED; color: #C2410C; border: 1px solid #FED7AA; }

.batch-role-switch {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
}

.lead-match-badge {
  font-size: 0.78rem; font-weight: 600; padding: 1px 8px; border-radius: 999px;
  background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; white-space: nowrap;
}
.batch-dup-action-row {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 2px;
}
.batch-lead-editor {
  margin-top: 10px; padding-top: 10px; border-top: 1px dashed #E5ECEF;
  display: grid; gap: 8px;
}
.batch-raw-quote {
  font-size: 0.82rem; line-height: 1.55; color: var(--ink-2); background: #F8FAFC;
  padding: 7px 10px; border-radius: 6px; white-space: pre-wrap; word-break: break-word;
}
.editor-head-left { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.editor-shell.drop-active {
  border-color: var(--brand);
  background: #F0F8FA;
  box-shadow: 0 0 0 3px rgba(19, 78, 94, 0.14);
}
.lead-state-pill.peer-highlight {
  background: #EEF2FF; color: #3730A3; border: 1px solid #C7D2FE;
}
.batch-truth-warn {
  font-size: 0.81rem; font-weight: 600; color: #B45309;
  background: #FFFBEB; border: 1px solid #FDE68A;
  padding: 4px 9px; border-radius: 7px; width: fit-content;
}
.batch-peer-bar {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  font-size: 0.82rem; padding: 4px 9px; border-radius: 7px;
  background: #F5F7FF; border: 1px solid #DDE3FD; width: fit-content;
}
.matched-deal-card {
  margin-bottom: 12px; padding: 11px 14px; border-radius: 11px;
  background: #F2FBF8; border: 1px solid #A7E3CA;
  display: grid; gap: 9px;
}
.matched-deal-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
.matched-deal-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.matched-deal-body { display: grid; gap: 8px; }
.matched-deal-row { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; }
.matched-reverse-box {
  padding: 8px 10px; border-radius: 8px; background: #FFFFFF; border: 1px dashed #B8DEC9;
  font-size: 0.84rem; line-height: 1.55; display: grid; gap: 3px;
}
.matched-deal-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.draft-restore-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 9px 18px;
  background: #FFFBEB;
  border-bottom: 1px solid #FDE68A;
  color: #92400E;
}
.draft-restore-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

@media (max-width: 880px) {
  .record-modal { height: 92vh; }
  .record-workspace { grid-template-columns: 1fr; overflow-y: auto; }
  .record-pane-left { border-right: 0; border-bottom: 1px solid var(--line); }
  .editor-textarea { min-height: 140px; }
  .record-pane-right { overflow-y: visible; }
  .guide-preview-grid, .guide-preview-grid.cols-3-cards { grid-template-columns: 1fr; }
}
</style>
