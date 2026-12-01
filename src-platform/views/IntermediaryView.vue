<template>
  <section class="page">
    <PageHeader title="人脉同行" tabs-label="视图切换">
      <template #subtitle>
        <b>{{ visibleIntermediaries.length }}</b> 家合作同行 · <b>{{ allContacts.length }}</b> 位通讯录联系人<template v-if="unsettledCount"> · <b class="text-amber">{{ unsettledCount }}</b> 笔返佣待付</template>
      </template>
      <template #actions>
        <button v-if="activeView === 'contacts'" class="btn btn-pri" type="button" @click="startCreateContact()">+ 新建联系人</button>
        <button v-else class="btn btn-pri" type="button" @click="startCreate">+ 新建同行</button>
      </template>
      <template #tabs>
        <button :class="['ph-tab', { active: activeView === 'partners' }]" type="button" @click="activeView = 'partners'">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          合作同行 <span class="ph-tab-count">{{ visibleIntermediaries.length }}</span>
        </button>
        <button :class="['ph-tab', { active: activeView === 'contacts' }]" type="button" @click="activeView = 'contacts'">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><circle cx="10" cy="11" r="2.5"/><path d="M6.5 16.5a4 4 0 0 1 7 0"/><path d="M16 9h3M16 13h3"/></svg>
          通讯录找人 <span class="ph-tab-count">{{ allContacts.length }}</span>
        </button>
        <button :class="['ph-tab', { active: activeView === 'settlements' }]" type="button" @click="activeView = 'settlements'">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          返佣与撞单
          <span v-if="unsettledCount" class="ph-tab-badge amber">待付 {{ unsettledCount }}</span>
          <span v-if="conflicts.length" class="ph-tab-badge red">冲突 {{ conflicts.length }}</span>
        </button>
      </template>
    </PageHeader>

    <!-- ==================== Tab 1: 合作同行（名片卡片视图） ==================== -->
    <template v-if="activeView === 'partners'">
      <section class="card">
        <div class="quick-view-bar" role="tablist" aria-label="上下游角色快速筛选">
          <button :class="['qv-pill', { active: roleFilter === '' }]" type="button" @click="roleFilter = ''">
            全部 <span class="qv-count">{{ visibleIntermediaries.length }}</span>
          </button>
          <button :class="['qv-pill role-qv-up', { active: roleFilter === '上游找货同行' }]" type="button" @click="roleFilter = '上游找货同行'">
            <i class="role-dot up"></i>上游找货 · 卖方 <span class="qv-count">{{ roleCounts.upstream }}</span>
          </button>
          <button :class="['qv-pill role-qv-down', { active: roleFilter === '下游带客同行' }]" type="button" @click="roleFilter = '下游带客同行'">
            <i class="role-dot down"></i>下游带客 · 买方 <span class="qv-count">{{ roleCounts.downstream }}</span>
          </button>
          <button :class="['qv-pill role-qv-both', { active: roleFilter === '双向合作同行' }]" type="button" @click="roleFilter = '双向合作同行'">
            <i class="role-dot both"></i>双向合作 <span class="qv-count">{{ roleCounts.both }}</span>
          </button>
        </div>
        <div class="toolbar">
          <input v-model="search" class="input" style="flex:1;min-width:200px;max-width:300px" placeholder="搜姓名、公司、型号或地区" />
          <select v-model="typeFilter" class="select">
            <option value="">全部主体</option>
            <option value="公司">公司</option>
            <option value="个体工商户">个体工商户</option>
            <option value="个人">个人</option>
          </select>
          <span class="toolbar-spacer"></span>
          <span class="muted small">在途待付返佣 <b class="num text-main">{{ money(inTransitGross) }}</b>（{{ unsettledCount }} 笔） · {{ filteredIntermediaries.length }} 位伙伴</span>
          <button v-if="conflicts.length" class="tag red" style="cursor:pointer" type="button" @click="activeView = 'settlements'">
            {{ conflicts.length }} 起报备冲突 →
          </button>
        </div>

        <div class="card-body">
          <div v-if="!filteredIntermediaries.length" class="empty">
            <strong>{{ search || typeFilter || roleFilter ? '没有符合条件的同行' : '还没有同行/渠道记录' }}</strong>
            <span>录入常合作的调货同行和带客渠道，急找卡时一搜直达。</span>
            <button v-if="search || typeFilter || roleFilter" class="btn btn-sm btn-pri" type="button" @click="resetPartnerFilters">一键重置筛选</button>
          </div>

          <div v-else class="partner-card-grid">
            <article
              v-for="item in filteredIntermediaries"
              :key="item.id"
              class="partner-card"
              :class="[roleCardClass(item.channelRole)]"
              @click="$emit('open-profile', { intermediaryId: item.id, company: item.name })"
            >
              <div class="partner-card-top">
                <div style="min-width:0">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <strong class="partner-name">{{ item.name }}</strong>
                    <span v-if="item.isDemo" class="tag gray" style="min-height:18px;padding:0 6px;font-size:0.74rem">演示</span>
                  </div>
                  <div class="partner-sub">{{ item.type || '公司' }} · {{ item.invoiceCapability || '票种待确认' }}</div>
                </div>
                <div class="actions" style="flex-shrink:0">
                  <span :class="['role-solid-badge', roleCardClass(item.channelRole)]">{{ roleShortLabel(item.channelRole) }}</span>
                  <span :class="['tag', reliabilityTone(item.reliability)]">{{ item.reliability || '合作良好' }}</span>
                </div>
              </div>

              <div class="partner-contact-row" @click.stop>
                <span class="small muted">联系：</span>
                <span class="num small" style="color:var(--ink)">{{ item.contact || '联系方式待补' }}</span>
                <button v-if="item.contact" class="link-button" style="font-size:0.8rem" type="button" @click="copyText(item.contact, '联系方式')">复制</button>
              </div>

              <div v-if="tagList(item.specialtyTags).length" class="tag-wrap">
                <span v-for="t in tagList(item.specialtyTags)" :key="t" class="tag gray">{{ t }}</span>
              </div>

              <div class="partner-metrics">
                <span>推货 <b class="num">{{ resourcesFor(item.id).length }}</b></span>
                <span>带客 <b class="num">{{ demandsFor(item.id).length }}</b></span>
                <span>在途返佣 <b class="num">{{ money(intermediaryInTransit(item.id)) }}</b></span>
                <span>保护期 <b>{{ protectionSummary(item.id) }}</b></span>
              </div>

              <div v-if="dealsForIntermediary(item.id).length" class="partner-deals" @click.stop>
                <span class="small muted">在推：</span>
                <button
                  v-for="deal in dealsForIntermediary(item.id).slice(0, 2)"
                  :key="deal.id"
                  class="inline-link deal-link"
                  type="button"
                  @click="openDeal(deal)"
                >
                  {{ deal.title }}
                </button>
              </div>

              <div class="partner-card-foot" @click.stop>
                <button class="link-button" type="button" @click="$emit('open-profile', { intermediaryId: item.id, company: item.name })">往来全貌</button>
                <div class="actions">
                  <button class="link-button" type="button" @click="startEdit(item)">编辑</button>
                  <button class="link-button danger" type="button" @click="removePartner(item)">删除</button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== Tab 2: 通讯录找人 ==================== -->
    <template v-else-if="activeView === 'contacts'">
      <section class="card">
        <div class="quick-view-bar" role="tablist" aria-label="身份渠道筛选">
          <button
            v-for="ch in ['', '下游客户', '上游机房', '调货同行', '技术运维', '财务开票']"
            :key="ch || 'all'"
            :class="['qv-pill', { active: contactChannelFilter === ch }]"
            type="button"
            @click="contactChannelFilter = ch"
          >{{ ch || '全部身份' }}</button>
        </div>
        <div class="toolbar">
          <input v-model="contactSearch" class="input" style="flex:1;min-width:220px;max-width:340px" placeholder="搜姓名、微信、QQ、手机号、公司或标签" />
          <span class="toolbar-spacer"></span>
          <span class="muted small">共 {{ filteredContacts.length }} 位联系人</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th style="width:26%">姓名与公司</th>
                <th style="width:16%">渠道身份</th>
                <th style="width:34%">微信 / QQ / 电话（点击复制）</th>
                <th style="width:24%">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in filteredContacts" :key="c.id" :class="{ demo: c.isDemo }">
                <td>
                  <span class="row-title">{{ c.name }} <small v-if="c.roleTitle" class="muted" style="font-weight:400">· {{ c.roleTitle }}</small></span>
                  <span class="row-sub">{{ c.company || c.sourceLabel || '独立联系人' }}</span>
                </td>
                <td>
                  <span :class="['role-solid-badge', channelRoleClass(c.channelType)]">{{ c.channelType }}</span>
                </td>
                <td>
                  <div class="actions" style="gap:10px">
                    <button v-if="c.wechat" class="link-button num" type="button" title="点击复制微信号" @click="copyText(c.wechat, '微信号')">微信 {{ c.wechat }}</button>
                    <button v-if="c.phone" class="link-button num" type="button" title="点击复制手机号" @click="copyText(c.phone, '手机号')">手机 {{ c.phone }}</button>
                    <button v-if="c.qq" class="link-button num" type="button" title="点击复制QQ" @click="copyText(c.qq, 'QQ号')">QQ {{ c.qq }}</button>
                    <span v-if="!c.wechat && !c.qq && !c.phone" class="muted small">联系方式待补</span>
                  </div>
                </td>
                <td>
                  <div class="actions">
                    <button class="link-button" type="button" @click="$emit('open-profile', { name: c.name, company: c.company, phone: c.phone, wechat: c.wechat })">全貌</button>
                    <button v-if="c.sourceKind === 'demand'" class="link-button" type="button" @click="$emit('navigate', 'demand-detail', c.sourceId)">去需求</button>
                    <button v-else-if="c.sourceKind === 'resource'" class="link-button" type="button" @click="$emit('navigate', 'resources', c.sourceId)">去货源</button>
                    <template v-if="c.isStandalone">
                      <button class="link-button" type="button" @click="startEditContact(c)">编辑</button>
                      <template v-if="confirmDeleteContactId !== c.id">
                        <button class="link-button danger" type="button" @click="confirmDeleteContactId = c.id">删除</button>
                      </template>
                      <template v-else>
                        <button class="link-button danger" type="button" @click="removeContact(c)">确认删</button>
                        <button class="link-button" type="button" @click="confirmDeleteContactId = ''">取消</button>
                      </template>
                    </template>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredContacts.length">
                <td colspan="4" class="empty">
                  <strong>没有匹配的联系人</strong>
                  <span>可点击右上角新建独立联系人（如机房运维、财务对账），或在需求/货源中登记联系人自动汇聚。</span>
                  <button v-if="contactSearch || contactChannelFilter" class="btn btn-sm btn-pri" type="button" style="margin-top:6px" @click="resetContactFilters">一键重置筛选</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ==================== Tab 3: 返佣与撞单 ==================== -->
    <template v-else>
      <div class="kpis intermediary-kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))" aria-label="返佣与冲突汇总">
        <article class="card kpi">
          <div class="l">在途待付返佣（含税）</div>
          <div class="v num">{{ money(inTransitGross) }}</div>
          <div class="hint">{{ unsettledCount }} 笔尚未付清</div>
        </article>
        <article v-if="canSeeTax" class="card kpi">
          <div class="l">专票可抵扣进项</div>
          <div class="v num">{{ money(deductibleInputVat) }}</div>
          <div class="hint">按有效专票与纳税人身份估算</div>
        </article>
        <article class="card kpi" :class="{ 'kpi-warn': conflicts.length > 0 }">
          <div class="l">报备冲突预警</div>
          <div class="v num">{{ conflicts.length }}<small> 起</small></div>
          <div class="hint" :class="{ 'text-red': conflicts.length > 0 }">
            {{ conflicts.length ? '同一需求存在多个同行报备，需核对保护期' : '暂无撞单/重复报备' }}
          </div>
        </article>
      </div>

      <div class="intermediary-bottom">
        <section class="card">
          <div class="card-h"><b>报备冲突与保护期</b><span>按关联需求、报备日期核对</span></div>
          <div class="card-body conflict-list">
            <article v-for="conflict in conflicts" :key="conflict.key" class="conflict-item">
              <div class="conflict-copy">
                <b>{{ conflict.demandName }}</b>
                <p>
                  <span v-for="(entry, index) in conflict.entries" :key="entry.id">
                    <template v-if="index">、</template>{{ intermediaryName(entry.intermediaryId) }}（{{ entry.reportAt || '日期待补' }} ·
                    <span :class="entry._protection.expired ? 'muted' : 'text-red'">{{ entry._protection.label }}</span>）
                  </span>
                  <span v-if="conflict.allExpired" class="muted"> — 保护期均已过期，可重新确认归属。</span>
                  <span v-else> — 仍在保护期内，请核对归属避免撞单。</span>
                </p>
              </div>
              <button class="btn btn-sm" type="button" @click="openDeal(conflict.deal)">查看商机</button>
            </article>
            <div v-if="!conflicts.length" class="empty compact-empty">当前没有同一需求的重复报备冲突。</div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <b>返佣与开票台账</b>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <select v-model="settlementPayerFilter" class="select compact-input" style="width:auto" aria-label="按付款方筛选">
                <option value="">全部付款方</option>
                <option value="平台">平台</option>
                <option value="上游">上游</option>
                <option value="客户">客户</option>
              </select>
              <select v-model="settlementStatusFilter" class="select compact-input" style="width:auto" aria-label="按状态筛选">
                <option value="">全部状态</option>
                <option value="unpaid">待付</option>
                <option value="paid">已付清</option>
                <option value="dispute">异常·争议</option>
              </select>
            </div>
          </div>
          <div class="card-body settlements">
            <article v-for="row in filteredSettlementRows" :key="row.key" class="settlement-row">
              <div class="settlement-main">
                <b>{{ row.intermediaryName }} · {{ row.dealTitle }}</b>
                <span class="row-sub">{{ row.nodeName }} · 付款方 {{ row.payer }}<template v-if="row.plannedAt"> · {{ row.plannedAt }}</template></span>
              </div>
              <div class="settlement-amount">
                <strong class="num">{{ money(row.amount) }}</strong>
                <span class="row-sub">{{ row.invoiceStatus }}</span>
              </div>
              <span class="tag" :class="settlementTone(row.status)">{{ row.status }}</span>
              <div class="actions" style="gap:6px">
                <button v-if="!isPaidStatus(row.status)" class="btn btn-sm btn-pri" type="button" @click="markRowPaid(row)">标记已付清</button>
                <button class="inline-link" type="button" @click="openDeal(row.deal)">查看</button>
              </div>
            </article>
            <div v-if="!filteredSettlementRows.length" class="empty compact-empty">
              <span>尚无符合条件的同行返佣结算记录。</span>
              <button v-if="settlementPayerFilter || settlementStatusFilter" class="btn btn-sm btn-pri" type="button" style="margin-top:6px" @click="settlementPayerFilter = ''; settlementStatusFilter = ''">一键重置筛选</button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- 同行画像 / 编辑弹窗 -->
    <div v-if="editing || detailItem" class="modal-backdrop" @click.self="closePanel">
      <section class="modal-card intermediary-modal" role="dialog" aria-modal="true" :aria-labelledby="detailItem ? 'intermediary-detail-title' : 'intermediary-form-title'">
        <header class="modal-heading">
          <div>
            <h2 v-if="detailItem" id="intermediary-detail-title">{{ detailItem.name }}</h2>
            <h2 v-else id="intermediary-form-title">{{ form.id ? '编辑同行档案' : '新建同行 / 渠道' }}</h2>
            <p v-if="detailItem">{{ detailItem.channelRole || '双向合作同行' }} · {{ detailItem.reliability || '合作良好' }}</p>
            <p v-else>记录渠道角色、擅长卡型及开票结算资料。</p>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="closePanel">×</button>
        </header>

        <div v-if="detailItem" class="intermediary-detail">
          <div class="detail-grid">
            <div class="detail-item"><label>主体类型</label><strong>{{ detailItem.type || '待补' }}</strong></div>
            <div class="detail-item"><label>联系人 / 微信</label><strong>{{ detailItem.contact || '待补' }}</strong></div>
            <div class="detail-item"><label>发票能力</label><strong>{{ detailItem.invoiceCapability || '待确认' }}</strong></div>
            <div class="detail-item"><label>结算资料</label><strong>{{ detailItem.settlementAccount || '待补' }}</strong></div>
          </div>
          <div v-if="tagList(detailItem.specialtyTags).length" class="tag-wrap" style="margin-top:10px">
            <span v-for="t in tagList(detailItem.specialtyTags)" :key="t" class="tag blue">{{ t }}</span>
          </div>
          <div class="divider"></div>
          <div class="section-title"><h3>他推过的货源（{{ resourcesFor(detailItem.id).length }}）</h3></div>
          <div v-for="res in resourcesFor(detailItem.id)" :key="res.id" class="detail-deal-row">
            <span>{{ res.supplierName }} · {{ res.modelText || res.model }}（{{ res.rentableMachines || 0 }} 台）</span>
            <button class="inline-link" type="button" @click="closePanel(); $emit('navigate', 'resources', res.id)">看货源</button>
          </div>
          <div v-if="!resourcesFor(detailItem.id).length" class="muted small">暂无关联推货记录</div>

          <div class="section-title"><h3>他带过的客户（{{ demandsFor(detailItem.id).length }}）</h3></div>
          <div v-for="dem in demandsFor(detailItem.id)" :key="dem.id" class="detail-deal-row">
            <span>{{ dem.customerName }} · {{ dem.modelText || dem.model }}</span>
            <button class="inline-link" type="button" @click="closePanel(); $emit('navigate', 'demand-detail', dem.id)">看需求</button>
          </div>
          <div v-if="!demandsFor(detailItem.id).length" class="muted small">暂无关联带客记录</div>

          <div class="section-title"><h3>关联商机（{{ dealsForIntermediary(detailItem.id).length }}）</h3></div>
          <div v-for="deal in dealsForIntermediary(detailItem.id)" :key="deal.id" class="detail-deal-row">
            <span>{{ deal.title }} · {{ relatedDemandName(deal) }}</span>
            <button class="inline-link" type="button" @click="openDeal(deal)">看商机</button>
          </div>
          <div v-if="!dealsForIntermediary(detailItem.id).length" class="muted small">暂无关联商机</div>

          <div class="modal-actions">
            <template v-if="!confirmDeletePartner">
              <button class="btn btn-danger" type="button" @click="confirmDeletePartner = true">删除同行</button>
            </template>
            <template v-else>
              <span class="small muted">确认删除该同行？</span>
              <button class="btn btn-danger" type="button" @click="removePartner(detailItem)">确认删除</button>
              <button class="btn" type="button" @click="confirmDeletePartner = false">取消</button>
            </template>
            <button class="btn" type="button" @click="startEdit(detailItem)">编辑档案</button>
            <button class="btn btn-pri" type="button" @click="closePanel">完成</button>
          </div>
        </div>

        <form v-else class="intermediary-form" @submit.prevent="save">
          <div class="form-grid">
            <label class="field span-2 required">
              <span>同行 / 渠道名称</span>
              <input v-model.trim="form.name" class="input" required maxlength="100" placeholder="公司名或个人称呼" />
            </label>
            <label class="field">
              <span>渠道角色</span>
              <select v-model="form.channelRole" class="select">
                <option>上游找货同行</option>
                <option>下游带客同行</option>
                <option>双向合作同行</option>
              </select>
            </label>
            <label class="field">
              <span>靠谱度评级</span>
              <select v-model="form.reliability" class="select">
                <option>核心铁杆</option>
                <option>合作良好</option>
                <option>一般观察</option>
              </select>
            </label>
            <label class="field span-2">
              <span>擅长货盘 / 客户标签（逗号分隔，方便按卡型搜人）</span>
              <input v-model.trim="form.specialtyTags" class="input" placeholder="如：新疆 H200 现货, 华东 4090, 高校大模型客户" />
            </label>
            <label class="field">
              <span>主体类型</span>
              <select v-model="form.type" class="select" @change="onTypeChange">
                <option>公司</option><option>个体工商户</option><option>个人</option>
              </select>
            </label>
            <label class="field">
              <span>联系人 / 微信电话</span>
              <input v-model.trim="form.contact" class="input" maxlength="120" placeholder="如：周经理 138..." />
            </label>
            <label class="field">
              <span>发票能力</span>
              <select v-model="form.invoiceCapability" class="select">
                <option>待确认</option><option>专票</option><option>普票</option><option>代开</option><option>无票</option>
              </select>
            </label>
            <label v-if="canSeeTax" class="field">
              <span>默认税率（%）</span>
              <input v-model="form.defaultTaxRate" class="input" type="number" min="0" step="0.01" placeholder="按当地规则确认" />
            </label>
            <label class="field span-2">
              <span>结算资料</span>
              <input v-model.trim="form.settlementAccount" class="input" maxlength="160" placeholder="对公账户或收款信息，可留空待补" />
            </label>
            <label class="field span-2">
              <span>合作备注</span>
              <textarea v-model.trim="form.notes" class="textarea" maxlength="1200" placeholder="返点习惯、保护期约定等" />
            </label>
          </div>
          <div class="modal-actions">
            <button class="btn" type="button" @click="closePanel">取消</button>
            <button class="btn btn-pri" type="submit">{{ form.id ? '保存修改' : '保存同行' }}</button>
          </div>
        </form>
      </section>
    </div>

    <!-- 独立联系人新建 / 编辑弹窗 -->
    <div v-if="contactModalOpen" class="modal-backdrop" @click.self="contactModalOpen = false">
      <section class="modal-card intermediary-modal" role="dialog" aria-modal="true" aria-label="联系人表单">
        <header class="modal-heading">
          <div>
            <h2>{{ contactForm.id ? '编辑联系人' : '新建渠道联系人' }}</h2>
            <p>支持登记机房运维、财务对账、独立调货同行或大客户关键人。</p>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="contactModalOpen = false">×</button>
        </header>
        <form class="intermediary-form" @submit.prevent="saveStandaloneContact">
          <div class="form-grid">
            <label class="field required"><span>姓名 / 微信备注</span><input v-model.trim="contactForm.name" class="input" required placeholder="如：陈工（克拉玛依运维）" /></label>
            <label class="field"><span>渠道身份</span>
              <select v-model="contactForm.channelType" class="select">
                <option>下游客户</option><option>上游机房</option><option>调货同行</option><option>技术运维</option><option>财务开票</option>
              </select>
            </label>
            <label class="field"><span>所属公司 / 机房</span><input v-model.trim="contactForm.company" class="input" placeholder="如：克拉玛依智算科技" /></label>
            <label class="field"><span>职务 / 负责事项</span><input v-model.trim="contactForm.roleTitle" class="input" placeholder="如：运维主管 / 开票财务" /></label>
            <label class="field"><span>微信号</span><input v-model.trim="contactForm.wechat" class="input" placeholder="微信号" /></label>
            <label class="field"><span>QQ 号</span><input v-model.trim="contactForm.qq" class="input" placeholder="QQ号" /></label>
            <label class="field"><span>手机号</span><input v-model.trim="contactForm.phone" class="input" placeholder="手机号" /></label>
            <label class="field"><span>业务标签</span><input v-model.trim="contactForm.tags" class="input" placeholder="如：H200 SSH开通, 专票" /></label>
            <label class="field span-2"><span>备注</span><textarea v-model.trim="contactForm.notes" class="textarea" placeholder="沟通偏好、合作历史等" /></label>
          </div>
          <div class="modal-actions">
            <button class="btn" type="button" @click="contactModalOpen = false">取消</button>
            <button class="btn btn-orange" type="submit">保存联系人</button>
          </div>
        </form>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import PageHeader from '../components/PageHeader.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify', 'open-profile'])

const activeView = ref('partners')
const search = ref('')
const typeFilter = ref('')
const roleFilter = ref('')
const editing = ref(false)
const detailItem = ref(null)
const form = reactive(emptyForm())
const confirmDeleteContactId = ref('')
const confirmDeletePartner = ref(false)
const settlementPayerFilter = ref('')
const settlementStatusFilter = ref('')

const contactSearch = ref('')
const contactChannelFilter = ref('')
const contactModalOpen = ref(false)
const contactForm = reactive({ id: '', name: '', company: '', channelType: '技术运维', roleTitle: '', wechat: '', qq: '', phone: '', tags: '', notes: '' })

function onTypeChange() {
  form.defaultTaxRate = form.type === '公司' ? String(props.state.taxConfig.defaults.companyIntermediary ?? '') : ''
}

const canSeeTax = computed(() => props.state.role === 'boss')
const visibleIntermediaries = computed(() => props.state.intermediaries.filter(item => !props.state.settings.hideDemo || !item.isDemo))
const roleCounts = computed(() => ({
  upstream: visibleIntermediaries.value.filter(i => i.channelRole === '上游找货同行').length,
  downstream: visibleIntermediaries.value.filter(i => i.channelRole === '下游带客同行').length,
  both: visibleIntermediaries.value.filter(i => !i.channelRole || i.channelRole === '双向合作同行').length
}))

function normalizeContactRow(c) {
  const rawName = String(c.name || '').trim()
  let displayName = rawName
  let extractedPhone = String(c.phone || '').trim()
  const phoneMatch = rawName.match(/(?:^|[\s·•\-/|(（]+)(1[3-9]\d{9})(?:$|[\s·•\-/|)）]+)/)
  if (phoneMatch) {
    const matchedPhone = phoneMatch[1]
    if (!extractedPhone) extractedPhone = matchedPhone
    displayName = rawName.replace(matchedPhone, '').replace(/^[\s·•\-/|()（）]+|[\s·•\-/|()（）]+$/g, '').trim()
  }
  if (!displayName || displayName === '未命名') {
    displayName = c.channelType?.includes('同行') ? '未留姓名同行' : '未留姓名联系人'
  }
  return {
    ...c,
    name: displayName,
    phone: extractedPhone
  }
}
function resetPartnerFilters() {
  search.value = ''
  typeFilter.value = ''
  roleFilter.value = ''
}
function resetContactFilters() {
  contactSearch.value = ''
  contactChannelFilter.value = ''
}
const allContacts = computed(() => props.api.getAllContacts({ hideDemo: Boolean(props.state.settings?.hideDemo) }).map(normalizeContactRow))
const filteredContacts = computed(() => allContacts.value.filter(c => {
  const q = contactSearch.value.trim().toLowerCase()
  const matchQ = !q || [c.name, c.company, c.roleTitle, c.wechat, c.qq, c.phone, c.tags, c.notes].join(' ').toLowerCase().includes(q)
  const matchC = !contactChannelFilter.value || c.channelType === contactChannelFilter.value
  return matchQ && matchC
}))

const allEntries = computed(() => props.state.deals
  .filter(deal => !props.state.settings.hideDemo || !deal.isDemo)
  .flatMap(deal => (deal.intermediaryFees || []).map(entry => ({ ...entry, deal }))))
const outstandingEntries = computed(() => allEntries.value.filter(entry => !isPaid(entry)))
const inTransitGross = computed(() => outstandingEntries.value
  .filter(entry => isPlatformPayer(entry.payer))
  .reduce((sum, entry) => sum + feeAmount(entry), 0))
const unsettledCount = computed(() => outstandingEntries.value.filter(entry => isPlatformPayer(entry.payer)).length)
const deductibleInputVat = computed(() => {
  if (!canSeeTax.value || props.state.taxConfig.taxpayerType?.includes('小规模')) return 0
  return outstandingEntries.value.reduce((sum, entry) => {
    const fee = entry.fee || entry
    if (!isPlatformPayer(entry.payer) || fee.invoiceType !== '专票') return sum
    const result = props.api.calculateProfit({ serviceFee: { amount: 0, taxRate: 0 }, intermediaries: [entry], taxConfig: props.state.taxConfig })
    return sum + Number(result.deductibleInputVatAmount || 0)
  }, 0)
})

const filteredIntermediaries = computed(() => visibleIntermediaries.value.filter(item => {
  const query = search.value.trim().toLowerCase()
  const matchesQuery = !query || [item.name, item.contact, item.specialtyTags, item.notes].join(' ').toLowerCase().includes(query)
  const matchesRole = !roleFilter.value || (item.channelRole || '双向合作同行') === roleFilter.value
  return matchesQuery && matchesRole && (!typeFilter.value || item.type === typeFilter.value)
}))

function protectionStatus(entry) {
  const days = Number(entry.protectionDays) > 0 ? Number(entry.protectionDays) : 30
  if (!entry.reportAt) return { expired: false, label: `保护期 ${days}天` }
  const start = new Date(entry.reportAt + 'T00:00:00')
  if (Number.isNaN(start.getTime())) return { expired: false, label: `保护期 ${days}天` }
  const end = new Date(start.getTime() + days * 86400000)
  const today = new Date(new Date().toDateString())
  const diffDays = Math.ceil((end.getTime() - today.getTime()) / 86400000)
  if (diffDays < 0) return { expired: true, label: `保护期已过 ${Math.abs(diffDays)}天` }
  return { expired: false, label: `保护期剩 ${diffDays}天` }
}

const conflicts = computed(() => {
  const groups = new Map()
  for (const entry of allEntries.value) {
    if (!entry.intermediaryId || !entry.reportAt) continue
    const demandKey = entry.deal.demandId || entry.deal.title
    if (!groups.has(demandKey)) groups.set(demandKey, [])
    groups.get(demandKey).push(entry)
  }
  const output = []
  for (const [key, entries] of groups) {
    const distinct = new Set(entries.map(entry => entry.intermediaryId))
    if (distinct.size < 2) continue
    const first = entries[0]
    const enriched = [...entries]
      .sort((a, b) => String(a.reportAt).localeCompare(String(b.reportAt)))
      .map(e => ({ ...e, _protection: protectionStatus(e) }))
    output.push({
      key, deal: first.deal, demandName: relatedDemandName(first.deal),
      entries: enriched,
      allExpired: enriched.every(e => e._protection.expired)
    })
  }
  return output
})

const settlementRows = computed(() => allEntries.value.flatMap(entry => {
  const fee = entry.fee || entry
  const resolvedAmt = feeAmount(entry)
  const hasNodes = Array.isArray(entry.nodes) && entry.nodes.length
  const hasFeeNodes = Array.isArray(fee.nodes) && fee.nodes.length
  const nodes = hasNodes
    ? entry.nodes
    : hasFeeNodes
      ? fee.nodes
      : [{ name: '返佣费用', amount: resolvedAmt, status: entry.status || fee.status || '未约定', invoiceStatus: entry.invoiceStatus || fee.invoiceStatus || '未开' }]
  return nodes.map((node, index) => ({
    key: entry.id + '-' + index,
    entryId: entry.id,
    entry,
    nodeIndex: (hasNodes || hasFeeNodes) ? index : -1,
    hasFeeNodes: !hasNodes && hasFeeNodes,
    payer: entry.payer || '平台',
    intermediaryName: intermediaryName(entry.intermediaryId),
    dealTitle: entry.deal.title,
    deal: entry.deal,
    nodeName: node.name || '返佣费用',
    amount: node.amount ?? node.ratioOrAmount ?? resolvedAmt,
    status: node.status || entry.status || '未约定',
    invoiceStatus: node.invoiceStatus || fee.invoiceStatus || fee.invoiceType || '待补',
    plannedAt: node.plannedAt || ''
  }))
}).sort((a, b) => String(a.plannedAt || '').localeCompare(String(b.plannedAt || ''))))

const filteredSettlementRows = computed(() => settlementRows.value.filter(row => {
  if (settlementPayerFilter.value && row.payer !== settlementPayerFilter.value) return false
  if (settlementStatusFilter.value === 'paid' && !isPaidStatus(row.status)) return false
  if (settlementStatusFilter.value === 'unpaid' && (isPaidStatus(row.status) || ['逾期', '争议', '异常·争议'].includes(row.status))) return false
  if (settlementStatusFilter.value === 'dispute' && !['逾期', '争议', '异常·争议'].includes(row.status)) return false
  return true
}))

function emptyForm(intermediaryType = '公司') {
  const defaultTaxRate = intermediaryType === '公司' ? props.state.taxConfig.defaults.companyIntermediary : ''
  return {
    id: '', name: '', channelRole: '双向合作同行', specialtyTags: '', reliability: '合作良好',
    type: intermediaryType, contact: '', invoiceCapability: '待确认',
    defaultTaxRate: String(defaultTaxRate ?? ''), settlementAccount: '', notes: '', isDemo: false
  }
}
function resetForm(item = null) {
  Object.assign(form, emptyForm(item?.type || '公司'), item ? {
    id: item.id, name: item.name || '', channelRole: item.channelRole || '双向合作同行',
    specialtyTags: item.specialtyTags || '', reliability: item.reliability || '合作良好',
    type: item.type || '公司', contact: item.contact || '', invoiceCapability: item.invoiceCapability || '待确认',
    defaultTaxRate: item.defaultTaxRate == null ? '' : String(item.defaultTaxRate),
    settlementAccount: item.settlementAccount || '', notes: item.notes || '', isDemo: Boolean(item.isDemo)
  } : {})
}
function startCreate() { confirmDeletePartner.value = false; detailItem.value = null; resetForm(); editing.value = true }
function startEdit(item) { confirmDeletePartner.value = false; detailItem.value = null; resetForm(item); editing.value = true }
function viewDetails(item) { confirmDeletePartner.value = false; editing.value = false; detailItem.value = item }
function closePanel() { confirmDeletePartner.value = false; editing.value = false; detailItem.value = null }

function onKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (contactModalOpen.value) {
    e.preventDefault()
    contactModalOpen.value = false
    return
  }
  if (editing.value || detailItem.value) {
    e.preventDefault()
    closePanel()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

function startCreateContact() {
  Object.assign(contactForm, { id: '', name: '', company: '', channelType: '技术运维', roleTitle: '', wechat: '', qq: '', phone: '', tags: '', notes: '' })
  contactModalOpen.value = true
}
function startEditContact(c) {
  Object.assign(contactForm, { id: c.id, name: c.name || '', company: c.company || '', channelType: c.channelType || '调货同行', roleTitle: c.roleTitle || '', wechat: c.wechat || '', qq: c.qq || '', phone: c.phone || '', tags: c.tags || '', notes: c.notes || '' })
  contactModalOpen.value = true
}
function saveStandaloneContact() {
  try {
    props.api.saveContact({ ...contactForm, isDemo: false })
    contactModalOpen.value = false
    emit('notify', '联系人已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}
function removeContact(c) {
  confirmDeleteContactId.value = ''
  props.api.deleteContact(c.id)
  emit('notify', '联系人已删除')
}
async function copyText(val, label) {
  try {
    await navigator.clipboard?.writeText(val)
    emit('notify', `已复制${label}：${val}`)
  } catch { emit('notify', '复制失败') }
}

function removePartner(item) {
  confirmDeletePartner.value = false
  try {
    props.api.deleteIntermediary(item.id)
    closePanel()
    emit('notify', '同行档案已删除')
  } catch (error) { emit('notify', error.message || '删除失败') }
}
function save() {
  try {
    const payload = {
      ...form,
      name: form.name.trim(),
      defaultTaxRate: canSeeTax.value && form.defaultTaxRate !== '' ? Number(form.defaultTaxRate) : undefined,
      taxConfirmationSnapshot: props.state.taxConfig.confirmationStatus,
      missingFields: [!form.contact && '联系方式', form.invoiceCapability === '待确认' && '发票能力', !form.settlementAccount && '结算资料'].filter(Boolean),
      isDemo: Boolean(form.isDemo)
    }
    props.api.saveIntermediary(payload)
    closePanel()
    emit('notify', '同行 / 渠道档案已保存')
  } catch (error) { emit('notify', error.message || '保存失败') }
}
function openDeal(deal) { if (!deal) return; closePanel(); emit('navigate', 'deal-detail', deal.id) }
function intermediaryName(id) { return props.state.intermediaries.find(item => item.id === id)?.name || '同行待补' }
function resourcesFor(id) { return props.state.resources.filter(r => (!props.state.settings.hideDemo || !r.isDemo) && r.intermediaryId === id) }
function demandsFor(id) { return props.state.demands.filter(d => (!props.state.settings.hideDemo || !d.isDemo) && d.intermediaryId === id) }
function dealsForIntermediary(id) { return props.state.deals.filter(deal => (!props.state.settings.hideDemo || !deal.isDemo) && (deal.intermediaryFees || []).some(entry => entry.intermediaryId === id)) }
function relatedDemandName(deal) { return props.state.demands.find(item => item.id === deal.demandId)?.customerName || '关联需求待补' }
function intermediaryInTransit(id) { return outstandingEntries.value.filter(entry => entry.intermediaryId === id && isPlatformPayer(entry.payer)).reduce((sum, entry) => sum + feeAmount(entry), 0) }
function protectionSummary(id) {
  const values = allEntries.value.filter(entry => entry.intermediaryId === id && entry.protectionDays).map(entry => Number(entry.protectionDays))
  return values.length ? [...new Set(values)].sort((a, b) => b - a).map(value => value + ' 天').join(' / ') : '待约定'
}
function tagList(raw) { return String(raw || '').split(/[,，、]/).map(s => s.trim()).filter(Boolean) }
function reliabilityTone(rel) { return rel === '核心铁杆' ? 'teal' : rel === '一般观察' ? 'amber' : 'gray' }
function roleCardClass(role) {
  if (role === '上游找货同行') return 'role-upstream'
  if (role === '下游带客同行') return 'role-downstream'
  return 'role-both'
}
function roleShortLabel(role) {
  if (role === '上游找货同行') return '上游找货'
  if (role === '下游带客同行') return '下游带客'
  return '双向同行'
}
function channelRoleClass(ch) {
  if (ch === '下游客户') return 'role-downstream'
  if (ch === '上游机房') return 'role-upstream'
  if (ch === '调货同行') return 'role-both'
  return 'role-neutral'
}
function channelTone(ch) { return ch === '下游客户' ? 'blue' : ch === '上游机房' ? 'teal' : ch === '调货同行' ? 'purple' : 'amber' }
function channelLed(ch) { return ch === '下游客户' ? 'blue' : ch === '上游机房' ? 'green' : ch === '调货同行' ? 'amber' : 'gray' }
function settlementTone(status) {
  if (['已付清', '已支付', '已收付', '已收款'].includes(status)) return 'teal'
  if (['逾期', '争议', '异常·争议'].includes(status)) return 'red'
  if (['已约定·待支付', '已到期', '部分支付', '部分收款'].includes(status)) return 'amber'
  return 'gray'
}
function isPaidStatus(status) {
  return ['已付清', '已支付', '已收付', '已收款', '已结清'].includes(status)
}
function isPaid(entry) {
  if (isPaidStatus(entry.status) || isPaidStatus(entry.fee?.status)) return true
  const fee = entry.fee || entry
  const nodes = [...(entry.nodes || []), ...(fee.nodes || [])]
  return nodes.length > 0 && nodes.every(node => isPaidStatus(node.status))
}
function markRowPaid(row) {
  try {
    const entryCopy = JSON.parse(JSON.stringify(row.entry))
    delete entryCopy.deal
    if (row.nodeIndex >= 0) {
      if (row.hasFeeNodes && Array.isArray(entryCopy.fee?.nodes)) {
        entryCopy.fee.nodes[row.nodeIndex].status = '已付清'
      } else if (Array.isArray(entryCopy.nodes)) {
        entryCopy.nodes[row.nodeIndex].status = '已付清'
      }
      const allNodes = [...(entryCopy.nodes || []), ...(entryCopy.fee?.nodes || [])]
      if (allNodes.length && allNodes.every(n => isPaidStatus(n.status))) {
        entryCopy.status = '已付清'
        if (entryCopy.fee) entryCopy.fee.status = '已付清'
      }
    } else {
      entryCopy.status = '已付清'
      if (entryCopy.fee) entryCopy.fee.status = '已付清'
    }
    props.api.saveIntermediaryFee(row.deal.id, entryCopy)
    emit('notify', `已将「${row.intermediaryName} · ${row.nodeName}」标记为已付清`)
  } catch (e) { emit('notify', e.message || '结款更新失败') }
}
function isPlatformPayer(payer) { return payer === '平台' || payer === 'platform' || !payer }
function feeAmount(entry) {
  const fee = entry.fee || entry
  if (fee.method === '比例' || fee.method === '比例计费' || fee.method === '阶梯') {
    if (fee.amount !== undefined && fee.amount !== null && fee.amount !== '' && Number(fee.amount) > 0) {
      return Number(fee.amount)
    }
    const base = Number(fee.base ?? entry.deal?.fee?.amount ?? 0)
    const pct = Number(fee.value ?? 0)
    const calc = Math.round(base * (pct / 100) * 100) / 100
    return Number.isFinite(calc) ? calc : 0
  }
  const value = Number(fee.amount ?? fee.value ?? 0)
  return Number.isFinite(value) ? value : 0
}
function money(value) {
  if (value == null || value === '') return '待补'
  return '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>

<style scoped>
.view-pills {
  display: inline-flex; padding: 4px; border-radius: 10px; gap: 3px;
  background: #E2EAF0;
  border: 1px solid rgba(27, 77, 92, 0.10);
}
.v-pill {
  border: 1px solid transparent; border-radius: 8px; background: transparent;
  padding: 6px 14px; font-size: .88rem; color: var(--ink-2); font-weight: 500;
  transition: all 0.16s ease;
}
.v-pill:hover { color: var(--ink); }
.v-pill.active {
  border-color: rgba(255, 255, 255, 0.9);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(246, 250, 252, 0.88) 100%);
  color: var(--brand-ink); font-weight: 600;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 1), 0 2px 8px rgba(16, 38, 46, 0.08);
}

.partner-brief-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 11px 18px; margin-bottom: 12px;
}
.partner-brief-nums { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: .88rem; color: var(--ink-2); }
.partner-brief-nums b { color: var(--ink); }

.partner-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.partner-card {
  display: flex; flex-direction: column; gap: 10px; padding: 14px 16px;
  border: 1px solid var(--line); border-left: 4px solid #6D42B5; border-radius: var(--r); background: var(--card);
  cursor: pointer; transition: border-color 0.14s, box-shadow 0.14s;
}
.partner-card.role-upstream { border-left-color: #15805B; }
.partner-card.role-downstream { border-left-color: #1D6FD6; }
.partner-card.role-both { border-left-color: #6D42B5; }
.partner-card:hover { border-color: var(--brand); box-shadow: 0 4px 14px rgba(16, 38, 46, 0.06); }
.partner-card.role-upstream:hover { border-left-color: #15805B; }
.partner-card.role-downstream:hover { border-left-color: #1D6FD6; }
.partner-card.role-both:hover { border-left-color: #6D42B5; }

.role-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
.role-dot.up { background: #15805B; }
.role-dot.down { background: #1D6FD6; }
.role-dot.both { background: #6D42B5; }
.qv-pill.active .role-dot { background: #FFFFFF; }

.role-solid-badge {
  display: inline-flex; align-items: center; min-height: 24px; padding: 2px 9px;
  border-radius: 6px; font-size: 0.8rem; font-weight: 600; white-space: nowrap;
}
.role-solid-badge.role-upstream { background: #15805B; color: #FFFFFF; }
.role-solid-badge.role-downstream { background: #1D6FD6; color: #FFFFFF; }
.role-solid-badge.role-both { background: #6D42B5; color: #FFFFFF; }
.role-solid-badge.role-neutral { background: var(--surface-tint); color: var(--ink-2); }
.partner-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.partner-name { font-size: 1rem; font-weight: 700; color: var(--ink); display: block; }
.partner-sub { font-size: .8rem; color: var(--ink-3); margin-top: 2px; }
.partner-contact-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.partner-metrics {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 8px 10px; border-radius: var(--r-sm); background: var(--surface-soft);
  font-size: .82rem; color: var(--ink-3);
}
.partner-metrics b { color: var(--ink); }
.partner-deals { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.partner-card-foot {
  margin-top: auto;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding-top: 8px; border-top: 1px solid var(--line-soft);
}

.intermediary-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 12px; }
.hint { margin-top: 6px; color: var(--ink-3); font-size: .86rem; }
.kpi-warn { border-color: #E5C98E; background: var(--amber-soft); }
.tag-wrap { display: flex; flex-wrap: wrap; gap: 4px; }
.deal-link { display: inline-block; max-width: 230px; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.inline-link { padding: 0; border: 0; background: transparent; color: var(--brand); font: inherit; font-size: .86rem; font-weight: 600; cursor: pointer; }
.inline-link:hover { text-decoration: underline; }
.intermediary-bottom { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.conflict-list, .settlements { display: grid; gap: 9px; }
.conflict-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px; border: 1px solid #E5C98E; border-radius: var(--r-sm); background: var(--amber-soft); }
.conflict-copy b { font-size: .86rem; }
.conflict-copy p { margin: 4px 0 0; color: var(--ink-2); font-size: .88rem; }
.compact-empty { padding: 17px; }
.settlement-row { display: grid; grid-template-columns: minmax(0, 1fr) 124px 112px 136px; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
.settlement-row > .tag { justify-self: center; }
.settlement-row > .actions { justify-content: flex-end; }
.settlement-row:last-of-type { border-bottom: 0; }
.settlement-main b { display: block; overflow: hidden; color: var(--ink); font-size: .88rem; text-overflow: ellipsis; white-space: nowrap; }
.settlement-amount { text-align: right; }
.intermediary-modal { width: min(640px, calc(100% - 32px)); max-height: min(88vh, 820px); overflow: auto; padding: 0; }
.modal-heading { position: sticky; top: 0; z-index: 2; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid var(--line-soft); background: var(--card); }
.modal-heading h2 { margin: 0; color: var(--ink); font-size: 1.08rem; }
.modal-heading p { margin: 4px 0 0; color: var(--ink-2); font-size: .88rem; }
.intermediary-form, .intermediary-detail { padding: 16px 20px; }
.detail-deal-row { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: .82rem; }
@media (max-width: 1100px) { .partner-card-grid { grid-template-columns: 1fr; } .intermediary-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .intermediary-bottom { grid-template-columns: 1fr; } }
</style>
