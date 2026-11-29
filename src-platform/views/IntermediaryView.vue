<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h1>同行渠道与联系人</h1>
        <p>管理合作同行、返佣账本，以及全渠道联系人（下游客户 / 上游机房 / 调货同行 / 运维财务）。</p>
      </div>
      <div class="page-head-actions">
        <div class="view-pills" role="tablist" aria-label="视图切换">
          <button :class="['v-pill', { active: activeView === 'partners' }]" type="button" @click="activeView = 'partners'">同行与返佣</button>
          <button :class="['v-pill', { active: activeView === 'contacts' }]" type="button" @click="activeView = 'contacts'">
            全渠道联系人 <span class="num">{{ allContacts.length }}</span>
          </button>
        </div>
        <button v-if="activeView === 'partners'" class="btn btn-pri" type="button" @click="startCreate">＋ 新建同行</button>
        <button v-else class="btn btn-pri" type="button" @click="startCreateContact()">＋ 新建联系人</button>
      </div>
    </header>

    <!-- ==================== Tab 1: 同行与渠道伙伴 ==================== -->
    <template v-if="activeView === 'partners'">
      <div class="kpis intermediary-kpis" aria-label="同行渠道汇总">
        <article class="card kpi">
          <div class="l">合作同行总数</div>
          <div class="v num">{{ visibleIntermediaries.length }}<small> 位 / 家</small></div>
          <div class="hint">上游调货 {{ roleCounts.upstream }} · 下游带客 {{ roleCounts.downstream }} · 双向 {{ roleCounts.both }}</div>
        </article>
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

      <section class="card intermediary-table-card" aria-label="同行渠道列表">
        <div class="toolbar">
          <input v-model="search" class="input" style="width:220px" placeholder="搜同行、联系人或 H200/4090" />
          <select v-model="roleFilter" class="select">
            <option value="">全部角色</option>
            <option value="上游找货同行">上游找货同行</option>
            <option value="下游带客同行">下游带客同行</option>
            <option value="双向合作同行">双向合作同行</option>
          </select>
          <select v-model="typeFilter" class="select">
            <option value="">全部主体</option>
            <option value="公司">公司</option>
            <option value="个体工商户">个体工商户</option>
            <option value="个人">个人</option>
          </select>
          <span class="toolbar-spacer"></span>
          <span class="muted small">{{ filteredIntermediaries.length }} 位伙伴</span>
        </div>
        <div class="table-wrap">
          <table class="table intermediary-table">
            <thead>
              <tr>
                <th style="width:19%">同行名称 / 靠谱度</th>
                <th style="width:13%">渠道角色</th>
                <th style="width:20%">擅长货盘 / 客户标签</th>
                <th style="width:14%">推货 / 带客联动</th>
                <th style="width:12%">在推商机</th>
                <th style="width:12%">在途返佣 / 开票</th>
                <th style="width:10%">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in filteredIntermediaries" :key="item.id" :class="{ demo: item.isDemo }" style="cursor:pointer" @click="viewDetails(item)">
                <td>
                  <span class="row-title">{{ item.name }}</span>
                  <span class="row-sub">
                    <span :class="['tag', reliabilityTone(item.reliability)]">{{ item.reliability || '合作良好' }}</span>
                    · {{ item.contact || '联系方式待补' }}
                  </span>
                </td>
                <td>
                  <span class="tag blue">{{ item.channelRole || '双向合作同行' }}</span>
                  <span class="row-sub">{{ item.type || '公司' }}</span>
                </td>
                <td>
                  <div v-if="tagList(item.specialtyTags).length" class="tag-wrap">
                    <span v-for="t in tagList(item.specialtyTags)" :key="t" class="tag gray">{{ t }}</span>
                  </div>
                  <span v-else class="muted small">暂无擅长标签</span>
                </td>
                <td>
                  <span class="row-title num">推货 {{ resourcesFor(item.id).length }} · 带客 {{ demandsFor(item.id).length }}</span>
                  <span class="row-sub">保护期 {{ protectionSummary(item.id) }}</span>
                </td>
                <td>
                  <button
                    v-for="deal in dealsForIntermediary(item.id).slice(0, 2)"
                    :key="deal.id"
                    class="inline-link deal-link"
                    type="button"
                    @click.stop="openDeal(deal)"
                  >
                    {{ deal.title }}
                  </button>
                  <span v-if="!dealsForIntermediary(item.id).length" class="muted small">暂无在推商机</span>
                </td>
                <td>
                  <span class="num row-title">{{ money(intermediaryInTransit(item.id)) }}</span>
                  <span class="row-sub">{{ item.invoiceCapability || '待确认' }}</span>
                </td>
                <td @click.stop>
                  <div class="actions row-hover-actions">
                    <button class="link-button" type="button" @click="$emit('open-profile', { intermediaryId: item.id, company: item.name })">全貌</button>
                    <button class="link-button" type="button" @click="viewDetails(item)">画像</button>
                    <button class="link-button" type="button" @click="startEdit(item)">编辑</button>
                    <button class="link-button danger" type="button" @click="removePartner(item)">删除</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredIntermediaries.length">
                <td colspan="7" class="empty">
                  <strong>{{ search || typeFilter || roleFilter ? '没有符合条件的同行' : '还没有同行/渠道记录' }}</strong>
                  <span>录入常合作的调货同行和带客渠道，急找卡时一搜直达。</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="intermediary-bottom">
        <section class="card">
          <div class="card-h"><b>报备冲突与保护期</b><span>按关联需求、报备日期核对</span></div>
          <div class="card-body conflict-list">
            <article v-for="conflict in conflicts" :key="conflict.key" class="conflict-item">
              <div class="conflict-copy">
                <b>{{ conflict.demandName }}</b>
                <p>
                  <span v-for="(entry, index) in conflict.entries" :key="entry.id">
                    <template v-if="index">、</template>{{ intermediaryName(entry.intermediaryId) }}（{{ entry.reportAt || '日期待补' }}）
                  </span>
                  在同一需求登记了报备，请核对保护期。
                </p>
              </div>
              <button class="btn btn-sm" type="button" @click="openDeal(conflict.deal)">查看商机</button>
            </article>
            <div v-if="!conflicts.length" class="empty compact-empty">当前没有同一需求的重复报备冲突。</div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><b>返佣与开票台账</b><span>来自商机结算节点</span></div>
          <div class="card-body settlements">
            <article v-for="row in settlementRows" :key="row.key" class="settlement-row">
              <div class="settlement-main">
                <b>{{ row.intermediaryName }} · {{ row.dealTitle }}</b>
                <span class="row-sub">{{ row.nodeName }}<template v-if="row.plannedAt"> · {{ row.plannedAt }}</template></span>
              </div>
              <div class="settlement-amount">
                <strong class="num">{{ money(row.amount) }}</strong>
                <span class="row-sub">{{ row.invoiceStatus }}</span>
              </div>
              <span class="tag" :class="settlementTone(row.status)">{{ row.status }}</span>
              <button class="inline-link" type="button" @click="openDeal(row.deal)">查看</button>
            </article>
            <div v-if="!settlementRows.length" class="empty compact-empty">尚无同行返佣结算记录。</div>
          </div>
        </section>
      </div>
    </template>

    <!-- ==================== Tab 2: 全渠道联系人（人脉雷达） ==================== -->
    <template v-else>
      <section class="card">
        <div class="toolbar">
          <input v-model="contactSearch" class="input" style="width:240px" placeholder="搜姓名、微信、QQ、电话、公司或标签" />
          <select v-model="contactChannelFilter" class="select">
            <option value="">全部身份渠道</option>
            <option value="下游客户">下游客户</option>
            <option value="上游机房">上游机房</option>
            <option value="调货同行">调货同行</option>
            <option value="技术运维">技术运维</option>
            <option value="财务开票">财务开票</option>
          </select>
          <span class="toolbar-spacer"></span>
          <span class="muted small">共汇聚 {{ filteredContacts.length }} 位联系人</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th style="width:18%">姓名 / 职务</th>
                <th style="width:13%">渠道身份</th>
                <th style="width:20%">所属公司 / 机房</th>
                <th style="width:22%">微信 / QQ / 电话</th>
                <th style="width:14%">业务标签</th>
                <th style="width:13%">快捷操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in filteredContacts" :key="c.id" :class="{ demo: c.isDemo }">
                <td>
                  <span class="row-title">{{ c.name }}</span>
                  <span class="row-sub">{{ c.roleTitle || '对接人' }}</span>
                </td>
                <td>
                  <span class="tag" :class="channelTone(c.channelType)">
                    <i class="led-dot" :class="channelLed(c.channelType)"></i>
                    {{ c.channelType }}
                  </span>
                </td>
                <td>
                  <span class="row-title">{{ c.company || c.sourceLabel || '独立联系人' }}</span>
                  <span class="row-sub">{{ c.notes || '—' }}</span>
                </td>
                <td>
                  <div class="contact-ways">
                    <span v-if="c.wechat" class="num small">微信: {{ c.wechat }}</span>
                    <span v-if="c.qq" class="num small">QQ: {{ c.qq }}</span>
                    <span v-if="c.phone" class="num small">手机: {{ c.phone }}</span>
                    <span v-if="!c.wechat && !c.qq && !c.phone" class="muted small">联系方式待补</span>
                  </div>
                </td>
                <td><span class="small">{{ c.tags || '—' }}</span></td>
                <td>
                  <div class="actions row-hover-actions">
                    <button class="link-button" type="button" @click="$emit('open-profile', { name: c.name, company: c.company, phone: c.phone, wechat: c.wechat })">全貌</button>
                    <button v-if="c.wechat" class="link-button" type="button" @click="copyText(c.wechat, '微信号')">复制微信</button>
                    <button v-if="c.phone" class="link-button" type="button" @click="copyText(c.phone, '手机号')">复制电话</button>
                    <button v-if="c.sourceKind === 'demand'" class="link-button" type="button" @click="$emit('navigate', 'demand-detail', c.sourceId)">去需求</button>
                    <button v-else-if="c.sourceKind === 'resource'" class="link-button" type="button" @click="$emit('navigate', 'resources', c.sourceId)">去货源</button>
                    <template v-if="c.isStandalone">
                      <button class="link-button" type="button" @click="startEditContact(c)">编辑</button>
                      <button class="link-button danger" type="button" @click="removeContact(c)">删除</button>
                    </template>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredContacts.length">
                <td colspan="6" class="empty">
                  <strong>没有匹配的联系人</strong>
                  <span>可点击右上角新建独立联系人（如机房运维、财务对账），或在需求/货源中登记联系人自动汇聚。</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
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
            <button class="btn btn-danger" type="button" @click="removePartner(detailItem)">删除同行</button>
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
              <select v-model="form.type" class="select">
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
            <button class="btn btn-pri" type="submit">保存联系人</button>
          </div>
        </form>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'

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

const contactSearch = ref('')
const contactChannelFilter = ref('')
const contactModalOpen = ref(false)
const contactForm = reactive({ id: '', name: '', company: '', channelType: '技术运维', roleTitle: '', wechat: '', qq: '', phone: '', tags: '', notes: '' })

watch(() => form.type, (type) => {
  form.defaultTaxRate = type === '公司' ? String(props.state.taxConfig.defaults.companyIntermediary ?? '') : ''
})

const canSeeTax = computed(() => props.state.role === 'boss')
const visibleIntermediaries = computed(() => props.state.intermediaries.filter(item => !props.state.settings.hideDemo || !item.isDemo))
const roleCounts = computed(() => ({
  upstream: visibleIntermediaries.value.filter(i => i.channelRole === '上游找货同行').length,
  downstream: visibleIntermediaries.value.filter(i => i.channelRole === '下游带客同行').length,
  both: visibleIntermediaries.value.filter(i => !i.channelRole || i.channelRole === '双向合作同行').length
}))

const allContacts = computed(() => props.api.getAllContacts({ hideDemo: Boolean(props.state.settings?.hideDemo) }))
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
    output.push({
      key, deal: first.deal, demandName: relatedDemandName(first.deal),
      entries: [...entries].sort((a, b) => String(a.reportAt).localeCompare(String(b.reportAt)))
    })
  }
  return output
})

const settlementRows = computed(() => allEntries.value.flatMap(entry => {
  const fee = entry.fee || entry
  const nodes = Array.isArray(entry.nodes) && entry.nodes.length
    ? entry.nodes
    : Array.isArray(fee.nodes) && fee.nodes.length
      ? fee.nodes
      : [{ name: '返佣费用', amount: fee.amount ?? fee.value, status: entry.status || '未约定', invoiceStatus: entry.invoiceStatus || '未开' }]
  return nodes.map((node, index) => ({
    key: entry.id + '-' + index,
    intermediaryName: intermediaryName(entry.intermediaryId),
    dealTitle: entry.deal.title,
    deal: entry.deal,
    nodeName: node.name || '返佣费用',
    amount: node.amount ?? node.ratioOrAmount ?? fee.amount ?? fee.value,
    status: node.status || entry.status || '未约定',
    invoiceStatus: node.invoiceStatus || fee.invoiceStatus || fee.invoiceType || '待补',
    plannedAt: node.plannedAt || ''
  }))
}).sort((a, b) => String(a.plannedAt || '').localeCompare(String(b.plannedAt || ''))))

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
function startCreate() { detailItem.value = null; resetForm(); editing.value = true }
function startEdit(item) { detailItem.value = null; resetForm(item); editing.value = true }
function viewDetails(item) { editing.value = false; detailItem.value = item }
function closePanel() { editing.value = false; detailItem.value = null }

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
  if (!window.confirm(`确认删除联系人「${c.name}」？`)) return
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
  if (!window.confirm(`确认删除同行「${item.name}」？此操作不可撤销。`)) return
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
function dealsForIntermediary(id) { return props.state.deals.filter(deal => (deal.intermediaryFees || []).some(entry => entry.intermediaryId === id)) }
function relatedDemandName(deal) { return props.state.demands.find(item => item.id === deal.demandId)?.customerName || '关联需求待补' }
function intermediaryInTransit(id) { return outstandingEntries.value.filter(entry => entry.intermediaryId === id && isPlatformPayer(entry.payer)).reduce((sum, entry) => sum + feeAmount(entry), 0) }
function protectionSummary(id) {
  const values = allEntries.value.filter(entry => entry.intermediaryId === id && entry.protectionDays).map(entry => Number(entry.protectionDays))
  return values.length ? [...new Set(values)].sort((a, b) => b - a).map(value => value + ' 天').join(' / ') : '待约定'
}
function tagList(raw) { return String(raw || '').split(/[,，、]/).map(s => s.trim()).filter(Boolean) }
function reliabilityTone(rel) { return rel === '核心铁杆' ? 'teal' : rel === '一般观察' ? 'amber' : 'gray' }
function channelTone(ch) { return ch === '下游客户' ? 'blue' : ch === '上游机房' ? 'teal' : ch === '调货同行' ? 'purple' : 'amber' }
function channelLed(ch) { return ch === '下游客户' ? 'blue' : ch === '上游机房' ? 'green' : ch === '调货同行' ? 'amber' : 'gray' }
function settlementTone(status) {
  if (['已付清', '已支付', '已收付', '已收款'].includes(status)) return 'teal'
  if (['逾期', '争议', '异常·争议'].includes(status)) return 'red'
  if (['已约定·待支付', '已到期', '部分支付', '部分收款'].includes(status)) return 'amber'
  return 'gray'
}
function isPaid(entry) {
  if (['已付清', '已支付', '已收付', '已收款'].includes(entry.status)) return true
  const fee = entry.fee || entry
  const nodes = [...(entry.nodes || []), ...(fee.nodes || [])]
  return nodes.length > 0 && nodes.every(node => ['已付清', '已支付', '已收付', '已收款'].includes(node.status))
}
function isPlatformPayer(payer) { return payer === '平台' || payer === 'platform' || !payer }
function feeAmount(entry) {
  const fee = entry.fee || entry
  const value = Number(fee.amount ?? fee.value ?? 0)
  if (fee.method === '比例' || fee.method === '比例计费' || fee.method === '阶梯') return 0
  return Number.isFinite(value) ? value : 0
}
function money(value) {
  if (value == null || value === '') return '待补'
  return '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>

<style scoped>
.view-pills { display: inline-flex; padding: 3px; border-radius: 999px; background: var(--surface-tint); border: 1px solid var(--line); }
.v-pill { border: 0; border-radius: 999px; background: transparent; padding: 6px 14px; font-size: .84rem; color: var(--ink-2); font-weight: 500; }
.v-pill.active { background: var(--btn-bg); color: var(--btn-ink); font-weight: 600; }
.intermediary-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 12px; }
.hint { margin-top: 6px; color: var(--ink-3); font-size: .86rem; }
.kpi-warn { border-color: #E5C98E; background: var(--amber-soft); }
.intermediary-table-card { overflow: hidden; }
.intermediary-table { min-width: 960px; }
.intermediary-table td { height: 58px; white-space: normal; }
.tag-wrap { display: flex; flex-wrap: wrap; gap: 4px; }
.contact-ways { display: grid; gap: 2px; }
.deal-link { display: block; max-width: 150px; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.inline-link { padding: 0; border: 0; background: transparent; color: var(--brand); font: inherit; font-size: .88rem; font-weight: 600; cursor: pointer; }
.inline-link:hover { text-decoration: underline; }
.intermediary-bottom { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.conflict-list, .settlements { display: grid; gap: 9px; }
.conflict-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px; border: 1px solid #E5C98E; border-radius: var(--r-sm); background: var(--amber-soft); }
.conflict-copy b { font-size: .86rem; }
.conflict-copy p { margin: 4px 0 0; color: var(--ink-2); font-size: .88rem; }
.compact-empty { padding: 17px; }
.settlement-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; align-items: center; gap: 9px; padding: 8px 0; border-bottom: 1px dashed var(--line-soft); }
.settlement-row:last-of-type { border-bottom: 0; }
.settlement-main b { display: block; overflow: hidden; color: var(--ink); font-size: .88rem; text-overflow: ellipsis; white-space: nowrap; }
.settlement-amount { text-align: right; }
.intermediary-modal { width: min(640px, calc(100% - 32px)); max-height: min(88vh, 820px); overflow: auto; padding: 0; }
.modal-heading { position: sticky; top: 0; z-index: 2; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px dashed var(--line); background: var(--card); }
.modal-heading h2 { margin: 0; color: var(--ink); font-size: 1.08rem; }
.modal-heading p { margin: 4px 0 0; color: var(--ink-2); font-size: .88rem; }
.intermediary-form, .intermediary-detail { padding: 16px 20px; }
.detail-deal-row { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px dashed var(--line-soft); font-size: .82rem; }
@media (max-width: 1100px) { .intermediary-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .intermediary-bottom { grid-template-columns: 1fr; } }
</style>
