<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="resource-detail-title">
      <div class="drawer-head">
        <div>
          <h2 id="resource-detail-title">{{ resource.supplierName || '未命名供应方' }}</h2>
          <span class="muted small">{{ resource.serviceType || '服务类型待补' }} · {{ resource.sourceTier || '一手直签' }}</span>
        </div>
        <div class="actions">
          <button class="btn btn-sm btn-orange" @click="showCustomerQuote = true">生成报价图</button>
          <button class="btn btn-sm" @click="copyFollowUp">复制追问</button>
          <button v-if="api.renewResourceValidity" class="btn btn-sm" @click="renew7Days">续期7天</button>
          <button v-if="api.setResourceListingStatus" class="btn btn-sm" @click="toggleListing">{{ resource.listingStatus === '下架' ? '重新上架' : '下架' }}</button>
          <button class="btn btn-sm btn-pri" @click="$emit('edit', resource)">编辑</button>
          <button v-if="api.deleteResource" class="btn btn-sm btn-danger" @click="removeResource">删除</button>
          <button class="drawer-close" aria-label="关闭" @click="$emit('close')">×</button>
        </div>
      </div>
      <div class="drawer-body">
        <div v-if="followUpPreview" class="callout" style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <b>微信追问话术（可直接发给供应方）</b>
            <button class="link-button" @click="followUpPreview = ''">收起</button>
          </div>
          <textarea v-model="followUpPreview" class="textarea" style="min-height:92px"></textarea>
        </div>
        <div class="detail-badges">
          <span class="tag" :class="resource.verifiedStatus === '已书面核验' ? 'teal' : 'amber'">{{ resource.verifiedStatus || '待核验' }}</span>
          <span class="tag" :class="resource.stockStatus === '可租' ? 'teal' : resource.stockStatus === '已过期' ? 'red' : 'amber'">库存：{{ resource.stockStatus || '待确认' }}</span>
          <span class="tag gray">{{ resource.listingStatus || '上架' }}</span>
          <span v-if="resource.isDemo" class="demo-pill">演示数据</span>
        </div>

        <div class="section-title"><h2>供应方与商务条件</h2></div>
        <div class="detail-grid two-cols">
          <div class="detail-item"><label>地域</label><strong>{{ regionText(resource.region) || '待补' }}</strong></div>
          <div class="detail-item"><label>签约主体</label><strong>{{ resource.contractEntity || '待补' }}</strong></div>
          <div class="detail-item"><label>发票 / 税率</label><strong>{{ resource.invoiceType || '待补' }}<template v-if="isBoss && resource.taxRate != null"> · {{ resource.taxRate }}%</template></strong></div>
          <div class="detail-item"><label>试机 / 看机房</label><strong>{{ resource.trialSupported ? '支持试机' : '不支持试机' }} · {{ resource.siteVisitAllowed ? '允许看机房' : '暂不接待看机房' }}</strong></div>
          <div class="detail-item"><label>付款方式 / 交付状态</label><strong>{{ resource.paymentMethod || '待确认' }} · {{ resource.deliveryMode || '待确认' }}</strong></div>
          <div class="detail-item"><label>跨节点组网</label><strong>{{ resource.clusterNetwork || '待确认' }}</strong></div>
          <div class="detail-item span-2"><label>费用包含说明</label><strong>{{ formatFieldValue(resource.feeInclusions) }}</strong></div>
          <div class="detail-item span-2"><label>联系人</label><strong>{{ contactSummary }}</strong></div>
        </div>

        <div class="section-title"><h2>算力与整机配置</h2></div>
        <div class="detail-grid two-cols">
          <div class="detail-item"><label>品牌 / 型号原话</label><strong>{{ [resource.machineBrand || resource.machineBrandCustom, resource.modelText || resource.model].filter(Boolean).join(' · ') || '待补' }}</strong></div>
          <div class="detail-item"><label>精确芯片型号</label><strong>{{ [resource.category, resource.brand, resource.productLine, resource.model === '其他' ? resource.customModel : resource.model].filter(Boolean).join(' · ') || '待补' }}</strong></div>
          <div class="detail-item"><label>显存 / 单机卡数</label><strong>{{ resource.vram || '待补' }} · {{ resource.cardsPerMachine ? resource.cardsPerMachine + ' 卡/台' : '待补' }}</strong></div>
          <div class="detail-item"><label>可租规模</label><strong>{{ resource.rentableMachines ?? '待补' }} 台 · {{ resource.rentableCards ?? '待补' }} 卡</strong></div>
          <div class="detail-item"><label>起租 / 租期要求</label><strong>{{ resource.minRentalUnit || '待补' }} · {{ resource.rentTerm || '待补' }}</strong></div>
          <div class="detail-item"><label>可租起始</label><strong>{{ resource.availableFrom || '待补' }}</strong></div>
          <div class="detail-item span-2"><label>整机配置</label><strong>CPU {{ resource.machineSpec?.cpu || '待补' }} / 内存 {{ resource.machineSpec?.memory || '待补' }} / 存储 {{ resource.machineSpec?.storage || '待补' }} / 互联 {{ resource.machineSpec?.interconnect || '待补' }} / 网络 {{ resource.machineSpec?.bandwidth || '待补' }}</strong></div>
        </div>

        <div class="section-title"><h2>库存确认</h2><span>{{ resource.stockConfirmationStatus || '待确认' }}</span></div>
        <div class="callout">
          库存数量：<b>{{ resource.stock?.qty ?? '待补' }}</b> · 确认日期：<b>{{ resource.stock?.confirmedAt || '待补' }}</b> · 有效至：<b>{{ resource.stock?.validUntil || '待补' }}</b><br />
          说明：{{ resource.stock?.note || '暂无库存补充说明' }}
        </div>

        <div v-if="state && api?.saveScreenshotEvidence">
          <div class="section-title"><h2>微信截图与书面证据留档</h2></div>
          <ScreenshotEvidencePanel entity-type="resource" :entity-id="resource.id" :state="state" :api="api" @notify="$emit('notify', $event)" />
        </div>

        <div class="section-title"><h2>报价版本记录</h2><span>{{ (resource.quotes || []).length }} 个版本</span></div>
        <div v-if="(resource.quotes || []).length" class="quote-list">
          <div v-for="q in [...resource.quotes].reverse()" :key="q.id" class="quote-row-card">
            <div>
              <b>v{{ q.version || 1 }} · ¥{{ Number(q.amount || 0).toLocaleString('zh-CN') }} {{ q.unit }}</b>
              <small>{{ q.priceMode }}<template v-if="isBoss && q.taxRate != null"> · 税率 {{ q.taxRate }}%</template> · {{ q.invoiceType || '票种待补' }} · {{ q.sourceType || '来源待补' }} · 有效至 {{ q.validUntil || '待补' }}</small>
            </div>
            <span class="tag" :class="q.status === '有效' ? 'teal' : q.status === '已过期' ? 'red' : q.status === '已被新版本取代' ? 'gray' : 'amber'">{{ q.status || '草稿' }}</span>
          </div>
        </div>
        <div v-else class="empty compact-empty">暂无报价记录</div>

        <div class="section-title"><h2>字段变更记录</h2><span>{{ (resource.changeLog || []).length }} 条</span></div>
        <div v-if="(resource.changeLog || []).length" class="history-list">
          <div v-for="item in resource.changeLog.slice(0, 12)" :key="item.id || item.at + item.field" class="history-row">
            <strong>{{ formatFieldLabel(item.field) }}</strong>
            <small>{{ formatFieldValue(item.oldValue) }} → {{ formatFieldValue(item.newValue) }}</small>
            <small class="muted">{{ item.by || '系统' }} · {{ formatTime(item.at) }}</small>
          </div>
        </div>
        <div v-else class="muted small">暂无字段变更记录</div>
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
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { formatFieldLabel, formatFieldValue, buildResourceFollowUpText } from '../data.js'
import CustomerQuoteModal from './CustomerQuoteModal.vue'
import ScreenshotEvidencePanel from './ScreenshotEvidencePanel.vue'

const props = defineProps({
  resource: { type: Object, required: true },
  state: { type: Object, default: null },
  api: { type: Object, default: () => ({}) },
  isBoss: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'edit', 'deleted', 'notify'])
const followUpPreview = ref('')
const showCustomerQuote = ref(false)
const latestQuote = computed(() => [...(props.resource.quotes || [])].reverse().find(q => !q.supersededAt && q.status !== '已被新版本取代'))

async function copyFollowUp() {
  const text = buildResourceFollowUpText(props.resource)
  followUpPreview.value = text
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制上游微信追问清单到剪贴板')
  } catch {
    emit('notify', '已生成追问清单，请在下方文本框复制')
  }
}
function renew7Days() {
  try {
    props.api.renewResourceValidity(props.resource.id, 7)
    emit('notify', '已将报价与库存有效期顺延 7 天')
  } catch (e) { emit('notify', e.message) }
}
function toggleListing() {
  const next = props.resource.listingStatus === '下架' ? '上架' : '下架'
  props.api.setResourceListingStatus(props.resource.id, next)
  emit('notify', `货源已${next}`)
}
function removeResource() {
  if (!window.confirm(`确认删除货源「${props.resource.supplierName}」？此操作不可撤销。`)) return
  try {
    props.api.deleteResource(props.resource.id)
    emit('notify', '货源已删除')
    emit('deleted')
  } catch (e) { emit('notify', e.message || '删除失败') }
}
const contactSummary = computed(() => {
  const list = props.resource.contacts || []
  if (!list.length) return '待补'
  return list.map(c => [c.name, c.phone, c.wechat ? '微信 ' + c.wechat : ''].filter(Boolean).join(' · ')).join('；')
})
function regionText(region) {
  if (!region) return ''
  if (typeof region === 'string') return region
  return [region.province, region.city, region.customTag].filter(Boolean).join(' / ')
}
function formatTime(at) {
  return at ? String(at).replace('T', ' ').slice(0, 16) : ''
}
</script>

<style scoped>
.detail-badges { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.two-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.quote-list, .history-list { display: grid; gap: 6px; }
.quote-row-card { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 9px 11px; border: 1px solid var(--line-soft); border-radius: var(--r-sm); background: var(--surface-soft); font-size:.88rem; }
.quote-row-card small { display: block; margin-top: 3px; color: var(--ink-3); font-size:.86rem; }
.history-row { display: grid; gap: 3px; padding: 6px 0; border-bottom: 1px dashed var(--line-soft); font-size:.88rem; }
.compact-empty { padding: 14px; }
</style>
