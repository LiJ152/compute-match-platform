<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="resource-detail-title">
      <div class="drawer-head">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 id="resource-detail-title">{{ resource.supplierName || '未命名供应方' }}</h2>
            <span class="role-solid-badge role-upstream">上游机房</span>
            <span class="tag" :class="resource.stockStatus === '可租' ? 'teal' : resource.stockStatus === '已过期' ? 'red' : 'amber'">{{ resource.stockStatus || '待确认' }}</span>
          </div>
          <span class="muted small">{{ resource.serviceType || '服务类型待补' }} · {{ resource.sourceTier || '一手直签' }}</span>
        </div>
        <div class="actions" style="flex-shrink:0">
          <button class="btn btn-sm btn-orange" @click="showCustomerQuote = true">生成报价图</button>
          <button v-if="api.renewResourceValidity" class="btn btn-sm" @click="renew7Days">续期7天</button>
          <button class="btn btn-sm btn-pri" @click="$emit('edit', resource)">编辑</button>
          <button class="drawer-close" aria-label="关闭" @click="$emit('close')">×</button>
        </div>
      </div>

      <div class="drawer-body" style="display:grid;gap:14px">
        <!-- 顶部核心结论卡：第一眼看清报价、规格、联系人 -->
        <section class="hero-summary-card upstream">
          <div class="hero-summary-top">
            <div>
              <div class="small muted">最新底价</div>
              <div class="hero-price num" :class="{ expired: latestQuote?.status === '已过期' }">
                <template v-if="isBoss">
                  {{ latestQuote?.amount ? '¥' + Number(latestQuote.amount).toLocaleString('zh-CN') + ' ' + latestQuote.unit : '待报价' }}
                </template>
                <span v-else class="small muted" style="font-size:0.95rem;font-weight:500">底价已隐藏（演示模式）</span>
                <span v-if="latestQuote?.status === '已过期'" class="tag red" style="margin-left:6px;font-size:11px">已过期</span>
              </div>
              <div class="small muted" style="margin-top:2px">
                {{ latestQuote?.priceMode || '含税待定' }} · {{ latestQuote?.invoiceType || resource.invoiceType || '票种待补' }}
                <template v-if="latestQuote?.validUntil"> · 有效至 {{ latestQuote.validUntil }}</template>
              </div>
            </div>
            <div style="text-align:right;display:grid;gap:6px;justify-items:end">
              <div style="display:flex;align-items:center;gap:6px">
                <button v-if="resource.supplierName" class="btn btn-sm" type="button" @click="$emit('open-profile', { company: resource.supplierName })">供应方全貌</button>
                <div class="tag" :class="resource.verifiedStatus === '已书面核验' ? 'teal' : 'amber'">{{ resource.verifiedStatus || '待核验' }}</div>
              </div>
              <div class="small muted">{{ resource.listingStatus || '上架' }}</div>
            </div>
          </div>

          <div class="hero-spec-line">
            <b>{{ [resource.machineBrand || resource.machineBrandCustom, resource.modelText || resource.model].filter(Boolean).join(' · ') || '型号待补' }}</b>
            <span>·</span>
            <span>可租 <b>{{ resource.rentableMachines ?? '—' }}</b> 台（{{ resource.cardsPerMachine || 8 }} 卡/台）</span>
            <span>·</span>
            <span>{{ regionText(resource.region) || '地域待补' }}</span>
          </div>

          <div v-if="(resource.contacts || []).length" class="hero-contact-bar">
            <span class="small muted">联系人：</span>
            <div v-for="(c, idx) in resource.contacts" :key="idx" class="actions" style="gap:6px">
              <template v-if="typeof c === 'string'">
                <button class="btn btn-sm" type="button" @click="copyVal(c, '联系方式')">{{ c }}</button>
              </template>
              <template v-else>
                <span class="small" style="font-weight:600;color:var(--ink)">{{ c.name || '对接人' }}</span>
                <button v-if="c.phone" class="btn btn-sm" type="button" @click="copyVal(c.phone, '电话')">{{ c.phone }}</button>
                <button v-if="c.wechat" class="btn btn-sm" type="button" @click="copyVal(c.wechat, '微信')">微信 {{ c.wechat }}</button>
              </template>
            </div>
          </div>

          <div v-if="missingFields.length" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--line-soft)">
            <span class="small muted">待补项：</span>
            <span v-for="f in missingFields" :key="f" class="tag amber">{{ f }}</span>
          </div>
        </section>

        <!-- 3 页签切换（不再 3 屏平铺） -->
        <div class="drawer-tabs" role="tablist" aria-label="货源详情分类">
          <button :class="['dtab-btn', { active: activeTab === 'specs' }]" type="button" @click="activeTab = 'specs'">配置与商务</button>
          <button :class="['dtab-btn', { active: activeTab === 'quotes' }]" type="button" @click="activeTab = 'quotes'">
            报价与库存 <span class="num">{{ (resource.quotes || []).length }}</span>
          </button>
          <button :class="['dtab-btn', { active: activeTab === 'evidence' }]" type="button" @click="activeTab = 'evidence'">
            截图与记录 <span class="num">{{ evidenceCount }}</span>
          </button>
        </div>

        <!-- Tab 1: 配置与商务 -->
        <div v-show="activeTab === 'specs'" style="display:grid;gap:14px">
          <section class="card">
            <div class="card-h"><b>算力与整机配置</b></div>
            <div class="card-body">
              <div class="detail-grid two-cols">
                <div class="detail-item"><label>精确芯片型号</label><strong>{{ [resource.category, resource.brand, resource.productLine, resource.model === '其他' ? resource.customModel : resource.model].filter(Boolean).join(' · ') || '待补' }}</strong></div>
                <div class="detail-item"><label>显存 / 单机卡数</label><strong>{{ resource.vram || '待补' }} · {{ resource.cardsPerMachine ? resource.cardsPerMachine + ' 卡/台' : '待补' }}</strong></div>
                <div class="detail-item"><label>起租 / 租期要求</label><strong>{{ resource.minRentalUnit || '待补' }} · {{ resource.rentTerm || '待补' }}</strong></div>
                <div class="detail-item"><label>可租起始</label><strong>{{ resource.availableFrom || '待补' }}</strong></div>
                <div class="detail-item span-2"><label>整机配置</label><strong>CPU {{ resource.machineSpec?.cpu || '待补' }} / 内存 {{ resource.machineSpec?.memory || '待补' }} / 存储 {{ resource.machineSpec?.storage || '待补' }} / 互联 {{ resource.machineSpec?.interconnect || '待补' }} / 网络 {{ resource.machineSpec?.bandwidth || '待补' }}</strong></div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-h"><b>供应方商务条件</b></div>
            <div class="card-body">
              <div class="detail-grid two-cols">
                <div class="detail-item"><label>签约主体</label><strong>{{ resource.contractEntity || '待补' }}</strong></div>
                <div class="detail-item"><label>发票 / 税率</label><strong>{{ resource.invoiceType || '待补' }}<template v-if="isBoss && resource.taxRate != null"> · {{ resource.taxRate }}%</template></strong></div>
                <div class="detail-item"><label>试机 / 看机房</label><strong>{{ resource.trialSupported ? '支持试机' : '不支持试机' }} · {{ resource.siteVisitAllowed ? '允许看机房' : '暂不接待看机房' }}</strong></div>
                <div class="detail-item"><label>付款 / 交付状态</label><strong>{{ resource.paymentMethod || '待确认' }} · {{ resource.deliveryMode || '待确认' }}</strong></div>
                <div class="detail-item"><label>跨节点组网</label><strong>{{ resource.clusterNetwork || '待确认' }}</strong></div>
                <div class="detail-item"><label>费用包含说明</label><strong>{{ formatFieldValue(resource.feeInclusions) }}</strong></div>
              </div>
              <div class="actions" style="justify-content:flex-end;margin-top:12px;padding-top:10px;border-top:1px solid var(--line-soft)">
                <button v-if="api.setResourceListingStatus" class="btn btn-sm" @click="toggleListing">{{ resource.listingStatus === '下架' ? '重新上架' : '下架货源' }}</button>
                <template v-if="api.deleteResource">
                  <template v-if="confirmDelete">
                    <span class="small muted">确认删除「{{ resource.supplierName || '未命名' }}」？不可撤销</span>
                    <button class="btn btn-sm btn-danger" type="button" @click="removeResource">确认删除</button>
                    <button class="btn btn-sm" type="button" @click="confirmDelete = false">取消</button>
                  </template>
                  <button v-else class="btn btn-sm btn-danger" type="button" @click="confirmDelete = true">删除货源</button>
                </template>
              </div>
            </div>
          </section>
        </div>

        <!-- Tab 2: 报价与库存 -->
        <div v-show="activeTab === 'quotes'" style="display:grid;gap:14px">
          <div class="callout">
            <b>库存确认（{{ resource.stockConfirmationStatus || '待确认' }}）</b><br />
            数量：<b>{{ resource.stock?.qty ?? '待补' }}</b> · 确认日期：<b>{{ resource.stock?.confirmedAt || '待补' }}</b> · 有效至：<b>{{ resource.stock?.validUntil || '待补' }}</b><br />
            说明：{{ resource.stock?.note || '暂无库存补充说明' }}
          </div>

          <section class="card">
            <div class="card-h"><b>报价版本记录</b><span>{{ (resource.quotes || []).length }} 个版本</span></div>
            <div class="card-body">
              <div v-if="(resource.quotes || []).length" class="quote-list">
                <div v-for="q in [...resource.quotes].reverse()" :key="q.id" class="quote-row-card">
                  <div>
                    <b v-if="isBoss">v{{ q.version || 1 }} · ¥{{ Number(q.amount || 0).toLocaleString('zh-CN') }} {{ q.unit }}</b>
                    <b v-else>v{{ q.version || 1 }} · 底价已隐藏（演示模式）</b>
                    <small>{{ q.priceMode }}<template v-if="isBoss && q.taxRate != null"> · 税率 {{ q.taxRate }}%</template> · {{ q.invoiceType || '票种待补' }} · {{ q.sourceType || '来源待补' }} · 有效至 {{ q.validUntil || '待补' }}</small>
                  </div>
                  <span class="tag" :class="q.status === '有效' ? 'teal' : q.status === '已过期' ? 'red' : q.status === '已被新版本取代' ? 'gray' : 'amber'">{{ q.status || '草稿' }}</span>
                </div>
              </div>
              <div v-else class="empty compact-empty">暂无报价记录</div>
            </div>
          </section>
        </div>

        <!-- Tab 3: 截图与记录 -->
        <div v-show="activeTab === 'evidence'" style="display:grid;gap:14px">
          <section v-if="state && api?.saveScreenshotEvidence" class="card">
            <div class="card-h"><b>微信截图与书面证据留档</b></div>
            <div class="card-body">
              <ScreenshotEvidencePanel entity-type="resource" :entity-id="resource.id" :state="state" :api="api" @notify="$emit('notify', $event)" />
            </div>
          </section>

          <section class="card">
            <div class="card-h"><b>字段变更记录</b><span>{{ (resource.changeLog || []).length }} 条</span></div>
            <div class="card-body">
              <div v-if="(resource.changeLog || []).length" class="history-list">
                <div v-for="item in resource.changeLog.slice(0, 12)" :key="item.id || item.at + item.field" class="history-row">
                  <strong>{{ formatFieldLabel(item.field) }}</strong>
                  <small>{{ formatFieldValue(item.oldValue) }} → {{ formatFieldValue(item.newValue) }}</small>
                  <small class="muted">{{ item.by || '系统' }} · {{ formatTime(item.at) }}</small>
                </div>
              </div>
              <div v-else class="muted small">暂无字段变更记录</div>
            </div>
          </section>
        </div>
      </div>
    </aside>
    <CustomerQuoteModal
      v-if="showCustomerQuote"
      :resource="resource"
      :initial-price="latestQuote?.amount ?? ''"
      :initial-unit="latestQuote?.unit || '元 / 台 / 月'"
      :initial-invoice="latestQuote?.invoiceType || resource.invoiceType || '专票'"
      :initial-valid-until="latestQuote?.validUntil || ''"
      @close="showCustomerQuote = false"
      @notify="$emit('notify', $event)"
    />
    <RenewConfirmModal
      :open="showRenewConfirm"
      :resource="resource"
      @close="showRenewConfirm = false"
      @confirm="confirmRenew7Days"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { formatFieldLabel, formatFieldValue, getResourceMissingFields, formatRegionDisplay } from '../data.js'
import CustomerQuoteModal from './CustomerQuoteModal.vue'
import ScreenshotEvidencePanel from './ScreenshotEvidencePanel.vue'
import RenewConfirmModal from './RenewConfirmModal.vue'

const props = defineProps({
  resource: { type: Object, required: true },
  state: { type: Object, default: null },
  api: { type: Object, default: () => ({}) },
  isBoss: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'edit', 'deleted', 'notify', 'open-profile'])
const showCustomerQuote = ref(false)
const showRenewConfirm = ref(false)
const confirmDelete = ref(false)
const latestQuote = computed(() => [...(props.resource.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代'))
const missingFields = computed(() => getResourceMissingFields(props.resource))
const activeTab = ref('specs')
const evidenceCount = computed(() => {
  const ev = (props.state?.evidence || []).filter(e => e.entityType === 'resource' && e.entityId === props.resource.id).length
  const logs = (props.resource.changeLog || []).length
  return ev + logs
})
async function copyVal(val, label) {
  try {
    await navigator.clipboard?.writeText(String(val))
    emit('notify', `已复制${label}：${val}`)
  } catch { emit('notify', `${label}：${val}`) }
}

function renew7Days() {
  showRenewConfirm.value = true
}
function confirmRenew7Days(basis) {
  try {
    props.api.renewResourceValidity(props.resource.id, 7, { basis })
    showRenewConfirm.value = false
    emit('notify', `已按「${basis}」将报价与库存有效期顺延 7 天`)
  } catch (e) { emit('notify', e.message) }
}
function toggleListing() {
  const next = props.resource.listingStatus === '下架' ? '上架' : '下架'
  props.api.setResourceListingStatus(props.resource.id, next)
  emit('notify', `货源已${next}`)
}
function removeResource() {
  try {
    props.api.deleteResource(props.resource.id)
    emit('notify', '货源已删除')
    emit('deleted')
  } catch (e) { emit('notify', e.message || '删除失败') }
}
const contactSummary = computed(() => {
  const list = props.resource.contacts || []
  if (!list.length) return '待补'
  return list.map(c => typeof c === 'string' ? c : [c.name, c.phone, c.wechat ? '微信 ' + c.wechat : ''].filter(Boolean).join(' · ')).join('；')
})
function regionText(region) {
  return formatRegionDisplay(region, ' / ')
}
function onDrawerEsc(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (showCustomerQuote.value) { showCustomerQuote.value = false; return }
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onDrawerEsc))
onUnmounted(() => window.removeEventListener('keydown', onDrawerEsc))

function formatTime(at) {
  return at ? String(at).replace('T', ' ').slice(0, 16) : ''
}
</script>

<style scoped>
.role-solid-badge.role-upstream { display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border-radius:6px;font-size:0.78rem;font-weight:600;background:#15805B;color:#FFFFFF; }
.hero-summary-card { display:grid;gap:10px;padding:14px 16px;border:1px solid var(--line);border-left:4px solid #15805B;border-radius:var(--r);background:var(--surface-soft); }
.hero-summary-top { display:flex;justify-content:space-between;align-items:flex-start;gap:12px; }
.hero-price { font-size:1.32rem;font-weight:700;color:var(--ink);margin-top:2px; }
.hero-price.expired { color:var(--ink-3); }
.hero-spec-line { display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.88rem;color:var(--ink-2); }
.hero-contact-bar { display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--line-soft); }
.drawer-tabs { display:flex;align-items:center;gap:6px;padding:4px;border-radius:10px;background:var(--surface-tint);border:1px solid var(--line-soft); }
.dtab-btn { flex:1;padding:7px 10px;border:0;border-radius:7px;background:transparent;color:var(--ink-2);font-size:0.85rem;font-weight:500;transition:all 0.12s; }
.dtab-btn.active { background:var(--card);color:var(--brand-ink);font-weight:600;box-shadow:0 1px 3px rgba(16,38,46,0.08); }
.dtab-btn span { margin-left:4px;opacity:0.75;font-size:0.78rem; }
.two-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.quote-list, .history-list { display: grid; gap: 6px; }
.quote-row-card { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 9px 11px; border: 1px solid var(--line-soft); border-radius: var(--r-sm); background: var(--surface-soft); font-size:.88rem; }
.quote-row-card small { display: block; margin-top: 3px; color: var(--ink-3); font-size:.86rem; }
.history-row { display: grid; gap: 3px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size:.88rem; }
.compact-empty { padding: 14px; }
</style>
