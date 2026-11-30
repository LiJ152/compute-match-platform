<template>
  <section v-if="deal" class="page">
    <div class="detail-head">
      <div>
        <button class="link-button" @click="$emit('navigate', 'deals')">‹ 返回商机看板</button>
        <h1>{{ deal.title }}</h1>
        <p>{{ dealSummaryLine }}</p>
        <span v-if="deal.isDemo" class="demo-pill">演示数据</span>
      </div>
      <div class="deal-head-actions">
        <div class="actions">
          <button class="btn" type="button" @click="$emit('record', deal.id)">记一笔</button>
          <select v-if="resources.length > 1" v-model="selectedQuoteResourceId" class="select compact-input" style="width:auto" aria-label="选择报价货源">
            <option v-for="r in resources" :key="r.id" :value="r.id">{{ r.supplierName || '未命名货源' }}</option>
          </select>
          <button class="btn btn-orange" type="button" @click="showCustomerQuote = true">生成高清报价图</button>
          <button class="btn btn-pri" type="button" :disabled="deal.status === '已关闭'" @click="advanceStage">推进阶段</button>
        </div>
        <span class="action-sep" aria-hidden="true"></span>
        <div class="actions">
          <button v-if="deal.status !== '已关闭'" class="btn btn-sm btn-danger" type="button" @click="showCloseModal = true">关闭商机</button>
          <button v-else class="btn btn-sm" type="button" @click="reopenDeal">重新开启</button>
          <template v-if="!confirmingDeleteDeal">
            <button class="btn btn-sm btn-danger" type="button" @click="confirmingDeleteDeal = true">删除</button>
          </template>
          <template v-else>
            <span class="small muted">确认删除？</span>
            <button class="btn btn-sm btn-danger" type="button" @click="removeDeal">确认</button>
            <button class="btn btn-sm" type="button" @click="confirmingDeleteDeal = false">取消</button>
          </template>
        </div>
      </div>
    </div>

    <div v-if="deal.status === '已关闭'" class="banner red">
      <b>已关闭</b><span>{{ deal.closedReason || '关闭原因未记录' }}</span>
    </div>
    <div v-if="priceInverted" class="banner red" style="margin-top:8px">
      <b>价格倒挂预警</b><span>同单位下对客报价（{{ currentQuote('customer')?.amount }}）低于上游报价（{{ currentQuote('upstream')?.amount }}），请核对金额或单位。</span>
    </div>
    <div v-if="intermediaryOverLimit" class="banner red" style="margin-top:8px">
      <b>中介费用超限预警</b><span>当前中介费用占服务费 {{ intermediaryRatioPercent }}%，已超过 {{ state.taxConfig.intermediaryLimitRatio ?? 60 }}% 预警阈值。</span>
    </div>
    <div v-if="expiredWarnings.length" class="banner" style="margin-top:8px">
      <b>临期 / 过期提醒</b><span>{{ expiredWarnings.join('；') }}</span>
    </div>
    <div v-if="!demand" class="banner" style="margin-top:8px">
      关联需求缺失。此撮合单仍可补充跟进与报价，需求关系需要修复后才能用于完整匹配。
    </div>

    <div class="stage-line card" aria-label="撮合阶段">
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
          <strong class="num text-teal">{{ canSeeNet ? money(profit.netIncome) : '已隐藏' }}</strong>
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
        <span>{{ currentActionGuide.text }}</span>
      </div>
      <button v-if="currentActionGuide.cta" class="btn btn-sm btn-pri" type="button" @click="handleGuideAction(currentActionGuide.action)">
        {{ currentActionGuide.cta }}
      </button>
    </div>

    <!-- 4 个阶段化页签 -->
    <div class="deal-tabs-bar" role="tablist" aria-label="商机详情页签">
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
                <div class="bridge-side bridge-side-upstream">
                  <div class="bridge-side-info">
                    <span class="bridge-role"><i class="bridge-dot upstream" aria-hidden="true"></i>供给方 · 上游资源</span>
                    <strong class="bridge-entity" :title="resourceNames || '资源待补'">{{ resourceNames || '资源待补' }}</strong>
                  </div>
                  <div class="bridge-side-quote">
                    <strong v-if="currentQuote('upstream')?.amount != null" class="bridge-amount num">{{ moneyQuote(currentQuote('upstream').amount) }}</strong>
                    <span v-else class="bridge-pending">待报价</span>
                    <small v-if="currentQuote('upstream')?.amount != null" class="bridge-unit">{{ currentQuote('upstream')?.unit || '' }}</small>
                  </div>
                </div>

                <div class="bridge-center-badge" aria-hidden="true">⇄</div>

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
                    <b class="num">v{{ currentQuote(side.key).version }} · {{ moneyQuote(currentQuote(side.key).amount) }} {{ currentQuote(side.key).unit }}</b>
                    <span class="tag" :class="quoteTone(currentQuote(side.key).status)">{{ currentQuote(side.key).status }}</span>
                  </div>
                  <small>{{ currentQuote(side.key).priceMode }}<template v-if="canSeeNet"> · 税率 {{ currentQuote(side.key).taxRate }}%</template> · {{ currentQuote(side.key).invoiceType }} · 有效期 {{ currentQuote(side.key).validUntil || '待补' }}</small>
                  <small>书面依据：{{ evidenceLabel(currentQuote(side.key).evidenceId) }}</small>
                </div>
                <div v-else class="empty compact-empty">暂无报价版本</div>
                <details v-if="canEdit" class="add-form" :open="!currentQuote(side.key)">
                  <summary>添加{{ side.label }}报价版本</summary>
                  <QuoteFormFields v-model="quoteForms[side.key]" :can-see-tax="canSeeNet" :evidence-options="evidenceOptions" style="margin-bottom:8px" />
                  <button class="btn btn-pri btn-sm" @click="addQuote(side.key)">保存新版本</button>
                </details>
                <div class="quote-history">
                  <small class="muted">历史版本</small>
                  <div v-for="item in quoteHistory(side.key)" :key="item.id" class="history-row">
                    <span class="num">v{{ item.version }} · {{ moneyQuote(item.amount) }} {{ item.unit }}</span>
                    <span>{{ item.status }} · {{ item.validUntil || '有效期待补' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div class="two-col">
          <section v-if="canSeeNet" class="card">
            <div class="card-h"><b>谈单利润反推工具</b><span>按客户还价反推底价</span></div>
            <div class="card-body">
              <div class="form-grid" style="gap:8px">
                <label class="field">客户还价含税单价（元）<input v-model.number="reverseForm.targetCustomerPrice" class="input" type="number" min="0" step="100" /></label>
                <label class="field">最低保底税后净利（元）<input v-model.number="reverseForm.minNetIncome" class="input" type="number" min="0" step="100" /></label>
              </div>
              <div v-if="reverseResult" class="reverse-result-box">
                <div class="calc-row"><span>所需最低服务费</span><strong class="num">{{ money(reverseResult.requiredServiceFeeGrossAmount) }}</strong></div>
                <div class="calc-row"><span>上游最高可接价</span><strong class="num text-teal">{{ money(reverseResult.maxAcceptableUpstreamPrice) }}</strong></div>
              </div>
              <PriceUnitConverter @notify="$emit('notify', $event)" />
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
            <b>试机 / PoC 验收小卡</b>
            <span class="tag" :class="pocTone(pocForm.status)">{{ pocForm.status || '未安排' }}</span>
          </div>
          <div class="card-body">
            <div class="form-grid cols-3">
              <label class="field">试机状态
                <select v-model="pocForm.status" class="select" :disabled="!canEdit">
                  <option>未安排</option><option>预约中</option><option>试机中</option><option>验收通过</option><option>未通过</option>
                </select>
              </label>
              <label class="field">试机开始<input v-model="pocForm.startAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">试机截止<input v-model="pocForm.endAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">机房运维对接人<input v-model="pocForm.opsContact" class="input" :disabled="!canEdit" placeholder="如：陈工（运维）" /></label>
              <label class="field span-2">测试账号 / 环境说明<input v-model="pocForm.accountNote" class="input" :disabled="!canEdit" placeholder="如：2小时 SSH 压测窗口" /></label>
              <label class="field span-3">压测与验卡结论<input v-model="pocForm.resultNote" class="input" :disabled="!canEdit" placeholder="记录 NCCL 带宽、有无掉卡、客户确认结果" /></label>
            </div>
            <div class="form-grid cols-2" style="margin-top:8px;padding:8px 10px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px dashed var(--line)">
              <label class="checkline"><input v-model="pocForm.checklist.accountReady" type="checkbox" :disabled="!canEdit" />测试账号与窗口已就绪</label>
              <label class="checkline"><input v-model="pocForm.checklist.gpuVramVerified" type="checkbox" :disabled="!canEdit" />卡型与显存核验通过</label>
              <label class="checkline"><input v-model="pocForm.checklist.bandwidthMeasured" type="checkbox" :disabled="!canEdit" />IB / RoCE 带宽实测达标</label>
              <label class="checkline"><input v-model="pocForm.checklist.customerSigned" type="checkbox" :disabled="!canEdit" />客户已确认试机验收</label>
            </div>
            <button v-if="canEdit" class="btn btn-sm" style="margin-top:10px" @click="savePoc">保存试机记录</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>防跳单报备留痕</b><span>保护期与报备对象记录</span></div>
          <div class="card-body">
            <div class="form-grid cols-3">
              <label class="field">首次推荐日期<input v-model="regForm.firstRecommendedAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">报备对象（上游对接人）<input v-model="regForm.reportedTo" class="input" :disabled="!canEdit" placeholder="如：王经理 / A智算" /></label>
              <label class="field">保护期（天）<input v-model.number="regForm.protectionDays" class="input" type="number" min="0" :disabled="!canEdit" /></label>
              <label class="field span-3">报备备注<input v-model="regForm.note" class="input" :disabled="!canEdit" placeholder="如：微信群已书面报备客户名称与需求" /></label>
            </div>
            <button v-if="canEdit" class="btn btn-sm" style="margin-top:8px" @click="saveRegistration">保存报备留痕</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>客户意向事件</b><span>要报价 · 看机房 · 试机独立留痕</span></div>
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
              <label class="field">预约日期<input v-model="intentForm.scheduledAt" class="input" type="date" /></label>
              <label class="field span-2">沟通依据 / 备注<input v-model="intentForm.note" class="input" placeholder="如 客户提出需要看新疆机房/要含税报价单" /></label>
              <div style="display:flex;align-items:flex-end"><button class="btn btn-sm" @click="addIntent">登记意向</button></div>
            </div>
          </div>
        </section>
      </div>

      <!-- 页签 3：签约算账 -->
      <div v-show="activeTab === 'finance'" class="stack">
        <section class="card">
          <div class="card-h">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <b>收益实时算账</b>
              <span v-if="isFinanceDraftDirty" class="tag amber">实时试算中（记得点保存）</span>
              <span v-else class="tag teal">已保存</span>
            </div>
            <button class="btn btn-sm" type="button" @click="copyInternalSettlement">复制财务对账单（完整版）</button>
          </div>
          <div class="card-body">
            <div class="finance-hero-grid">
              <div class="finance-hero-cell">
                <span>应收居间服务费</span>
                <strong class="num">{{ money(liveFeeAmount) }}</strong>
              </div>
              <div class="finance-hero-cell">
                <span>应付合作同行合计</span>
                <strong class="num">{{ money(liveIntermediaryTotal) }}</strong>
              </div>
              <div class="finance-hero-cell highlight">
                <span>预计税后净赚</span>
                <strong class="num text-teal">{{ canSeeNet ? money(liveProfit.netIncome) : '已隐藏' }}</strong>
              </div>
              <div class="finance-hero-cell">
                <span>已到账节点</span>
                <strong class="num">{{ settledNodeSummary }}</strong>
              </div>
            </div>
            <template v-if="canSeeNet">
              <div class="form-grid cols-3" style="margin-top:10px">
                <div class="calc-row"><span>净利率</span><strong class="num">{{ (Number(liveProfit.netProfitMargin || 0) * 100).toFixed(1) }}%</strong></div>
                <div class="calc-row"><span>服务费不含税</span><strong class="num">{{ money(liveProfit.serviceFeeNetAmount) }}</strong></div>
                <div class="calc-row"><span>应纳增值税</span><strong class="num">{{ money(liveProfit.vatPayableAmount) }}</strong></div>
                <div class="calc-row"><span>附加税</span><strong class="num">{{ money(liveProfit.surchargeAmount) }}</strong></div>
                <div class="calc-row"><span>同行净成本</span><strong class="num">{{ money(liveProfit.intermediaryCostsAmount) }}</strong></div>
                <div class="calc-row"><span>所得税</span><strong class="num">{{ money(liveProfit.incomeTaxAmount) }}</strong></div>
              </div>
            </template>
            <div v-else class="callout" style="margin-top:10px">隐私演示模式已隐藏净收入与税率参数。</div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <div>
              <b>签约与交付</b>
              <span class="small muted" style="margin-left:8px">{{ contractSummaryLine }}</span>
            </div>
            <button class="link-button" type="button" @click="showContractDetails = !showContractDetails">
              {{ showContractDetails ? '收起合同与交付 ▴' : '展开编辑合同与交付 ▾' }}
            </button>
          </div>
          <div v-if="showContractDetails" class="card-body">
            <div class="form-grid">
              <label class="field">需求方签约主体<input v-model="contract.customerEntity" class="input" :disabled="!canEdit" placeholder="待补" /></label>
              <label class="field">供给方签约主体<input v-model="contract.supplierEntity" class="input" :disabled="!canEdit" placeholder="待补" /></label>
              <label class="field">供需合同编号<input v-model="contract.number" class="input" :disabled="!canEdit" placeholder="待签约" /></label>
              <label class="field">签约日期<input v-model="contract.signedAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">起租日期（用于到期续租提醒）<input v-model="contract.leaseStartAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field">租期（月）<input v-model.number="contract.leaseMonths" class="input" type="number" min="1" :disabled="!canEdit" placeholder="如 6" /></label>
              <label class="field">预计合同到期日<input :value="computedLeaseEnd" class="input" readonly tabindex="-1" placeholder="填写起租日与租期自动计算" /></label>
              <label class="field">交付状态<select v-model="delivery.status" class="select" :disabled="!canEdit"><option>待补</option><option>待交付</option><option>交付中</option><option>已验收</option></select></label>
              <label class="field">验收日期<input v-model="delivery.acceptedAt" class="input" type="date" :disabled="!canEdit" /></label>
              <label class="field span-2">交付与验收记录<textarea v-model="delivery.note" class="textarea" :disabled="!canEdit" placeholder="记录交付节点与书面验收资料" /></label>
            </div>
            <button v-if="canEdit" class="btn btn-sm" @click="saveContract">保存签约 / 交付记录</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <b>服务费结算</b>
            <div class="actions">
              <span class="tag gray">{{ deal.fee?.status || '未约定' }}</span>
              <button class="link-button" type="button" @click="showFeeAdvanced = !showFeeAdvanced">
                {{ showFeeAdvanced ? '收起高级税务选项 ▴' : '展开税率/发票/保护期 ▾' }}
              </button>
            </div>
          </div>
          <div class="card-body">
            <div class="form-grid cols-3">
              <label class="field">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                  <span>含税金额（元）</span>
                  <button v-if="spreadSuggestedFee" type="button" class="link-button" style="font-size:12px" @click="applySpreadFee">
                    按差价填入 ¥{{ spreadSuggestedFee.amount.toLocaleString('zh-CN') }}
                  </button>
                </div>
                <input v-model="feeForm.amount" class="input" type="number" min="0" step="0.01" :disabled="!canEdit" />
              </label>
              <label class="field">付款方<select v-model="feeForm.payer" class="select" :disabled="!canEdit"><option>客户</option><option>上游</option><option>双方</option></select></label>
              <label class="field">结算状态<select v-model="feeForm.status" class="select" :disabled="!canEdit"><option>未约定</option><option>已约定·待结算</option><option>部分结算</option><option>已结清</option><option>异常·争议</option></select></label>
            </div>
            <div v-if="showFeeAdvanced" class="form-grid cols-3" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-soft)">
              <label class="field">计价方式<select v-model="feeForm.priceMode" class="select" :disabled="!canEdit"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
              <label v-if="canSeeNet" class="field">税率 %（待财务确认）<input v-model="feeForm.taxRate" class="input" type="number" min="0" step="0.01" :disabled="!canEdit" /></label>
              <label class="field">发票类型<select v-model="feeForm.invoiceType" class="select" :disabled="!canEdit"><option>待补</option><option>专票</option><option>普票</option><option>对方无需</option></select></label>
              <label class="field">客户保护期（天）<input v-model.number="feeForm.protectionDays" class="input" type="number" min="0" placeholder="如 90" :disabled="!canEdit" /></label>
              <label class="field span-2">服务费触发条件<input v-model="feeForm.trigger" class="input" placeholder="如 供需直签主合同且首付款到账后 5 个工作日" :disabled="!canEdit" /></label>
            </div>
            <div class="section-title"><h2>服务费收款 / 开票节点</h2><button v-if="canEdit" class="btn btn-sm" @click="addFeeNode">添加节点</button></div>
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>节点</th><th>计划日期</th><th>金额（含税）</th><th>到账</th><th>开票</th><th v-if="canEdit">操作</th></tr></thead>
                <tbody>
                  <tr v-for="(node, index) in feeForm.nodes" :key="node.id || index">
                    <td><input v-model="node.name" class="input compact-input" :disabled="!canEdit" /></td>
                    <td><input v-model="node.plannedAt" class="input compact-input" type="date" :disabled="!canEdit" /></td>
                    <td><input v-model="node.amount" class="input compact-input" type="number" min="0" step="0.01" :disabled="!canEdit" /></td>
                    <td><select v-model="node.status" class="select compact-input" :disabled="!canEdit"><option>未到期</option><option>已到期</option><option>部分收付</option><option>已收付</option><option>逾期</option></select></td>
                    <td><select v-model="node.invoiceStatus" class="select compact-input" :disabled="!canEdit"><option>未开</option><option>已开</option><option>对方无需</option></select></td>
                    <td v-if="canEdit"><button class="link-button red" type="button" @click="feeForm.nodes.splice(index, 1)">删除</button></td>
                  </tr>
                  <tr v-if="!feeForm.nodes.length"><td :colspan="canEdit ? 6 : 5" class="empty">暂无收付节点</td></tr>
                </tbody>
              </table>
            </div>
            <button v-if="canEdit" class="btn btn-pri btn-sm" @click="saveFee">保存服务费</button>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>中介费用</b><span>{{ deal.intermediaryFees?.length || 0 }} 家 · 可为 0..n 家</span></div>
          <div class="card-body">
            <div v-for="entry in deal.intermediaryFees || []" :key="entry.id" class="intermediary-row">
              <div>
                <b>{{ intermediaryName(entry.intermediaryId) }}</b>
                <small>{{ entry.role || '中介' }} · {{ entry.fee?.method || '固定' }}<template v-if="(entry.fee?.method === '比例' || entry.fee?.method === '阶梯') && entry.fee?.value != null">（{{ entry.fee.value }}%）</template> · {{ entry.fee?.invoiceType || '发票待补' }} · {{ entry.fee?.status || entry.status || '未约定' }}<template v-if="entry.reportAt"> · 报备 {{ entry.reportAt }}</template><template v-if="entry.protectionDays != null"> · 保护 {{ entry.protectionDays }}天</template></small>
              </div>
              <span>{{ money(resolveIntermediaryAmount(entry, deal.fee?.amount)) }} {{ entry.fee?.unit || '元' }}</span>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <select class="select compact-input" style="width:auto" :value="entry.fee?.status || entry.status || '未约定'" :disabled="!canEdit" @change="updateIntermediaryStatus(entry, $event.target.value)"><option v-for="s in INTERMEDIARY_FEE_STATUSES" :key="s">{{ s }}</option></select>
                <span class="tag" :class="entry.payer === '平台' ? 'purple' : 'gray'">付款方 {{ entry.payer || '待补' }}</span>
                <button class="btn btn-sm" type="button" @click="copyIntermediarySettlement(entry)">复制同行核对单（脱敏）</button>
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
            <div v-if="canEdit" class="add-intermediary form-grid">
              <label class="field">中介<select v-model="intermediaryForm.intermediaryId" class="select"><option value="">选择中介</option><option v-for="item in visibleIntermediaries" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
              <label class="field">角色<select v-model="intermediaryForm.role" class="select"><option>渠道</option><option>居间</option><option>介绍</option></select></label>
              <label class="field">费用类型<select v-model="intermediaryForm.method" class="select"><option>固定</option><option>比例</option><option>阶梯</option></select></label>
              <label class="field">{{ (intermediaryForm.method === '比例' || intermediaryForm.method === '阶梯') ? '比例值（%）' : '费用金额' }}<input v-model="intermediaryForm.amount" class="input" type="number" min="0" step="0.01" /></label>
              <label class="field">票种<select v-model="intermediaryForm.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
              <label class="field">付款方<select v-model="intermediaryForm.payer" class="select"><option>平台</option><option>上游</option><option>客户</option></select></label>
              <label class="field">税点承担方<select v-model="intermediaryForm.taxBearer" class="select"><option>中介</option><option>平台</option></select></label>
              <label v-if="canSeeNet" class="field">中介税点 %<input v-model="intermediaryForm.pointRate" class="input" type="number" min="0" step="0.01" /></label>
              <label class="field">{{ isIntermediaryRatioMethod ? '计提基数' : '费用单位' }}<select v-model="intermediaryForm.unit" class="select"><option v-for="u in intermediaryUnitOptions" :key="u">{{ u }}</option></select></label>
              <label class="field">报备日期<input v-model="intermediaryForm.reportAt" class="input" type="date" /></label>
              <label class="field">保护期（天）<input v-model.number="intermediaryForm.protectionDays" class="input" type="number" min="0" /></label>
              <div class="span-2" style="display:flex;gap:8px;align-items:center">
                <button class="btn btn-sm btn-pri" type="button" @click="saveIntermediaryFeeEntry">{{ editingIntermediaryId ? '保存修改' : '添加中介费用' }}</button>
                <button v-if="editingIntermediaryId" class="btn btn-sm" type="button" @click="resetIntermediaryForm">取消编辑</button>
              </div>
            </div>
            <p class="small muted">专票按不含税口径判断可抵扣；普票与无票按规则计入成本。默认税率需财务确认。</p>
          </div>
        </section>
      </div>

      <!-- 页签 4：跟进与证据 -->
      <div v-show="activeTab === 'followup'" class="stack">
        <section class="card">
          <div class="card-h"><b>跟进时间线</b><span>回车极速记一条 · 阶段推进自动留痕</span></div>
          <div class="card-body">
            <div v-if="canEdit" class="quick-followup-box">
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
                <input v-model="followupDate" class="input compact-date" type="date" aria-label="下次跟进日期" />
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
            </div>
            <div v-for="item in timeline" :key="item.id || item.at" class="timeline-item">
              <time>{{ formatDate(item.at) }}</time><div>{{ item.content || item.t }}<small>{{ item.by || '演示用户' }} · {{ item.channel || '系统' }}</small></div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>微信截图与书面证据留档</b><span>Ctrl+V 直接粘贴聊天截图防扯皮</span></div>
          <div class="card-body">
            <ScreenshotEvidencePanel entity-type="deal" :entity-id="deal.id" :state="state" :api="api" @notify="$emit('notify', $event)" />
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>常用微信快捷话术</b><span class="muted small">点击一键复制</span></div>
          <div class="card-body" style="display:flex;gap:6px;flex-wrap:wrap">
            <button v-for="qp in quickPhrases" :key="qp.id || qp.title" class="qv-pill" type="button" style="padding:4px 10px;font-size:12px" @click="copyQuickPhrase(qp)">
              {{ qp.title }}
            </button>
          </div>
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
      <div class="modal-actions"><button class="btn" @click="showCloseModal = false">取消</button><button class="btn btn-danger" @click="confirmCloseDeal">确认关闭</button></div>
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
  />
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { INTERMEDIARY_FEE_STATUSES, FEE_UNITS } from '../data.js'
import QuoteFormFields from '../components/QuoteFormFields.vue'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'
import ScreenshotEvidencePanel from '../components/ScreenshotEvidencePanel.vue'
import PriceUnitConverter from '../components/PriceUnitConverter.vue'
const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify', 'record', 'open-profile'])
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
const demand = computed(() => props.state.demands.find(item => item.id === deal.value?.demandId))
const resources = computed(() => (deal.value?.candidateResourceIds || []).map(id => props.state.resources.find(item => item.id === id)).filter(Boolean))
const resourceNames = computed(() => resources.value.map(item => item.supplierName).join('、'))
const selectedQuoteResourceId = ref('')
const selectedQuoteResource = computed(() => resources.value.find(r => r.id === selectedQuoteResourceId.value) || resources.value[0] || {})
const visibleIntermediaries = computed(() => (props.state.intermediaries || []).filter(item => !props.state.settings?.hideDemo || !item.isDemo))
const canEdit = computed(() => true)
const canSeeNet = computed(() => props.state.role === 'boss')
const quoteSides = [{ key: 'upstream', label: '上游' }, { key: 'customer', label: '对客' }]
const evidenceOptions = computed(() => props.state.evidence.filter(item => (!props.state.settings?.hideDemo || !item.isDemo) && (item.entityType === 'resource' || item.entityId === deal.value?.id)))
const dealSummaryLine = computed(() => {
  const parts = []
  const contact = demand.value?.contacts?.[0]
  const contactName = typeof contact === 'string' ? contact : (contact?.name || contact?.wechat || contact?.phone)
  if (contactName) parts.push(`联系人：${contactName}`)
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
  upstream: { amount: '', unit: '', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', sourceType: '人工确认', changeReason: '' },
  customer: { amount: '', unit: '', priceMode: '含税', taxRate: '13', invoiceType: '待补', validUntil: '', evidenceId: '', sourceType: '人工确认', changeReason: '' }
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
const closeReason = ref('')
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
  if (!nodes.length) return '未设节点'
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
  emit('notify', `已按对客与底价差价（${spreadSuggestedFee.value.desc}）试算填入服务费，记得点保存`)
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
}, { immediate: true })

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
function savePoc() {
  try {
    props.api.saveDealPoc(deal.value.id, { ...pocForm, checklist: { ...pocForm.checklist } })
    emit('notify', '试机 / PoC 验收记录已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}
function saveRegistration() {
  try {
    props.api.saveDealRegistration(deal.value.id, { ...regForm })
    if (regForm.protectionDays !== '' && regForm.protectionDays != null) {
      feeForm.protectionDays = Number(regForm.protectionDays)
      if (deal.value?.fee) {
        props.api.saveFee(deal.value.id, { ...deal.value.fee, protectionDays: Number(regForm.protectionDays) })
      }
    }
    emit('notify', '防跳单报备留痕已保存（已同步保护期）')
  } catch (e) { emit('notify', e.message || '报备保存失败') }
}
function saveContract() {
  const leaseEndAt = computedLeaseEnd.value
  props.api.saveDeal({ ...deal.value, contract: { ...contract, leaseEndAt }, delivery: { ...delivery } })
  emit('notify', '签约与交付记录已保存')
}
function addFeeNode() {
  feeForm.nodes.push({ id: props.api.makeId('node'), name: '收付节点', plannedAt: '', amount: '', status: '未到期', invoiceStatus: '未开' })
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
    props.api.updateDealStage(deal.value.id, 'closed', closeReason.value)
    showCloseModal.value = false
    closeReason.value = ''
    emit('notify', '撮合单已关闭')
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
  if (!up?.amount) {
    return { stepLabel: '第 1 步', tagTone: 'blue', tone: '', text: '请先录入或核对「上游报价（成本底价）」，系统将自动推进阶段', cta: '去录上游底价', action: 'focus-upstream' }
  }
  if (!cust?.amount) {
    return { stepLabel: '第 2 步', tagTone: 'amber', tone: '', text: '已有上游底价，可直接给客户加价生成高清报价图（发出后自动记入对客报价）', cta: '生成高清报价图', action: 'open-quote-modal' }
  }
  if (pocSt === '未安排' && st < 4) {
    return { stepLabel: '第 3 步', tagTone: 'blue', tone: '', text: '双边报价已就绪，可跟进客户反馈并登记防跳单报备与试机安排', cta: '去试机与报备', action: 'goto-poc' }
  }
  if (pocSt === '预约中' || pocSt === '试机中') {
    return { stepLabel: '第 3 步', tagTone: 'amber', tone: '', text: '试机推进中，验收后更新试机结论将自动进入谈判签约阶段', cta: '更新试机结论', action: 'goto-poc' }
  }
  if (!(contract.number || contract.signedAt || deal.value.contract?.number || deal.value.contract?.signedAt)) {
    return { stepLabel: '第 4 步', tagTone: 'blue', tone: '', text: '录入供需直签合同编号与居间服务费金额，即可测算税后净利', cta: '去签约算账', action: 'goto-contract' }
  }
  if ((deal.value.fee?.status || feeForm.status) !== '已结清') {
    return { stepLabel: '第 5 步', tagTone: 'teal', tone: '', text: '合同已登记，请跟踪机房交付验收与服务费开票到账节点', cta: '核对收款节点', action: 'goto-finance' }
  }
  return { stepLabel: '已结清', tagTone: 'teal', tone: 'done', text: '本单已完成服务费结清，可随时归档复盘或跟进到期续租', cta: '', action: '' }
})
function handleGuideAction(action) {
  if (action === 'focus-upstream') { activeTab.value = 'quoting'; return }
  if (action === 'open-quote-modal') { showCustomerQuote.value = true; return }
  if (action === 'goto-poc') { activeTab.value = 'poc'; return }
  if (action === 'goto-contract') { activeTab.value = 'finance'; showContractDetails.value = true; return }
  if (action === 'goto-finance') { activeTab.value = 'finance' }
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
    emit('notify', '已自动同步为本单「对客报价」并推进阶段')
  } catch (e) { emit('notify', e.message || '同步对客报价失败') }
}

function jumpToStage(targetIndex) {
  if (!deal.value || deal.value.status === '已关闭') return
  activeTab.value = tabForStage(targetIndex)
  if (targetIndex === 6 || targetIndex === 7) showContractDetails.value = true
  if (Number(deal.value.stage) === targetIndex) return
  try {
    props.api.updateDealStage(deal.value.id, targetIndex)
    emit('notify', `已切换到「${stages[targetIndex]}」阶段并留痕`)
  } catch (error) { emit('notify', error.message) }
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
function onDetailEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (showCloseModal.value) {
    e.preventDefault()
    e.stopImmediatePropagation()
    showCloseModal.value = false
  }
}
onMounted(() => window.addEventListener('keydown', onDetailEsc, true))
onUnmounted(() => window.removeEventListener('keydown', onDetailEsc, true))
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
.deal-tabs-bar {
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
.bridge-side-upstream {
  border-color: #C7DEF2;
  box-shadow: inset 0 3px 0 #1B6CA8;
}
.bridge-side-customer {
  border-color: #F1D3C3;
  box-shadow: inset 0 3px 0 #D95A2B;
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
.bridge-dot.upstream { background: #1B6CA8; }
.bridge-dot.customer { background: #D95A2B; }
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
.quote-pane-upstream { border-top: 3px solid #1B6CA8; }
.quote-pane-customer { border-top: 3px solid #D95A2B; }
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
.timeline-item { display: grid; grid-template-columns: 115px 1fr; gap: 9px; padding: 7px 0; border-bottom: 1px dashed var(--line-soft); color: var(--ink-2); font-size:.88rem; }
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
</style>
