<template>
  <section class="page">
    <PageHeader title="货源全表">
      <template #subtitle>
        共 <b>{{ baseResources.length }}</b> 批可调度机房与同行货源
      </template>
      <template #actions>
        <button class="btn" type="button" @click="exportResourcesCsv">导出表格</button>
        <button v-if="state.role === 'boss'" class="btn" type="button" @click="openCatalogEditor">维护型号字典</button>
        <button :class="showForm ? 'btn' : 'btn btn-pri'" type="button" @click="showForm ? cancelForm() : $emit('record', { mode: 'manual', manualTab: 'resource' })">{{ showForm ? '收起编辑' : '+ 新建货源' }}</button>
      </template>
    </PageHeader>

    <section v-if="showCatalogEditor" class="card catalog-editor">
      <div class="card-h"><b>GPU / NPU 型号字典</b><span class="tag amber">本地配置</span></div>
      <div class="card-body">
        <textarea v-model="catalogJson" class="textarea catalog-json" spellcheck="false" aria-label="型号字典 JSON"></textarea>
        <div class="form-actions"><button class="btn" type="button" @click="showCatalogEditor = false">取消</button><button class="btn btn-pri" type="button" @click="saveCatalog">保存型号字典</button></div>
      </div>
    </section>

    <div v-if="showForm" class="card resource-form">
      <div class="card-h">
        <b>{{ editingId ? '编辑货源' : '新建货源（精准 7 项）' }}</b>
        <span class="tag amber">其余硬件细节可折叠选填</span>
      </div>
      <div class="card-body">
        <div v-if="duplicateResources.length" class="banner" style="margin-bottom:10px">
          <div>
            <strong>防重提醒：库里已有相似供应方货源</strong>
            <div class="small" style="margin-top:4px;display:flex;gap:8px;flex-wrap:wrap">
              <button v-for="dup in duplicateResources" :key="dup.id" type="button" class="link-button" @click="locateDuplicateResource(dup.id)">
                {{ dup.title }}（{{ dup.subtitle }} · {{ dup.reason }}）→
              </button>
            </div>
          </div>
        </div>
        <div class="form-grid cols-3">
          <label class="field required">
            <span>1. 机房 / 供应方名称</span>
            <input v-model="form.supplierName" class="input" placeholder="机房公司或上游名称" />
          </label>
          <label class="field">
            <span>货源层级</span>
            <select v-model="form.sourceTier" class="select">
              <option value="一手直签">一手直签</option>
              <option value="核心渠道">核心渠道</option>
              <option value="公开来源待核">公开来源待核</option>
              <option value="同行转介">同行转介</option>
            </select>
          </label>
          <label class="field">
            <span>联系人姓名</span>
            <input v-model="contactInput.name" class="input" placeholder="如：陈工" />
          </label>
          <label class="field">
            <span>联系人微信 / 手机</span>
            <input v-model="contactInput.wechat" class="input" placeholder="如：klmy_chen" />
          </label>

          <label v-if="form.sourceTier === '同行转介'" class="field span-3">
            <span>关联调货同行（记清楚这批货是谁推的）</span>
            <select v-model="form.intermediaryId" class="select">
              <option value="">选择同行 / 渠道</option>
              <option v-for="item in state.intermediaries" :key="item.id" :value="item.id">{{ item.name }}（{{ item.channelRole || item.type }}）</option>
            </select>
          </label>

          <div class="field span-2">
            <span>2. 显卡型号 / 规格（原话）</span>
            <ModelSpecPicker
              v-model="form.modelText"
              :benchmarks="getMergedBenchmarks(state.settings?.specBenchmarks)"
              :cards-per-machine="form.cardsPerMachine"
              placeholder="搜型号或直接输入，如：H200 SXM / 4090 / 昇腾 910B"
              @select="({ spec, cardsPerMachine }) => { if (cardsPerMachine) form.cardsPerMachine = cardsPerMachine; if (spec) { form.category = spec.category || 'GPU'; form.brand = spec.brand || ''; form.productLine = spec.productLine || ''; form.model = spec.model || ''; if (spec.vramGb) form.vram = spec.vramGb + 'G' } }"
            />
          </div>
          <div class="form-grid" style="gap:8px">
            <label class="field"><span>单机卡数</span><input v-model.number="form.cardsPerMachine" type="number" min="0" class="input" /></label>
            <label class="field"><span>可租台数</span><input v-model.number="form.rentableMachines" type="number" min="0" class="input" /></label>
          </div>

          <label class="field span-3">
            <span>3. 机房所在地（默认继承设置）</span>
            <RegionPicker v-model="form.region" />
          </label>
          <label class="field">
            <span>4. 上游底价（元）</span>
            <input v-model.number="quote.amount" type="number" min="0" class="input" placeholder="如 138000" />
          </label>
          <div class="form-grid" style="gap:8px">
            <label class="field"><span>计价单位</span><select v-model="quote.unit" class="select"><option>元 / 台 / 月</option><option>元 / 卡 / 月</option><option>元 / 卡 / 小时</option><option>元 / 柜 / 月</option><option>元 / 一次性</option></select></label>
            <label class="field"><span>发票类型</span><select v-model="quote.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
          </div>

          <label class="field">
            <span>5. 交付状态</span>
            <select v-model="form.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select>
          </label>
          <label class="field">
            <span>跨节点组网</span>
            <select v-model="form.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select>
          </label>
          <div class="field">
            <span>报价有效期</span>
            <DatePicker v-model="quote.validUntil" preset="validity" aria-label="报价有效期" />
          </div>

          <label class="field">
            <span>6. 付款方式</span>
            <select v-model="form.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select>
          </label>
          <label class="field">
            <span>租期要求</span>
            <input v-model="form.rentTerm" class="input" placeholder="如：6个月起" />
          </label>
          <label class="field">
            <span>7. 库存核验方式</span>
            <select v-model="form.stockConfirmMethod" class="select"><option>待确认</option><option>书面材料</option><option>口头确认</option></select>
          </label>

          <div class="form-grid cols-3 span-3" style="padding:8px 10px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px dashed var(--line)">
            <label class="checkline"><input v-model="form.trialSupported" type="checkbox" />支持远程试机</label>
            <label class="checkline"><input v-model="form.siteVisitAllowed" type="checkbox" />允许看机房</label>
            <label class="checkline"><input v-model="form.feeInclusions.electricityIncluded" type="checkbox" />报价含电费</label>
          </div>

          <label class="field span-3">
            <span>配置 / 货源一句话备注</span>
            <input v-model="form.stock.note" class="input" placeholder="如：双路 8468 / 2T 内存 / 30T NVMe / 含基础带宽" />
          </label>
        </div>

        <details class="spec-details">
          <summary>展开完整硬件与商务参数（品牌、精确芯片级联、CPU/内存/存储、税率、库存日期）</summary>
          <div class="form-grid cols-3" style="margin-top:8px">
            <label class="field"><span>归属类型</span><select v-model="form.ownership" class="select"><option>待确认</option><option>自营</option><option>代理</option><option>园区运营</option></select></label>
            <label class="field"><span>服务类型</span><select v-model="form.serviceType" class="select"><option v-for="t in SERVICE_TYPES" :key="t">{{ t }}</option></select></label>
            <label class="field"><span>整机品牌</span><select v-model="form.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
            <label class="field"><span>签约主体</span><input v-model="form.contractEntity" class="input" placeholder="主体待补" /></label>
            <label class="field"><span>最小起租</span><input v-model="form.minRentalUnit" class="input" placeholder="如 1 台" /></label>
            <label class="field"><span>资源状态</span><select v-model="form.listingStatus" class="select"><option>上架</option><option>下架</option><option>暂不可用</option></select></label>
            <label class="field"><span>CPU</span><input v-model="form.machineSpec.cpu" class="input" /></label>
            <label class="field"><span>内存</span><input v-model="form.machineSpec.memory" class="input" /></label>
            <label class="field"><span>存储</span><input v-model="form.machineSpec.storage" class="input" /></label>
            <label class="field"><span>节点内互联</span><select v-model="form.machineSpec.interconnect" class="select"><option value="">待补</option><option>NVLink</option><option>HCCS</option><option>PCIe</option><option>其他</option></select></label>
            <label class="field"><span>跨节点带宽</span><input v-model="form.machineSpec.bandwidth" class="input" placeholder="如 8×400G IB" /></label>
            <div class="field"><span>库存确认日期</span><DatePicker v-model="form.stock.confirmedAt" preset="record" aria-label="库存确认日期" /></div>
          </div>
          <div class="cascade" style="margin-top:10px">
            <label class="field"><span>类别</span><select v-model="form.category" class="select" @change="changeCategory"><option value="GPU">GPU</option><option value="NPU">NPU</option></select></label>
            <label class="field"><span>芯片品牌</span><select v-model="form.brand" class="select" @change="changeBrand"><option value="">选择品牌</option><option v-for="brand in brands" :key="brand">{{ brand }}</option></select></label>
            <label class="field"><span>系列</span><select v-model="form.productLine" class="select" @change="changeLine"><option value="">选择系列</option><option v-for="line in lines" :key="line">{{ line }}</option></select></label>
            <label class="field"><span>具体型号</span><select v-model="form.model" class="select" @change="onModel"><option value="">选择型号</option><option v-for="model in models" :key="model">{{ model }}</option><option value="其他">其他</option></select></label>
            <label class="field"><span>显存</span><input v-model="form.vram" class="input" placeholder="如 141G" /></label>
          </div>
          <div class="form-grid cols-4" style="margin-top:10px">
            <label class="field"><span>直供 / 转手</span><select v-model="form.supplierCredit.supplyChain" class="select"><option>待确认</option><option>一手直供</option><option>二级代理</option><option>多手转手</option></select></label>
            <label class="field"><span>试机通过率</span><select v-model="form.supplierCredit.pocPassRate" class="select"><option>待确认</option><option>高（一次性通过）</option><option>中（偶发调优）</option><option>低（多次异常）</option></select></label>
            <label class="field"><span>交付准时度</span><select v-model="form.supplierCredit.deliveryPunctuality" class="select"><option>待确认</option><option>准时交付</option><option>轻微延期</option><option>经常延期</option></select></label>
            <label class="field"><span>开票配合度</span><select v-model="form.supplierCredit.invoiceCooperation" class="select"><option>待确认</option><option>配合顺畅</option><option>需催促</option><option>不配合</option></select></label>
          </div>
        </details>

        <div class="form-actions">
          <button class="btn" type="button" @click="cancelForm">取消</button>
          <button class="btn btn-pri" type="button" @click="saveResource('review')">保存货源</button>
        </div>
      </div>
    </div>

    <section class="card">
      <div class="quick-view-bar" role="tablist" aria-label="货源快捷视图">
        <button :class="['qv-pill', { active: quickView === 'all' }]" type="button" @click="quickView = 'all'">全部 <span class="qv-count">{{ quickCounts.all }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'spot' }]" type="button" @click="quickView = 'spot'">现货可租 <span class="qv-count">{{ quickCounts.spot }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'valid_quote' }]" type="button" @click="quickView = 'valid_quote'">有效报价 <span class="qv-count">{{ quickCounts.valid_quote }}</span></button>
        <button :class="['qv-pill', { active: quickView === 'high_credit' }]" type="button" @click="quickView = 'high_credit'">高信用 <span class="qv-count">{{ quickCounts.high_credit }}</span></button>
      </div>
      <div class="toolbar">
        <input v-model="query" class="input" style="width:220px" placeholder="搜索供应方、型号、地域" />
        <select v-model="categoryFilter" class="select"><option value="">GPU / NPU 全部</option><option>GPU</option><option>NPU</option></select>
        <select v-model="stockFilter" class="select"><option value="">全部库存状态</option><option>可租</option><option>待确认</option><option>建议复核</option><option>已过期</option><option>暂不可用</option></select>
        <select v-model="verifiedFilter" class="select"><option value="">全部核验状态</option><option>已书面核验</option><option>待书面材料</option><option>待核验</option><option>过期·暂不可用</option></select>
        <button
          v-if="expiringSoonResources.length"
          class="btn btn-sm"
          type="button"
          title="将所有已过期或 7 天内即将到期的货源批量顺延 7 天有效期"
          @click="batchRenewExpiringSoon"
        >批量续期 7 天 ({{ expiringSoonResources.length }})</button>
        <span class="toolbar-spacer"></span>
        <span class="muted small">{{ filtered.length }} 批货源</span>
      </div>
      <div v-if="selectedIds.length" class="batch-bar">
        <span class="small">已选 <b>{{ selectedIds.length }}</b> 批货源</span>
        <div class="batch-bar-ops">
          <button class="btn btn-sm" type="button" @click="batchRenewSelected">所选顺延 7 天</button>
          <button
            class="btn btn-sm btn-pri"
            type="button"
            :disabled="selectedIds.length < 2 || selectedIds.length > 4"
            :title="selectedIds.length < 2 ? '请勾选 2~4 批货源生成脱敏对比长图' : selectedIds.length > 4 ? '单张对比长图最多支持 4 批货源' : '一键生成脱敏多节点微信高清对比长图'"
            @click="openNodeComparePoster"
          >生成多节点对比长图 ({{ selectedIds.length }}/4)</button>
          <button class="link-button small" type="button" @click="selectedIds = []">取消选择</button>
        </div>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th style="width:36px;text-align:center"><input type="checkbox" aria-label="全选当前列表货源" :checked="allFilteredSelected" @change="toggleSelectAllFiltered" /></th><th style="width:20%">供应方 / 来源</th><th style="width:16%">卡型与规模</th><th style="width:11%">组网 / 交付</th><th style="width:16%">上游底价 / 有效期</th><th style="width:9%">库存状态</th><th style="width:10%">核验状态</th><th style="width:176px;text-align:right">操作</th></tr></thead>
        <tbody>
          <tr v-for="(resource, rIdx) in filtered" :key="resource.id" :class="{ demo: resource.isDemo }" :style="isQuoteExpired(resource) ? 'opacity:0.72;background:var(--surface-soft)' : ''" style="cursor:pointer" @click="detailResource = resource">
            <td style="text-align:center" @click.stop>
              <input type="checkbox" :aria-label="`选择 ${resource.supplierName}`" :checked="selectedIds.includes(resource.id)" @change="toggleSelectOne(resource.id)" />
            </td>
            <td>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0">
                <span class="row-title" style="flex:0 1 auto" :title="resource.supplierName">{{ resource.supplierName }}</span>
                <button v-if="resource.supplierName" class="link-button" type="button" style="font-size:0.8rem;flex-shrink:0" @click.stop="$emit('open-profile', { company: resource.supplierName })">全貌</button>
              </div>
              <span class="row-sub" :title="regionText(resource.region) || '地域待补'">{{ sourceTierLabel(resource) }} · {{ shortRegion(resource.region) || '地域待补' }}</span>
              <div v-if="creditSummary(resource)" class="small muted row-ellipsis" style="margin-top:2px" :title="creditSummary(resource)">{{ creditSummary(resource) }}</div>
            </td>
            <td>
              <span class="row-title" :title="displayModel(resource)">{{ displayModel(resource) }}</span>
              <span class="row-sub">{{ resource.rentableMachines || 0 }} 台（{{ resource.cardsPerMachine || 8 }} 卡/台）</span>
            </td>
            <td>
              <span>{{ resource.clusterNetwork && resource.clusterNetwork !== '待确认' ? resource.clusterNetwork.split('（')[0] : '组网待补' }}</span>
              <span class="row-sub">{{ resource.deliveryMode || '交付待补' }}</span>
            </td>
            <td>
              <span v-if="state.role === 'boss'" class="num">{{ currentQuote(resource)?.amount ? money(currentQuote(resource).amount) + ' ' + currentQuote(resource).unit : '待报价' }}</span>
              <span v-else class="small muted">底价已隐藏（演示模式）</span>
              <span v-if="isQuoteExpired(resource)" class="tag red" style="margin-left:4px">需重新核价</span>
              <span v-if="Number(resource.renewCount) >= 2" class="tag amber" style="margin-left:4px">已续 {{ resource.renewCount }} 次</span>
              <span class="row-sub">{{ currentQuote(resource)?.validUntil ? '有效至 ' + currentQuote(resource).validUntil : '有效期待补' }}</span>
            </td>
            <td class="status-cell"><span :class="['tag', stockClass(resource.stockStatus)]">{{ resource.stockStatus || '待确认' }}</span></td>
            <td class="status-cell"><span :class="['tag', verifiedClass(resource.verifiedStatus)]">{{ resource.verifiedStatus || '待核验' }}</span></td>
            <td class="actions-cell" @click.stop>
              <div class="row-ops">
                <button class="act-pill" type="button" @click="openQuoteFor(resource)">报价图</button>
                <button class="act-link" type="button" @click="editResource(resource)">编辑</button>
                <div class="row-more-wrap">
                  <button
                    class="act-more-btn"
                    type="button"
                    aria-label="更多操作"
                    :aria-expanded="openMenuResource?.id === resource.id"
                    @click.stop="toggleRowMenu(resource, $event)"
                  >···</button>
                </div>
              </div>
            </td>
          </tr>
          <tr v-if="!filtered.length">
            <td colspan="8" class="empty">
              <strong>没有符合条件的货源</strong>
              <div>{{ hasActiveFilters ? '可重置筛选条件查看全部货源，或点右上角新建货源。' : '点击右上角新建货源或粘贴参数表自动录单。' }}</div>
              <button v-if="hasActiveFilters" class="btn btn-sm" type="button" style="margin-top:10px" @click="resetFilters">一键重置筛选</button>
            </td>
          </tr>
        </tbody>
      </table></div>
    </section>

    <ResourceDetailDrawer v-if="detailResource" :resource="detailResource" :state="state" :api="api" :is-boss="state.role === 'boss'" @close="detailResource = null" @edit="r => { detailResource = null; editResource(r) }" @deleted="detailResource = null" @open-profile="$emit('open-profile', $event)" @notify="$emit('notify', $event)" />

    <CustomerQuoteModal
      v-if="quoteTarget"
      :resource="quoteTarget"
      :initial-price="currentQuote(quoteTarget)?.amount || ''"
      :initial-unit="currentQuote(quoteTarget)?.unit || '元 / 台 / 月'"
      :initial-invoice="currentQuote(quoteTarget)?.invoiceType || quoteTarget.invoiceType || '专票'"
      :initial-valid-until="currentQuote(quoteTarget)?.validUntil || ''"
      @close="quoteTarget = null"
      @notify="$emit('notify', $event)"
    />

    <ComparePosterModal
      :open="showComparePoster"
      :spec="comparePosterSpec"
      filename-prefix="多节点算力对比单"
      @close="showComparePoster = false"
      @notify="$emit('notify', $event)"
    />

    <RenewConfirmModal
      :open="Boolean(renewTarget)"
      :resource="renewTarget"
      @close="renewTarget = null"
      @confirm="confirmRenew7Days"
    />

    <Teleport to="body">
      <div v-if="openMenuResource" class="row-more-menu" :style="menuStyle" @click.stop>
        <button class="menu-item" type="button" @click="goXhsForResource(openMenuResource); closeRowMenu()">生成小红书宣传图 →</button>
        <button class="menu-item" type="button" @click="goAiCampaignForResource(openMenuResource); closeRowMenu()">派 AI 找同机型买家 →</button>
        <div class="menu-divider"></div>
        <button class="menu-item" type="button" @click="renew7Days(openMenuResource); closeRowMenu()">续期 7 天</button>
        <div class="menu-divider"></div>
        <template v-if="confirmDeleteId !== openMenuResource.id">
          <button class="menu-item danger" type="button" @click="confirmDeleteId = openMenuResource.id">删除货源</button>
        </template>
        <div v-else class="menu-confirm">
          <span class="menu-confirm-tip">确认永久删除？</span>
          <div class="menu-confirm-btns">
            <button class="btn btn-sm" type="button" @click="confirmDeleteId = ''">取消</button>
            <button class="btn btn-sm btn-danger" type="button" @click="confirmRemoveResource(openMenuResource)">确认</button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DEFAULT_MODEL_CATALOG, SERVICE_TYPES, SERVER_BRANDS, PAYMENT_METHODS, DELIVERY_MODES, CLUSTER_NETWORK_TYPES, formatRegionDisplay, getMergedBenchmarks, extractCanonicalModelFamily } from '../data.js'
import RegionPicker from '../components/RegionPicker.vue'
import PageHeader from '../components/PageHeader.vue'
import ResourceDetailDrawer from '../components/ResourceDetailDrawer.vue'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'
import ComparePosterModal from '../components/ComparePosterModal.vue'
import RenewConfirmModal from '../components/RenewConfirmModal.vue'
import DatePicker from '../components/DatePicker.vue'
import ModelSpecPicker from '../components/ModelSpecPicker.vue'
import { buildResourcesCsv, triggerCsvDownload } from '../store/export-csv.js'
import { buildDesensitizedNodeCompareSpec } from '../store/compare-canvas.js'

const props = defineProps({ state: { type: Object, required: true }, api: { type: Object, required: true }, selectedId: { type: String, default: '' } })
const emit = defineEmits(['notify', 'record', 'open-profile'])

const route = useRoute()
const router = useRouter()

function goXhsForResource(res) {
  if (!res?.id) return
  router.push({ path: '/fishpond', query: { tab: 'xhs', sourceId: res.id } })
}

function goAiCampaignForResource(res) {
  if (!res?.id) return
  router.push({ path: '/fishpond', query: { campaignResourceId: res.id } })
}

function goSearchBuyerForResource(res) {
  const kw = extractCanonicalModelFamily(`${res?.model || ''} ${res?.modelText || ''} ${res?.customModel || ''}`) || String(res?.model || res?.modelText || '').trim().split(/\s+/)[0] || ''
  router.push({ path: '/fishpond', query: kw ? { kw } : {} })
}
const MODEL_CHIPS = ['H200 SXM 8卡', 'H100 SXM 8卡', 'H800 SXM 8卡', 'A100 80G 8卡', 'RTX 4090 8卡', '昇腾 910B 64G']
const showForm = ref(false), editingId = ref(''), detailResource = ref(null), quoteTarget = ref(null), renewTarget = ref(null)
const query = ref(''), categoryFilter = ref(''), stockFilter = ref(''), verifiedFilter = ref(''), quickView = ref('all')
const showCatalogEditor = ref(false), catalogJson = ref('')
const contactInput = reactive({ name: '', phone: '', wechat: '' })
const form = reactive(makeEmpty()), quote = reactive({ amount: null, unit: '元 / 台 / 月', priceMode: '含税', taxRate: 13, invoiceType: '待补', sourceType: '人工确认', validUntil: '' })
const duplicateResources = computed(() => (showForm.value && props.api.findDuplicateRecords)
  ? props.api.findDuplicateRecords('resource', form, { excludeId: editingId.value, hideDemo: Boolean(props.state.settings?.hideDemo) })
  : [])
function locateDuplicateResource(id) {
  const found = props.state.resources.find(r => r.id === id)
  if (found) detailResource.value = found
}

watch([() => props.selectedId, () => route.query.edit], ([id, editQuery]) => {
  const editId = editQuery ? String(editQuery) : (String(id || '').startsWith('edit:') ? String(id).slice(5) : '')
  if (editId) {
    const found = props.state.resources.find(r => r.id === editId)
    if (found) editResource(found)
    return
  }
  if (id === '__new__') {
    cancelForm()
    showForm.value = true
  } else if (id) {
    const found = props.state.resources.find(r => r.id === id)
    if (found) detailResource.value = found
  }
}, { immediate: true })

const cloneJson = value => JSON.parse(JSON.stringify(value))
const catalog = computed(() => props.state.settings?.modelCatalog || DEFAULT_MODEL_CATALOG)
const brands = computed(() => Object.keys(catalog.value[form.category] || {}))
const lines = computed(() => Object.keys(catalog.value[form.category]?.[form.brand] || {}))
const models = computed(() => catalog.value[form.category]?.[form.brand]?.[form.productLine] || [])
const baseResources = computed(() => props.state.resources.filter(r => !props.state.settings?.hideDemo || !r.isDemo))
function isSpotAvailable(r) {
  return (r.listingStatus || '上架') === '上架' && String(r.deliveryMode || '').includes('现货') && r.stockStatus !== '已过期' && r.stockStatus !== '暂不可用'
}
function hasValidQuote(r) {
  const q = currentQuote(r)
  return Boolean(q?.amount && q.status !== '已过期')
}
function isHighCredit(r) {
  const c = r.supplierCredit || {}
  return c.supplyChain === '一手直供' || String(c.pocPassRate || '').includes('高') || c.deliveryPunctuality === '准时交付'
}
const quickCounts = computed(() => ({
  all: baseResources.value.length,
  spot: baseResources.value.filter(isSpotAvailable).length,
  valid_quote: baseResources.value.filter(hasValidQuote).length,
  high_credit: baseResources.value.filter(isHighCredit).length
}))
const filtered = computed(() => baseResources.value.filter(r => {
  if (quickView.value === 'spot' && !isSpotAvailable(r)) return false
  if (quickView.value === 'valid_quote' && !hasValidQuote(r)) return false
  if (quickView.value === 'high_credit' && !isHighCredit(r)) return false
  const text = [r.supplierName, r.model, r.modelText, r.customModel, r.machineBrand, r.machineBrandCustom, regionText(r.region), r.brand].join(' ').toLowerCase()
  return (!query.value || text.includes(query.value.toLowerCase())) && (!categoryFilter.value || r.category === categoryFilter.value) && (!stockFilter.value || r.stockStatus === stockFilter.value) && (!verifiedFilter.value || r.verifiedStatus === verifiedFilter.value)
}))

function makeEmpty() {
  return {
    supplierName: '', sourceTier: '一手直签', intermediaryId: '', ownership: '待确认', serviceType: '服务器租赁',
    machineBrand: '', machineBrandCustom: '', modelText: '', category: 'GPU', brand: '', productLine: '', model: '', customModel: '',
    replacementModels: [], vram: '', cardsPerMachine: 8, machineSpec: { cpu: '', memory: '', storage: '', bandwidth: '', interconnect: '' },
    rentableMachines: 0, rentableCards: 0, minRentalUnit: '', rentTerm: '', availableFrom: '', region: props.state.settings?.defaultRegion || '',
    listingStatus: '上架', stock: { qty: 0, confirmedAt: '', validUntil: '', note: '', status: '' }, stockConfirmMethod: '待确认',
    contractEntity: '', invoiceType: '待补', taxRate: 13, trialSupported: false, siteVisitAllowed: false, paymentMethod: '待确认',
    deliveryMode: '待确认', clusterNetwork: '待确认', feeInclusions: { electricityIncluded: false, bandwidthIncluded: false, idleNoCharge: false, note: '' },
    supplierCredit: { supplyChain: '待确认', pocPassRate: '待确认', deliveryPunctuality: '待确认', invoiceCooperation: '待确认' },
    verifiedStatus: '待核验', isDemo: false
  }
}
const autoCards = computed(() => Math.max(0, (Number(form.rentableMachines) || 0) * (Number(form.cardsPerMachine) || 0)))
function vramFromModel(model) { const m = String(model || '').match(/(\d+(?:\.\d+)?)\s*G\b/i); return m ? m[1] + 'G' : '' }
function changeCategory() { form.brand = ''; form.productLine = ''; form.model = ''; form.customModel = ''; form.vram = '' }
function changeBrand() { form.productLine = ''; form.model = ''; form.customModel = ''; form.vram = '' }
function changeLine() { form.model = ''; form.customModel = ''; form.vram = '' }
function onModel() { if (form.model === '其他') { form.customModel = ''; form.vram = '' } else { const v = vramFromModel(form.model); if (v) form.vram = v } }
function regionText(region) { return formatRegionDisplay(region, ' / ') }

function editResource(resource) {
  Object.assign(form, cloneJson({ ...makeEmpty(), ...resource, region: resource.region || '', machineSpec: { ...makeEmpty().machineSpec, ...resource.machineSpec }, stock: { ...makeEmpty().stock, ...resource.stock }, feeInclusions: { ...makeEmpty().feeInclusions, ...resource.feeInclusions }, supplierCredit: { ...makeEmpty().supplierCredit, ...resource.supplierCredit } }))
  Object.assign(contactInput, { name: resource.contacts?.[0]?.name || '', phone: resource.contacts?.[0]?.phone || '', wechat: resource.contacts?.[0]?.wechat || '' })
  editingId.value = resource.id
  const latest = [...(resource.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代') || {}
  Object.assign(quote, { amount: null, unit: '元 / 台 / 月', priceMode: '含税', taxRate: 13, invoiceType: '待补', sourceType: '人工确认', validUntil: '', ...latest })
  showForm.value = true
}
function cancelForm() {
  showForm.value = false; editingId.value = ''; Object.assign(form, makeEmpty())
  Object.assign(contactInput, { name: '', phone: '', wechat: '' })
  Object.assign(quote, { amount: null, unit: '元 / 台 / 月', priceMode: '含税', taxRate: 13, invoiceType: '待补', sourceType: '人工确认', validUntil: '' })
}
function openCatalogEditor() { catalogJson.value = JSON.stringify(catalog.value, null, 2); showCatalogEditor.value = true }
function saveCatalog() {
  try {
    props.api.saveModelCatalog(JSON.parse(catalogJson.value))
    showCatalogEditor.value = false
    emit('notify', 'GPU / NPU 型号字典已保存')
  } catch (error) {
    emit('notify', error instanceof SyntaxError ? 'JSON 格式无效，请检查逗号与括号。' : error.message || '型号字典保存失败')
  }
}
async function saveResource() {
  if (!form.supplierName.trim()) { emit('notify', '请填写机房 / 供应方名称'); return }
  try {
    const val = cloneJson(form)
    val.rentableCards = autoCards.value
    if (!val.stock.qty && val.rentableMachines) val.stock.qty = val.rentableMachines
    val.quotes = cloneJson(props.state.resources.find(r => r.id === editingId.value)?.quotes || [])
    const c = { name: contactInput.name.trim(), phone: contactInput.phone.trim(), wechat: contactInput.wechat.trim() }
    if (c.name || c.phone || c.wechat) {
      if (!c.name) c.name = '对接人'
      const rest = (val.contacts || []).slice(1)
      val.contacts = [c, ...rest]
    }
    if (props.state.role !== 'boss') delete val.taxRate
    const latest = [...val.quotes].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代')
    const quoteChanged = Number(quote.amount) > 0 && (!latest || Number(latest.amount) !== Number(quote.amount) || latest.unit !== quote.unit || latest.priceMode !== quote.priceMode || latest.invoiceType !== quote.invoiceType || (latest.validUntil || '') !== (quote.validUntil || '') || (latest.sourceType || '') !== (quote.sourceType || '') || (latest.taxRate ?? null) !== (quote.taxRate ?? null) || (latest.changeReason || '') !== (quote.changeReason || ''))
    if (quoteChanged) {
      const nowIso = new Date().toISOString()
      val.quotes.forEach(q => { if (!q.supersededAt && q.status !== '已过期') { q.status = '已被新版本取代'; q.supersededAt = nowIso } })
      const maxVer = val.quotes.reduce((m, q) => Math.max(m, Number(q.version) || 0), 0)
      const savedQuote = { ...cloneJson(quote), id: props.api.makeId('quote_'), version: maxVer + 1, status: '草稿', createdAt: nowIso }
      if (props.state.role !== 'boss') delete savedQuote.taxRate
      val.quotes.push(savedQuote)
      if (quote.invoiceType && quote.invoiceType !== '待补') val.invoiceType = quote.invoiceType
    }
    props.api.saveResource(editingId.value ? { ...val, id: editingId.value } : val)
    cancelForm()
    emit('notify', '货源已保存')
  } catch (error) {
    emit('notify', error.message || '保存失败，请重试')
  }
}
const openMenuResource = ref(null)
const confirmDeleteId = ref('')
const menuStyle = ref({})
function toggleRowMenu(resource, event) {
  if (openMenuResource.value?.id === resource.id) {
    closeRowMenu()
    return
  }
  const rect = event?.currentTarget?.getBoundingClientRect()
  if (rect) {
    const right = Math.max(12, window.innerWidth - rect.right)
    const openUp = window.innerHeight - rect.bottom < 160
    menuStyle.value = openUp
      ? { position: 'fixed', zIndex: 110, right: `${right}px`, bottom: `${window.innerHeight - rect.top + 4}px` }
      : { position: 'fixed', zIndex: 110, right: `${right}px`, top: `${rect.bottom + 4}px` }
  }
  openMenuResource.value = resource
  confirmDeleteId.value = ''
}
function closeRowMenu() {
  openMenuResource.value = null
  confirmDeleteId.value = ''
}
function onDocClick() {
  if (openMenuResource.value) closeRowMenu()
}
function onKeydown(e) {
  if (e.key === 'Escape' && openMenuResource.value) closeRowMenu()
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', closeRowMenu, true)
  window.addEventListener('resize', closeRowMenu)
})
onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', closeRowMenu, true)
  window.removeEventListener('resize', closeRowMenu)
})

function openQuoteFor(resource) { quoteTarget.value = resource }
const selectedIds = ref([])
const showComparePoster = ref(false)
const comparePosterSpec = ref(null)

const expiringSoonResources = computed(() => {
  const cutoff = new Date(Date.now() + 8 * 3600 * 1000 + 7 * 86_400_000).toISOString().slice(0, 10)
  return baseResources.value.filter(r => {
    if (r.listingStatus === '下架') return false
    const q = currentQuote(r)
    if (r.stockStatus === '已过期' || r.stockStatus === '建议复核') return true
    if (q?.validUntil && q.validUntil <= cutoff) return true
    return false
  })
})

const allFilteredSelected = computed(() => filtered.value.length > 0 && filtered.value.every(r => selectedIds.value.includes(r.id)))

function toggleSelectOne(id) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter(x => x !== id)
  } else {
    selectedIds.value = [...selectedIds.value, id]
  }
}

function toggleSelectAllFiltered() {
  if (allFilteredSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = filtered.value.map(r => r.id)
  }
}

function isWrittenVerifiedResource(r) {
  return Boolean(r && (r.stockConfirmMethod === '书面材料' || r.stock?.sourceType === '书面证明' || r.verifiedStatus === '已书面核验'))
}

function batchRenewExpiringSoon() {
  const targets = expiringSoonResources.value
  if (!targets.length) return
  let okCount = 0
  let skippedCount = 0
  targets.forEach(r => {
    if (!isWrittenVerifiedResource(r)) {
      skippedCount += 1
      return
    }
    try {
      props.api.renewResourceValidity(r.id, 7, { basis: '书面材料' })
      okCount += 1
    } catch {
      skippedCount += 1
    }
  })
  emit('notify', skippedCount > 0
    ? `已批量续期 ${okCount} 批（已书面确认），跳过 ${skippedCount} 批（未书面确认，需逐条核实）`
    : `已批量将 ${okCount} 批临期/过期货源有效期顺延 7 天`)
}

function batchRenewSelected() {
  if (!selectedIds.value.length) return
  let okCount = 0
  let skippedCount = 0
  selectedIds.value.forEach(id => {
    const r = props.state.resources.find(item => item.id === id)
    if (!isWrittenVerifiedResource(r)) {
      skippedCount += 1
      return
    }
    try {
      props.api.renewResourceValidity(id, 7, { basis: '书面材料' })
      okCount += 1
    } catch {
      skippedCount += 1
    }
  })
  selectedIds.value = []
  emit('notify', skippedCount > 0
    ? `所选货源成功续期 ${okCount} 批，跳过 ${skippedCount} 批（未书面确认，需逐条核实）`
    : `已批量将所选 ${okCount} 批货源有效期顺延 7 天`)
}

function openNodeComparePoster() {
  const picked = baseResources.value.filter(r => selectedIds.value.includes(r.id)).slice(0, 4)
  if (picked.length < 2) {
    emit('notify', '请至少勾选 2 批货源生成多节点对比长图')
    return
  }
  comparePosterSpec.value = buildDesensitizedNodeCompareSpec(picked)
  showComparePoster.value = true
}

function exportResourcesCsv() {
  const csv = buildResourcesCsv(filtered.value, { role: props.state.role })
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  triggerCsvDownload(csv, `货源台账-${today}.csv`)
  emit('notify', props.state.role === 'boss' ? `已导出 ${filtered.value.length} 批货源表格 (.csv)` : `已导出脱敏货源表格 (.csv)`)
}

function renew7Days(resource) {
  renewTarget.value = resource
}
function confirmRenew7Days(basis) {
  if (!renewTarget.value) return
  const resource = renewTarget.value
  try {
    props.api.renewResourceValidity(resource.id, 7, { basis })
    renewTarget.value = null
    emit('notify', `已按「${basis}」将「${resource.supplierName}」有效期顺延 7 天`)
  } catch (error) {
    emit('notify', error.message || '续期失败')
  }
}
function confirmRemoveResource(resource) {
  try {
    props.api.deleteResource(resource.id)
    closeRowMenu()
    emit('notify', '货源已删除')
  } catch (error) {
    emit('notify', error.message || '删除失败')
  }
}
function sourceTierLabel(r) {
  if (r.sourceTier === '同行转介' && r.intermediaryId) {
    const name = props.state.intermediaries.find(i => i.id === r.intermediaryId)?.name
    if (name) return `同行 · ${name}`
  }
  if (r.sourceTier) return r.sourceTier
  if (r.ownership === '待确认' || r.stock?.sourceType === '公开来源（待核验）') return '公开来源待核'
  if (r.ownership === '渠道代维') return '核心渠道'
  return '一手直签'
}
const hasActiveFilters = computed(() => Boolean(query.value.trim() || categoryFilter.value || stockFilter.value || verifiedFilter.value || quickView.value !== 'all'))
function resetFilters() {
  query.value = ''
  categoryFilter.value = ''
  stockFilter.value = ''
  verifiedFilter.value = ''
  quickView.value = 'all'
}
function shortRegion(value) {
  const full = formatRegionDisplay(value, '·')
  if (!full) return ''
  return full
    .split('·')
    .map(s => s.trim().replace(/(?:维吾尔|壮族|回族)?自治区$|特别行政区$|[省市]$/, ''))
    .filter(Boolean)
    .join('·')
}
function displayModel(r) { return r.modelText || (r.model === '其他' ? (r.customModel || '其他型号') : r.model) || '型号待补' }
function currentQuote(r) { return [...(r.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代') || r.quotes?.[r.quotes.length - 1] }
function isQuoteExpired(r) { return currentQuote(r)?.status === '已过期' }
function creditSummary(r) {
  const c = r.supplierCredit
  if (!c) return ''
  return [c.supplyChain, c.pocPassRate, c.deliveryPunctuality, c.invoiceCooperation].filter(v => v && v !== '待确认').join(' · ')
}
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) }
function stockClass(s) { return s === '可租' ? 'teal' : s === '已过期' || s === '暂不可用' ? 'red' : 'amber' }
function verifiedClass(s) { return s === '已书面核验' ? 'teal' : s === '过期·暂不可用' ? 'red' : s === '待书面材料' ? 'amber' : 'gray' }
</script>

<style scoped>
.batch-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 8px 14px; background: #EFF7F9; border-bottom: 1px solid #CEE2EA;
}
.batch-bar-ops { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.resource-form, .catalog-editor { margin-bottom: 13px; }
.catalog-json { min-height: 250px; font-family: var(--font-mono); white-space: pre; overflow: auto; }
.quick-chips { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 5px; }
.chip-btn { border: 1px solid var(--line); border-radius: 6px; background: var(--surface-soft); padding: 3px 9px; font-size: .84rem; color: var(--ink-2); }
.chip-btn:hover { border-color: var(--brand); color: var(--brand-ink); background: var(--brand-soft); }
.spec-details { margin: 12px 0 0; border: 1px dashed var(--line); border-radius: var(--r-sm); padding: 8px 12px; background: var(--surface-soft); }
.spec-details summary { cursor: pointer; color: var(--ink-2); font-size: .84rem; font-weight: 500; }
.spec-details[open] summary { margin-bottom: 8px; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.row-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions-cell { white-space: nowrap; text-align: right; overflow: visible !important; }
.row-ops { display: inline-flex; align-items: center; justify-content: flex-end; gap: 5px; flex-wrap: nowrap; }
.act-pill {
  padding: 4px 8px; border-radius: 6px; border: 1px solid #D3E0E5; background: #FFFFFF;
  color: var(--ink); font-size: 0.78rem; font-weight: 500; white-space: nowrap;
  transition: border-color 0.14s, background 0.14s, color 0.14s;
}
.act-pill:hover { border-color: var(--brand); color: var(--brand); background: #F2F8FA; }
.act-ai-hunt { border-color: #A7D7C5; background: #ECFDF5; color: #0F6E51; font-weight: 600; }
.act-ai-hunt:hover { border-color: #0F6E51; background: #D1FAE5; color: #065F46; }
.act-link {
  border: 0; background: transparent; padding: 4px 4px;
  color: var(--brand); font-size: 0.82rem; font-weight: 500; white-space: nowrap;
}
.act-link:hover { text-decoration: underline; }
.row-more-wrap { position: relative; display: inline-flex; }
.act-more-btn {
  width: 28px; height: 26px; border-radius: 6px; border: 1px solid transparent;
  background: transparent; color: var(--ink-3); font-weight: 700; letter-spacing: 0.5px;
  display: grid; place-items: center;
}
.act-more-btn:hover, .act-more-btn[aria-expanded="true"] {
  background: var(--surface-soft); border-color: var(--line); color: var(--ink);
}
.row-more-menu {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 40;
  min-width: 148px; padding: 5px; border-radius: 10px;
  background: #FFFFFF; border: 1px solid var(--line);
  box-shadow: 0 10px 26px rgba(15, 31, 38, 0.14);
  display: grid; gap: 2px; text-align: left;
}
.row-more-menu.up { top: auto; bottom: calc(100% + 4px); }
.menu-item {
  width: 100%; border: 0; background: transparent; border-radius: 6px;
  padding: 7px 10px; font-size: 0.82rem; color: var(--ink); text-align: left;
}
.menu-item:hover { background: var(--surface-soft); }
.menu-item.danger { color: #C43427; }
.menu-item.danger:hover { background: #FDECE9; }
.menu-divider { height: 1px; background: var(--line-soft); margin: 3px 4px; }
.menu-confirm { padding: 6px 8px; display: grid; gap: 6px; }
.menu-confirm-tip { font-size: 0.78rem; color: #C43427; font-weight: 600; }
.menu-confirm-btns { display: flex; justify-content: flex-end; gap: 6px; }
</style>
