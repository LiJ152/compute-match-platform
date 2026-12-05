<template>
  <section v-if="deal" class="page">
    <TopbarPortal>
      <template #left>
        <button class="link-button" type="button" @click="$emit('navigate', 'deals')">‹ 返回商机看板</button>
        <span v-if="deal.isDemo" class="demo-pill">演示数据</span>
      </template>
    </TopbarPortal>

    <div class="detail-head">
      <div>
        <h1>{{ deal.title }}</h1>
        <p>{{ dealSummaryLine }}</p>
      </div>
      <div class="deal-head-actions">
        <Transition name="pill-fade">
          <div v-if="saveIndicator" class="autosave-pill" role="status">
            <span>✓ {{ saveIndicator }}</span>
            <button v-if="lastUndo" class="link-button" type="button" @click="undoLastAutoSave">撤销</button>
          </div>
        </Transition>
        <div class="actions">
          <button class="btn" type="button" @click="$emit('record', deal.id)">记一笔</button>
          <select v-if="resources.length > 1" v-model="selectedQuoteResourceId" class="select compact-input" style="width:auto" aria-label="选择报价货源">
            <option v-for="r in resources" :key="r.id" :value="r.id">{{ r.supplierName || '未命名货源' }}</option>
          </select>
          <button class="btn btn-orange" type="button" @click="showCustomerQuote = true">生成高清报价图</button>
          <button class="btn head-more-btn more-trigger" type="button" aria-label="更多操作" :aria-expanded="showHeadMenu" @click.stop="toggleHeadMenu($event)">···</button>
        </div>
      </div>
      <Teleport to="body">
        <div v-if="showHeadMenu" class="deal-head-menu" :style="{ top: headMenuPos.top + 'px', left: headMenuPos.left + 'px' }" @click.stop>
          <button v-if="deal.status !== '已关闭'" class="menu-item" type="button" @click="advanceStage(); showHeadMenu = false">手动推进到下一阶段</button>
          <button v-if="deal.status !== '已关闭'" class="menu-item" type="button" @click="showCloseModal = true; showHeadMenu = false">关闭商机（没谈成）</button>
          <button v-else class="menu-item" type="button" @click="reopenDeal(); showHeadMenu = false">重新开启商机</button>
          <div class="menu-divider"></div>
          <template v-if="!confirmingDeleteDeal">
            <button class="menu-item danger" type="button" @click="confirmingDeleteDeal = true">删除这张单子</button>
          </template>
          <div v-else class="menu-confirm">
            <span class="small text-red">删除后无法恢复，确认删除？</span>
            <div style="display:flex;gap:6px;justify-content:flex-end">
              <button class="btn btn-sm" type="button" @click="confirmingDeleteDeal = false">取消</button>
              <button class="btn btn-sm btn-danger" type="button" @click="removeDeal">确认删除</button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>

    <div v-if="deal.status === '已关闭'" class="banner red">
      <b>已关闭</b><span>{{ deal.closedReason || '关闭原因未记录' }}</span>
    </div>
    <div v-if="canSeeNet && priceInverted" class="banner red" style="margin-top:8px">
      <b>价格倒挂预警</b><span>同单位下对客报价（{{ currentQuote('customer')?.amount }}）低于上游报价（{{ currentQuote('upstream')?.amount }}），请核对金额或单位。</span>
    </div>
    <div v-if="canSeeNet && intermediaryOverLimit" class="banner red" style="margin-top:8px">
      <b>中介费用超限预警</b><span>当前中介费用占服务费 {{ intermediaryRatioPercent }}%，已超过 {{ state.taxConfig.intermediaryLimitRatio ?? 60 }}% 预警阈值。</span>
    </div>
    <div v-if="expiredWarnings.length" class="banner" style="margin-top:8px">
      <b>临期 / 过期提醒</b><span>{{ expiredWarnings.join('；') }}</span>
    </div>
    <div v-if="!demand" class="banner" style="margin-top:8px">
      关联需求缺失。此撮合单仍可补充跟进与报价，需求关系需要修复后才能用于完整匹配。
    </div>

    <div class="stage-line stage-line-compact card" aria-label="撮合阶段">
      <button
        v-for="(stage, idx) in stages"
        :key="stage"
        type="button"
        class="stage-node stage-btn"
        :class="{ done: idx < Number(deal.stage), current: idx === Number(deal.stage) }"
        :disabled="deal.status === '已关闭'"
        :title="deal.status === '已关闭' ? '已关闭商机不可切换阶段' : `点击切换到「${stage}」`"
        @click="jumpToStage(idx)"
      >
        <i class="stage-dot"></i><span>{{ stage }}</span>
      </button>
    </div>

    <!-- 顶部固定精简摘要条 -->
    <section class="card deal-summary-strip">
      <div class="summary-cell">
        <label>需求方</label>
        <div class="summary-val">
          <strong>{{ demand?.customerName || '待补' }}</strong>
          <button v-if="demand?.customerName" class="link-button" type="button" style="font-size:12px" @click="$emit('open-profile', { company: demand.customerName })">全貌</button>
        </div>
      </div>
      <div class="summary-cell">
        <label>候选货源</label>
        <div class="summary-val">
          <strong>{{ resourceNames || '待补' }}</strong>
          <button v-if="resources[0]?.supplierName" class="link-button" type="button" style="font-size:12px" @click="$emit('open-profile', { company: resources[0].supplierName })">全貌</button>
        </div>
      </div>
      <div class="summary-cell">
        <label>下一步 / 期限</label>
        <div class="summary-val">
          <strong>{{ deal.nextStep || '待补' }}</strong>
          <span class="tag" :class="deal.nextStepDue ? 'blue' : 'gray'">{{ deal.nextStepDue || '无截止' }}</span>
        </div>
      </div>
      <div class="summary-cell summary-cell-profit">
        <label>预计税后净收入</label>
        <div class="summary-val">
          <strong class="num text-teal">
            <RollingNumber v-if="canSeeNet" :value="profit.netIncome" format="money2" />
            <template v-else>已隐藏</template>
          </strong>
          <span v-if="canSeeNet" class="small muted num">净利率 {{ (Number(profit.netProfitMargin || 0) * 100).toFixed(1) }}% · 保护期 {{ (deal.fee?.protectionDays ?? deal.registration?.protectionDays) ? (deal.fee?.protectionDays ?? deal.registration?.protectionDays) + '天' : '待补' }}</span>
          <button v-if="canSeeNet && !(Number(deal.fee?.amount) > 0) && spreadSuggestedFee" type="button" class="link-button" style="font-size:12px" @click="quickApplySpreadFromHeader">
            有差价可算 · 去填入 →
          </button>
        </div>
      </div>
    </section>

    <div v-if="currentActionGuide" class="deal-guide-bar" :class="currentActionGuide.tone">
      <div class="deal-guide-copy">
        <span class="tag" :class="currentActionGuide.tagTone">{{ currentActionGuide.stepLabel }}</span>
        <strong>{{ currentActionGuide.text }}</strong>
      </div>
      <div class="actions">
        <button v-if="currentActionGuide.secondaryCta" class="btn btn-sm" type="button" @click="handleGuideAction(currentActionGuide.secondaryAction)">
          {{ currentActionGuide.secondaryCta }}
        </button>
        <button v-if="currentActionGuide.cta" class="btn btn-pri" type="button" @click="handleGuideAction(currentActionGuide.action)">
          {{ currentActionGuide.cta }}
        </button>
      </div>
    </div>

    <!-- 4 个阶段化页签 -->
    <div ref="dealTabsBarRef" class="deal-tabs-bar" role="tablist" aria-label="商机详情页签">
      <button :class="['deal-tab-btn', { active: activeTab === 'quoting' }]" type="button" @click="activeTab = 'quoting'">① 配货报价</button>
      <button :class="['deal-tab-btn', { active: activeTab === 'poc' }]" type="button" @click="activeTab = 'poc'">
        ② 试机与报备
        <span v-if="pocForm.status && pocForm.status !== '未安排'" class="tag" :class="pocTone(pocForm.status)">{{ pocForm.status }}</span>
      </button>
      <button :class="['deal-tab-btn', { active: activeTab === 'finance' }]" type="button" @click="activeTab = 'finance'">③ 签约算账</button>
      <button :class="['deal-tab-btn', { active: activeTab === 'followup' }]" type="button" @click="activeTab = 'followup'">
        ④ 跟进与证据
        <span v-if="timeline.length" class="tag gray num">{{ timeline.length }}</span>
      </button>
    </div>

    <div class="stack">
      <!-- 页签 1：配货报价 -->
      <div v-show="activeTab === 'quoting'" class="stack">
        <section class="card">
          <div class="card-h"><b>供需桥接与报价版本</b><span>上游 / 对客独立版本</span></div>
          <div class="card-body">
            <div class="deal-bridge-banner">
              <div class="bridge-grid">
                <div class="bridge-side bridge-side-customer">
                  <div class="bridge-side-info">
                    <span class="bridge-role"><i class="bridge-dot customer" aria-hidden="true"></i>需求方 · 目标客户</span>
                    <strong class="bridge-entity" :title="demand?.customerName || '待补需求'">{{ demand?.customerName || '待补需求' }}</strong>
                  </div>
                  <div class="bridge-side-quote">
                    <strong v-if="currentQuote('customer')?.amount != null" class="bridge-amount num">{{ moneyQuote(currentQuote('customer').amount) }}</strong>
                    <span v-else class="bridge-pending">待报价</span>
                    <small v-if="currentQuote('customer')?.amount != null" class="bridge-unit">{{ currentQuote('customer')?.unit || '' }}</small>
                  </div>
                </div>

                <div class="bridge-center-badge" aria-hidden="true">⇄</div>

                <div class="bridge-side bridge-side-upstream">
                  <div class="bridge-side-info">
                    <span class="bridge-role"><i class="bridge-dot upstream" aria-hidden="true"></i>供给方 · 上游资源</span>
                    <strong class="bridge-entity" :title="resourceNames || '资源待补'">{{ resourceNames || '资源待补' }}</strong>
                  </div>
                  <div class="bridge-side-quote">
                    <template v-if="canSeeNet">
                      <strong v-if="currentQuote('upstream')?.amount != null" class="bridge-amount num">{{ moneyQuote(currentQuote('upstream').amount) }}</strong>
                      <span v-else class="bridge-pending">待报价</span>
                      <small v-if="currentQuote('upstream')?.amount != null" class="bridge-unit">{{ currentQuote('upstream')?.unit || '' }}</small>
                    </template>
                    <span v-else class="bridge-pending">底价已隐藏</span>
                  </div>
                </div>
              </div>
              <div class="bridge-footnote">
                <span class="bridge-foot-pill">平台居间</span>
                <span>服务费单独约定，供需双方直接签约</span>
              </div>
            </div>
            <div class="quote-columns">
              <div v-for="side in quoteSides" :key="side.key" class="quote-pane" :class="'quote-pane-' + side.key">
                <div class="quote-pane-head">
                  <h3>{{ side.label }}报价</h3>
                  <span class="tag" :class="side.key === 'upstream' ? 'blue' : 'amber'">{{ side.key === 'upstream' ? '成本底价' : '对外卖价' }}</span>
                </div>
                <div class="quote-current" v-if="currentQuote(side.key)">
                  <div class="quote-current-head">
                    <b v-if="side.key !== 'upstream' || canSeeNet" class="num">v{{ currentQuote(side.key).version }} · {{ moneyQuote(currentQuote(side.key).amount) }} {{ currentQuote(side.key).unit }}</b>
                    <b v-else class="muted">v{{ currentQuote(side.key).version }} · 底价已隐藏（演示模式）</b>
                    <span class="tag" :class="quoteTone(currentQuote(side.key).status)">{{ currentQuote(side.key).status }}</span>
                  </div>
                  <small>{{ currentQuote(side.key).priceMode }}<template v-if="canSeeNet"> · 税率 {{ currentQuote(side.key).taxRate }}%</template> · {{ currentQuote(side.key).invoiceType }} · 有效期 {{ currentQuote(side.key).validUntil || '待补' }}</small>
                  <small>书面依据：{{ evidenceLabel(currentQuote(side.key).evidenceId) }}</small>
                </div>
                <div v-else class="empty compact-empty">暂无报价版本</div>
                <div v-if="canEdit && (side.key !== 'upstream' || canSeeNet)" class="quick-quote-box">
                  <div class="small muted" style="margin-bottom:6px">{{ currentQuote(side.key) ? `改价：录入${side.label}新报价（旧版本自动保留）` : `录入首版${side.label}报价` }}</div>
                  <div class="quick-quote-row">
                    <input v-model="quoteForms[side.key].amount" class="input num" type="number" min="0" step="0.01" placeholder="金额（元）" @keydown.enter.prevent="addQuote(side.key)" />
                    <select v-model="quoteForms[side.key].unit" class="select" aria-label="计价单位">
                      <option v-for="u in QUOTE_UNITS" :key="u">{{ u }}</option>
                    </select>
                    <DatePicker v-model="quoteForms[side.key].validUntil" preset="validity" placeholder="有效期（选填）" aria-label="报价有效期" />
                    <button class="btn btn-pri btn-sm" type="button" @click="addQuote(side.key)">保存</button>
                  </div>
                  <details class="fin-more" style="margin-top:6px">
                    <summary>更多：含税口径、发票、税率、依据与改价原因</summary>
                    <div class="form-grid cols-3">
                      <label class="field">价格模式<select v-model="quoteForms[side.key].priceMode" class="select"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
                      <label class="field">发票类型<select v-model="quoteForms[side.key].invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
                      <label v-if="canSeeNet" class="field">税率 %<input v-model="quoteForms[side.key].taxRate" class="input" type="number" min="0" step="0.01" /></label>
                      <label class="field">确认来源<select v-model="quoteForms[side.key].sourceType" class="select"><option value="书面证明">书面证明</option><option value="人工确认">人工确认（待书面）</option><option value="公开来源">公开来源（待核验）</option></select></label>
                      <label v-if="evidenceOptions.length" class="field">关联凭据<select v-model="quoteForms[side.key].evidenceId" class="select"><option value="">待书面</option><option v-for="item in evidenceOptions" :key="item.id" :value="item.id">{{ item.sourceType }} · {{ item.note || item.kind }}</option></select></label>
                      <label class="field span-3">改价原因<input v-model="quoteForms[side.key].changeReason" class="input" placeholder="如：机房让利 / 客户还价" /></label>
                    </div>
                  </details>
                </div>
                <details v-if="quoteHistory(side.key).length > 1 && (side.key !== 'upstream' || canSeeNet)" class="quote-history fin-more">
                  <summary>查看历史 {{ quoteHistory(side.key).length }} 版</summary>
                  <div v-for="item in quoteHistory(side.key)" :key="item.id" class="history-row">
                    <span class="num">v{{ item.version }} · {{ moneyQuote(item.amount) }} {{ item.unit }}</span>
                    <span>{{ item.status }} · {{ item.validUntil || '有效期待补' }}</span>
                  </div>
                </details>
              </div>
            </div>
          </div>
        </section>

        <div class="two-col">
          <section v-if="canSeeNet" class="card">
            <div class="card-h"><b>谈价小工具</b><span>客户还价时用</span></div>
            <div class="card-body">
              <details class="fin-more" style="margin-top:0">
                <summary>客户还价反推：最低能接多少底价</summary>
              <div class="form-grid" style="gap:8px">
                <label class="field">客户还价含税单价（元）<input v-model.number="reverseForm.targetCustomerPrice" class="input" type="number" min="0" step="100" /></label>
                <label class="field">最低保底税后净利（元）<input v-model.number="reverseForm.minNetIncome" class="input" type="number" min="0" step="100" /></label>
              </div>
              <div v-if="reverseResult" class="reverse-result-box">
                <div class="calc-row"><span>所需最低服务费</span><strong class="num">{{ money(reverseResult.requiredServiceFeeGrossAmount) }}</strong></div>
                <div class="calc-row"><span>上游最高可接价</span><strong class="num text-teal">{{ money(reverseResult.maxAcceptableUpstreamPrice) }}</strong></div>
              </div>
              </details>
              <details class="fin-more">
                <summary>单价口径换算（台/月 ↔ 卡/月 ↔ 卡/时）</summary>
                <PriceUnitConverter :open-by-default="true" :flat="true" @notify="$emit('notify', $event)" />
              </details>
            </div>
          </section>

          <section class="card">
            <div class="card-h"><b>库存 / 证据状态</b></div>
            <div class="card-body">
              <div v-for="resource in resources" :key="resource.id" class="evidence-row">
                <b>{{ resource.supplierName }}</b><span class="tag amber">{{ resource.stockStatus || '待确认' }}</span>
                <small>库存确认 {{ resource.stock?.confirmedAt || '待补' }} · 报价有效期 {{ currentResourceQuote(resource)?.validUntil || '待补' }}</small>
              </div>
              <div class="small muted">库存确认时间与报价有效期分别记录，未知库存不代表确定可交付。</div>
            </div>
          </section>
        </div>
      </div>

      <!-- 页签 2：试机与报备 -->
      <div v-show="activeTab === 'poc'" class="stack">
        <section class="card">
          <div class="card-h">
            <b>试机验收与防跳单报备</b>
            <span class="small muted">改完自动保存</span>
          </div>
          <div class="card-body">
            <div class="poc-status-row">
              <span class="small muted">试机进度（点一下立即保存，阶段自动推进）：</span>
              <button
                v-for="s in POC_STEPS"
                :key="s"
                type="button"
                :class="['qv-pill', { active: pocForm.status === s }]"
                :disabled="!canEdit"
                @click="setPocStatus(s)"
              >{{ s }}</button>
              <button v-if="pocForm.status === '验收通过'" class="btn btn-sm btn-pri" type="button" style="margin-left:auto" @click="activeTab = 'finance'">下一步：去签约算账 →</button>
            </div>
            <div class="form-grid cols-3">
              <div class="field">
                <span class="field-line">试机开始<button v-if="canEdit" type="button" class="link-button mini-link" @click="pocForm.startAt = todayStr(); autoSavePoc()">今天</button></span>
                <DatePicker v-model="pocForm.startAt" preset="followup" :disabled="!canEdit" aria-label="试机开始" @change="autoSavePoc" />
              </div>
              <div class="field">
                <span class="field-line">试机截止
                  <span v-if="canEdit" style="display:inline-flex;gap:4px">
                    <button type="button" class="link-button mini-link" @click="setPocEndAfter(1)">+1天</button>
                    <button type="button" class="link-button mini-link" @click="setPocEndAfter(3)">+3天</button>
                  </span>
                </span>
                <DatePicker v-model="pocForm.endAt" preset="followup" :disabled="!canEdit" aria-label="试机截止" @change="autoSavePoc" />
              </div>
              <label class="field">机房运维对接人<input v-model="pocForm.opsContact" class="input" :disabled="!canEdit" placeholder="如：陈工（运维）" @change="autoSavePoc" /></label>
              <label class="field span-2">测试账号 / 环境说明<input v-model="pocForm.accountNote" class="input" :disabled="!canEdit" placeholder="如：2小时 SSH 压测窗口" @change="autoSavePoc" /></label>
              <label class="field">压测与验卡结论<input v-model="pocForm.resultNote" class="input" :disabled="!canEdit" placeholder="如 NCCL 带宽达标、无掉卡" @change="autoSavePoc" /></label>
            </div>
            <div class="poc-check-grid">
              <label class="checkline"><input v-model="pocForm.checklist.accountReady" type="checkbox" :disabled="!canEdit" @change="autoSavePoc" />测试账号与窗口已就绪</label>
              <label class="checkline"><input v-model="pocForm.checklist.gpuVramVerified" type="checkbox" :disabled="!canEdit" @change="autoSavePoc" />卡型与显存核验通过</label>
              <label class="checkline"><input v-model="pocForm.checklist.bandwidthMeasured" type="checkbox" :disabled="!canEdit" @change="autoSavePoc" />IB / RoCE 带宽实测达标</label>
              <label class="checkline"><input v-model="pocForm.checklist.customerSigned" type="checkbox" :disabled="!canEdit" @change="autoSavePoc" />客户已确认试机验收</label>
            </div>

            <div class="sub-divider"></div>
            <div class="sub-title"><b>防跳单报备留痕</b><span class="small muted">保护期会同步到服务费约定</span></div>
            <div class="form-grid cols-3">
              <div class="field"><span>首次推荐日期</span><DatePicker v-model="regForm.firstRecommendedAt" preset="record" :disabled="!canEdit" aria-label="首次推荐日期" @change="autoSaveRegistration" /></div>
              <label class="field">报备对象（上游对接人）<input v-model="regForm.reportedTo" class="input" :disabled="!canEdit" placeholder="如：王经理 / A智算" @change="autoSaveRegistration" /></label>
              <div class="field">
                <span class="field-line">保护期（天）
                  <span v-if="canEdit" style="display:inline-flex;gap:4px">
                    <button v-for="d in [30, 60, 90]" :key="d" type="button" class="link-button mini-link" @click="regForm.protectionDays = d; autoSaveRegistration()">{{ d }}</button>
                  </span>
                </span>
                <input v-model.number="regForm.protectionDays" class="input" type="number" min="0" :disabled="!canEdit" @change="autoSaveRegistration" />
              </div>
              <label class="field span-3">报备备注<input v-model="regForm.note" class="input" :disabled="!canEdit" placeholder="如：微信群已书面报备客户名称与需求" @change="autoSaveRegistration" /></label>
            </div>
          </div>
        </section>
      </div>

      <!-- 页签 3：签约算账（账目一览 + 三步走 + 同行分佣） -->
      <div v-show="activeTab === 'finance'" class="stack">
        <section class="card fin-summary-card">
          <div class="fin-summary">
            <div class="fin-sum-cell">
              <span>服务费（我收）</span>
              <strong class="num">
                <RollingNumber v-if="canSeeNet" :value="liveFeeAmount" format="money2" />
                <template v-else>已隐藏</template>
              </strong>
            </div>
            <span class="fin-op" aria-hidden="true">−</span>
            <div class="fin-sum-cell">
              <span>分给同行</span>
              <strong class="num">
                <RollingNumber v-if="canSeeNet" :value="liveProfit.intermediaryCostsAmount" format="money2" />
                <template v-else>已隐藏</template>
              </strong>
            </div>
            <template v-if="canSeeNet">
              <span class="fin-op" aria-hidden="true">−</span>
              <div class="fin-sum-cell">
                <span>税费</span>
                <strong class="num"><RollingNumber :value="finTaxTotal" format="money2" /></strong>
              </div>
            </template>
            <span class="fin-op" aria-hidden="true">=</span>
            <div class="fin-sum-cell fin-sum-net">
              <span>到手净赚</span>
              <strong class="num">
                <RollingNumber v-if="canSeeNet" :value="liveProfit.netIncome" format="money2" />
                <template v-else>已隐藏</template>
              </strong>
            </div>
          </div>
          <div class="fin-summary-foot">
            <span class="small muted">
              <template v-if="!canSeeNet">对外演示隐私模式已生效，服务费、同行分佣与利润明细均已隐藏（可在右上角系统设置切回全权限）</template>
              <template v-else-if="!(liveFeeAmount > 0)">还没定服务费，在下方第 2 步填一个数，这里会实时算出到手多少</template>
              <template v-else>已收款 {{ settledNodeSummary }} · 净利率 {{ (Number(liveProfit.netProfitMargin || 0) * 100).toFixed(1) }}%</template>
            </span>
            <div class="actions">
              <button v-if="canSeeNet" class="link-button" type="button" @click="showTaxDetail = !showTaxDetail">{{ showTaxDetail ? '收起税费明细 ▴' : '看税费明细 ▾' }}</button>
              <button v-if="canSeeNet" class="link-button" type="button" @click="copyInternalSettlement">复制财务对账单</button>
            </div>
          </div>
          <div v-if="canSeeNet && showTaxDetail" class="form-grid cols-3 fin-tax-detail">
            <div class="calc-row"><span>服务费不含税</span><strong class="num">{{ money(liveProfit.serviceFeeNetAmount) }}</strong></div>
            <div class="calc-row"><span>应纳增值税</span><strong class="num">{{ money(liveProfit.vatPayableAmount) }}</strong></div>
            <div class="calc-row"><span>附加税</span><strong class="num">{{ money(liveProfit.surchargeAmount) }}</strong></div>
            <div class="calc-row"><span>同行净成本</span><strong class="num">{{ money(liveProfit.intermediaryCostsAmount) }}</strong></div>
            <div class="calc-row"><span>所得税</span><strong class="num">{{ money(liveProfit.incomeTaxAmount) }}</strong></div>
            <div class="calc-row"><span>税率口径</span><strong>{{ feeForm.priceMode || '含税' }} · {{ feeForm.taxRate }}%</strong></div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <b>三步搞定签约收款</b>
            <span>改完自动保存 · 完成的步骤自动收起</span>
          </div>
          <div class="card-body fin-steps">
            <!-- 第 1 步：签合同 -->
            <div class="fin-step" :class="{ done: finStepDone.contract }">
              <div class="fin-step-head">
                <i class="fin-step-no">{{ finStepDone.contract ? '✓' : '1' }}</i>
                <b>签合同</b>
                <span v-if="finStepDone.contract && !expandedSteps.contract" class="fin-step-summary">{{ contractStepSummary }}</span>
                <span v-else class="small muted">供需双方直接签，这里只记关键信息</span>
                <button v-if="finStepDone.contract && canEdit" class="link-button fin-step-toggle" type="button" @click="expandedSteps.contract = !expandedSteps.contract">{{ expandedSteps.contract ? '收起' : '修改' }}</button>
              </div>
              <div class="fin-step-body">
                <template v-if="!finStepDone.contract || expandedSteps.contract">
                  <div v-if="canEdit && !contract.signedAt" class="fin-quick-row">
                    <button class="btn btn-sm btn-pri" type="button" @click="signTodayAndStart">今天签约并起租</button>
                    <span class="small muted">一次填好签约日和起租日，日期不对再改</span>
                  </div>
                  <div class="form-grid cols-4">
                    <label class="field">合同编号（选填）<input v-model="contract.number" class="input" :disabled="!canEdit" placeholder="没有可留空" @change="autoSaveFinance" /></label>
                    <div class="field">
                      <span class="field-line">签约日期<button v-if="canEdit" type="button" class="link-button mini-link" @click="contract.signedAt = todayStr(); autoSaveFinance()">今天</button></span>
                      <DatePicker v-model="contract.signedAt" preset="record" :disabled="!canEdit" aria-label="签约日期" @change="autoSaveFinance" />
                    </div>
                    <div class="field">
                      <span class="field-line">起租日期<button v-if="canEdit" type="button" class="link-button mini-link" @click="contract.leaseStartAt = contract.signedAt || todayStr(); autoSaveFinance()">同签约日</button></span>
                      <DatePicker v-model="contract.leaseStartAt" preset="lease" :disabled="!canEdit" aria-label="起租日期" @change="autoSaveFinance" />
                    </div>
                    <div class="field">
                      <span>租期（月）</span>
                      <input v-model.number="contract.leaseMonths" class="input" type="number" min="1" :disabled="!canEdit" placeholder="如 12" @change="autoSaveFinance" />
                    </div>
                  </div>
                  <div v-if="canEdit" class="fin-chip-row">
                    <span class="small muted">常用租期：</span>
                    <button v-for="m in [3, 6, 12, 24]" :key="m" type="button" :class="['qv-pill', { active: Number(contract.leaseMonths) === m }]" @click="contract.leaseMonths = m; autoSaveFinance()">{{ m }} 个月</button>
                  </div>
                  <div class="fin-inline-meta">
                    到期日：<b>{{ computedLeaseEnd || '填起租日期和租期后自动算' }}</b>
                    <span class="muted"> · 到期前 30 天首页会自动提醒您谈续租</span>
                  </div>
                  <details class="fin-more">
                    <summary>更多：签约主体、验收日期与交付记录</summary>
                    <div class="form-grid">
                      <label class="field">需求方签约主体<input v-model="contract.customerEntity" class="input" :disabled="!canEdit" placeholder="默认客户名称" @change="autoSaveFinance" /></label>
                      <label class="field">供给方签约主体<input v-model="contract.supplierEntity" class="input" :disabled="!canEdit" placeholder="默认机房名称" @change="autoSaveFinance" /></label>
                      <div class="field"><span>验收日期</span><DatePicker v-model="delivery.acceptedAt" preset="record" :disabled="!canEdit" aria-label="验收日期" @change="autoSaveFinance" /></div>
                      <label class="field">交付与验收记录<input v-model="delivery.note" class="input" :disabled="!canEdit" placeholder="如：12/2 开机，客户书面验收" @change="autoSaveFinance" /></label>
                    </div>
                  </details>
                </template>
                <div class="fin-delivery">
                  <span class="small muted">机器交付：</span>
                  <button
                    v-for="s in DELIVERY_STEPS"
                    :key="s"
                    type="button"
                    :class="['qv-pill', { active: delivery.status === s }]"
                    :disabled="!canEdit"
                    @click="setDeliveryStatus(s)"
                  >{{ s }}</button>
                  <span v-if="delivery.acceptedAt" class="small muted">验收于 {{ delivery.acceptedAt }}</span>
                  <span v-if="deal.contract?.stockDeducted" class="tag teal" style="margin-left:4px">✓ 已从机房扣减 {{ deal.contract.stockDeductedQty || acceptDeductQty }} 台</span>
                  <button
                    v-else-if="delivery.status === '已验收' && canDeductStockOnAccept"
                    type="button"
                    class="link-button"
                    style="font-size:12px"
                    @click="deductStockNow"
                  >从「{{ primaryResourceForStock.supplierName }}」扣减 {{ acceptDeductQty }} 台库存</button>
                </div>
                <div v-if="delivery.status === '已验收' && resources[0]" class="fin-delivery" style="margin-top:6px">
                  <span class="small muted">机房本单履约评价（3秒留底）：</span>
                  <button
                    type="button"
                    :class="['qv-pill', { active: resources[0].supplierCredit?.deliveryPunctuality === '准时交付' }]"
                    @click="toggleResourceCreditTag('deliveryPunctuality', '准时交付')"
                  >准时交付</button>
                  <button
                    type="button"
                    :class="['qv-pill', { active: String(resources[0].supplierCredit?.pocPassRate || '').includes('高') }]"
                    @click="toggleResourceCreditTag('pocPassRate', '高配合·稳定')"
                  >运行稳定</button>
                  <button
                    type="button"
                    :class="['qv-pill', { active: resources[0].supplierCredit?.invoiceCooperation === '开票配合高' }]"
                    @click="toggleResourceCreditTag('invoiceCooperation', '开票配合高')"
                  >开票配合</button>
                </div>
              </div>
            </div>

            <!-- 第 2 步：定服务费 -->
            <div v-if="canSeeNet" class="fin-step" :class="{ done: finStepDone.fee }">
              <div class="fin-step-head">
                <i class="fin-step-no">{{ finStepDone.fee ? '✓' : '2' }}</i>
                <b>定服务费</b>
                <span v-if="finStepDone.fee && !expandedSteps.fee" class="fin-step-summary">服务费 {{ money(liveFeeAmount) }} · {{ feeForm.payer || '客户' }}付 · {{ feeForm.invoiceType || '发票待补' }}</span>
                <span v-else class="small muted">平台只单收居间服务费</span>
                <button v-if="finStepDone.fee && canEdit" class="link-button fin-step-toggle" type="button" @click="expandedSteps.fee = !expandedSteps.fee">{{ expandedSteps.fee ? '收起' : '修改' }}</button>
              </div>
              <div v-if="!finStepDone.fee || expandedSteps.fee" class="fin-step-body">
                <div class="fin-fee-row">
                  <label class="field fin-fee-amount">
                    <span>服务费总额（含税，元）</span>
                    <input v-model="feeForm.amount" class="input fin-fee-input num" type="number" min="0" step="0.01" :disabled="!canEdit" placeholder="填这单您总共收多少" @change="autoSaveFinance" />
                  </label>
                  <div class="field">
                    <span>谁付给您</span>
                    <div class="fin-pills">
                      <button v-for="p in ['客户', '上游', '双方']" :key="p" type="button" :class="['qv-pill', { active: feeForm.payer === p }]" :disabled="!canEdit" @click="feeForm.payer = p; autoSaveFinance()">{{ p }}付</button>
                    </div>
                  </div>
                </div>
                <div v-if="spreadSuggestedFee && Number(feeForm.amount) !== spreadSuggestedFee.amount" class="fin-suggest">
                  <span>按两边报价差价算：<b class="num">¥{{ spreadSuggestedFee.amount.toLocaleString('zh-CN') }}</b>（{{ spreadSuggestedFee.desc }}）</span>
                  <button v-if="canEdit" class="btn btn-sm" type="button" @click="applySpreadFee">用这个数</button>
                </div>
                <details class="fin-more">
                  <summary>更多：税率、发票、保护期、收费条件</summary>
                  <div class="form-grid cols-3">
                    <label class="field">计价方式<select v-model="feeForm.priceMode" class="select" :disabled="!canEdit" @change="autoSaveFinance"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
                    <label v-if="canSeeNet" class="field">税率 %（待财务确认）<input v-model="feeForm.taxRate" class="input" type="number" min="0" step="0.01" :disabled="!canEdit" @change="autoSaveFinance" /></label>
                    <label class="field">发票类型<select v-model="feeForm.invoiceType" class="select" :disabled="!canEdit" @change="autoSaveFinance"><option>待补</option><option>专票</option><option>普票</option><option>对方无需</option></select></label>
                    <label class="field">客户保护期（天）<input v-model.number="feeForm.protectionDays" class="input" type="number" min="0" placeholder="如 90" :disabled="!canEdit" @change="autoSaveFinance" /></label>
                    <label class="field span-2">服务费触发条件<input v-model="feeForm.trigger" class="input" placeholder="如 供需直签主合同且首付款到账后 5 个工作日" :disabled="!canEdit" @change="autoSaveFinance" /></label>
                    <label class="field">结算状态（一般自动更新）<select v-model="feeForm.status" class="select" :disabled="!canEdit" @change="autoSaveFinance"><option>未约定</option><option>已约定·待结算</option><option>部分结算</option><option>已结清</option><option>异常·争议</option></select></label>
                  </div>
                </details>
              </div>
            </div>

            <!-- 第 3 步：收服务费 -->
            <div v-if="canSeeNet" class="fin-step" :class="{ done: finStepDone.paid }">
              <div class="fin-step-head">
                <i class="fin-step-no">{{ finStepDone.paid ? '✓' : '3' }}</i>
                <b>收服务费</b>
                <span v-if="finStepDone.paid && !expandedSteps.paid" class="fin-step-summary">已全部到账 · {{ settledNodeSummary }}</span>
                <span v-else class="small muted">{{ feeForm.nodes.length ? settledNodeSummary : '选一种收法，自动生成收款计划' }}</span>
                <button v-if="finStepDone.paid && canEdit" class="link-button fin-step-toggle" type="button" @click="expandedSteps.paid = !expandedSteps.paid">{{ expandedSteps.paid ? '收起' : '查看明细' }}</button>
              </div>
              <div v-if="!finStepDone.paid || expandedSteps.paid" class="fin-step-body">
                <div v-if="!feeForm.nodes.length" class="fin-plan">
                  <span class="small">怎么收？</span>
                  <button class="btn btn-sm" type="button" :disabled="!canEdit" @click="generateFeePlan('once')">一次收齐</button>
                  <button class="btn btn-sm" type="button" :disabled="!canEdit" @click="generateFeePlan('half')">首付 50% + 尾款</button>
                  <button class="btn btn-sm" type="button" :disabled="!canEdit" @click="generateFeePlan('monthly')">按月收（{{ planMonths }} 期）</button>
                  <button v-if="canEdit" class="link-button" type="button" @click="addFeeNode">自己加一笔</button>
                </div>
                <div v-else class="fin-nodes">
                  <div v-for="(node, index) in feeForm.nodes" :key="node.id || index" class="fin-node-row" :class="{ paid: node.status === '已收付', late: isNodeLate(node) }">
                    <template v-if="editingNodeIndex === index">
                      <input v-model="node.name" class="input compact-input" :disabled="!canEdit" placeholder="款项名称" />
                      <DatePicker v-model="node.plannedAt" :compact="true" preset="followup" :disabled="!canEdit" aria-label="计划收款日期" />
                      <input v-model="node.amount" class="input compact-input num" type="number" min="0" step="0.01" :disabled="!canEdit" placeholder="金额" />
                      <div class="node-edit-actions">
                        <button class="link-button danger" type="button" @click="removeFeeNode(index)">删除这笔</button>
                        <button class="btn btn-sm btn-pri" type="button" @click="finishEditNode">完成</button>
                      </div>
                    </template>
                    <template v-else>
                      <div class="node-main">
                        <b>{{ node.name || `第 ${index + 1} 笔` }}</b>
                        <span class="small" :class="isNodeLate(node) ? 'text-red' : 'muted'">{{ node.plannedAt || '日期待定' }}{{ isNodeLate(node) ? ' · 已逾期' : '' }}</span>
                      </div>
                      <strong class="num node-amount">{{ money(node.amount) }}</strong>
                      <div class="node-actions">
                        <button class="node-check" :class="{ on: node.status === '已收付' }" type="button" :disabled="!canEdit" @click="toggleNodePaid(node)">{{ node.status === '已收付' ? '✓ 已到账' : '到账' }}</button>
                        <button class="node-check" :class="{ on: node.invoiceStatus === '已开' }" type="button" :disabled="!canEdit" @click="toggleNodeInvoice(node)">{{ node.invoiceStatus === '已开' ? '✓ 已开票' : '开票' }}</button>
                        <button v-if="canEdit" class="node-more-btn node-more-trigger" type="button" title="修改或删除这笔" @click.stop="editingNodeIndex = index">···</button>
                      </div>
                    </template>
                  </div>
                  <div class="fin-nodes-foot">
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                      <button v-if="canEdit" class="link-button" type="button" @click="addFeeNode">+ 再加一笔</button>
                      <button v-if="canEdit && unpaidNodeCount > 1" class="link-button" type="button" @click="markAllNodesPaid">全部标记到账</button>
                    </div>
                    <span class="small" :class="planSumMismatch ? 'text-amber' : 'muted'">
                      计划合计 ¥{{ planSum.toLocaleString('zh-CN') }}<template v-if="planSumMismatch">，和服务费 ¥{{ Number(liveFeeAmount).toLocaleString('zh-CN') }} 对不上，请核对</template>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section v-if="canSeeNet" class="card">
          <div class="card-h">
            <b>同行分佣</b>
            <span>{{ (deal.intermediaryFees || []).length ? `${deal.intermediaryFees.length} 家同行参与分佣` : '这单没有同行分钱可直接跳过' }}</span>
          </div>
          <div class="card-body">
            <div v-for="entry in deal.intermediaryFees || []" :key="entry.id" class="intermediary-row">
              <div>
                <b>{{ intermediaryName(entry.intermediaryId) }}</b>
                <small>{{ entry.role || '渠道' }} · {{ (entry.fee?.method === '比例' || entry.fee?.method === '阶梯') && entry.fee?.value != null ? `按 ${entry.fee.value}%` : '固定金额' }} · {{ entry.payer || '平台' }}付 · {{ entry.fee?.invoiceType || '发票待补' }}</small>
              </div>
              <strong class="num">{{ money(resolveIntermediaryAmount(entry, liveFeeAmount)) }}</strong>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <select class="select compact-input" style="width:auto" :value="entry.fee?.status || entry.status || '未约定'" :disabled="!canEdit" @change="updateIntermediaryStatus(entry, $event.target.value)"><option v-for="s in INTERMEDIARY_FEE_STATUSES" :key="s">{{ s }}</option></select>
                <button class="btn btn-sm" type="button" @click="copyIntermediarySettlement(entry)">复制核对单</button>
                <button v-if="canEdit" class="btn btn-sm" type="button" @click="startEditIntermediary(entry)">编辑</button>
                <template v-if="canEdit && deletingIntermediaryId !== entry.id">
                  <button class="btn btn-sm btn-danger" type="button" @click="deletingIntermediaryId = entry.id">删除</button>
                </template>
                <template v-else-if="canEdit">
                  <button class="btn btn-sm btn-danger" type="button" @click="removeIntermediaryFee(entry.id)">确认删</button>
                  <button class="btn btn-sm" type="button" @click="deletingIntermediaryId = ''">取消</button>
                </template>
              </div>
            </div>
            <button v-if="canEdit && !showIntermediaryForm && !editingIntermediaryId" class="btn btn-sm" type="button" style="margin-top:6px" @click="showIntermediaryForm = true">+ 有同行要分钱，添加一笔</button>
            <div v-if="canEdit && (showIntermediaryForm || editingIntermediaryId)" class="add-intermediary">
              <div class="form-grid cols-4">
                <label class="field">哪位同行
                  <select v-model="intermediaryForm.intermediaryId" class="select">
                    <option value="">选择同行</option>
                    <option v-for="item in visibleIntermediaries" :key="item.id" :value="item.id">{{ item.name }}</option>
                  </select>
                </label>
                <div class="field">
                  <span>怎么分</span>
                  <div class="fin-pills">
                    <button type="button" :class="['qv-pill', { active: intermediaryForm.method === '固定' }]" @click="intermediaryForm.method = '固定'">固定金额</button>
                    <button type="button" :class="['qv-pill', { active: intermediaryForm.method === '比例' || intermediaryForm.method === '阶梯' }]" @click="intermediaryForm.method = '比例'">按比例</button>
                  </div>
                </div>
                <label class="field">{{ isIntermediaryRatioMethod ? '分给他（%）' : '分给他（元）' }}<input v-model="intermediaryForm.amount" class="input" type="number" min="0" step="0.01" :placeholder="isIntermediaryRatioMethod ? '如 20' : '如 3000'" /></label>
                <label class="field">谁付<select v-model="intermediaryForm.payer" class="select"><option>平台</option><option>上游</option><option>客户</option></select></label>
              </div>
              <div v-if="isIntermediaryRatioMethod && Number(intermediaryForm.amount) > 0" class="small muted" style="margin-top:6px">
                约 ¥{{ intermediaryPreviewAmount.toLocaleString('zh-CN') }}（{{ intermediaryForm.unit === '按合同额 %' ? '按合同额' : '按服务费 ¥' + Number(liveFeeAmount).toLocaleString('zh-CN') }} 计算）
              </div>
              <div v-if="!visibleIntermediaries.length" class="small muted" style="margin-top:6px">
                还没有同行档案？<button class="link-button" type="button" @click="$emit('navigate', 'intermediaries')">去「同行人脉」添加</button>
              </div>
              <details class="fin-more">
                <summary>更多：角色、票种、税点、计提基数、报备与保护期</summary>
                <div class="form-grid cols-3">
                  <label class="field">角色<select v-model="intermediaryForm.role" class="select"><option>渠道</option><option>居间</option><option>介绍</option></select></label>
                  <label class="field">票种<select v-model="intermediaryForm.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
                  <label class="field">税点承担方<select v-model="intermediaryForm.taxBearer" class="select"><option value="中介">同行</option><option value="平台">平台</option></select></label>
                  <label v-if="canSeeNet" class="field">同行税点 %<input v-model="intermediaryForm.pointRate" class="input" type="number" min="0" step="0.01" /></label>
                  <label class="field">{{ isIntermediaryRatioMethod ? '计提基数' : '费用单位' }}<select v-model="intermediaryForm.unit" class="select"><option v-for="u in intermediaryUnitOptions" :key="u">{{ u }}</option></select></label>
                  <label class="field">计费方式<select v-model="intermediaryForm.method" class="select"><option>固定</option><option>比例</option><option>阶梯</option></select></label>
                  <div class="field"><span>报备日期</span><DatePicker v-model="intermediaryForm.reportAt" preset="record" aria-label="报备日期" /></div>
                  <label class="field">保护期（天）<input v-model.number="intermediaryForm.protectionDays" class="input" type="number" min="0" /></label>
                </div>
              </details>
              <div style="display:flex;gap:8px;align-items:center;margin-top:10px">
                <button class="btn btn-sm btn-pri" type="button" @click="saveIntermediaryFeeEntry">{{ editingIntermediaryId ? '保存修改' : '保存这笔分佣' }}</button>
                <button class="btn btn-sm" type="button" @click="resetIntermediaryForm">取消</button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- 页签 4：跟进与证据 -->
      <div v-show="activeTab === 'followup'" class="stack">
        <section class="card">
          <div class="card-h"><b>跟进时间线</b><span>回车极速记一条 · 阶段推进自动留痕</span></div>
          <div class="card-body">
            <div v-if="canEdit" class="quick-followup-box">
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
                <span class="small muted" style="align-self:center">快捷记录：</span>
                <button type="button" class="qv-pill" style="padding:3px 10px;font-size:12px" @click="quickFollowupPreset('已发报价', 2)">已发报价（2天后跟进）</button>
                <button type="button" class="qv-pill" style="padding:3px 10px;font-size:12px" @click="quickFollowupPreset('客户比价中', 3)">客户比价中（3天后跟进）</button>
                <button type="button" class="qv-pill" style="padding:3px 10px;font-size:12px" @click="quickFollowupPreset('已约试机', 1)">已约试机（明天跟进）</button>
                <button type="button" class="qv-pill" style="padding:3px 10px;font-size:12px" @click="quickFollowupPreset('客户暂缓', 'nextMonday')">客户暂缓（下周一跟进）</button>
              </div>
              <div class="quick-followup-row">
                <input
                  v-model="followupText"
                  class="input"
                  placeholder="输入沟通结果，按 Enter 立即保存跟进…"
                  @keydown.enter.prevent="saveFollowup"
                />
                <select v-model="followupChannel" class="select compact-channel" aria-label="跟进渠道">
                  <option>微信</option>
                  <option>电话</option>
                  <option>会议</option>
                  <option>手动</option>
                </select>
                <button class="btn btn-pri btn-sm" type="button" @click="saveFollowup">立即保存</button>
              </div>
              <div class="quick-followup-meta">
                <span class="small muted">下次跟进：</span>
                <DatePicker v-model="followupDate" :compact="true" preset="followup" style="width:154px" aria-label="下次跟进日期" />
                <button
                  v-for="preset in quickDatePresets"
                  :key="preset.key"
                  type="button"
                  :class="['qv-pill', { active: followupDate === presetDate(preset.key) }]"
                  style="padding:3px 10px;font-size:12px"
                  @click="followupDate = presetDate(preset.key)"
                >
                  {{ preset.label }}
                </button>
                <input v-model="followupNext" class="input compact-next" placeholder="下一步行动（可选）" @keydown.enter.prevent="saveFollowup" />
              </div>
              <div v-if="quickPhrases.length" class="phrase-chip-row">
                <span class="small muted">常用话术（点击复制）：</span>
                <button v-for="qp in quickPhrases" :key="qp.id || qp.title" class="qv-pill" type="button" style="padding:3px 10px;font-size:12px" @click="copyQuickPhrase(qp)">{{ qp.title }}</button>
              </div>
            </div>
            <div v-for="item in timeline" :key="item.id || item.at" class="timeline-item">
              <time>{{ formatDate(item.at) }}</time><div>{{ item.content || item.t }}<small>{{ item.by || '演示用户' }} · {{ item.channel || '系统' }}</small></div>
            </div>
          </div>
        </section>

        <section class="card">
          <details class="card-details" :open="dealEvidenceCount > 0">
            <summary class="card-h"><b>微信截图与书面证据留档{{ dealEvidenceCount ? `（${dealEvidenceCount}）` : '' }}</b><span>{{ dealEvidenceCount ? 'Ctrl+V 直接粘贴聊天截图防扯皮' : '暂无截图 · 点开粘贴留档' }}</span></summary>
            <div class="card-body">
              <ScreenshotEvidencePanel entity-type="deal" :entity-id="deal.id" :state="state" :api="api" @notify="$emit('notify', $event)" />
            </div>
          </details>
        </section>

        <section class="card">
          <details class="card-details" :open="allIntentEvents.length > 0">
            <summary class="card-h"><b>客户意向事件{{ allIntentEvents.length ? `（${allIntentEvents.length}）` : '' }}</b><span>要报价 · 看机房 · 试机单独留痕</span></summary>
            <div class="card-body">
              <div v-for="ev in allIntentEvents" :key="ev.id" class="intermediary-row">
                <div>
                  <b>{{ ev.type }}</b>
                  <span class="tag" :class="ev.scope === 'demand' ? 'gray' : 'blue'" style="margin-left:5px">{{ ev.scope === 'demand' ? '来自需求' : '本撮合单' }}</span>
                  <small>提出 {{ ev.proposedAt || '未记' }}<template v-if="ev.scheduledAt"> · 预约 {{ ev.scheduledAt }}</template><template v-if="ev.note"> · {{ ev.note }}</template></small>
                </div>
                <select class="select compact-input" :value="ev.status" @change="changeIntentStatus(ev, $event.target.value)">
                  <option v-for="s in intentStatuses" :key="s">{{ s }}</option>
                </select>
              </div>
              <div v-if="!allIntentEvents.length" class="empty compact-empty">暂无客户要报价、看机房或试机意向记录</div>
              <div v-if="canEdit" class="add-intermediary form-grid cols-3">
                <label class="field">意向事项<select v-model="intentForm.type" class="select"><option>要报价</option><option>看机房</option><option>试机</option></select></label>
                <label class="field">当前状态<select v-model="intentForm.status" class="select"><option v-for="s in intentStatuses" :key="s">{{ s }}</option></select></label>
                <div class="field"><span>预约日期</span><DatePicker v-model="intentForm.scheduledAt" preset="followup" aria-label="预约日期" /></div>
                <label class="field span-2">沟通依据 / 备注<input v-model="intentForm.note" class="input" placeholder="如 客户提出需要看新疆机房/要含税报价单" /></label>
                <div style="display:flex;align-items:flex-end"><button class="btn btn-sm" @click="addIntent">登记意向</button></div>
              </div>
            </div>
          </details>
        </section>
      </div>
    </div>
  </section>
  <section v-else class="page">
    <div class="page-head"><div><h1>撮合单详情</h1><p>选择一张撮合单后查看报价、跟进和结算</p></div><button class="btn" @click="$emit('navigate', 'deals')">返回看板</button></div>
    <div class="card empty"><strong>尚未选择撮合单</strong><button class="btn btn-pri" @click="$emit('navigate', 'deals')">打开撮合单看板</button></div>
  </section>
  <div v-if="showCloseModal" class="modal-backdrop" @click.self="showCloseModal = false">
    <section class="modal-card" role="dialog" aria-modal="true" aria-label="关闭撮合单">
      <h2 style="margin:0 0 8px;font-size:16px">关闭撮合单</h2>
      <p class="small muted" style="margin:0 0 10px">关闭后撮合单将归档且不再进入待办，必须填写关闭原因。</p>
      <label class="field"><span>关闭原因（必填）</span><textarea v-model="closeReason" class="textarea" placeholder="如 客户预算不足取消、客户选择外省方案"></textarea></label>
      <label v-if="canRestoreDemand" class="checkline" style="margin-top:10px;padding:9px 11px;border-radius:8px;background:#F3F8FD;border:1px solid #C8DDF4">
        <input v-model="restoreDemandOnClose" type="checkbox" />
        <span>同时把「<b>{{ demand?.customerName || '该客户' }}</b>」的需求放回撮合大厅（继续配其他机房）</span>
      </label>
      <div class="modal-actions"><button class="btn" @click="showCloseModal = false">取消</button><button class="btn btn-danger" @click="confirmCloseDeal">确认关闭</button></div>
    </section>
  </div>
  <div v-if="showAcceptModal" class="modal-backdrop" @click.self="showAcceptModal = false">
    <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="确认机器验收并入租">
      <h2 style="margin:0 0 8px;font-size:16px">确认机器已验收并转入在租台账</h2>
      <p class="small muted" style="margin:0 0 12px">确认后将自动记录今天验收起租，并进入「在租台账」盯续租与收款。</p>
      <label v-if="canDeductStockOnAccept" class="checkline" style="padding:10px 12px;border-radius:8px;background:#F2FBF6;border:1px solid #BCE3CE">
        <input v-model="acceptDeductStock" type="checkbox" />
        <span>同步从「<b>{{ primaryResourceForStock.supplierName }}</b>」可租台数扣减 <b>{{ acceptDeductQty }}</b> 台（当前可租 {{ primaryResourceAvailable }} 台）</span>
      </label>
      <div class="modal-actions">
        <button class="btn" type="button" @click="showAcceptModal = false">取消</button>
        <button class="btn btn-pri" type="button" @click="confirmDeliveryAccepted">确认已验收 →</button>
      </div>
    </section>
  </div>
  <CustomerQuoteModal
    v-if="showCustomerQuote && deal"
    :resource="selectedQuoteResource"
    :deal="deal"
    :demand="demand || {}"
    :initial-price="currentQuote('customer')?.amount ?? ''"
    :initial-unit="currentQuote('customer')?.unit || '元 / 台 / 月'"
    :initial-invoice="currentQuote('customer')?.invoiceType || '专票'"
    :initial-price-mode="currentQuote('customer')?.priceMode || '含税'"
    :initial-valid-until="currentQuote('customer')?.validUntil || ''"
    @close="showCustomerQuote = false"
    @notify="$emit('notify', $event)"
    @dispatched="onQuoteDispatched"
    @goto-registration="showCustomerQuote = false; activeTab = 'poc'"
  />
  <div v-if="stageGuardModal" class="modal-backdrop" @click.self="stageGuardModal = null">
    <section class="modal-card" style="width:min(460px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="确认切换商机阶段">
      <h2 style="margin:0 0 8px;font-size:16px">
        {{ stageGuardModal.mode === 'back' ? '确认回退商机阶段' : '确认跨级推进商机阶段' }}
      </h2>
      <p class="small muted" style="margin:0 0 12px;line-height:1.55">
        <template v-if="stageGuardModal.mode === 'back'">
          将从「<b>{{ stages[stageGuardModal.fromIndex] }}</b>」回退到「<b>{{ stages[stageGuardModal.targetIndex] }}</b>」，请写一句简短回退原因方便日后追溯：
        </template>
        <template v-else>
          将从「<b>{{ stages[stageGuardModal.fromIndex] }}</b>」直接跨级切到「<b>{{ stages[stageGuardModal.targetIndex] }}</b>」，中间跳过的报价/试机/报备节点会保持留空（切换后 15 秒内可一键撤销）。
        </template>
      </p>
      <label v-if="stageGuardModal.mode === 'back'" class="field" style="margin-bottom:12px">
        <span>回退原因 *</span>
        <input
          v-model="stageGuardModal.reason"
          class="input"
          placeholder="如：客户临时调整卡型，需重新报价"
          @keydown.enter.prevent="confirmStageGuardJump"
        />
      </label>
      <div class="modal-actions">
        <button class="btn" type="button" @click="stageGuardModal = null">取消</button>
        <button class="btn btn-pri" type="button" @click="confirmStageGuardJump">
          {{ stageGuardModal.mode === 'back' ? '确认回退并留痕' : '确认切换阶段' }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { INTERMEDIARY_FEE_STATUSES, FEE_UNITS, QUOTE_UNITS, formatLocalDate } from '../data.js'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'
import TopbarPortal from '../components/TopbarPortal.vue'
import ScreenshotEvidencePanel from '../components/ScreenshotEvidencePanel.vue'
import PriceUnitConverter from '../components/PriceUnitConverter.vue'
import DatePicker from '../components/DatePicker.vue'
import RollingNumber from '../components/RollingNumber.vue'
const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify', 'record', 'open-profile'])
const route = useRoute()
const router = useRouter()
const stages = ['有需求', '找货源', '上游报价', '报给下游', '试机/看机房', '谈判', '签约', '交付', '服务费结算']
const intentStatuses = ['提出', '预约', '已完成', '已取消', '客户取消']
const deal = computed(() => props.state.deals.find(item => item.id === props.selectedId))
const activeTab = ref('quoting')
function tabForStage(stageIdx) {
  const s = Number(stageIdx) || 0
  return s === 4 ? 'poc' : s >= 5 ? 'finance' : 'quoting'
}
watch(() => deal.value?.id, (id) => {
  if (!id || !deal.value) return
  activeTab.value = tabForStage(deal.value.stage)
}, { immediate: true })
watch([() => route.query?.openQuote, () => deal.value?.id], ([openFlag, id]) => {
  if (openFlag === '1' && id) {
    activeTab.value = 'quoting'
    nextTick(() => { showCustomerQuote.value = true })
    const nextQuery = { ...route.query }
    delete nextQuery.openQuote
    router.replace({ path: route.path, query: nextQuery }).catch(() => {})
  }
}, { immediate: true })
const demand = computed(() => props.state.demands.find(item => item.id === deal.value?.demandId))
const resources = computed(() => (deal.value?.candidateResourceIds || []).map(id => props.state.resources.find(item => item.id === id)).filter(Boolean))
const resourceNames = computed(() => resources.value.map(item => item.supplierName).join('、'))
const selectedQuoteResourceId = ref('')
const selectedQuoteResource = computed(() => resources.value.find(r => r.id === selectedQuoteResourceId.value) || resources.value[0] || {})
const visibleIntermediaries = computed(() => (props.state.intermediaries || []).filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const canEdit = computed(() => true)
const canSeeNet = computed(() => props.state.role === 'boss')
const quoteSides = [{ key: 'customer', label: '对客' }, { key: 'upstream', label: '上游' }]
const evidenceOptions = computed(() => props.state.evidence.filter(item => (!props.state.settings?.hideDemo || !item.isDemo) && (item.entityType === 'resource' || item.entityId === deal.value?.id)))
const dealSummaryLine = computed(() => {
  const parts = []
  const contact = demand.value?.contacts?.[0]
  const rawContactName = typeof contact === 'string' ? contact.trim() : String(contact?.name || '').trim()
  const cleanContactName = /^(?:联系人|机房对接人|对接人|未知|待补|-)$/.test(rawContactName) ? '' : rawContactName
  const contactDisplay = cleanContactName || (typeof contact === 'object' ? (contact?.phone || contact?.wechat || contact?.email || contact?.qq || '') : '')
  if (contactDisplay) parts.push(`联系人：${contactDisplay}`)
  const months = Number(contract.leaseMonths || demand.value?.rentMonths || 0)
  if (months > 0) parts.push(`租期 ${months} 个月`)
  const cards = Number(demand.value?.totalCards || 0)
  const machines = Number(demand.value?.machineCount || 0)
  if (cards > 0) parts.push(`总卡数 ${cards} 卡`)
  else if (machines > 0) parts.push(`规模 ${machines} 台`)
  else if (deal.value?.scale) parts.push(deal.value.scale)
  if (deal.value?.owner) parts.push(`负责人：${deal.value.owner}`)
  return parts.join(' · ') || '客户联系人、租期与规模待补'
})
const timeline = computed(() => {
  const followups = props.state.followups.filter(item => item.entityType === 'deal' && item.entityId === deal.value?.id)
  const merged = [...followups, ...(deal.value?.logs || [])]
  const seenIds = new Set()
  const seenContentKeys = new Set()
  const deduped = []
  for (const item of merged) {
    if (item.id && seenIds.has(item.id)) continue
    const secTime = String(item.at || item.d || '').slice(0, 19)
    const text = String(item.t || item.content || '').trim()
    const contentKey = `${secTime}|${text}`
    if (seenContentKeys.has(contentKey)) continue
    if (item.id) seenIds.add(item.id)
    seenContentKeys.add(contentKey)
    deduped.push(item)
  }
  return deduped.sort((a, b) => new Date(b.at || b.d || 0) - new Date(a.at || a.d || 0))
})
const allIntentEvents = computed(() => [
  ...(deal.value?.intentEvents || []).map(ev => ({ ...ev, scope: 'deal', targetId: deal.value.id })),
  ...(demand.value?.intentEvents || []).map(ev => ({ ...ev, scope: 'demand', targetId: demand.value.id }))
])
const defaultRateForDeal = computed(() => {
  const st = demand.value?.serviceType || ''
  if (/卡时|卡月|智算/.test(st)) return String(props.state.taxConfig.defaults.computeService ?? 6)
  if (/机柜/.test(st)) return String(props.state.taxConfig.defaults.cabinetRental ?? 9)
  return String(props.state.taxConfig.defaults.serverRental ?? 13)
})
const quoteForms = reactive({
  upstream: { amount: '', unit: '元 / 台 / 月', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', sourceType: '人工确认', changeReason: '' },
  customer: { amount: '', unit: '元 / 台 / 月', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', sourceType: '人工确认', changeReason: '' }
})
const contract = reactive({})
const delivery = reactive({})
const pocForm = reactive({ status: '未安排', startAt: '', endAt: '', opsContact: '', accountNote: '', resultNote: '', checklist: { accountReady: false, gpuVramVerified: false, bandwidthMeasured: false, customerSigned: false } })
const regForm = reactive({ firstRecommendedAt: '', reportedTo: '', protectionDays: 90, note: '' })
const reverseForm = reactive({ targetCustomerPrice: 0, minNetIncome: 0 })
const reverseResult = computed(() => {
  if (!(Number(reverseForm.targetCustomerPrice) > 0) && !(Number(reverseForm.minNetIncome) > 0)) return null
  try {
    return props.api.reverseCalculateDeal?.({
      targetCustomerPrice: Number(reverseForm.targetCustomerPrice) || 0,
      minNetIncome: Number(reverseForm.minNetIncome) || 0,
      unitCount: Number(deal.value?.contract?.quantity) || 1,
      rentMonths: Number(deal.value?.contract?.leaseMonths || deal.value?.contract?.rentMonths) || 1,
      serviceFeeTaxRate: Number(feeForm.taxRate) || props.state.taxConfig.defaults.brokerage || 6,
      intermediaries: deal.value?.intermediaryFees || [],
      taxConfig: deal.value?.taxConfigSnapshot || props.state.taxConfig
    }) || null
  } catch {
    return null
  }
})
const computedLeaseEnd = computed(() => props.api.computeLeaseEndDate?.(contract.leaseStartAt, contract.leaseMonths || contract.rentMonths) || contract.leaseEndAt || '')
const feeForm = reactive({ amount: '', payer: '客户', priceMode: '含税', taxRate: '6', invoiceType: '待补', status: '未约定', protectionDays: '', trigger: '', nodes: [] })
const RATIO_BASIS_UNITS = ['按服务费 %', '按合同额 %']
const intermediaryForm = reactive({ intermediaryId: '', role: '渠道', amount: '', method: '固定', invoiceType: '待补', payer: '平台', taxBearer: '中介', pointRate: 3, unit: '元 / 单', reportAt: '', protectionDays: 30 })
const isIntermediaryRatioMethod = computed(() => intermediaryForm.method === '比例' || intermediaryForm.method === '阶梯')
const intermediaryUnitOptions = computed(() => isIntermediaryRatioMethod.value ? RATIO_BASIS_UNITS : FEE_UNITS)
watch(() => intermediaryForm.method, (method) => {
  const isRatio = method === '比例' || method === '阶梯'
  if (isRatio && !RATIO_BASIS_UNITS.includes(intermediaryForm.unit)) {
    intermediaryForm.unit = RATIO_BASIS_UNITS[0]
  } else if (!isRatio && !FEE_UNITS.includes(intermediaryForm.unit)) {
    intermediaryForm.unit = '元 / 单'
  }
})
const editingIntermediaryId = ref('')
const deletingIntermediaryId = ref('')
const confirmingDeleteDeal = ref(false)
const intentForm = reactive({ type: '要报价', status: '提出', scheduledAt: '', note: '' })
const showCloseModal = ref(false)
const showCustomerQuote = ref(false)
const showContractDetails = ref(false)
const showFeeAdvanced = ref(false)
const showTaxDetail = ref(false)
const feePrefilled = ref(false)
const showIntermediaryForm = ref(false)
const finBaseline = ref('')
const pocBaseline = ref('')
const regBaseline = ref('')
const nodeMenuIndex = ref(-1)
const editingNodeIndex = ref(-1)
const expandedSteps = reactive({ contract: false, fee: false, paid: false })
const DELIVERY_STEPS = ['待交付', '交付中', '已验收']
const POC_STEPS = ['未安排', '预约中', '试机中', '验收通过', '未通过']
function todayStr() { return formatLocalDate() }
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100 }
const closeReason = ref('')
const restoreDemandOnClose = ref(true)
const showAcceptModal = ref(false)
const acceptDeductStock = ref(true)
const canRestoreDemand = computed(() => {
  if (!demand.value || demand.value.status !== '已转撮合单') return false
  return !props.state.deals.some(d => d.id !== deal.value?.id && d.demandId === demand.value.id && d.status !== '已关闭' && d.leaseState !== 'retired' && d.leaseState !== 'renewed')
})
const primaryResourceForStock = computed(() => {
  const pid = deal.value?.primaryResourceId || deal.value?.candidateResourceIds?.[0] || ''
  return props.state.resources.find(r => r.id === pid) || resources.value[0] || null
})
const primaryResourceAvailable = computed(() => Math.max(0, Number(primaryResourceForStock.value?.rentableMachines ?? primaryResourceForStock.value?.stock?.qty ?? 0)))
const acceptDeductQty = computed(() => {
  const qty = props.api.deriveContractQuantity
    ? props.api.deriveContractQuantity(demand.value || {}, contract.quantity || deal.value?.contract?.quantity)
    : (Number(contract.quantity || demand.value?.machineCount) || 1)
  return Math.max(1, Math.round(Number(qty) || 1))
})
const canDeductStockOnAccept = computed(() => Boolean(
  primaryResourceForStock.value
  && !deal.value?.contract?.stockDeducted
  && primaryResourceAvailable.value > 0
))
const followupText = ref('')
const followupChannel = ref('微信')
const followupDate = ref('')
const followupNext = ref('')
const quickDatePresets = [
  { key: 'tomorrow', label: '明天' },
  { key: 'plus3', label: '3天后' },
  { key: 'nextMonday', label: '下周一' }
]
function presetDate(key) {
  return props.api.computeQuickFollowUpDate ? props.api.computeQuickFollowUpDate(key) : ''
}
const profit = computed(() => props.api.calculateProfit({ fee: deal.value?.fee || {}, intermediaryFees: deal.value?.intermediaryFees || [], taxConfig: deal.value?.taxConfigSnapshot || props.state.taxConfig, role: props.state.role, contract: deal.value?.contract || {} }))

function resolveIntermediaryAmount(entry, serviceFeeAmt = 0) {
  const method = entry?.fee?.method || entry?.method || '固定'
  if (method === '比例' || method === '阶梯') {
    const val = entry?.fee?.value ?? entry?.value
    if (val !== undefined && val !== null && val !== '') {
      const base = Number(serviceFeeAmt) || Number(entry?.fee?.base) || 0
      return Math.round(base * (Number(val) / 100) * 100) / 100
    }
  }
  return Number(entry?.fee?.amount ?? entry?.fee?.value ?? entry?.amount) || 0
}
const liveFeeAmount = computed(() => {
  const n = Number(feeForm.amount)
  return feeForm.amount !== '' && feeForm.amount != null && Number.isFinite(n) && n >= 0 ? n : (Number(deal.value?.fee?.amount) || 0)
})
const liveIntermediaryDrafts = computed(() => {
  const baseList = (deal.value?.intermediaryFees || []).map(e => {
    const resolved = resolveIntermediaryAmount(e, liveFeeAmount.value)
    return { ...e, fee: { ...(e.fee || {}), amount: resolved } }
  })
  if (intermediaryForm.intermediaryId && Number(intermediaryForm.amount) > 0) {
    const isRatio = intermediaryForm.method === '比例' || intermediaryForm.method === '阶梯'
    const inputVal = Number(intermediaryForm.amount)
    const ratioBase = intermediaryForm.unit === '按合同额 %' ? Number(profit.value?.contractGrossAmount || 0) : liveFeeAmount.value
    const computedAmt = isRatio ? Math.round(ratioBase * (inputVal / 100) * 100) / 100 : inputVal
    const draftItem = {
      id: editingIntermediaryId.value || 'draft-new',
      intermediaryId: intermediaryForm.intermediaryId,
      role: intermediaryForm.role || '渠道',
      payer: intermediaryForm.payer,
      reportAt: intermediaryForm.reportAt || '',
      protectionDays: Number(intermediaryForm.protectionDays) || 0,
      fee: {
        amount: computedAmt,
        value: isRatio ? inputVal : undefined,
        base: isRatio ? liveFeeAmount.value : undefined,
        method: intermediaryForm.method,
        invoiceType: intermediaryForm.invoiceType,
        taxBearer: intermediaryForm.taxBearer,
        pointRate: Number(intermediaryForm.pointRate) || 0,
        unit: intermediaryForm.unit,
        priceMode: '含税',
        taxRate: props.state.intermediaries.find(item => item.id === intermediaryForm.intermediaryId)?.defaultTaxRate ?? undefined
      }
    }
    const idx = editingIntermediaryId.value ? baseList.findIndex(e => e.id === editingIntermediaryId.value) : -1
    if (idx >= 0) baseList.splice(idx, 1, draftItem)
    else baseList.push(draftItem)
  }
  return baseList
})
const liveIntermediaryTotal = computed(() => liveIntermediaryDrafts.value.reduce((s, e) => s + resolveIntermediaryAmount(e, liveFeeAmount.value), 0))
const liveProfit = computed(() => {
  const draftFee = {
    ...(deal.value?.fee || {}),
    amount: liveFeeAmount.value,
    payer: feeForm.payer,
    priceMode: feeForm.priceMode,
    taxRate: feeForm.taxRate === '' || feeForm.taxRate == null ? deal.value?.fee?.taxRate : Number(feeForm.taxRate)
  }
  return props.api.calculateProfit({
    fee: draftFee,
    intermediaryFees: liveIntermediaryDrafts.value,
    taxConfig: deal.value?.taxConfigSnapshot || props.state.taxConfig,
    role: props.state.role,
    contract: { ...(deal.value?.contract || {}), ...contract }
  })
})
const isFinanceDraftDirty = computed(() => {
  const saved = deal.value?.fee || {}
  const savedTax = String(saved.taxRate ?? props.state.taxConfig.defaults.brokerage ?? '')
  const feeChanged = String(feeForm.amount ?? '') !== String(saved.amount ?? '')
    || String(feeForm.payer || '客户') !== String(saved.payer || '客户')
    || String(feeForm.priceMode || '含税') !== String(saved.priceMode || '含税')
    || String(feeForm.taxRate ?? '') !== savedTax
    || String(feeForm.invoiceType || '待补') !== String(saved.invoiceType || '待补')
    || String(feeForm.status || '未约定') !== String(saved.status || '未约定')
    || String(feeForm.protectionDays ?? '') !== String(saved.protectionDays ?? '')
    || String(feeForm.trigger || '') !== String(saved.trigger || '')
    || JSON.stringify(feeForm.nodes || []) !== JSON.stringify(saved.nodes || [])
  const intChanged = Boolean(editingIntermediaryId.value)
    || (Boolean(intermediaryForm.intermediaryId) && Number(intermediaryForm.amount) > 0)
  return feeChanged || intChanged
})
const settledNodeSummary = computed(() => {
  const nodes = feeForm.nodes || []
  if (!nodes.length) return deal.value?.fee?.status === '已结清' ? '已全部结清' : '未设收款计划'
  const paid = nodes.filter(n => n.status === '已收付').reduce((s, n) => s + (Number(n.amount) || 0), 0)
  return `${nodes.filter(n => n.status === '已收付').length}/${nodes.length} 期（¥${paid.toLocaleString('zh-CN')}）`
})
const contractSummaryLine = computed(() => {
  const parts = [
    contract.customerEntity || demand.value?.customerName || '签约主体待补',
    contract.leaseEndAt ? `到期 ${contract.leaseEndAt}` : (contract.leaseMonths ? `租期 ${contract.leaseMonths} 月` : '租期待补'),
    `交付：${delivery.status || '待补'}`
  ]
  return parts.join(' · ')
})
const spreadSuggestedFee = computed(() => {
  const up = currentQuote('upstream')
  const cu = currentQuote('customer')
  if (!up || !cu || !(Number(cu.amount) > Number(up.amount))) return null
  if (up.unit && cu.unit && up.unit !== cu.unit) return null
  const diff = Number(cu.amount) - Number(up.amount)
  const unit = cu.unit || up.unit || ''
  const normU = unit.replace(/\s+/g, '')
  const months = Math.max(1, Number(contract.leaseMonths || demand.value?.rentMonths) || 1)
  const machines = Math.max(1, Number(demand.value?.machineCount) || (Number(demand.value?.totalCards) && resources.value[0]?.cardsPerMachine ? Math.ceil(Number(demand.value.totalCards) / Number(resources.value[0].cardsPerMachine)) : 1))
  const cards = Math.max(1, Number(demand.value?.totalCards) || machines * (Number(resources.value[0]?.cardsPerMachine) || 8))
  let total = diff
  let desc = '按单笔差价'
  if (normU.includes('台/月')) {
    total = diff * machines * months
    desc = `${machines} 台 × ${months} 月`
  } else if (normU.includes('卡/月')) {
    total = diff * cards * months
    desc = `${cards} 卡 × ${months} 月`
  } else if (normU.includes('柜/月')) {
    total = diff * months
    desc = `${months} 月`
  }
  return { amount: Math.round(total * 100) / 100, desc }
})
function applySpreadFee() {
  if (!spreadSuggestedFee.value) return
  feeForm.amount = spreadSuggestedFee.value.amount
  saveFinanceAll(`已按对客与底价差价（${spreadSuggestedFee.value.desc}）填入服务费并自动保存`)
}
const priceInverted = computed(() => {
  const up = currentQuote('upstream')
  const cu = currentQuote('customer')
  return Boolean(up && cu && up.unit && cu.unit && up.unit === cu.unit && Number(cu.amount) < Number(up.amount))
})
const intermediaryRatioPercent = computed(() => {
  const feeAmt = liveFeeAmount.value
  if (!feeAmt) return 0
  return Math.round((liveIntermediaryTotal.value / feeAmt) * 100)
})
const intermediaryOverLimit = computed(() => {
  const limit = Number(props.state.taxConfig?.intermediaryLimitRatio ?? 60)
  return intermediaryRatioPercent.value > limit
})
const expiredWarnings = computed(() => {
  const list = []
  const up = currentQuote('upstream')
  const cu = currentQuote('customer')
  if (up?.status === '已过期') list.push('上游报价已过期')
  if (cu?.status === '已过期') list.push('对客报价已过期')
  resources.value.forEach(r => {
    if (r.stockStatus === '已过期') list.push(`${r.supplierName} 库存确认已过期`)
  })
  return list
})

watch(deal, item => {
  if (!item) return
  if (!selectedQuoteResourceId.value || !resources.value.some(r => r.id === selectedQuoteResourceId.value)) {
    selectedQuoteResourceId.value = resources.value[0]?.id || ''
  }
  confirmingDeleteDeal.value = false
  Object.assign(contract, item.contract || {})
  if (!contract.leaseMonths && item.contract?.rentMonths) contract.leaseMonths = item.contract.rentMonths
  if (!contract.leaseMonths && demand.value?.rentMonths > 0) contract.leaseMonths = demand.value.rentMonths
  Object.assign(delivery, item.delivery || {})
  Object.assign(pocForm, { status: '未安排', startAt: '', endAt: '', opsContact: '', accountNote: '', resultNote: '', ...(item.poc || {}), checklist: { accountReady: false, gpuVramVerified: false, bandwidthMeasured: false, customerSigned: false, ...(item.poc?.checklist || {}) } })
  const syncedProtection = item.registration?.protectionDays ?? item.fee?.protectionDays ?? 90
  Object.assign(regForm, { firstRecommendedAt: '', reportedTo: '', protectionDays: syncedProtection, note: '', ...(item.registration || {}) })
  if (!regForm.reportedTo) regForm.reportedTo = resources.value[0]?.contacts?.[0]?.name || resources.value[0]?.supplierName || ''
  if (!regForm.firstRecommendedAt) regForm.firstRecommendedAt = String(item.createdAt || '').slice(0, 10)
  reverseForm.targetCustomerPrice = Number(currentQuote('customer')?.amount) || 0
  reverseForm.minNetIncome = Number(item.profit?.netIncome) || 0
  Object.assign(feeForm, { amount: item.fee?.amount ?? '', payer: item.fee?.payer || '客户', priceMode: item.fee?.priceMode || '含税', taxRate: String(item.fee?.taxRate ?? props.state.taxConfig.defaults.brokerage), invoiceType: item.fee?.invoiceType || '待补', status: item.fee?.status || '未约定', protectionDays: item.fee?.protectionDays ?? item.registration?.protectionDays ?? '', trigger: item.fee?.trigger || '', nodes: JSON.parse(JSON.stringify(item.fee?.nodes || [])) })
  quoteForms.upstream.taxRate = defaultRateForDeal.value
  quoteForms.customer.taxRate = defaultRateForDeal.value
  if (!currentQuote('upstream') && resources.value[0]) {
    const rq = [...(resources.value[0].quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代' && Number(q.amount) > 0)
    if (rq) {
      quoteForms.upstream.amount = rq.amount
      quoteForms.upstream.unit = rq.unit || '元 / 台 / 月'
      quoteForms.upstream.invoiceType = rq.invoiceType || '待补'
      quoteForms.upstream.priceMode = rq.priceMode || '含税'
      quoteForms.upstream.validUntil = rq.validUntil || ''
    }
  }
  feePrefilled.value = false
  finBaseline.value = finSnapshot()
  pocBaseline.value = JSON.stringify(pocForm)
  regBaseline.value = JSON.stringify(regForm)
}, { immediate: true })

function finSnapshot() {
  return JSON.stringify({
    c: ['customerEntity', 'supplierEntity', 'number', 'signedAt', 'leaseStartAt', 'leaseMonths'].map(k => String(contract[k] ?? '')),
    d: ['status', 'acceptedAt', 'note'].map(k => String(delivery[k] ?? '')),
    f: ['amount', 'payer', 'priceMode', 'taxRate', 'invoiceType', 'status', 'protectionDays', 'trigger'].map(k => String(feeForm[k] ?? '')),
    n: feeForm.nodes || []
  })
}
const finFormDirty = computed(() => Boolean(deal.value) && finSnapshot() !== finBaseline.value)
function maybePrefillFee() {
  if (activeTab.value !== 'finance' || !deal.value) return
  if (feeForm.amount !== '' && feeForm.amount != null) return
  if (Number(deal.value.fee?.amount) > 0) return
  const s = spreadSuggestedFee.value
  if (!s || !(s.amount > 0)) return
  feeForm.amount = s.amount
  feePrefilled.value = true
}
const dealTabsBarRef = ref(null)
watch(activeTab, async () => {
  await nextTick()
  const el = dealTabsBarRef.value
  if (el && el.getBoundingClientRect().top < 72) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
})
const finTaxTotal = computed(() => Math.max(0, round2(Number(liveFeeAmount.value || 0) - Number(liveProfit.value?.intermediaryCostsAmount || 0) - Number(liveProfit.value?.netIncome || 0))))
const finStepDone = computed(() => ({
  contract: Boolean(deal.value?.contract?.number || deal.value?.contract?.signedAt),
  fee: Number(deal.value?.fee?.amount) > 0,
  paid: deal.value?.fee?.status === '已结清'
}))
const planMonths = computed(() => Math.min(36, Math.max(1, Number(contract.leaseMonths || demand.value?.rentMonths) || 1)))
const planSum = computed(() => round2((feeForm.nodes || []).reduce((s, n) => s + (Number(n.amount) || 0), 0)))
const planSumMismatch = computed(() => (feeForm.nodes || []).length > 0 && Number(liveFeeAmount.value) > 0 && Math.abs(planSum.value - Number(liveFeeAmount.value)) > 0.5)
const intermediaryPreviewAmount = computed(() => {
  const base = intermediaryForm.unit === '按合同额 %'
    ? Number(liveProfit.value?.contractGrossAmount || profit.value?.contractGrossAmount || 0)
    : Number(liveFeeAmount.value || 0)
  return round2(base * (Number(intermediaryForm.amount) || 0) / 100)
})
function isNodeLate(node) {
  return node.status !== '已收付' && Boolean(node.plannedAt) && node.plannedAt < todayStr()
}
function addMonthsLocal(dateStr, n) {
  const base = dateStr ? new Date(dateStr + 'T00:00:00') : new Date()
  if (Number.isNaN(base.getTime())) return todayStr()
  const d = new Date(base.getFullYear(), base.getMonth() + n, 1)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(base.getDate(), lastDay))
  return formatLocalDate(d)
}
function deriveFeeStatus(amount, nodes, manual) {
  if (manual === '异常·争议') return manual
  const list = nodes || []
  if (list.length) {
    const paidCount = list.filter(n => n.status === '已收付').length
    if (paidCount === list.length) return '已结清'
    if (paidCount > 0 || list.some(n => n.status === '部分收付')) return '部分结算'
    return Number(amount) > 0 ? '已约定·待结算' : '未约定'
  }
  if (manual === '已结清' || manual === '部分结算') return manual
  return Number(amount) > 0 ? '已约定·待结算' : '未约定'
}
function saveFinanceAll(msg = '', { silent = false } = {}) {
  if (!deal.value) return false
  try {
    let amount = null
    if (feeForm.amount !== '' && feeForm.amount != null) {
      const parsed = Number(feeForm.amount)
      if (!Number.isFinite(parsed) || parsed < 0) { emit('notify', '服务费金额不能为负数或非法数值'); return false }
      amount = parsed
    }
    const nodes = JSON.parse(JSON.stringify(feeForm.nodes || []))
    const fee = { ...feeForm, amount, nodes, status: deriveFeeStatus(amount, nodes, feeForm.status) }
    if (canSeeNet.value) {
      if (feeForm.taxRate === '' || feeForm.taxRate == null) {
        delete fee.taxRate
      } else {
        const rate = Number(feeForm.taxRate)
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) { emit('notify', '服务费税率须在 0 至 100 之间'); return false }
        fee.taxRate = rate
      }
    } else {
      delete fee.taxRate
    }
    if (!contract.customerEntity && demand.value?.customerName) contract.customerEntity = demand.value.customerName
    if (!contract.supplierEntity && resources.value[0]?.supplierName) contract.supplierEntity = resources.value[0].supplierName
    const dealId = deal.value.id
    rememberUndo()
    props.api.saveDeal({ ...deal.value, contract: { ...contract, leaseEndAt: computedLeaseEnd.value }, delivery: { ...delivery } })
    props.api.saveFee(dealId, fee)
    if (feeForm.protectionDays !== '' && feeForm.protectionDays != null) {
      regForm.protectionDays = Number(feeForm.protectionDays)
      props.api.saveDealRegistration(dealId, { ...regForm, protectionDays: Number(feeForm.protectionDays) })
    }
    feePrefilled.value = false
    finBaseline.value = finSnapshot()
    markSaved()
    if (!silent) emit('notify', msg || '已保存，到手净赚与商机阶段已同步更新')
    return true
  } catch (error) {
    emit('notify', error.message || '保存失败')
    return false
  }
}

// 改完自动保存 + 一键撤销刚才的修改
const saveIndicator = ref('')
const lastUndo = ref(null)
let saveIndicatorTimer = 0
function markSaved(text = '') {
  const t = new Date()
  saveIndicator.value = text || `已自动保存 ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
  clearTimeout(saveIndicatorTimer)
  saveIndicatorTimer = setTimeout(() => { saveIndicator.value = ''; lastUndo.value = null }, 15000)
}
function rememberUndo() {
  if (!deal.value) return
  lastUndo.value = {
    dealId: deal.value.id,
    contract: JSON.parse(JSON.stringify(deal.value.contract || {})),
    delivery: JSON.parse(JSON.stringify(deal.value.delivery || {})),
    fee: JSON.parse(JSON.stringify(deal.value.fee || {})),
    poc: deal.value.poc ? JSON.parse(JSON.stringify(deal.value.poc)) : null,
    registration: deal.value.registration ? JSON.parse(JSON.stringify(deal.value.registration)) : null
  }
}
function restoreObject(current, snap) {
  // 保存时会合并旧字段，撤销时要把「改动后新增的字段」显式清空，才能真正回到改之前
  const out = {}
  Object.keys(current || {}).forEach(k => { out[k] = '' })
  return { ...out, ...(snap || {}) }
}
function undoLastAutoSave() {
  const snap = lastUndo.value
  if (!snap || !deal.value || snap.dealId !== deal.value.id) return
  try {
    if (snap.kind === 'stage') {
      props.api.updateDealStage(snap.dealId, snap.stage)
      activeTab.value = tabForStage(snap.stage)
      lastUndo.value = null
      saveIndicator.value = '已撤销刚才的阶段切换'
      emit('notify', `已撤回至「${stages[snap.stage]}」阶段`)
      return
    }
    props.api.saveDeal({
      ...deal.value,
      contract: restoreObject(deal.value.contract, snap.contract),
      delivery: restoreObject(deal.value.delivery, snap.delivery)
    })
    const feeBack = restoreObject(deal.value.fee, snap.fee)
    if (!Array.isArray(feeBack.nodes)) feeBack.nodes = []
    if (feeBack.amount === '') feeBack.amount = null
    ;['taxRate', 'taxRateSnapshot', 'taxConfirmationSnapshot', 'id', 'updatedAt'].forEach(k => { if (feeBack[k] === '') delete feeBack[k] })
    if (!feeBack.status) feeBack.status = '未约定'
    props.api.saveFee(snap.dealId, feeBack)
    if (snap.poc) props.api.saveDealPoc(snap.dealId, snap.poc)
    if (snap.registration) props.api.saveDealRegistration(snap.dealId, snap.registration)
    lastUndo.value = null
    saveIndicator.value = '已撤销刚才的修改'
    emit('notify', '已撤销刚才的修改')
  } catch (e) { emit('notify', e.message || '撤销失败') }
}
function autoSaveFinance() {
  if (!deal.value || !canEdit.value) return
  if (finSnapshot() === finBaseline.value) return
  saveFinanceAll('', { silent: true })
}
function resetFinanceForms() {
  const item = deal.value
  if (!item) return
  Object.keys(contract).forEach(k => { delete contract[k] })
  Object.assign(contract, item.contract || {})
  if (!contract.leaseMonths && item.contract?.rentMonths) contract.leaseMonths = item.contract.rentMonths
  if (!contract.leaseMonths && demand.value?.rentMonths > 0) contract.leaseMonths = demand.value.rentMonths
  Object.keys(delivery).forEach(k => { delete delivery[k] })
  Object.assign(delivery, item.delivery || {})
  Object.assign(feeForm, { amount: item.fee?.amount ?? '', payer: item.fee?.payer || '客户', priceMode: item.fee?.priceMode || '含税', taxRate: String(item.fee?.taxRate ?? props.state.taxConfig.defaults.brokerage), invoiceType: item.fee?.invoiceType || '待补', status: item.fee?.status || '未约定', protectionDays: item.fee?.protectionDays ?? item.registration?.protectionDays ?? '', trigger: item.fee?.trigger || '', nodes: JSON.parse(JSON.stringify(item.fee?.nodes || [])) })
  feePrefilled.value = false
  finBaseline.value = finSnapshot()
  emit('notify', '已撤销未保存的改动')
}
function generateFeePlan(type) {
  const total = Number(feeForm.amount)
  if (!(total > 0)) return emit('notify', '先在第 2 步填好服务费金额，再选收款方式')
  const base = contract.leaseStartAt || contract.signedAt || todayStr()
  const mk = (name, plannedAt, amount) => ({ id: props.api.makeId('node'), name, plannedAt, amount, status: '未到期', invoiceStatus: '未开' })
  let nodes = []
  if (type === 'once') {
    nodes = [mk('服务费（一次收齐）', base, round2(total))]
  } else if (type === 'half') {
    const first = round2(total / 2)
    nodes = [mk('首付 50%', base, first), mk('尾款', addMonthsLocal(base, 1), round2(total - first))]
  } else {
    const n = planMonths.value
    const each = Math.floor((total / n) * 100) / 100
    nodes = Array.from({ length: n }, (_, i) => mk(`第 ${i + 1} 期`, addMonthsLocal(base, i), i === n - 1 ? round2(total - each * (n - 1)) : each))
  }
  feeForm.nodes = nodes
  saveFinanceAll(`已生成 ${nodes.length} 笔收款计划，到期前首页会自动提醒催收`)
}
let finClickLockUntil = 0
function finClickLocked() {
  const nowMs = Date.now()
  if (nowMs < finClickLockUntil) return true
  finClickLockUntil = nowMs + 900
  return false
}
function toggleNodePaid(node) {
  if (finClickLocked()) return
  const paid = node.status !== '已收付'
  node.status = paid ? '已收付' : '未到期'
  node.paidAt = paid ? todayStr() : ''
  saveFinanceAll(paid ? `已标记「${node.name || '该笔'}」到账` : '已撤销到账标记')
}
function toggleNodeInvoice(node) {
  if (finClickLocked()) return
  const issued = node.invoiceStatus !== '已开'
  node.invoiceStatus = issued ? '已开' : '未开'
  saveFinanceAll(issued ? `已标记「${node.name || '该笔'}」开票` : '已撤销开票标记')
}
function removeFeeNode(index) {
  feeForm.nodes.splice(index, 1)
  editingNodeIndex.value = -1
  autoSaveFinance()
}
function finishEditNode() {
  editingNodeIndex.value = -1
  autoSaveFinance()
}
const unpaidNodeCount = computed(() => (feeForm.nodes || []).filter(n => n.status !== '已收付').length)
function markAllNodesPaid() {
  if (finClickLocked()) return
  const today = todayStr()
  ;(feeForm.nodes || []).forEach(n => {
    if (n.status !== '已收付') { n.status = '已收付'; n.paidAt = today }
  })
  saveFinanceAll('已将全部收款标记为到账')
}
function signTodayAndStart() {
  const today = todayStr()
  contract.signedAt = today
  if (!contract.leaseStartAt) contract.leaseStartAt = today
  if (!contract.leaseMonths && demand.value?.rentMonths > 0) contract.leaseMonths = demand.value.rentMonths
  saveFinanceAll('已记录今天签约并起租')
}
const contractStepSummary = computed(() => {
  const parts = []
  if (contract.number) parts.push(`合同 ${contract.number}`)
  if (contract.signedAt) parts.push(`${contract.signedAt} 签约`)
  if (contract.leaseStartAt) parts.push(`${contract.leaseStartAt} 起租`)
  if (contract.leaseMonths) parts.push(`${contract.leaseMonths} 个月`)
  if (computedLeaseEnd.value) parts.push(`到期 ${computedLeaseEnd.value}`)
  return parts.join(' · ') || '已签约'
})
function setDeliveryStatus(s) {
  if (s === '已验收' && delivery.status !== '已验收' && canDeductStockOnAccept.value) {
    acceptDeductStock.value = true
    showAcceptModal.value = true
    return
  }
  delivery.status = s
  if (s === '已验收') {
    if (!delivery.acceptedAt) delivery.acceptedAt = todayStr()
    if (!contract.leaseStartAt) contract.leaseStartAt = todayStr()
    if (!contract.leaseMonths && demand.value?.rentMonths > 0) contract.leaseMonths = demand.value.rentMonths
    saveFinanceAll('机器已验收，已自动转入「在租台账」')
    return
  }
  saveFinanceAll(`交付进度已更新为「${s}」`)
}
function confirmDeliveryAccepted() {
  showAcceptModal.value = false
  delivery.status = '已验收'
  if (!delivery.acceptedAt) delivery.acceptedAt = todayStr()
  if (!contract.leaseStartAt) contract.leaseStartAt = todayStr()
  if (!contract.leaseMonths && demand.value?.rentMonths > 0) contract.leaseMonths = demand.value.rentMonths
  saveFinanceAll('', { silent: true })
  if (acceptDeductStock.value && props.api.deductResourceStockForDeal && deal.value) {
    try {
      const res = props.api.deductResourceStockForDeal(deal.value.id, {
        resourceId: primaryResourceForStock.value?.id || '',
        machines: acceptDeductQty.value
      })
      if (!res.skipped) {
        emit('notify', `机器已验收转入在租台账，并从「${res.supplierName}」扣减 ${res.deducted} 台（剩余 ${res.after} 台）`)
        return
      }
    } catch (e) { emit('notify', e.message || '扣减机房台数失败') }
  }
  emit('notify', '机器已验收，已自动转入「在租台账」')
}
function deductStockNow() {
  if (!deal.value || !props.api.deductResourceStockForDeal) return
  try {
    const res = props.api.deductResourceStockForDeal(deal.value.id, {
      resourceId: primaryResourceForStock.value?.id || '',
      machines: acceptDeductQty.value
    })
    if (res.skipped) return emit('notify', '该商机已扣减过库存或该机房暂无可租台数')
    emit('notify', `已从「${res.supplierName}」可租台数扣减 ${res.deducted} 台（剩余 ${res.after} 台）`)
  } catch (e) { emit('notify', e.message || '扣减失败') }
}
function toggleResourceCreditTag(field, val) {
  const res = resources.value[0]
  if (!res) return
  const cur = {
    supplyChain: res.supplierCredit?.supplyChain || '一手直供',
    pocPassRate: res.supplierCredit?.pocPassRate || '待确认',
    deliveryPunctuality: res.supplierCredit?.deliveryPunctuality || '待确认',
    invoiceCooperation: res.supplierCredit?.invoiceCooperation || '待确认'
  }
  cur[field] = cur[field] === val ? '待确认' : val
  try {
    props.api.saveResourceCredit(res.id, cur)
    emit('notify', `已更新「${res.supplierName}」履约评价`)
  } catch (e) { emit('notify', e.message || '保存失败') }
}
function setPocStatus(s) {
  pocForm.status = s
  if ((s === '预约中' || s === '试机中') && !pocForm.startAt) pocForm.startAt = todayStr()
  if (s === '验收通过') pocForm.checklist.customerSigned = true
  savePoc(s === '验收通过' ? '试机验收通过，已自动进入「谈判」阶段，下一步去「签约算账」' : `试机进度已更新为「${s}」`)
}
function setPocEndAfter(days) {
  const base = pocForm.startAt || todayStr()
  const d = new Date(base + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return
  d.setDate(d.getDate() + days)
  pocForm.endAt = formatLocalDate(d)
  if (!pocForm.startAt) pocForm.startAt = base
  autoSavePoc()
}

function currentQuote(side) { return [...(deal.value?.quotes || [])].filter(item => item.side === side && !item.supersededAt).sort((a, b) => b.version - a.version)[0] }
function quoteHistory(side) { return [...(deal.value?.quotes || [])].filter(item => item.side === side).sort((a, b) => b.version - a.version) }
function quoteTone(status) { return status === '有效' ? 'teal' : status === '已过期' ? 'red' : 'amber' }
function evidenceLabel(id) {
  const item = props.state.evidence.find(row => row.id === id)
  return item ? item.sourceType : '待书面'
}
function currentResourceQuote(resource) { return resource.quotes?.find(item => !item.supersededAt) }
function intermediaryName(id) { return props.state.intermediaries.find(item => item.id === id)?.name || '中介待补' }
function money(value) { return value == null || value === '' ? '—' : '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function formatDate(value) { return value ? new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '日期待补' }
function addQuote(side) {
  const form = quoteForms[side]
  if (!(Number(form.amount) > 0)) return emit('notify', '请先填写有效报价金额')
  if (!form.unit) form.unit = currentQuote(side === 'upstream' ? 'customer' : 'upstream')?.unit || '元 / 台 / 月'
  try {
    const quote = { ...form, amount: Number(form.amount), isDemo: deal.value.isDemo }
    if (canSeeNet.value) {
      if (form.taxRate === '' || form.taxRate == null) {
        delete quote.taxRate
      } else {
        const rate = Number(form.taxRate)
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) return emit('notify', '报价税率须在 0 至 100 之间')
        quote.taxRate = rate
      }
    } else {
      delete quote.taxRate
    }
    props.api.saveQuote(deal.value.id, side, quote)
    form.amount = ''
    form.changeReason = ''
    emit('notify', '报价新版本已保存，历史版本已保留')
  } catch (error) { emit('notify', error.message) }
}
function pocTone(status) {
  return status === '验收通过' ? 'teal' : status === '未通过' ? 'red' : status === '试机中' || status === '预约中' ? 'amber' : 'gray'
}
function savePoc(msg = '', { silent = false } = {}) {
  try {
    rememberUndo()
    props.api.saveDealPoc(deal.value.id, { ...pocForm, checklist: { ...pocForm.checklist } })
    pocBaseline.value = JSON.stringify(pocForm)
    markSaved()
    if (!silent) emit('notify', msg || '试机记录已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}
function autoSavePoc() {
  if (!deal.value || !canEdit.value) return
  if (JSON.stringify(pocForm) === pocBaseline.value) return
  savePoc('', { silent: true })
}
function saveRegistration({ silent = false } = {}) {
  try {
    rememberUndo()
    props.api.saveDealRegistration(deal.value.id, { ...regForm })
    if (regForm.protectionDays !== '' && regForm.protectionDays != null) {
      feeForm.protectionDays = Number(regForm.protectionDays)
      if (deal.value?.fee) {
        props.api.saveFee(deal.value.id, { ...deal.value.fee, protectionDays: Number(regForm.protectionDays) })
      }
    }
    regBaseline.value = JSON.stringify(regForm)
    markSaved()
    if (!silent) emit('notify', '防跳单报备留痕已保存（已同步保护期）')
  } catch (e) { emit('notify', e.message || '报备保存失败') }
}
function autoSaveRegistration() {
  if (!deal.value || !canEdit.value) return
  if (JSON.stringify(regForm) === regBaseline.value) return
  saveRegistration({ silent: true })
}
function saveContract() {
  const leaseEndAt = computedLeaseEnd.value
  props.api.saveDeal({ ...deal.value, contract: { ...contract, leaseEndAt }, delivery: { ...delivery } })
  emit('notify', '签约与交付记录已保存')
}
function addFeeNode() {
  feeForm.nodes.push({ id: props.api.makeId('node'), name: `第 ${feeForm.nodes.length + 1} 笔`, plannedAt: todayStr(), amount: '', status: '未到期', invoiceStatus: '未开' })
  editingNodeIndex.value = feeForm.nodes.length - 1
}
function saveFee() {
  try {
    let amount = null
    if (feeForm.amount !== '' && feeForm.amount != null) {
      const parsedAmount = Number(feeForm.amount)
      if (!Number.isFinite(parsedAmount) || parsedAmount < 0) return emit('notify', '服务费金额不能为负数或非法数值')
      amount = parsedAmount
    }
    const fee = { ...feeForm, amount, nodes: JSON.parse(JSON.stringify(feeForm.nodes)) }
    if (canSeeNet.value) {
      if (feeForm.taxRate === '' || feeForm.taxRate == null) {
        delete fee.taxRate
      } else {
        const rate = Number(feeForm.taxRate)
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) return emit('notify', '服务费税率须在 0 至 100 之间')
        fee.taxRate = rate
      }
    } else {
      delete fee.taxRate
    }
    props.api.saveFee(deal.value.id, fee)
    if (feeForm.protectionDays !== '' && feeForm.protectionDays != null) {
      regForm.protectionDays = Number(feeForm.protectionDays)
      props.api.saveDealRegistration(deal.value.id, { ...regForm, protectionDays: Number(feeForm.protectionDays) })
    }
    emit('notify', '服务费与结算节点已保存')
  } catch (error) { emit('notify', error.message) }
}
function updateIntermediaryStatus(entry, status) {
  try {
    props.api.saveIntermediaryFee(props.selectedId, { ...JSON.parse(JSON.stringify(entry)), status, fee: { ...entry.fee, status } })
    emit('notify', '中介费用状态已更新：' + status)
  } catch (error) { emit('notify', error.message || '状态更新失败') }
}
function resetIntermediaryForm() {
  editingIntermediaryId.value = ''
  showIntermediaryForm.value = false
  Object.assign(intermediaryForm, { intermediaryId: '', role: '渠道', amount: '', method: '固定', invoiceType: '待补', payer: '平台', taxBearer: '中介', pointRate: 3, unit: '元 / 单', reportAt: '', protectionDays: 30 })
}
function startEditIntermediary(entry) {
  editingIntermediaryId.value = entry.id
  const method = entry.fee?.method || '固定'
  const isRatio = method === '比例' || method === '阶梯'
  Object.assign(intermediaryForm, {
    intermediaryId: entry.intermediaryId || '',
    role: entry.role || '渠道',
    amount: isRatio && entry.fee?.value != null ? entry.fee.value : (entry.fee?.amount ?? ''),
    method,
    invoiceType: entry.fee?.invoiceType || '待补',
    payer: entry.payer || '平台',
    taxBearer: entry.fee?.taxBearer || '中介',
    pointRate: entry.fee?.pointRate ?? 3,
    unit: isRatio ? (RATIO_BASIS_UNITS.includes(entry.fee?.unit) ? entry.fee.unit : RATIO_BASIS_UNITS[0]) : (entry.fee?.unit || '元 / 单'),
    reportAt: entry.reportAt || '',
    protectionDays: entry.protectionDays ?? 30
  })
}
function removeIntermediaryFee(entryId) {
  try {
    const nextList = (deal.value?.intermediaryFees || []).filter(e => e.id !== entryId)
    props.api.saveDeal({ ...deal.value, intermediaryFees: nextList })
    deletingIntermediaryId.value = ''
    if (editingIntermediaryId.value === entryId) resetIntermediaryForm()
    emit('notify', '已移除中介费用记录')
  } catch (error) { emit('notify', error.message || '移除失败') }
}
function saveIntermediaryFeeEntry() {
  if (!intermediaryForm.intermediaryId) return emit('notify', '请选择中介档案')
  if (intermediaryForm.amount === '' || intermediaryForm.amount == null) return emit('notify', '请填写中介费用金额或比例')
  const rawVal = Number(intermediaryForm.amount)
  if (!Number.isFinite(rawVal) || rawVal < 0) return emit('notify', '中介费用不能为负数或非法数值')
  const isRatio = intermediaryForm.method === '比例' || intermediaryForm.method === '阶梯'
  const serviceFeeBase = intermediaryForm.unit === '按合同额 %'
    ? Number(liveProfit.value?.contractGrossAmount || profit.value?.contractGrossAmount || 0)
    : liveFeeAmount.value
  const computedAmt = isRatio ? Math.round(serviceFeeBase * (rawVal / 100) * 100) / 100 : rawVal
  const existing = editingIntermediaryId.value ? (deal.value?.intermediaryFees || []).find(e => e.id === editingIntermediaryId.value) : null
  try {
    const pointRate = canSeeNet.value && intermediaryForm.pointRate !== '' && intermediaryForm.pointRate != null ? Number(intermediaryForm.pointRate) : (existing?.fee?.pointRate ?? 0)
    props.api.saveIntermediaryFee(deal.value.id, {
      ...(existing ? JSON.parse(JSON.stringify(existing)) : {}),
      id: editingIntermediaryId.value || undefined,
      intermediaryId: intermediaryForm.intermediaryId,
      role: intermediaryForm.role || '渠道',
      payer: intermediaryForm.payer,
      reportAt: intermediaryForm.reportAt || existing?.reportAt || new Date().toISOString().slice(0, 10),
      protectionDays: intermediaryForm.protectionDays === '' || intermediaryForm.protectionDays == null ? 30 : Math.max(0, Number(intermediaryForm.protectionDays) || 0),
      fee: {
        ...(existing?.fee || {}),
        amount: computedAmt,
        value: isRatio ? rawVal : undefined,
        base: isRatio ? serviceFeeBase : undefined,
        method: intermediaryForm.method,
        invoiceType: intermediaryForm.invoiceType,
        taxBearer: intermediaryForm.taxBearer,
        pointRate,
        unit: intermediaryForm.unit,
        priceMode: '含税',
        taxRate: props.state.intermediaries.find(item => item.id === intermediaryForm.intermediaryId)?.defaultTaxRate ?? undefined
      },
      isDemo: deal.value.isDemo
    })
    emit('notify', editingIntermediaryId.value ? '中介费用已更新' : '中介费用已加入撮合单')
    resetIntermediaryForm()
  } catch (error) { emit('notify', error.message) }
}
const quickPhrases = computed(() => props.state.settings?.quickPhrases?.length ? props.state.settings.quickPhrases : (props.api.DEFAULT_QUICK_PHRASES || []))
const dealEvidenceCount = computed(() => (props.state.evidence || []).filter(e => e.entityType === 'deal' && e.entityId === deal.value?.id).length)
async function copyQuickPhrase(qp) {
  try {
    await navigator.clipboard?.writeText(qp.content)
    emit('notify', `已复制话术「${qp.title}」`)
  } catch {
    emit('notify', '复制失败，请检查剪贴板权限')
  }
}
function saveFollowup() {
  if (!followupText.value.trim()) return emit('notify', '请填写跟进内容')
  props.api.addFollowUp('deal', deal.value.id, { content: followupText.value, nextFollowUpAt: followupDate.value, nextFollowUpNote: followupNext.value, channel: followupChannel.value || '微信' })
  followupText.value = ''
  emit('notify', '跟进记录已保存')
}
function quickFollowupPreset(text, daysOrKey) {
  if (!deal.value) return
  let nextDate = ''
  if (daysOrKey === 'nextMonday') {
    nextDate = presetDate('nextMonday')
  } else {
    const d = new Date()
    d.setDate(d.getDate() + Number(daysOrKey || 1))
    nextDate = formatLocalDate(d)
  }
  props.api.addFollowUp('deal', deal.value.id, {
    content: text,
    nextFollowUpAt: nextDate,
    nextFollowUpNote: `跟进「${text}」`,
    channel: '微信'
  })
  emit('notify', `已记录「${text}」，下次跟进已排至 ${nextDate}`)
}
function addIntent() {
  try {
    props.api.saveIntentEvent('deal', deal.value.id, { ...intentForm })
    intentForm.scheduledAt = ''
    intentForm.note = ''
    emit('notify', '客户意向事件已登记')
  } catch (error) { emit('notify', error.message || '登记失败') }
}
function changeIntentStatus(ev, status) {
  try {
    props.api.saveIntentEvent(ev.scope, ev.targetId, { id: ev.id, status })
    emit('notify', '意向状态已更新：' + status)
  } catch (error) { emit('notify', error.message || '更新失败') }
}
function confirmCloseDeal() {
  try {
    const restore = canRestoreDemand.value && restoreDemandOnClose.value
    props.api.updateDealStage(deal.value.id, 'closed', { reason: closeReason.value, restoreDemand: restore })
    showCloseModal.value = false
    closeReason.value = ''
    restoreDemandOnClose.value = true
    emit('notify', restore ? '撮合单已关闭，客户需求已放回撮合大厅' : '撮合单已关闭')
  } catch (error) { emit('notify', error.message || '关闭失败') }
}
function reopenDeal() {
  try {
    props.api.reopenDeal(deal.value.id)
    emit('notify', '商机已重新开启')
  } catch (error) { emit('notify', error.message) }
}
function removeDeal() {
  confirmingDeleteDeal.value = false
  props.api.deleteDeal(deal.value.id)
  emit('notify', '商机已删除')
  emit('navigate', 'deals')
}
function moneyQuote(n) {
  if (n == null || n === '' || !Number.isFinite(Number(n))) return '待报价'
  return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}
const currentActionGuide = computed(() => {
  if (!deal.value || deal.value.status === '已关闭') return null
  const up = currentQuote('upstream')
  const cust = currentQuote('customer')
  const st = Number(deal.value.stage) || 0
  const pocSt = pocForm.status || deal.value.poc?.status || '未安排'
  const settledSet = new Set(['已付清', '已支付', '已收付', '已收款', '已结清'])
  const unsettledIntCount = (deal.value.intermediaryFees || []).filter(e => !settledSet.has(e.status || e.fee?.status)).length
  const feePaid = (deal.value.fee?.status || feeForm.status) === '已结清'
  const accepted = (delivery.status || deal.value.delivery?.status) === '已验收'

  if (!up?.amount) {
    return { stepLabel: '第 1 步', tagTone: 'blue', tone: '', text: '先核对或录入「上游底价」，系统会自动推进到下一步', cta: '去录上游底价', action: 'focus-upstream' }
  }
  if (!cust?.amount) {
    return { stepLabel: '第 2 步', tagTone: 'amber', tone: '', text: '底价已就绪，可直接加价生成高清对客报价图发给客户', cta: '生成高清报价图', action: 'open-quote-modal' }
  }
  if (pocSt === '未安排' && st < 4) {
    return { stepLabel: '第 3 步', tagTone: 'blue', tone: '', text: '报价已发，安排客户远程试机与防跳单报备', cta: '去试机与报备', action: 'goto-poc', secondaryCta: '跳过试机去签约', secondaryAction: 'goto-contract' }
  }
  if (pocSt === '预约中' || pocSt === '试机中') {
    return { stepLabel: '第 3 步', tagTone: 'amber', tone: '', text: '试机进行中，客户验卡确认后点右侧标记通过', cta: '标记试机验收通过', action: 'pass-poc', secondaryCta: '看试机详情', secondaryAction: 'goto-poc' }
  }
  if (!(contract.number || contract.signedAt || deal.value.contract?.number || deal.value.contract?.signedAt)) {
    return { stepLabel: '第 4 步', tagTone: 'blue', tone: '', text: '填写供需直签合同与居间服务费，算出到手净赚', cta: '去签约算账', action: 'goto-contract' }
  }
  if (!accepted) {
    return { stepLabel: '第 5 步', tagTone: 'teal', tone: '', text: '合同已签，机器开机交付后点右侧标记已验收（自动进入在租台账）', cta: '标记机器已验收', action: 'mark-accepted', secondaryCta: '看签约算账', secondaryAction: 'goto-finance' }
  }
  if (!feePaid || unsettledIntCount > 0) {
    const gap = !feePaid && unsettledIntCount > 0
      ? `服务费尚未收齐，且还有 ${unsettledIntCount} 笔同行分佣待结清`
      : !feePaid
        ? '机器已进入「在租台账」，请继续跟进服务费到账与开票'
        : `服务费已收齐，还差 ${unsettledIntCount} 笔同行分佣待结清`
    return { stepLabel: '在租·待两清', tagTone: 'amber', tone: '', text: gap, cta: '去核对结清', action: 'goto-finance', secondaryCta: '去在租台账', secondaryAction: 'goto-leases' }
  }
  const endAt = computedLeaseEnd.value
  const endTip = endAt ? ` · 租期至 ${endAt}` : ''
  return { stepLabel: '在租履约中', tagTone: 'teal', tone: 'done', text: `账目已两清，机器正在跑租期${endTip}`, cta: '去在租台账管理 →', action: 'goto-leases', secondaryCta: '客户加卡扩租', secondaryAction: 'expand-lease' }
})
function handleGuideAction(action) {
  if (action === 'focus-upstream') { activeTab.value = 'quoting'; return }
  if (action === 'open-quote-modal') { showCustomerQuote.value = true; return }
  if (action === 'goto-poc') { activeTab.value = 'poc'; return }
  if (action === 'pass-poc') { setPocStatus('验收通过'); activeTab.value = 'finance'; return }
  if (action === 'goto-contract') { activeTab.value = 'finance'; showContractDetails.value = true; return }
  if (action === 'mark-accepted') { setDeliveryStatus('已验收'); return }
  if (action === 'goto-finance') { activeTab.value = 'finance'; return }
  if (action === 'goto-leases') { emit('navigate', 'leases', deal.value?.id || ''); return }
  if (action === 'expand-lease') { emit('navigate', 'new-deal', deal.value?.demandId || '') }
}
function quickApplySpreadFromHeader() {
  activeTab.value = 'finance'
  applySpreadFee()
}
function onQuoteDispatched(payload) {
  if (!deal.value || !(Number(payload?.price) > 0)) return
  const cur = currentQuote('customer')
  if (cur && Number(cur.amount) === Number(payload.price) && String(cur.unit || '') === String(payload.unit || '')) return
  try {
    props.api.saveQuote(deal.value.id, 'customer', {
      amount: Number(payload.price),
      unit: payload.unit || '元 / 台 / 月',
      priceMode: payload.priceMode || '含税',
      invoiceType: payload.invoiceType || '专票',
      validUntil: payload.validUntil || '',
      sourceType: '对客报价发出',
      changeReason: `通过${payload.channel || '报价图'}发给客户自动同步`,
      isDemo: deal.value.isDemo
    })
    setTimeout(() => emit('notify', '已自动同步为本单「对客报价」并推进阶段'), 1800)
  } catch (e) { emit('notify', e.message || '同步对客报价失败') }
}

const stageGuardModal = ref(null)

function applyStageJump(targetIndex, { backReason = '' } = {}) {
  const prevStage = Number(deal.value.stage) || 0
  try {
    props.api.updateDealStage(deal.value.id, targetIndex)
    if (backReason) {
      props.api.addFollowUp('deal', deal.value.id, {
        channel: '系统',
        content: `阶段回退（${stages[prevStage]} → ${stages[targetIndex]}）：${backReason}`,
        origin: '阶段回退'
      })
    }
    activeTab.value = tabForStage(targetIndex)
    if (targetIndex === 6 || targetIndex === 7) showContractDetails.value = true
    lastUndo.value = { kind: 'stage', dealId: deal.value.id, stage: prevStage }
    markSaved(`已切换至「${stages[targetIndex]}」`, { canUndo: true })
    emit('notify', `已切换到「${stages[targetIndex]}」阶段并留痕`)
  } catch (error) { emit('notify', error.message) }
}

function jumpToStage(targetIndex) {
  if (!deal.value || deal.value.status === '已关闭') return
  const current = Number(deal.value.stage) || 0
  if (current === targetIndex) {
    activeTab.value = tabForStage(targetIndex)
    if (targetIndex === 6 || targetIndex === 7) showContractDetails.value = true
    return
  }
  if (targetIndex < current) {
    stageGuardModal.value = { mode: 'back', fromIndex: current, targetIndex, reason: '' }
    return
  }
  if (targetIndex - current >= 2) {
    stageGuardModal.value = { mode: 'forward', fromIndex: current, targetIndex, reason: '' }
    return
  }
  applyStageJump(targetIndex)
}

function confirmStageGuardJump() {
  const modal = stageGuardModal.value
  if (!modal) return
  if (modal.mode === 'back' && !String(modal.reason || '').trim()) {
    emit('notify', '请填写一句简短的回退原因再确认')
    return
  }
  const target = modal.targetIndex
  const reason = String(modal.reason || '').trim()
  stageGuardModal.value = null
  applyStageJump(target, { backReason: reason })
}
function advanceStage() {
  if (Number(deal.value.stage) >= 8) return emit('notify', '当前已到服务费结算阶段')
  const nextStage = Number(deal.value.stage) + 1
  try {
    props.api.updateDealStage(deal.value.id, nextStage)
    activeTab.value = tabForStage(nextStage)
    if (nextStage === 6 || nextStage === 7) showContractDetails.value = true
    emit('notify', '阶段已推进并写入跟进记录')
  }
  catch (error) { emit('notify', error.message) }
}
async function copyInternalSettlement() {
  const text = props.api.buildInternalSettlementText({
    deal: { ...deal.value, contract: { ...contract, leaseEndAt: computedLeaseEnd.value }, delivery: { ...delivery }, fee: { ...deal.value?.fee, amount: liveFeeAmount.value, payer: feeForm.payer, priceMode: feeForm.priceMode, invoiceType: feeForm.invoiceType, status: feeForm.status, nodes: feeForm.nodes } },
    demand: demand.value || {},
    resources: resources.value,
    intermediaries: props.state.intermediaries || [],
    profit: liveProfit.value,
    canSeeNet: canSeeNet.value
  })
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制财务完整版对账单到剪贴板')
  } catch { emit('notify', '复制失败，请检查浏览器剪贴板权限') }
}
async function copyIntermediarySettlement(entry) {
  const partner = (props.state.intermediaries || []).find(i => i.id === entry.intermediaryId) || {}
  const text = props.api.buildIntermediarySettlementText({
    deal: deal.value,
    demand: demand.value || {},
    entry,
    intermediary: partner
  })
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', `已复制「${partner.name || '合作同行'}」核对单（已隐藏底价与净利）`)
  } catch { emit('notify', '复制失败，请检查浏览器剪贴板权限') }
}
// 顶部「···」更多菜单
const showHeadMenu = ref(false)
const headMenuPos = reactive({ top: 0, left: 0 })
function toggleHeadMenu(event) {
  if (showHeadMenu.value) { showHeadMenu.value = false; return }
  const rect = event.currentTarget.getBoundingClientRect()
  headMenuPos.top = Math.min(window.innerHeight - 200, rect.bottom + 6)
  headMenuPos.left = Math.max(12, Math.min(window.innerWidth - 232, rect.right - 220))
  confirmingDeleteDeal.value = false
  showHeadMenu.value = true
}
function closeHeadMenu() { showHeadMenu.value = false }
function onDetailDocClick(e) {
  if (showHeadMenu.value && !e.target.closest('.more-trigger')) showHeadMenu.value = false
  if (nodeMenuIndex.value !== -1 && !e.target.closest('.node-more-trigger')) nodeMenuIndex.value = -1
}

function onDetailEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (showHeadMenu.value) {
    e.preventDefault(); e.stopImmediatePropagation(); showHeadMenu.value = false; return
  }
  if (showAcceptModal.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    showAcceptModal.value = false
    return
  }
  if (showCloseModal.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    showCloseModal.value = false
  }
}
onMounted(() => {
  window.addEventListener('keydown', onDetailEsc, true)
  window.addEventListener('click', onDetailDocClick)
  window.addEventListener('scroll', closeHeadMenu, true)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onDetailEsc, true)
  window.removeEventListener('click', onDetailDocClick)
  window.removeEventListener('scroll', closeHeadMenu, true)
  clearTimeout(saveIndicatorTimer)
})
</script>

<style scoped>
.detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
.detail-head h1 { margin: 4px 0; font-size: 1.32rem; }
.detail-head p { margin: 4px 0 8px; color: var(--ink-2); font-size: 0.88rem; }
.deal-head-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.action-sep { width: 1px; height: 22px; background: var(--line); }
.deal-summary-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 12px;
  margin-bottom: 14px;
}
.summary-cell {
  display: grid;
  gap: 5px;
  min-width: 0;
  padding: 10px 14px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
  align-content: start;
}
.summary-cell-profit {
  background: linear-gradient(155deg, #E8F6F0 0%, #F7FCF9 100%);
  border-color: rgba(31, 122, 97, 0.28);
}
.summary-cell label { font-size: 0.82rem; color: var(--ink-3); font-weight: 500; }
.summary-val { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.summary-val strong { font-size: 0.96rem; color: var(--ink); }
.deal-guide-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  margin-bottom: 12px;
  border-radius: var(--r-sm);
  background: #F4F8FB;
  border: 1px solid #C8DAE6;
  font-size: 0.88rem;
  color: var(--ink-2);
}
.deal-guide-bar.done {
  background: #EFF9F4;
  border-color: #BBE2CE;
}
.deal-guide-copy {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.poc-status-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.fin-summary-card { padding: 16px 18px 12px; }
.fin-summary { display: flex; align-items: stretch; gap: 10px; flex-wrap: wrap; }
.fin-sum-cell { flex: 1 1 140px; display: grid; gap: 4px; padding: 12px 14px; border-radius: var(--r-sm); background: #F6F9FC; border: 1px solid var(--line); }
.fin-sum-cell > span { font-size: 0.82rem; color: var(--ink-3); }
.fin-sum-cell strong { font-size: 1.16rem; color: var(--ink); }
.fin-sum-net { background: linear-gradient(155deg, #E6F5EE 0%, #F7FCF9 100%); border-color: rgba(31, 122, 97, 0.32); }
.fin-sum-net strong { font-size: 1.42rem; color: var(--teal); }
.fin-op { align-self: center; font-size: 1.2rem; font-weight: 700; color: var(--ink-3); }
.fin-summary-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.fin-tax-detail { margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--line); }
.fin-steps { display: grid; gap: 0; padding-top: 6px; padding-bottom: 6px; }
.fin-step { position: relative; padding: 14px 0 16px 42px; border-bottom: 1px dashed var(--line); }
.fin-step:last-child { border-bottom: 0; }
.fin-step-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.fin-step-head b { font-size: 1rem; color: var(--ink); }
.fin-step-no {
  position: absolute; left: 0; top: 13px;
  width: 28px; height: 28px; border-radius: 50%;
  display: grid; place-items: center;
  font-style: normal; font-weight: 700; font-size: 0.9rem;
  background: #FFFFFF; border: 2px solid #9EB5C4; color: var(--brand-ink);
}
.fin-step.done .fin-step-no { background: var(--teal); border-color: var(--teal); color: #FFFFFF; }
.field-line { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.mini-link { font-size: 12px; font-weight: 500; }
.fin-inline-meta { margin-top: 8px; font-size: 0.86rem; color: var(--ink-2); }
.fin-delivery { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.fin-more { margin-top: 10px; }
.fin-more summary { cursor: pointer; color: var(--brand); font-size: 0.86rem; font-weight: 600; margin-bottom: 8px; }
.fin-fee-row { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 12px 16px; align-items: end; }
.fin-fee-input { min-height: 42px; font-size: 1.12rem; font-weight: 600; }
.fin-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.fin-suggest { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 10px; padding: 8px 12px; border-radius: var(--r-sm); background: #F1F8F6; border: 1px solid #C6E3DA; font-size: 0.88rem; color: var(--ink-2); }
.fin-plan { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-radius: var(--r-sm); background: #F6F9FC; border: 1px dashed #B9CAD6; }
.fin-nodes { display: grid; gap: 8px; }
.fin-node { display: grid; grid-template-columns: minmax(120px, 1.3fr) 150px 130px auto auto auto; gap: 8px; align-items: center; padding: 8px 10px; border-radius: var(--r-sm); background: #FFFFFF; border: 1px solid var(--line); }
.fin-node.paid { background: #F1F9F5; border-color: #BFE2D4; }
.fin-node.late { border-color: #F2BEB9; background: #FFF7F6; }
.fin-nodes-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.btn.btn-done { border-color: rgba(31, 122, 97, 0.35); background: #E6F5EE; color: var(--teal); box-shadow: none; }
.fin-save-bar {
  position: sticky; bottom: 12px; z-index: 20;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 10px 16px; border-radius: 10px;
  background: #13303A; color: #F1F7F9; font-size: 0.88rem;
  box-shadow: 0 8px 24px rgba(15, 41, 51, 0.28);
}
.fin-save-bar .btn:not(.btn-pri) { background: rgba(255, 255, 255, 0.12); color: #FFFFFF; border-color: rgba(255, 255, 255, 0.24); box-shadow: none; }
@media (max-width: 900px) {
  .fin-fee-row { grid-template-columns: 1fr; }
  .fin-node { grid-template-columns: 1fr 1fr; }
  .fin-op { display: none; }
}
.deal-tabs-bar {
  scroll-margin-top: 84px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 5px;
  margin-bottom: 14px;
  border-radius: 12px;
  background: #E2EAF1;
  border: 1px solid #CDD9E5;
  box-shadow: inset 0 1px 2px rgba(16, 38, 46, 0.05);
}
.deal-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 15px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-2);
  font-size: 0.9rem;
  font-weight: 600;
  transition: all 0.14s ease;
}
.deal-tab-btn:hover { background: rgba(255, 255, 255, 0.72); color: var(--ink); }
.deal-tab-btn.active {
  border-color: rgba(19, 61, 75, 0.22);
  background: linear-gradient(180deg, #1E5A6C 0%, #143D4B 100%);
  color: #FFFFFF; font-weight: 600;
  box-shadow: 0 2px 8px rgba(19, 61, 75, 0.24);
}
.deal-tab-btn.active .tag { background: rgba(255,255,255,0.22); color: #FFFFFF; border-color: transparent; }
@media (max-width: 900px) { .deal-summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.detail-layout { margin-top: 12px; grid-template-columns: minmax(0,1fr) 310px; }
.stage-line { grid-template-columns: repeat(9,minmax(0,1fr)); padding: 15px 12px 10px; }
.stage-node { font-size:.86rem; }
.stage-btn { border: 0; background: transparent; cursor: pointer; padding: 2px 4px; border-radius: 6px; transition: background 0.12s; }
.stage-btn:hover:not(:disabled) { background: var(--surface-soft); }
.stage-btn:disabled { cursor: default; opacity: 0.7; }
.finance-hero-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.finance-hero-cell { display: grid; gap: 4px; padding: 10px 12px; border-radius: var(--r-sm); background: #F6F9FC; border: 1px solid var(--line); }
.finance-hero-cell.highlight { background: linear-gradient(155deg, rgba(233, 247, 241, 0.85) 0%, rgba(255, 255, 255, 0.96) 65%); border-color: rgba(31, 122, 97, 0.28); }
.finance-hero-cell span { font-size: 0.8rem; color: var(--ink-3); }
.finance-hero-cell strong { font-size: 1.12rem; color: var(--ink); }
@media (max-width: 900px) { .finance-hero-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.deal-bridge-banner {
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid var(--line);
  box-shadow: 0 2px 8px rgba(16, 38, 46, 0.05);
  overflow: hidden;
  color: var(--ink);
}
.bridge-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 14px 16px;
  background: #FFFFFF;
}
.bridge-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  min-width: 0;
  padding: 14px 24px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid var(--line);
}
.bridge-side-customer {
  border-color: #C7DEF2;
  box-shadow: inset 0 3px 0 #1D6FD6;
}
.bridge-side-upstream {
  border-color: #BFE2D4;
  box-shadow: inset 0 3px 0 #15805B;
}
.bridge-side-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 0;
  max-width: 100%;
}
.bridge-role {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--ink-3);
}
.bridge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.bridge-dot.customer { background: #1D6FD6; }
.bridge-dot.upstream { background: #15805B; }
.bridge-entity {
  max-width: 100%;
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bridge-side-quote {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 5px;
  flex-wrap: wrap;
}
.bridge-amount {
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--brand-ink);
  line-height: 1.2;
}
.bridge-unit {
  font-size: 0.78rem;
  color: var(--ink-3);
}
.bridge-pending {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--surface-tint);
  border: 1px solid var(--line);
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--ink-3);
}
.bridge-center-badge {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 2;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #FFFFFF;
  border: 1.5px solid #BFD2DF;
  box-shadow: 0 3px 10px rgba(16, 38, 46, 0.10);
  color: var(--brand);
  font-size: 0.96rem;
  font-weight: 700;
}
.bridge-footnote {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 14px;
  background: #F6F9FC;
  border-top: 1px solid var(--line-soft);
  font-size: 0.82rem;
  color: var(--ink-2);
}
.bridge-foot-pill {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--purple-soft);
  border: 1px solid #DFD2EE;
  color: var(--purple);
  font-size: 0.75rem;
  font-weight: 600;
}
@media (max-width: 780px) {
  .bridge-grid { grid-template-columns: 1fr; gap: 10px; }
  .bridge-side { padding: 12px 14px; }
  .bridge-center-badge { display: none; }
}
.quote-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; margin-top: 14px; }
.quote-pane { padding: 14px; border: 1px solid var(--line); border-radius: var(--r-sm); background: #F6F9FC; }
.quote-pane-customer { border-top: 3px solid #1D6FD6; }
.quote-pane-upstream { border-top: 3px solid #15805B; }
.quote-pane-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.quote-pane-head h3 { margin: 0; color: var(--ink); font-size: .92rem; font-weight: 600; }
.quote-current { display: grid; gap: 6px; padding: 12px 14px; border-radius: var(--r-sm); background: #FFFFFF; border: 1px solid var(--line); box-shadow: 0 1px 3px rgba(16, 38, 46, 0.04); font-size:.88rem; }
.quote-current-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.quote-current-head b { font-size: 1rem; color: var(--ink); }
.quote-current small { color: var(--ink-3); font-size:.86rem; }
.add-form { margin-top: 10px; color: var(--brand); font-size:.88rem; }
.add-form summary { display: inline-flex; align-items: center; gap: 6px; width: 100%; padding: 8px 12px; margin-bottom: 8px; border: 1px dashed #9EB5C4; border-radius: var(--r-sm); background: #FFFFFF; color: var(--brand-ink); font-weight: 600; cursor: pointer; transition: border-color 0.14s, background 0.14s; }
.add-form summary:hover { border-color: var(--brand); background: var(--brand-soft); }
.add-form .form-grid { margin-bottom: 8px; }
.compact-empty { padding: 10px; font-size:.88rem; }
.quote-history { display: grid; gap: 6px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft); }
.history-row { display: flex; justify-content: space-between; gap: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(255, 255, 255, 0.78); border: 1px solid var(--line-soft); color: var(--ink-2); font-size:.85rem; }
.reverse-result-box { margin: 10px 0 8px; padding: 8px 12px; border-radius: var(--r-sm); background: #F1F8F6; border: 1px solid #C6E3DA; display: grid; gap: 4px; }
.detail-item { min-height: 42px; }
.section-title { margin: 12px 0 7px; }
.compact-input { width: 100%; min-width: 80px; min-height: 30px; padding: 4px 8px; font-size:.86rem; }
.intermediary-row { display: grid; grid-template-columns: minmax(0,1fr) auto auto; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px dashed var(--line-soft); font-size:.88rem; }
.intermediary-row small { display: block; margin-top: 3px; color: var(--ink-3); font-size:.86rem; }
.add-intermediary { margin: 12px 0 8px; padding: 12px; border-radius: var(--r-sm); background: var(--surface-soft); border: 1px solid var(--line); }
.timeline-item { display: grid; grid-template-columns: 88px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px dashed var(--line-soft); color: var(--ink-2); font-size:.88rem; }
.timeline-item time { color: var(--ink-3); font-size:.86rem; }
.timeline-item small { display: block; margin-top: 3px; color: var(--ink-3); font-size:.86rem; }
.followup-form { display: grid; gap: 8px; margin-top: 10px; }
.quick-followup-box { display: grid; gap: 8px; padding: 10px 12px; margin-bottom: 12px; border-radius: var(--r-sm); background: var(--surface-soft); border: 1px solid var(--line); }
.quick-followup-row { display: grid; grid-template-columns: minmax(0, 1fr) 88px auto; gap: 8px; align-items: center; }
.quick-followup-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.compact-channel { min-height: 34px; padding: 4px 8px; }
.compact-date { width: 145px; min-height: 30px; padding: 4px 8px; font-size: 0.86rem; }
.compact-next { flex: 1; min-width: 150px; min-height: 30px; padding: 4px 8px; font-size: 0.86rem; }
.mini-lcd { padding: 12px 14px; margin-bottom: 10px; }
.lcd-mini-label { font-size: .86rem; color: #8CD6A8; }
.lcd-mini-val { font-size: 1.55rem; font-weight: 700; color: #8EF0B5; margin: 4px 0 2px; }
.lcd-mini-sub { font-size: .86rem; color: #B4C8BC; }
.calc-row { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px dashed var(--line-soft); color: var(--ink-2); font-size:.88rem; }
.calc-row:last-child { border-bottom: 0; }
.calc-total { display: grid; gap: 4px; margin: 8px 0; padding: 9px; border-radius: 6px; background: var(--teal-soft); color: #0e7f6e; }
.calc-total strong { font-size: 1.2rem; }
.evidence-row { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 5px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size:.88rem; }
.evidence-row small { grid-column: 1 / -1; color: var(--ink-3); font-size:.86rem; }
@media(max-width: 1399px) { .detail-layout { grid-template-columns: minmax(0,1fr) 280px; } }

/* ===== 顶部：自动保存提示 + 更多菜单 ===== */
.autosave-pill {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 4px 10px; border-radius: 999px;
  background: #ECFDF5; border: 1px solid #BCE3CE; color: #15805B; font-size: 0.8rem;
}
.autosave-pill .link-button { font-size: 0.8rem; }
.head-more-btn { min-width: 38px; padding: 0 10px; font-weight: 700; letter-spacing: 1px; }
.deal-head-menu {
  position: fixed; z-index: 120; width: 220px; padding: 6px;
  border-radius: 10px; background: #FFFFFF; border: 1px solid var(--line);
  box-shadow: var(--shadow-float); display: grid; gap: 2px;
}
.menu-item {
  border: 0; background: transparent; padding: 8px 10px; border-radius: 7px;
  text-align: left; font-size: 0.86rem; color: var(--ink); cursor: pointer;
}
.menu-item:hover { background: var(--surface-soft); color: var(--brand); }
.menu-item.danger { color: #C43427; }
.menu-item.danger:hover { background: #FDECE9; color: #C43427; }
.menu-divider { height: 1px; background: var(--line-soft); margin: 4px; }
.menu-confirm { display: grid; gap: 8px; padding: 6px 8px; }

/* ===== 阶段条压缩为一行细进度 ===== */
.stage-line.stage-line-compact { padding: 9px 10px 7px; margin: 8px 0 10px; }
.stage-line-compact .stage-node { gap: 3px; font-size: 0.78rem; }
.stage-line-compact .stage-dot { width: 12px; height: 12px; }
.stage-line-compact .stage-node:before { top: 6px; }

/* ===== ① 一行改价 ===== */
.quick-quote-box { margin-top: 10px; padding: 10px 12px; border-radius: 9px; background: var(--surface-soft); border: 1px dashed var(--line); }
.quick-quote-row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px; align-items: center; }
.quote-history summary { font-size: 0.82rem; }

/* ===== ② 试机报备合并卡 ===== */
.poc-check-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 12px;
  margin-top: 10px; padding: 8px 10px; border-radius: var(--r-sm);
  background: var(--surface-soft); border: 1px dashed var(--line);
}
.sub-divider { height: 1px; background: var(--line-soft); margin: 16px 0 12px; }
.sub-title { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.sub-title b { font-size: 0.94rem; color: var(--ink); }

/* ===== ③ 三步收起摘要 + 点选 ===== */
.fin-step-summary { font-size: 0.86rem; color: #15805B; font-weight: 500; }
.fin-step-toggle { margin-left: auto; font-size: 0.84rem; }
.fin-quick-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.fin-chip-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.fin-node-row {
  display: grid; grid-template-columns: minmax(0, 1fr) 120px 196px; gap: 10px; align-items: center;
  padding: 9px 12px; border-radius: var(--r-sm); border: 1px solid var(--line-soft); background: #FFFFFF;
}
.fin-node-row:has(input) { grid-template-columns: minmax(120px, 1.2fr) 150px 130px auto; }
.fin-node-row.paid { background: #F1F9F5; border-color: #BFE2D4; }
.fin-node-row.late { border-color: #F2BEB9; background: #FFF7F6; }
.node-main { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.node-main b { font-size: 0.9rem; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.node-amount { text-align: right; font-size: 0.94rem; color: var(--ink); }
.node-actions { display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end; }
.node-check {
  min-width: 74px; text-align: center;
  padding: 4px 10px; border-radius: 6px; border: 1px solid #D3E0E5; background: #FFFFFF;
  font-size: 0.8rem; color: var(--ink-2); cursor: pointer; white-space: nowrap;
}
.node-check:hover:not(:disabled) { border-color: var(--brand); color: var(--brand); }
.node-check.on {
  background: #E7F6EE; border-color: #A7DCC2; color: #15805B; font-weight: 600;
  animation: nodeCheckFlash 0.24s ease-out backwards;
}
@keyframes nodeCheckFlash {
  from { box-shadow: 0 0 0 4px rgba(31, 122, 97, 0.26); }
  to { box-shadow: 0 0 0 0 rgba(31, 122, 97, 0); }
}
.pill-fade-enter-active, .pill-fade-leave-active { transition: opacity 0.16s ease; }
.pill-fade-enter-from, .pill-fade-leave-to { opacity: 0; }
.node-more-btn {
  width: 28px; height: 28px; border-radius: 6px; border: 1px solid transparent;
  background: transparent; color: var(--ink-3); font-weight: 700; cursor: pointer;
}
.node-more-btn:hover { background: var(--surface-soft); border-color: var(--line); color: var(--ink); }
.node-edit-actions { display: inline-flex; align-items: center; gap: 10px; justify-content: flex-end; }

/* ===== ④ 话术并入跟进 + 折叠卡片 ===== */
.phrase-chip-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--line-soft); }
.card-details > summary { cursor: pointer; list-style: none; }
.card-details > summary::-webkit-details-marker { display: none; }
.card-details > summary b::before { content: '▸ '; color: var(--ink-3); }
.card-details[open] > summary b::before { content: '▾ '; }

@media (max-width: 1220px) {
  .quick-quote-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .quick-quote-row { grid-template-columns: 1fr 1fr; }
  .fin-node-row, .fin-node-row:has(input) { grid-template-columns: 1fr 1fr; }
  .poc-check-grid { grid-template-columns: 1fr; }
}
</style>
