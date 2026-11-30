<template>
  <section class="page hall-page">
    <div class="page-toolbar-head">
      <span class="page-toolbar-hint">左蓝买方找卡，右绿卖方出货；点中任意一侧，另一侧自动按匹配度与价差重排。</span>
      <div class="page-head-actions">
        <div class="actions" style="margin-right:6px;gap:10px">
          <button class="link-button" type="button" @click="$emit('navigate', 'demands')">需求全表</button>
          <span class="muted" aria-hidden="true">·</span>
          <button class="link-button" type="button" @click="$emit('navigate', 'resources')">货源全表</button>
        </div>
        <button class="btn" type="button" @click="openNewDemand">+ 新客户</button>
        <button class="btn btn-pri" type="button" @click="openNewResource">+ 新机房</button>
      </div>
    </div>

    <div class="hall-split">
      <!-- ==================== 左半屏：买方 · 客户找卡 ==================== -->
      <section class="card hall-pane buyer-pane">
        <div class="card-h">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="role-solid-badge role-downstream">买方</span>
            <b>{{ selectedResource ? `为「${selectedResource.supplierName}」找客户` : `客户找卡 (${filteredDemands.length})` }}</b>
            <span v-if="selectedResource" class="tag teal">{{ eligibleDemands.length }} 位可配</span>
          </div>
          <button v-if="selectedDemandId || selectedResourceId" class="link-button" type="button" @click="selectedDemandId = ''; selectedResourceId = ''">取消选中</button>
        </div>

        <div v-if="selectedResource" class="hall-context-bar seller-context">
          <span>正在以货找客：<b>{{ selectedResource.supplierName }}</b> · {{ displayModel(selectedResource) }}（<span class="nowrap-unit">可租 {{ selectedResource.rentableMachines || 0 }} 台</span>）</span>
          <button class="link-button" type="button" @click="selectedResourceId = ''">返回看全部需求</button>
        </div>

        <!-- 左侧模式 A：未选中右侧货源，独立浏览全部需求 -->
        <template v-if="!selectedResource">
          <div class="quick-view-bar" role="tablist" aria-label="需求快捷视图">
            <button :class="['qv-pill', { active: demandQuick === 'all' }]" type="button" @click="demandQuick = 'all'">全部 <span class="qv-count">{{ demandCounts.all }}</span></button>
            <button :class="['qv-pill', { active: demandQuick === 'pending' }]" type="button" @click="demandQuick = 'pending'">待配货 <span class="qv-count">{{ demandCounts.pending }}</span></button>
            <button :class="['qv-pill', { active: demandQuick === 'untouched' }]" type="button" @click="demandQuick = 'untouched'">3天未跟进 <span class="qv-count">{{ demandCounts.untouched }}</span></button>
          </div>
          <div class="toolbar hall-filter-bar">
            <input v-model="demandQuery" class="input" placeholder="搜客户、型号、地域" />
            <select v-model="demandStatus" class="select">
              <option value="">全部状态</option>
              <option>待核验</option><option>需求确认中</option><option>已转撮合单</option><option>无效·暂停</option>
            </select>
            <input v-model.number="demandMinBudget" type="number" min="0" class="input price-mini" placeholder="最低预算" />
            <input v-model.number="demandMaxBudget" type="number" min="0" class="input price-mini" placeholder="最高预算" />
            <select v-model="demandSort" class="select">
              <option value="default">默认排序</option>
              <option value="budget_desc">预算从高到低</option>
              <option value="budget_asc">预算从低到高</option>
            </select>
          </div>

          <div class="hall-list">
            <div v-if="!filteredDemands.length" class="empty">
              <strong>暂无匹配的需求</strong>
              <div>{{ hasDemandFilters ? '可一键重置筛选条件，或点右上角「+ 新客户」快速登记。' : '点右上角「+ 新客户」快速登记。' }}</div>
              <button v-if="hasDemandFilters" class="btn btn-sm" type="button" style="margin-top:10px" @click="resetDemandFilters">一键重置筛选</button>
            </div>
            <article
              v-for="item in filteredDemands"
              :key="item.id"
              class="hall-item buyer-item"
              :class="{ selected: selectedDemandId === item.id }"
              @click="toggleSelectDemand(item.id)"
            >
              <div class="hall-item-top">
                <div style="min-width:0">
                  <strong class="hall-primary-spec">{{ demandSpec(item) }} · <span class="nowrap-unit">{{ quantity(item) }}</span></strong>
                </div>
                <strong class="hall-primary-price num">{{ item.budget ? money(item.budget) + '/' + (item.budgetPeriod || '月') : '预算待补' }}</strong>
              </div>
              <div class="hall-item-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>{{ [item.customerName || '客户待补', regionLabel(item.region) || '不限地域'].filter(Boolean).join(' · ') }}</span>
              </div>
              <div class="hall-item-foot" @click.stop>
                <div style="display:flex;align-items:center;gap:6px">
                  <span :class="['tag', statusClass(item.status)]">{{ item.status || '待核验' }}</span>
                  <span class="small" :style="selectedDemandId === item.id ? 'color:#1D6FD6;font-weight:600' : 'color:var(--ink-3)'">
                    {{ selectedDemandId === item.id ? '正在右侧配货 →' : '点击配货' }}
                  </span>
                </div>
                <div class="actions">
                  <button class="link-button" type="button" @click="drawerDemandId = item.id">详情</button>
                </div>
              </div>
            </article>
          </div>
        </template>

        <!-- 左侧模式 B：已选中右侧机房，反向按匹配度重排客户 -->
        <template v-else>
          <div class="match-bar-inline">
            <label class="checkline"><input v-model="hard.model" type="checkbox" />型号</label>
            <label class="checkline"><input v-model="hard.quantity" type="checkbox" />数量</label>
            <label class="checkline"><input v-model="hard.region" type="checkbox" />地域</label>
            <label class="checkline"><input v-model="hard.invoice" type="checkbox" />发票</label>
            <label class="checkline"><input v-model="widened" type="checkbox" />含已排除 ({{ excludedDemands.length }})</label>
          </div>

          <div class="hall-list">
            <div v-if="!displayMatchDemands.length" class="empty">
              <strong>暂无符合当前筛选条件的客户需求</strong>
              <button class="btn btn-sm" type="button" @click="widened = true">显示全部需求</button>
            </div>
            <article
              v-for="item in displayMatchDemands"
              :key="item.demand.id"
              class="hall-item buyer-item"
              :class="{ excluded: item.hardReasons.length }"
            >
              <div class="hall-item-top">
                <div style="display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap">
                  <strong class="hall-primary-spec">{{ demandSpec(item.demand) }} · <span class="nowrap-unit">{{ quantity(item.demand) }}</span></strong>
                  <span class="tag" :class="tone(item.conclusion)">{{ item.conclusion }}</span>
                </div>
                <strong class="hall-primary-price num">{{ item.demand.budget ? money(item.demand.budget) + '/' + (item.demand.budgetPeriod || '月') : '预算待补' }}</strong>
              </div>
              <div class="hall-item-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>{{ [item.demand.customerName || '客户待补', regionLabel(item.demand.region) || '不限地域'].filter(Boolean).join(' · ') }}</span>
              </div>
              <div v-if="item.hardReasons.length" class="small text-red" style="margin-top:4px">
                已排除：{{ item.hardReasons.join('、') }}
              </div>
              <div class="dim-chips" style="margin-top:6px">
                <span v-for="d in keyDimensions(item.dimensions)" :key="d.dimension" class="dim-chip" :class="d.conclusion === '符合' ? 'ok' : d.conclusion === '不符合' ? 'bad' : 'warn'">
                  {{ d.dimension }}：{{ d.conclusion }}
                </span>
              </div>
              <div class="hall-item-foot" @click.stop>
                <button class="link-button" type="button" @click="drawerDemandId = item.demand.id">需求详情</button>
                <div class="actions">
                  <button class="btn btn-sm" type="button" @click="openQuoteModal(selectedResource, item.demand)">发报价图</button>
                  <button v-if="existingDealsFor(item.demand.id).length" class="btn btn-sm" type="button" @click="attachToExistingDealReverse(item)">并入商机</button>
                  <button class="btn btn-sm btn-pri" type="button" @click="createDealReverse(item)">立项建单 →</button>
                </div>
              </div>
            </article>
          </div>
        </template>
      </section>

      <!-- ==================== 右半屏：卖方 · 机房出货 ==================== -->
      <section class="card hall-pane seller-pane">
        <div class="card-h">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="role-solid-badge role-upstream">卖方</span>
            <b>{{ selectedDemand ? `为「${selectedDemand.customerName}」配货` : `机房出货 (${filteredResourcesOnly.length})` }}</b>
            <span v-if="selectedDemand" class="tag blue">{{ eligibleResources.length }} 批可配</span>
          </div>
          <div class="actions">
            <button v-if="selectedCompareIds.length >= 2" class="btn btn-sm btn-pri" type="button" @click="openCompareModal">生成 {{ selectedCompareIds.length }} 节点对比文案</button>
            <button v-if="selectedCompareIds.length" class="btn btn-sm" type="button" @click="selectedCompareIds = []">清空勾选</button>
          </div>
        </div>

        <div v-if="selectedDemand" class="hall-context-bar">
          <span>正在匹配：<b>{{ selectedDemand.customerName }}</b> · {{ demandSpec(selectedDemand) }}（<span class="nowrap-unit">{{ quantity(selectedDemand) }}</span>）</span>
          <button class="link-button" type="button" @click="selectedDemandId = ''">返回看全部货源</button>
        </div>

        <!-- 模式 A：未选中左侧需求，独立浏览全部货源 -->
        <template v-if="!selectedDemand">
          <div class="quick-view-bar" role="tablist" aria-label="货源快捷视图">
            <button :class="['qv-pill', { active: resQuick === 'all' }]" type="button" @click="resQuick = 'all'">全部 <span class="qv-count">{{ resCounts.all }}</span></button>
            <button :class="['qv-pill', { active: resQuick === 'spot' }]" type="button" @click="resQuick = 'spot'">现货可租 <span class="qv-count">{{ resCounts.spot }}</span></button>
            <button :class="['qv-pill', { active: resQuick === 'valid_quote' }]" type="button" @click="resQuick = 'valid_quote'">有效报价 <span class="qv-count">{{ resCounts.valid_quote }}</span></button>
            <button :class="['qv-pill', { active: resQuick === 'high_credit' }]" type="button" @click="resQuick = 'high_credit'">高信用 <span class="qv-count">{{ resCounts.high_credit }}</span></button>
          </div>
          <div class="toolbar hall-filter-bar">
            <input v-model="resQuery" class="input" placeholder="搜机房、型号、地域" />
            <select v-model="resCategory" class="select"><option value="">全部</option><option>GPU</option><option>NPU</option></select>
            <input v-model.number="resMinPrice" type="number" min="0" class="input price-mini" placeholder="最低单价" />
            <input v-model.number="resMaxPrice" type="number" min="0" class="input price-mini" placeholder="最高单价" />
            <select v-model="resSort" class="select">
              <option value="default">默认排序</option>
              <option value="price_asc">单价从低到高</option>
              <option value="price_desc">单价从高到低</option>
            </select>
          </div>

          <div class="hall-list">
            <div v-if="!filteredResourcesOnly.length" class="empty">
              <strong>暂无匹配的机房货源</strong>
              <div>{{ hasResourceFilters ? '可一键重置筛选条件，或点右上角「+ 新机房」补充货盘。' : '点右上角「+ 新机房」补充货盘。' }}</div>
              <button v-if="hasResourceFilters" class="btn btn-sm" type="button" style="margin-top:10px" @click="resetResourceFilters">一键重置筛选</button>
            </div>
            <article
              v-for="r in filteredResourcesOnly"
              :key="r.id"
              class="hall-item seller-item"
              :class="{ 'selected-seller': selectedResourceId === r.id }"
              @click="toggleSelectResource(r.id)"
            >
              <div class="hall-item-top">
                <div style="min-width:0">
                  <strong class="hall-primary-spec">{{ displayModel(r) }} · <span class="nowrap-unit">可租 {{ r.rentableMachines || 0 }} 台</span></strong>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                  <strong class="hall-primary-price num" :style="isQuoteExpired(r) ? 'color:var(--ink-3)' : 'color:#15805B'">
                    {{ currentQuote(r)?.amount ? money(currentQuote(r).amount) + ' ' + currentQuote(r).unit : '待报价' }}
                  </strong>
                  <span v-if="isQuoteExpired(r)" class="tag red" style="min-height:20px;padding:1px 6px;font-size:11px">已过期</span>
                </div>
              </div>
              <div class="hall-item-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>{{ [r.supplierName || '未命名机房', regionText(r.region) || '地域待补'].filter(Boolean).join(' · ') }}</span>
              </div>
              <div class="hall-item-foot" @click.stop>
                <div style="display:flex;align-items:center;gap:6px">
                  <span :class="['tag', stockClass(r.stockStatus)]">{{ r.stockStatus || '待确认' }}</span>
                  <span class="small" :style="selectedResourceId === r.id ? 'color:#15805B;font-weight:600' : 'color:var(--ink-3)'">
                    {{ selectedResourceId === r.id ? '← 正在左侧找客' : '点击找客' }}
                  </span>
                </div>
                <div class="actions">
                  <button class="link-button" type="button" @click="openQuoteModal(r)">报价图</button>
                  <button v-if="needsRenewQuick(r)" class="link-button" type="button" @click="renew7Days(r)">续期7天</button>
                  <button class="link-button" type="button" @click="drawerResourceId = r.id">详情</button>
                </div>
              </div>
            </article>
          </div>
        </template>

        <!-- 模式 B：已选中左侧需求，自动按匹配度与毛利重排 -->
        <template v-else>
          <div class="match-bar-inline">
            <label class="checkline"><input v-model="hard.model" type="checkbox" />型号</label>
            <label class="checkline"><input v-model="hard.quantity" type="checkbox" />数量</label>
            <label class="checkline"><input v-model="hard.region" type="checkbox" />地域</label>
            <label class="checkline"><input v-model="hard.invoice" type="checkbox" />发票</label>
            <label class="checkline"><input v-model="widened" type="checkbox" />含已排除 ({{ excludedResources.length }})</label>
          </div>

          <div class="hall-list">
            <div v-if="!displayMatchResources.length" class="empty">
              <strong>暂无符合当前筛选条件的货源</strong>
              <button class="btn btn-sm" type="button" @click="widened = true">显示全部货源</button>
            </div>
            <article
              v-for="item in displayMatchResources"
              :key="item.resource.id"
              class="hall-item"
              :class="{ excluded: item.hardReasons.length }"
            >
              <div class="hall-item-top">
                <div style="display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap">
                  <label class="checkline" style="margin:0;gap:4px" @click.stop>
                    <input type="checkbox" :checked="selectedCompareIds.includes(item.resource.id)" @change="toggleCompare(item.resource.id)" />
                    <span class="small muted">对比</span>
                  </label>
                  <strong class="hall-primary-spec">{{ displayModel(item.resource) }} · <span class="nowrap-unit">可租 {{ item.resource.rentableMachines || 0 }} 台</span></strong>
                  <span class="tag" :class="tone(item.conclusion)">{{ item.conclusion }}</span>
                </div>
                <div style="text-align:right;flex-shrink:0">
                  <strong class="hall-primary-price num" :style="currentQuote(item.resource)?.status === '已过期' ? 'opacity:0.55;text-decoration:line-through' : 'color:#15805B'">
                    {{ currentQuote(item.resource)?.amount ? money(currentQuote(item.resource).amount) + ' ' + currentQuote(item.resource).unit : '待报价' }}
                  </strong>
                  <div v-if="spreadHint(item.resource)" class="small" :class="/超出/.test(spreadHint(item.resource)) ? 'text-red' : 'text-teal'">{{ /超出/.test(spreadHint(item.resource)) ? '⚠ ' : '' }}{{ spreadHint(item.resource) }}</div>
                </div>
              </div>
              <div class="hall-item-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>{{ [item.resource.supplierName || '未命名机房', regionText(item.resource.region) || '地域待补'].filter(Boolean).join(' · ') }}</span>
                <span class="muted">·</span>
                <span class="nowrap-unit">{{ item.resource.cardsPerMachine || 8 }}卡/台</span>
              </div>
              <div v-if="item.hardReasons.length" class="small text-red" style="margin-top:4px">
                已排除：{{ item.hardReasons.join('、') }}
              </div>
              <div class="dim-chips" style="margin-top:6px">
                <span v-for="d in keyDimensions(item.dimensions)" :key="d.dimension" class="dim-chip" :class="d.conclusion === '符合' ? 'ok' : d.conclusion === '不符合' ? 'bad' : 'warn'">
                  {{ d.dimension }}：{{ d.conclusion }}
                </span>
              </div>
              <div class="hall-item-foot" @click.stop>
                <button class="link-button" type="button" @click="drawerResourceId = item.resource.id">货源详情</button>
                <div class="actions">
                  <button class="btn btn-sm" type="button" @click="openQuoteModal(item.resource)">发报价图</button>
                  <button v-if="existingDealsForDemand.length" class="btn btn-sm" type="button" @click="attachToExistingDeal(item)">并入商机</button>
                  <button class="btn btn-sm btn-pri" type="button" @click="createDeal(item)">立项建单 →</button>
                </div>
              </div>
            </article>
          </div>
        </template>
      </section>
    </div>

    <!-- 右侧抽屉：新建客户需求 -->
    <div v-if="showNewDemandDrawer" class="drawer-backdrop" @click.self="showNewDemandDrawer = false">
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="新建客户需求">
        <div class="drawer-head">
          <div><h2>新建客户需求</h2><span class="muted small">关键信息可先留空保存</span></div>
          <button class="drawer-close" type="button" @click="showNewDemandDrawer = false">×</button>
        </div>
        <div class="drawer-body" style="display:grid;gap:10px">
          <div v-if="duplicateDemands.length" class="banner">
            <div>
              <strong>防重提醒：已有相似客户需求</strong>
              <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                <button v-for="dup in duplicateDemands" :key="dup.id" type="button" class="link-button" @click="openDuplicateDemand(dup.id)">{{ dup.title }}（{{ dup.subtitle }}）→</button>
              </div>
            </div>
          </div>
          <label class="field required"><span>客户名称</span><input v-model="demandForm.customerName" class="input" placeholder="公司或机构名称" /></label>
          <div class="field">
            <span>显卡型号 / 规格</span>
            <input v-model="demandForm.modelText" class="input" placeholder="如：H200 8卡 / 4090 八卡" />
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
              <button v-for="chip in MODEL_CHIPS" :key="chip" type="button" class="qv-pill" style="padding:2px 8px;font-size:12px" @click="demandForm.modelText = chip">{{ chip }}</button>
            </div>
          </div>
          <div class="form-grid cols-3">
            <label class="field"><span>台数</span><input v-model.number="demandForm.machineCount" type="number" min="0" class="input" /></label>
            <label class="field"><span>或总卡数</span><input v-model.number="demandForm.totalCards" type="number" min="0" class="input" /></label>
            <label class="field"><span>月预算（元）</span><input v-model.number="demandForm.budget" type="number" min="0" class="input" /></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>联系人姓名</span><input v-model="demandContactName" class="input" placeholder="如：张总" /></label>
            <label class="field"><span>联系人微信 / 手机</span><input v-model="demandContactWechat" class="input" placeholder="如：wx_zhang" /></label>
          </div>

          <button type="button" class="link-button" style="justify-self:start" @click="showDemandMore = !showDemandMore">
            {{ showDemandMore ? '收起选填细节 ▴' : '展开补充租期、地域、发票等选填项 ▾' }}
          </button>
          <div v-if="showDemandMore" style="display:grid;gap:10px;padding-top:4px;border-top:1px dashed var(--line-soft)">
            <div class="form-grid cols-3">
              <label class="field"><span>租期（月）</span><input v-model.number="demandForm.rentMonths" type="number" min="0" class="input" /></label>
              <label class="field"><span>要求发票</span><select v-model="demandForm.invoiceRequirement" class="select"><option>不限</option><option>专票</option><option>普票</option></select></label>
              <label class="field"><span>响应截止</span><input v-model="demandForm.bidDeadline" type="date" class="input" /></label>
            </div>
            <div class="form-grid">
              <label class="field"><span>客户来源</span><select v-model="demandForm.source" class="select"><option value="手动">直客对接</option><option value="公开采购">公开采购</option><option value="中介介绍">同行转介</option><option value="转介绍">老客转介绍</option><option value="聊天文本">聊天整理</option></select></label>
              <label class="field"><span>组网硬性要求</span><select v-model="demandForm.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
            </div>
            <label class="field"><span>要求机房地区</span><RegionPicker v-model="demandForm.region" /></label>
            <label class="field"><span>用途 / 备注</span><input v-model="demandForm.purpose" class="input" placeholder="如：大模型微调 / 需先远程试机" /></label>
          </div>
          <div class="form-actions">
            <button class="btn" type="button" @click="showNewDemandDrawer = false">取消</button>
            <button class="btn btn-pri" type="button" @click="saveNewDemand">保存并开始配货</button>
          </div>
        </div>
      </aside>
    </div>

    <!-- 右侧抽屉：新建机房货源 -->
    <div v-if="showNewResourceDrawer" class="drawer-backdrop" @click.self="showNewResourceDrawer = false">
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="新建机房货源">
        <div class="drawer-head">
          <div><h2>新建机房货源</h2><span class="muted small">快速录盘，细节可进详情补齐</span></div>
          <button class="drawer-close" type="button" @click="showNewResourceDrawer = false">×</button>
        </div>
        <div class="drawer-body" style="display:grid;gap:10px">
          <div v-if="duplicateResources.length" class="banner">
            <div>
              <strong>防重提醒：已有相似机房货源</strong>
              <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
                <button v-for="dup in duplicateResources" :key="dup.id" type="button" class="link-button" @click="openDuplicateResource(dup.id)">{{ dup.title }}（{{ dup.subtitle }}）→</button>
              </div>
            </div>
          </div>
          <label class="field required"><span>机房 / 供应方名称</span><input v-model="resForm.supplierName" class="input" placeholder="机房公司或上游名称" /></label>
          <div class="field">
            <span>显卡型号 / 规格</span>
            <input v-model="resForm.modelText" class="input" placeholder="如：H200 SXM 8卡整机" />
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
              <button v-for="chip in MODEL_CHIPS" :key="chip" type="button" class="qv-pill" style="padding:2px 8px;font-size:12px" @click="resForm.modelText = chip">{{ chip }}</button>
            </div>
          </div>
          <div class="form-grid cols-3">
            <label class="field"><span>可租台数</span><input v-model.number="resForm.rentableMachines" type="number" min="0" class="input" /></label>
            <label class="field"><span>上游底价（元）</span><input v-model.number="resQuote.amount" type="number" min="0" class="input" /></label>
            <label class="field"><span>计价单位</span><select v-model="resQuote.unit" class="select"><option>元 / 台 / 月</option><option>元 / 卡 / 月</option><option>元 / 卡 / 小时</option><option>元 / 柜 / 月</option></select></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>联系人姓名</span><input v-model="resContactName" class="input" placeholder="如：陈工" /></label>
            <label class="field"><span>联系人微信 / 手机</span><input v-model="resContactWechat" class="input" placeholder="如：klmy_chen" /></label>
          </div>

          <button type="button" class="link-button" style="justify-self:start" @click="showResourceMore = !showResourceMore">
            {{ showResourceMore ? '收起选填细节 ▴' : '展开补充货源层级、地域、配置等选填项 ▾' }}
          </button>
          <div v-if="showResourceMore" style="display:grid;gap:10px;padding-top:4px;border-top:1px dashed var(--line-soft)">
            <div class="form-grid cols-3">
              <label class="field"><span>货源层级</span><select v-model="resForm.sourceTier" class="select"><option>一手直签</option><option>同行转介</option></select></label>
              <label class="field"><span>单机卡数</span><input v-model.number="resForm.cardsPerMachine" type="number" min="0" class="input" /></label>
              <label class="field"><span>发票类型</span><select v-model="resQuote.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
            </div>
            <div class="form-grid cols-3">
              <label class="field"><span>报价有效期</span><input v-model="resQuote.validUntil" type="date" class="input" /></label>
              <label class="field"><span>交付状态</span><select v-model="resForm.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
              <label class="field"><span>跨节点组网</span><select v-model="resForm.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
            </div>
            <label class="field"><span>机房所在地</span><RegionPicker v-model="resForm.region" /></label>
            <label class="field"><span>配置 / 货源备注</span><input v-model="resForm.stock.note" class="input" placeholder="如：双路 8468 / 含基础带宽" /></label>
          </div>
          <div class="form-actions">
            <button class="btn" type="button" @click="showNewResourceDrawer = false">取消</button>
            <button class="btn btn-pri" type="button" @click="saveNewResource">保存货源</button>
          </div>
        </div>
      </aside>
    </div>

    <!-- 详情抽屉与弹窗 -->
    <DemandDetailDrawer
      v-if="drawerDemand"
      :demand="drawerDemand"
      :state="state"
      :api="api"
      @close="drawerDemandId = ''"
      @navigate="(r, id) => $emit('navigate', r, id)"
      @notify="$emit('notify', $event)"
      @open-profile="$emit('open-profile', $event)"
      @deleted="id => { if (selectedDemandId === id) selectedDemandId = ''; drawerDemandId = '' }"
    />
    <ResourceDetailDrawer
      v-if="drawerResource"
      :resource="drawerResource"
      :state="state"
      :api="api"
      :is-boss="state.role === 'boss'"
      @close="drawerResourceId = ''"
      @edit="r => { drawerResourceId = ''; $emit('navigate', 'resources', 'edit:' + r.id) }"
      @deleted="drawerResourceId = ''"
      @open-profile="$emit('open-profile', $event)"
      @notify="$emit('notify', $event)"
    />
    <CustomerQuoteModal
      v-if="quoteTarget"
      :resource="quoteTarget"
      :demand="quoteDemandTarget || selectedDemand || {}"
      :initial-price="suggestedCustomerPrice(quoteTarget, quoteDemandTarget)"
      :initial-unit="currentQuote(quoteTarget)?.unit || '元 / 台 / 月'"
      :initial-invoice="currentQuote(quoteTarget)?.invoiceType || quoteTarget.invoiceType || '专票'"
      :initial-valid-until="currentQuote(quoteTarget)?.validUntil || ''"
      @close="quoteTarget = null; quoteDemandTarget = null"
      @notify="$emit('notify', $event)"
    />
    <div v-if="showCompareModal" class="modal-backdrop" @click.self="showCompareModal = false">
      <section class="modal-card" style="width:min(680px,calc(100% - 32px));max-height:90vh;overflow:auto" role="dialog" aria-modal="true" aria-label="多节点横向对比发客文案">
        <div class="card-h" style="padding:0 0 12px;border-bottom:1px dashed var(--line)">
          <b>多节点横向对比发客文案（已自动脱敏）</b>
          <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="showCompareModal = false">×</button>
        </div>
        <div style="display:grid;gap:8px;margin:12px 0">
          <div v-for="(res, idx) in compareResources" :key="res.id" style="display:grid;grid-template-columns:1fr 160px;gap:10px;align-items:center;padding:8px 10px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px solid var(--line-soft)">
            <div>
              <strong>节点 {{ String.fromCharCode(65 + idx) }} · {{ regionText(res.region) }}</strong>
              <div class="small muted">上游：{{ res.supplierName }} · 底价 {{ currentQuote(res)?.amount ? money(currentQuote(res).amount) + ' ' + currentQuote(res).unit : '待报价' }}</div>
            </div>
            <label class="field" style="margin:0">
              <span>对外报价（元）</span>
              <input v-model="comparePrices[res.id]" type="number" min="0" class="input" placeholder="一单一议" />
            </label>
          </div>
        </div>
        <label class="field">
          <span>脱敏对比文案预览（已隐藏所有上游名称、同行与底价）</span>
          <textarea :value="compareTextPreview" readonly class="textarea" style="min-height:190px"></textarea>
        </label>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showCompareModal = false">关闭</button>
          <button class="btn btn-pri" type="button" @click="copyCompareText">一键复制发微信</button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { DEMAND_NETWORK_NEEDS, DELIVERY_MODES, CLUSTER_NETWORK_TYPES, computeSpreadHint, formatRegionDisplay } from '../data.js'
import RegionPicker from '../components/RegionPicker.vue'
import DemandDetailDrawer from '../components/DemandDetailDrawer.vue'
import ResourceDetailDrawer from '../components/ResourceDetailDrawer.vue'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['navigate', 'notify', 'record', 'open-profile'])

const MODEL_CHIPS = ['H200 8卡', 'H100 8卡', 'H800 8卡', 'A100 8卡', 'RTX 4090 8卡', '昇腾 910B']
const selectedDemandId = ref('')
const selectedResourceId = ref('')
const demandQuick = ref('all'), demandQuery = ref(''), demandStatus = ref('')
const demandMinBudget = ref(''), demandMaxBudget = ref(''), demandSort = ref('default')
const resQuick = ref('all'), resQuery = ref(''), resCategory = ref('')
const resMinPrice = ref(''), resMaxPrice = ref(''), resSort = ref('default')
const widened = ref(false)
const hard = reactive({ model: true, quantity: true, region: true, invoice: true })
const drawerDemandId = ref(''), drawerResourceId = ref(''), quoteTarget = ref(null), quoteDemandTarget = ref(null)
const drawerDemand = computed(() => drawerDemandId.value ? (props.state.demands.find(d => d.id === drawerDemandId.value) || null) : null)
const drawerResource = computed(() => drawerResourceId.value ? (props.state.resources.find(r => r.id === drawerResourceId.value) || null) : null)
const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))
const showNewDemandDrawer = ref(false), showNewResourceDrawer = ref(false)
const showDemandMore = ref(false), showResourceMore = ref(false)
const selectedCompareIds = ref([]), showCompareModal = ref(false), comparePrices = reactive({})

watch(() => props.selectedId, (id) => {
  if (!id) return
  if (id === '__new_demand__') { showNewDemandDrawer.value = true; return }
  if (id === '__new_resource__') { showNewResourceDrawer.value = true; return }
  if (props.state.demands.some(d => d.id === id)) { selectedDemandId.value = id; return }
  const foundRes = props.state.resources.find(r => r.id === id)
  if (foundRes) drawerResourceId.value = foundRes.id
}, { immediate: true })

watch(selectedDemandId, () => { selectedCompareIds.value = [] })

// 左半屏：客户需求过滤
const baseDemands = computed(() => props.state.demands.filter(d => !hideDemo.value || !d.isDemo))
function isPendingMatch(d) {
  if (d.status === '已转撮合单' || d.status === '无效·暂停') return false
  return !props.state.deals.some(deal => deal.demandId === d.id && deal.status !== '已关闭' && (!hideDemo.value || !deal.isDemo))
}
function isUntouchedDemand(d) { return props.api.isDemandUntouched ? props.api.isDemandUntouched(d, 3, new Date(), props.state.followups) : false }
const demandCounts = computed(() => ({
  all: baseDemands.value.length,
  pending: baseDemands.value.filter(isPendingMatch).length,
  untouched: baseDemands.value.filter(isUntouchedDemand).length
}))
const filteredDemands = computed(() => {
  const list = baseDemands.value.filter(d => {
    if (demandQuick.value === 'pending' && !isPendingMatch(d)) return false
    if (demandQuick.value === 'untouched' && !isUntouchedDemand(d)) return false
    if (demandStatus.value && d.status !== demandStatus.value) return false
    const minB = Number(demandMinBudget.value)
    const maxB = Number(demandMaxBudget.value)
    if (demandMinBudget.value !== '' && Number.isFinite(minB) && (Number(d.budget) || 0) < minB) return false
    if (demandMaxBudget.value !== '' && Number.isFinite(maxB) && (!(Number(d.budget) > 0) || Number(d.budget) > maxB)) return false
    const q = demandQuery.value.trim().toLowerCase()
    if (!q) return true
    return [d.customerName, d.model, d.modelText, regionLabel(d.region)].join(' ').toLowerCase().includes(q)
  })
  if (demandSort.value === 'budget_desc') return [...list].sort((a, b) => (Number(b.budget) || -1) - (Number(a.budget) || -1))
  if (demandSort.value === 'budget_asc') return [...list].sort((a, b) => (Number(a.budget) || Infinity) - (Number(b.budget) || Infinity))
  return list
})

const hasDemandFilters = computed(() => Boolean(
  demandQuick.value !== 'all' || demandQuery.value.trim() || demandStatus.value || demandMinBudget.value !== '' || demandMaxBudget.value !== '' || demandSort.value !== 'default'
))
function resetDemandFilters() {
  demandQuick.value = 'all'
  demandQuery.value = ''
  demandStatus.value = ''
  demandMinBudget.value = ''
  demandMaxBudget.value = ''
  demandSort.value = 'default'
}
const hasResourceFilters = computed(() => Boolean(
  resQuick.value !== 'all' || resQuery.value.trim() || resCategory.value || resMinPrice.value !== '' || resMaxPrice.value !== '' || resSort.value !== 'default'
))
function resetResourceFilters() {
  resQuick.value = 'all'
  resQuery.value = ''
  resCategory.value = ''
  resMinPrice.value = ''
  resMaxPrice.value = ''
  resSort.value = 'default'
}

const selectedDemand = computed(() => props.state.demands.find(d => d.id === selectedDemandId.value) || null)
const selectedResource = computed(() => props.state.resources.find(r => r.id === selectedResourceId.value) || null)
function toggleSelectDemand(id) {
  selectedResourceId.value = ''
  selectedDemandId.value = selectedDemandId.value === id ? '' : id
}
function toggleSelectResource(id) {
  selectedDemandId.value = ''
  selectedResourceId.value = selectedResourceId.value === id ? '' : id
}

// 右半屏（独立浏览）：机房货源过滤
const baseResources = computed(() => props.state.resources.filter(r => !props.state.settings?.hideDemo || !r.isDemo))
function isSpotAvailable(r) { return (r.listingStatus || '上架') === '上架' && String(r.deliveryMode || '').includes('现货') && r.stockStatus !== '已过期' && r.stockStatus !== '暂不可用' }
function hasValidQuote(r) { const q = currentQuote(r); return Boolean(q?.amount && q.status !== '已过期') }
function isHighCredit(r) { const c = r.supplierCredit || {}; return c.supplyChain === '一手直供' || String(c.pocPassRate || '').includes('高') || c.deliveryPunctuality === '准时交付' }
const resCounts = computed(() => ({
  all: baseResources.value.length,
  spot: baseResources.value.filter(isSpotAvailable).length,
  valid_quote: baseResources.value.filter(hasValidQuote).length,
  high_credit: baseResources.value.filter(isHighCredit).length
}))
const filteredResourcesOnly = computed(() => {
  const list = baseResources.value.filter(r => {
    if (resQuick.value === 'spot' && !isSpotAvailable(r)) return false
    if (resQuick.value === 'valid_quote' && !hasValidQuote(r)) return false
    if (resQuick.value === 'high_credit' && !isHighCredit(r)) return false
    if (resCategory.value && r.category !== resCategory.value) return false
    const price = Number(currentQuote(r)?.amount) || 0
    const minP = Number(resMinPrice.value)
    const maxP = Number(resMaxPrice.value)
    if (resMinPrice.value !== '' && Number.isFinite(minP) && price < minP) return false
    if (resMaxPrice.value !== '' && Number.isFinite(maxP) && (price <= 0 || price > maxP)) return false
    const q = resQuery.value.trim().toLowerCase()
    if (!q) return true
    return [r.supplierName, r.model, r.modelText, regionText(r.region)].join(' ').toLowerCase().includes(q)
  })
  function normalizedMonthlyUnitPrice(r) {
    const q = currentQuote(r)
    const amt = Number(q?.amount)
    if (!Number.isFinite(amt) || amt <= 0) return null
    const unit = String(q?.unit || '').replace(/\s+/g, '')
    const cpm = Math.max(1, Number(r?.cardsPerMachine) || 8)
    if (unit.includes('卡/小时')) return amt * 720 * cpm
    if (unit.includes('卡/月')) return amt * cpm
    return amt
  }
  if (resSort.value === 'price_asc') return [...list].sort((a, b) => (normalizedMonthlyUnitPrice(a) ?? Infinity) - (normalizedMonthlyUnitPrice(b) ?? Infinity))
  if (resSort.value === 'price_desc') return [...list].sort((a, b) => (normalizedMonthlyUnitPrice(b) ?? -1) - (normalizedMonthlyUnitPrice(a) ?? -1))
  return list
})

function resourceSpreadRank(demandItem, resource) {
  const quotes = [...(resource?.quotes || [])].reverse()
  const q = quotes.find(item => !item.supersededAt && item.status !== '已被新版本取代' && Number(item.amount) > 0)
  if (!q) return { hasQuote: 0, hasSpread: 0, spread: -Infinity, amount: Infinity }
  const amount = Number(q.amount)
  if (!demandItem?.budget) return { hasQuote: 1, hasSpread: 0, spread: -Infinity, amount }
  const unitNorm = String(q.unit || '').replace(/\s+/g, '')
  const isMachineMonth = unitNorm.includes('台/月')
  const isCardMonth = unitNorm.includes('卡/月')
  if (!isMachineMonth && !isCardMonth) return { hasQuote: 1, hasSpread: 0, spread: -Infinity, amount }
  const machines = Number(demandItem.machineCount) || (Number(demandItem.totalCards) && resource.cardsPerMachine ? Math.ceil(Number(demandItem.totalCards) / Number(resource.cardsPerMachine)) : 1)
  const cards = Number(demandItem.totalCards) || (Number(demandItem.machineCount) && resource.cardsPerMachine ? Number(demandItem.machineCount) * Number(resource.cardsPerMachine) : 1)
  const scale = isMachineMonth ? Math.max(1, machines) : Math.max(1, cards)
  const period = demandItem.budgetPeriod || '月'
  const diff = period === '总额'
    ? Number(demandItem.budget) - amount * scale * Math.max(1, Number(demandItem.rentMonths) || 1)
    : Number(demandItem.budget) - (period.startsWith('单') ? amount : amount * scale)
  return { hasQuote: 1, hasSpread: 1, spread: diff, amount }
}

// 右半屏（匹配模式）：自动按匹配度重排，同档内按预估毛利/价差降序（无报价排最后）
const evaluatedResources = computed(() => {
  if (!selectedDemand.value) return []
  const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }
  return baseResources.value
    .map(resource => props.api.evaluateMatch(selectedDemand.value, resource, hard, props.state.role))
    .sort((a, b) => {
      const hardDiff = a.hardReasons.length - b.hardReasons.length
      if (hardDiff) return hardDiff
      const tierDiff = (rank[a.conclusion] ?? 9) - (rank[b.conclusion] ?? 9)
      if (tierDiff) return tierDiff
      const sa = resourceSpreadRank(selectedDemand.value, a.resource)
      const sb = resourceSpreadRank(selectedDemand.value, b.resource)
      return (sb.hasQuote - sa.hasQuote)
        || (sb.hasSpread - sa.hasSpread)
        || (sb.hasSpread && sa.hasSpread ? sb.spread - sa.spread : 0)
        || (sa.amount - sb.amount)
    })
})
const eligibleResources = computed(() => evaluatedResources.value.filter(i => !i.hardReasons.length))
const excludedResources = computed(() => evaluatedResources.value.filter(i => i.hardReasons.length))
const displayMatchResources = computed(() => widened.value ? evaluatedResources.value : eligibleResources.value)
function existingDealsFor(demandId) {
  return demandId ? props.state.deals.filter(d => d.demandId === demandId && d.status !== '已关闭' && (!hideDemo.value || !d.isDemo)) : []
}
const existingDealsForDemand = computed(() => existingDealsFor(selectedDemand.value?.id))

// 左半屏（反向匹配模式）：选中右侧机房后，按匹配度重排左侧客户需求
const evaluatedDemands = computed(() => {
  if (!selectedResource.value) return []
  const rank = { '符合': 0, '部分符合': 1, '待补资料': 2, '不符合': 3 }
  return baseDemands.value
    .map(demand => ({ ...props.api.evaluateMatch(demand, selectedResource.value, hard, props.state.role), demand }))
    .sort((a, b) => {
      const hardDiff = a.hardReasons.length - b.hardReasons.length
      if (hardDiff) return hardDiff
      const tierDiff = (rank[a.conclusion] ?? 9) - (rank[b.conclusion] ?? 9)
      if (tierDiff) return tierDiff
      const sa = resourceSpreadRank(a.demand, selectedResource.value)
      const sb = resourceSpreadRank(b.demand, selectedResource.value)
      return (sb.hasSpread - sa.hasSpread) || (sb.hasSpread && sa.hasSpread ? sb.spread - sa.spread : 0)
    })
})
const eligibleDemands = computed(() => evaluatedDemands.value.filter(i => !i.hardReasons.length))
const excludedDemands = computed(() => evaluatedDemands.value.filter(i => i.hardReasons.length))
const displayMatchDemands = computed(() => widened.value ? evaluatedDemands.value : eligibleDemands.value)

// 多节点对比发客文案
const compareResources = computed(() => selectedCompareIds.value.map(id => props.state.resources.find(r => r.id === id)).filter(Boolean))
const compareTextPreview = computed(() => props.api.buildMultiNodeCompareText(compareResources.value, { demand: selectedDemand.value || {}, customPrices: comparePrices, includeSpec: true }))
function toggleCompare(id) {
  const idx = selectedCompareIds.value.indexOf(id)
  if (idx >= 0) selectedCompareIds.value.splice(idx, 1)
  else {
    if (selectedCompareIds.value.length >= 5) return emit('notify', '最多勾选 5 个节点进行对比')
    selectedCompareIds.value.push(id)
  }
}
function openCompareModal() {
  compareResources.value.forEach(r => { if (comparePrices[r.id] === undefined || comparePrices[r.id] === '') comparePrices[r.id] = suggestedCustomerPrice(r) })
  showCompareModal.value = true
}
async function copyCompareText() {
  const text = compareTextPreview.value
  if (!text) return
  try {
    await navigator.clipboard?.writeText(text)
    compareResources.value.forEach(r => {
      props.api.recordQuoteDispatch?.({
        customerName: selectedDemand.value?.customerName || '未指定客户',
        resourceName: r.supplierName || '',
        spec: r.modelText || r.model || '',
        price: comparePrices[r.id] === '' ? null : comparePrices[r.id],
        unit: currentQuote(r)?.unit || '元 / 台 / 月',
        invoiceType: currentQuote(r)?.invoiceType || r.invoiceType || '专票',
        channel: '多节点对比文案',
        isDemo: Boolean(r.isDemo || selectedDemand.value?.isDemo)
      })
    })
    emit('notify', '已复制脱敏多节点对比文案，并写入报价防串价日志')
    showCompareModal.value = false
  } catch { emit('notify', '复制失败，请在文本框手动复制') }
}

// 匹配建单 / 并单 / 报价
function attachToExistingDeal(item) {
  const target = existingDealsForDemand.value[0]
  if (!target) return createDeal(item)
  try {
    const match = props.api.saveMatch({ demandId: selectedDemand.value.id, resourceId: item.resource.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(item.resource.isDemo || selectedDemand.value.isDemo) })
    props.api.attachResourceToDeal(target.id, item.resource.id, match.id)
    emit('notify', `已将 ${item.resource.supplierName} 并入商机单：${target.title}`)
  } catch (e) { emit('notify', e.message) }
}
function markDemandMatched(demandId) {
  const dem = props.state.demands.find(d => d.id === demandId)
  if (dem && dem.status !== '已转撮合单') {
    props.api.saveDemand({ ...JSON.parse(JSON.stringify(dem)), status: '已转撮合单' })
  }
}
function attachToExistingDealReverse(item) {
  if (!selectedResource.value) return
  const target = existingDealsFor(item.demand.id)[0]
  if (!target) return createDealReverse(item)
  try {
    const match = props.api.saveMatch({ demandId: item.demand.id, resourceId: selectedResource.value.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(selectedResource.value.isDemo || item.demand.isDemo) })
    props.api.attachResourceToDeal(target.id, selectedResource.value.id, match.id)
    emit('notify', `已将 ${selectedResource.value.supplierName} 并入商机单：${target.title}`)
  } catch (e) { emit('notify', e.message) }
}
function createDeal(item) {
  try {
    const match = props.api.saveMatch({ demandId: selectedDemand.value.id, resourceId: item.resource.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(item.resource.isDemo || selectedDemand.value.isDemo) })
    const deal = props.api.createDealFromMatch(match.id, { title: selectedDemand.value.customerName + ' · ' + (selectedDemand.value.modelText || selectedDemand.value.model || '算力需求'), primaryResourceId: item.resource.id, candidateResourceIds: [item.resource.id], isDemo: Boolean(match.isDemo) })
    markDemandMatched(selectedDemand.value.id)
    emit('notify', '已立项建单，正在跳转商机详情')
    emit('navigate', 'deal-detail', deal.id)
  } catch (e) { emit('notify', e.message) }
}
function createDealReverse(item) {
  if (!selectedResource.value) return
  try {
    const match = props.api.saveMatch({ demandId: item.demand.id, resourceId: selectedResource.value.id, hardFilterResult: '符合硬条件', dimensions: item.dimensions, conclusion: item.conclusion, diffReasons: item.diffReasons, missingFields: [], isDemo: Boolean(selectedResource.value.isDemo || item.demand.isDemo) })
    const deal = props.api.createDealFromMatch(match.id, { title: item.demand.customerName + ' · ' + (item.demand.modelText || item.demand.model || '算力需求'), primaryResourceId: selectedResource.value.id, candidateResourceIds: [selectedResource.value.id], isDemo: Boolean(match.isDemo) })
    markDemandMatched(item.demand.id)
    emit('notify', '已立项建单，正在跳转商机详情')
    emit('navigate', 'deal-detail', deal.id)
  } catch (e) { emit('notify', e.message) }
}

// 新建需求抽屉
const initDemand = () => ({ customerName: '', source: '手动', modelText: '', machineCount: null, totalCards: null, rentMonths: null, budget: null, budgetPeriod: '月', invoiceRequirement: '不限', bidDeadline: '', networkNeed: '待确认', region: '', purpose: '', regionAcceptance: { mode: 'rules', rules: [] }, status: '待核验', isDemo: false })
const demandForm = reactive(initDemand()), demandContactName = ref(''), demandContactWechat = ref('')
const duplicateDemands = computed(() => (showNewDemandDrawer.value && props.api.findDuplicateRecords) ? props.api.findDuplicateRecords('demand', demandForm, { hideDemo: Boolean(props.state.settings?.hideDemo) }) : [])
function openNewDemand() { Object.assign(demandForm, initDemand()); demandContactName.value = ''; demandContactWechat.value = ''; showDemandMore.value = false; showNewDemandDrawer.value = true }
function openDuplicateDemand(id) { showNewDemandDrawer.value = false; selectedDemandId.value = id; drawerDemandId.value = id }
function saveNewDemand() {
  if (!demandForm.customerName.trim()) return emit('notify', '请填写客户名称')
  try {
    const payload = JSON.parse(JSON.stringify(demandForm))
    if (demandContactName.value.trim() || demandContactWechat.value.trim()) {
      payload.contacts = [{ name: demandContactName.value.trim() || '对接人', wechat: demandContactWechat.value.trim() }]
    }
    const saved = props.api.saveDemand(payload)
    showNewDemandDrawer.value = false
    selectedDemandId.value = saved.id
    emit('notify', `已保存需求「${saved.customerName}」并自动匹配右侧货源`)
  } catch (e) { emit('notify', e.message || '保存失败') }
}

// 新建货源抽屉
const initRes = () => ({ supplierName: '', sourceTier: '一手直签', modelText: '', cardsPerMachine: 8, rentableMachines: null, region: props.state.settings?.defaultRegion || '', deliveryMode: '待确认', clusterNetwork: '待确认', listingStatus: '上架', stock: { qty: 0, confirmedAt: '', validUntil: '', note: '' }, verifiedStatus: '待核验', isDemo: false })
const resForm = reactive(initRes()), resContactName = ref(''), resContactWechat = ref(''), resQuote = reactive({ amount: null, unit: '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', validUntil: '' })
const duplicateResources = computed(() => (showNewResourceDrawer.value && props.api.findDuplicateRecords) ? props.api.findDuplicateRecords('resource', resForm, { hideDemo: Boolean(props.state.settings?.hideDemo) }) : [])
function openNewResource() { Object.assign(resForm, initRes()); resContactName.value = ''; resContactWechat.value = ''; Object.assign(resQuote, { amount: null, unit: '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', validUntil: '' }); showResourceMore.value = false; showNewResourceDrawer.value = true }
function openDuplicateResource(id) { showNewResourceDrawer.value = false; drawerResourceId.value = id }
function saveNewResource() {
  if (!resForm.supplierName.trim()) return emit('notify', '请填写机房 / 供应方名称')
  try {
    const val = JSON.parse(JSON.stringify(resForm))
    val.rentableCards = Math.max(0, (Number(val.rentableMachines) || 0) * (Number(val.cardsPerMachine) || 0))
    if (!val.stock.qty && val.rentableMachines) val.stock.qty = val.rentableMachines
    if (resContactName.value.trim() || resContactWechat.value.trim()) {
      val.contacts = [{ name: resContactName.value.trim() || '对接人', wechat: resContactWechat.value.trim() }]
    }
    if (resQuote.invoiceType && resQuote.invoiceType !== '待补') val.invoiceType = resQuote.invoiceType
    val.quotes = Number(resQuote.amount) > 0 ? [{ ...JSON.parse(JSON.stringify(resQuote)), id: props.api.makeId('quote_'), version: 1, status: '草稿', createdAt: new Date().toISOString() }] : []
    props.api.saveResource(val)
    showNewResourceDrawer.value = false
    emit('notify', '新机房货源已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}

// 快捷操作与工具函数
function renew7Days(r) { try { props.api.renewResourceValidity(r.id, 7); emit('notify', `已顺延「${r.supplierName}」有效期 7 天`) } catch (e) { emit('notify', e.message) } }
function needsRenewQuick(r) {
  const q = currentQuote(r)
  if (!q) return false
  if (q.status === '已过期' || r.stockStatus === '已过期') return true
  if (!q.validUntil) return false
  const diff = Math.floor((new Date(q.validUntil).getTime() - Date.now()) / 86_400_000)
  return diff <= 7
}
function openQuoteModal(r, demand = null) { quoteDemandTarget.value = demand; quoteTarget.value = r }
function suggestedCustomerPrice(r, demandOverride = null) {
  const targetDemand = demandOverride || selectedDemand.value
  const q = currentQuote(r); if (!q?.amount) return ''
  if (targetDemand?.budget && targetDemand?.machineCount && String(q.unit || '').replace(/\s+/g, '').includes('台/月')) {
    return Math.round(Number(targetDemand.budget) / Math.max(1, Number(targetDemand.machineCount)))
  }
  return q.amount
}
function keyDimensions(rows) { const keep = new Set(['型号', '数量', '组网', '地域', '租期', '发票税率']); return (rows || []).filter(r => keep.has(r.dimension)) }
function spreadHint(r) { return selectedDemand.value ? computeSpreadHint(selectedDemand.value, r) : '' }
function currentQuote(r) { return [...(r?.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代') || r?.quotes?.[r?.quotes?.length - 1] }
function isQuoteExpired(r) { return currentQuote(r)?.status === '已过期' }
function demandSpec(d) { return d?.modelText || (d?.model === '其他' ? (d?.customModel || '其他型号') : d?.model) || '规格待补' }
function displayModel(r) { return r?.modelText || (r?.model === '其他' ? (r?.customModel || '其他型号') : r?.model) || '型号待补' }
function quantity(d) {
  if (d?.machineCount > 0 && d?.totalCards >= d.machineCount * 4) return `${d.machineCount} 台（${d.totalCards} 卡）`
  if (d?.machineCount > 0) return `${d.machineCount} 台`
  if (d?.totalCards > 0) return `${d.totalCards} 卡`
  return '数量待补'
}
function regionLabel(v) { return formatRegionDisplay(v, ' · ') }
function regionText(r) { return formatRegionDisplay(r, ' ') }
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) }
function onHallKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (quoteTarget.value) { e.preventDefault(); e.stopImmediatePropagation(); quoteTarget.value = null; return }
  if (showCompareModal.value) { e.preventDefault(); e.stopImmediatePropagation(); showCompareModal.value = false; return }
  if (showNewDemandDrawer.value) { e.preventDefault(); e.stopImmediatePropagation(); showNewDemandDrawer.value = false; return }
  if (showNewResourceDrawer.value) { e.preventDefault(); e.stopImmediatePropagation(); showNewResourceDrawer.value = false; return }
  if (drawerDemand.value) { e.preventDefault(); e.stopImmediatePropagation(); drawerDemandId.value = ''; return }
  if (drawerResource.value) { e.preventDefault(); e.stopImmediatePropagation(); drawerResourceId.value = '' }
}
onMounted(() => window.addEventListener('keydown', onHallKeydown))
onUnmounted(() => window.removeEventListener('keydown', onHallKeydown))

function statusClass(s) { return s === '已转撮合单' ? 'teal' : s === '无效·暂停' ? 'gray' : s === '需求确认中' ? 'blue' : 'amber' }
function stockClass(s) { return s === '可租' ? 'teal' : s === '已过期' || s === '暂不可用' ? 'red' : 'amber' }
function tone(c) { return c === '符合' ? 'teal' : c === '不符合' ? 'red' : c === '部分符合' ? 'amber' : 'gray' }
</script>

<style scoped>
.page-toolbar-head .page-head-actions .link-button {
  font-size: 0.94rem;
  padding: 4px 6px;
}
.page-toolbar-head .page-head-actions .btn {
  min-height: 38px;
  padding: 0 16px;
  font-size: 0.92rem;
}
.hall-split {
  display: grid;
  grid-template-columns: minmax(340px, 5fr) minmax(420px, 7fr);
  gap: 14px;
  align-items: start;
}
.hall-pane { overflow: hidden; }
.hall-pane .card-h b { font-size: 1.14rem; }
.buyer-pane { border-top: 3px solid #1D6FD6; }
.seller-pane { border-top: 3px solid #15805B; }
.role-solid-badge {
  display: inline-flex; align-items: center; min-height: 26px; padding: 3px 10px;
  border-radius: 6px; font-size: 0.86rem; font-weight: 600; white-space: nowrap;
}
.role-solid-badge.role-downstream { background: #1D6FD6; color: #FFFFFF; }
.role-solid-badge.role-upstream { background: #15805B; color: #FFFFFF; }
.hall-context-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 16px;
  background: linear-gradient(180deg, rgba(235, 243, 254, 0.94) 0%, rgba(224, 237, 253, 0.84) 100%);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  border-bottom: 1px solid #BCD6FA;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  font-size: 0.86rem; color: #144385;
}
.hall-list {
  display: grid;
  gap: 10px;
  padding: 12px;
  background: #F4F7FA;
  max-height: calc(100vh - 280px);
  overflow-y: auto;
}
.hall-item {
  padding: 15px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--card);
  box-shadow: 0 1px 2px rgba(16, 38, 46, 0.04);
  cursor: pointer;
  transition: border-color 0.12s, background 0.12s;
}
.buyer-item { border-left: 3px solid #1D6FD6; }
.seller-item { border-left: 3px solid #15805B; }
.hall-item:hover { border-color: var(--brand); background: var(--surface-soft); }
.hall-item.selected {
  border-color: #1D6FD6;
  background: #EFF6FF;
  box-shadow: 0 0 0 2px rgba(29, 111, 214, 0.16), 0 4px 14px rgba(29, 111, 214, 0.12);
}
.hall-item.selected-seller {
  border-color: #15805B;
  background: #ECFDF5;
  box-shadow: 0 0 0 2px rgba(21, 128, 91, 0.16), 0 4px 14px rgba(21, 128, 91, 0.12);
}
.hall-context-bar.seller-context {
  background: linear-gradient(180deg, rgba(236, 253, 245, 0.94) 0%, rgba(220, 247, 236, 0.84) 100%);
  border-bottom-color: #A7E3CA;
  color: #115E43;
}
.hall-filter-bar {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 16px;
}
.hall-filter-bar .input,
.hall-filter-bar .select {
  width: 100%;
  min-width: 0;
}
.hall-filter-bar > :nth-child(1) { grid-column: span 4; }
.hall-filter-bar > :nth-child(2),
.hall-filter-bar > :nth-child(3),
.hall-filter-bar > :nth-child(4),
.hall-filter-bar > :nth-child(5) { grid-column: span 2; }
.price-mini { min-height: 34px; padding: 4px 9px; font-size: 0.86rem; }
.hall-item.excluded { opacity: 0.72; }
.hall-item-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.hall-primary-spec { font-size: 1.08rem; font-weight: 700; color: var(--ink); }
.hall-primary-price { font-size: 1.06rem; font-weight: 700; color: var(--ink); white-space: nowrap; }
.hall-title { font-size: 0.96rem; color: var(--ink); }
.hall-item-sub { margin-top: 6px; font-size: 0.92rem; color: var(--ink-2); }
.hall-item-meta { display: flex; justify-content: space-between; gap: 8px; margin-top: 5px; font-size: 0.86rem; color: var(--ink-3); }
.hall-item-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 0.88rem; }
.hall-item-foot .link-button { font-size: 0.88rem; }
.match-bar-inline {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 10px 14px; border-bottom: 1px solid var(--line-soft); background: var(--surface-soft);
}
.dim-chips { display: flex; gap: 5px; flex-wrap: wrap; }
.dim-chip { padding: 2px 8px; border-radius: 999px; font-size: 0.78rem; background: var(--surface-tint); color: var(--ink-2); }
.dim-chip.ok { background: var(--teal-soft); color: var(--teal); }
.dim-chip.warn { background: var(--amber-soft); color: var(--amber); }
.dim-chip.bad { background: var(--red-soft); color: var(--red); }

@media (max-width: 1040px) {
  .hall-split { grid-template-columns: 1fr; }
  .hall-list { max-height: none; }
}
@media (max-width: 600px) {
  .hall-filter-bar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hall-filter-bar > :nth-child(1) { grid-column: 1 / -1; }
  .hall-filter-bar > :nth-child(2),
  .hall-filter-bar > :nth-child(3),
  .hall-filter-bar > :nth-child(4),
  .hall-filter-bar > :nth-child(5) { grid-column: span 1; }
}
</style>
