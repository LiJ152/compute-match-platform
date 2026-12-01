<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="关联实体全貌反查">
      <div class="drawer-head">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2>{{ profile.title }}</h2>
            <span :class="['role-solid-badge', primaryIdentity.cls]">{{ primaryIdentity.label }}</span>
          </div>
          <span class="muted small">{{ profile.subtitle }}</span>
        </div>
        <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
      </div>

      <div class="drawer-body" style="display:grid;gap:16px">
        <!-- 顶部结论卡：联系方式一键复制 -->
        <section class="profile-hero-card" :class="primaryIdentity.cls">
          <div class="profile-hero-title">
            <b>联系方式</b>
            <span class="small muted">
              <template v-if="partnerContacts.length">{{ partnerContacts.length }} 位同行对接人<template v-if="relatedPartyContacts.length"> · {{ relatedPartyContacts.length }} 位关联方</template></template>
              <template v-else>{{ relatedPartyContacts.length }} 位对接人</template>
            </span>
          </div>
          <template v-if="partnerContacts.length || relatedPartyContacts.length">
            <div v-if="partnerContacts.length" class="profile-contact-group">
              <div class="profile-group-label">同行对接人（{{ partnerContacts.length }}）</div>
              <div class="profile-contacts-grid">
                <div v-for="(c, idx) in partnerContacts" :key="'p-' + idx" class="profile-contact-item">
                  <div style="min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <strong>{{ c.name || '未命名' }}</strong>
                      <span v-if="c.channelType" class="tag gray" style="min-height:18px;padding:0 6px;font-size:12px">{{ c.channelType }}</span>
                    </div>
                    <small class="muted">{{ [c.company, c.roleTitle || c.title].filter(Boolean).join(' · ') || '同行对接人' }}</small>
                  </div>
                  <div class="actions">
                    <button v-if="c.phone" class="btn btn-sm" type="button" title="点击复制手机号" @click="copyVal(c.phone, '电话')">手机 {{ c.phone }}</button>
                    <button v-if="c.wechat" class="btn btn-sm" type="button" title="点击复制微信号" @click="copyVal(c.wechat, '微信')">微信 {{ c.wechat }}</button>
                    <button v-if="c.qq" class="btn btn-sm" type="button" title="点击复制QQ号" @click="copyVal(c.qq, 'QQ')">QQ {{ c.qq }}</button>
                  </div>
                </div>
              </div>
            </div>
            <div v-if="relatedPartyContacts.length" class="profile-contact-group">
              <div class="profile-group-label">关联客户 / 机房联系人（{{ relatedPartyContacts.length }}）</div>
              <div class="profile-contacts-grid">
                <div v-for="(c, idx) in relatedPartyContacts" :key="'r-' + idx" class="profile-contact-item">
                  <div style="min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <strong>{{ c.name || '未命名' }}</strong>
                      <span v-if="c.channelType" class="tag gray" style="min-height:18px;padding:0 6px;font-size:12px">{{ c.channelType }}</span>
                    </div>
                    <small class="muted">{{ [c.company, c.roleTitle || c.title].filter(Boolean).join(' · ') || '关联方联系人' }}</small>
                  </div>
                  <div class="actions">
                    <button v-if="c.phone" class="btn btn-sm" type="button" title="点击复制手机号" @click="copyVal(c.phone, '电话')">手机 {{ c.phone }}</button>
                    <button v-if="c.wechat" class="btn btn-sm" type="button" title="点击复制微信号" @click="copyVal(c.wechat, '微信')">微信 {{ c.wechat }}</button>
                    <button v-if="c.qq" class="btn btn-sm" type="button" title="点击复制QQ号" @click="copyVal(c.qq, 'QQ')">QQ {{ c.qq }}</button>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="small muted">暂未登记电话或微信号</div>
        </section>

        <!-- 快捷记跟进入口 -->
        <section v-if="quickFollowupTargets.length" class="card" style="padding:10px 12px;display:grid;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <b style="font-size:.84rem">快捷记跟进</b>
            <select v-model="quickTargetKey" class="select compact-input" style="width:auto;max-width:220px" aria-label="选择跟进对象">
              <option v-for="t in quickFollowupTargets" :key="t.key" :value="t.key">{{ t.label }}</option>
            </select>
          </div>
          <div style="display:flex;gap:6px">
            <input v-model="quickFollowupText" class="input" placeholder="输入沟通纪要，按 Enter 快速保存…" @keydown.enter.prevent="submitQuickFollowup" />
            <button class="btn btn-pri btn-sm" type="button" @click="submitQuickFollowup">保存</button>
          </div>
        </section>

        <!-- 业务往来页签（默认定位到有数据的板块，告别 0 条空框铺屏） -->
        <div class="profile-tabs" role="tablist" aria-label="业务往来分类">
          <button
            v-for="tab in availableTabs"
            :key="tab.key"
            :class="['ptab-btn', { active: activeTab === tab.key }]"
            type="button"
            @click="activeTab = tab.key"
          >
            {{ tab.label }} <span class="num">{{ tab.count }}</span>
          </button>
        </div>

        <section v-if="activeTab === 'deals'" class="profile-list">
          <button
            v-for="d in profile.deals"
            :key="d.id"
            type="button"
            class="profile-link-row"
            @click="go('deal-detail', d.id)"
          >
            <div>
              <strong>{{ d.title }}</strong>
              <small>{{ STAGES[d.stage] || '推进中' }} · {{ d.nextStep || '暂无下一步' }}</small>
            </div>
            <span :class="['tag', d.status === '已关闭' ? 'gray' : 'blue']">{{ d.status || '进行中' }}</span>
          </button>
          <div v-if="!profile.deals.length" class="empty compact-empty">暂无关联商机</div>
        </section>

        <section v-else-if="activeTab === 'demands'" class="profile-list">
          <button
            v-for="dem in profile.demands"
            :key="dem.id"
            type="button"
            class="profile-link-row"
            @click="go('demand-detail', dem.id)"
          >
            <div>
              <strong>{{ dem.customerName || '未命名客户' }} · {{ dem.modelText || dem.model || '待补型号' }}</strong>
              <small>{{ dem.totalCards ? dem.totalCards + ' 卡' : dem.machineCount ? dem.machineCount + ' 台' : '规模待补' }} · {{ dem.rentMonths ? dem.rentMonths + ' 个月' : '租期待补' }}</small>
            </div>
            <span class="tag gray">{{ dem.status || '待核验' }}</span>
          </button>
          <div v-if="!profile.demands.length" class="empty compact-empty">暂无历史需求</div>
        </section>

        <section v-else-if="activeTab === 'resources'" class="profile-list">
          <button
            v-for="res in profile.resources"
            :key="res.id"
            type="button"
            class="profile-link-row"
            @click="go('resources', res.id)"
          >
            <div>
              <strong>{{ res.supplierName || '未命名机房' }} · {{ res.modelText || res.model || '待补型号' }}</strong>
              <small>{{ res.rentableMachines || 0 }} 台 · {{ res.deliveryMode || '待确认' }}</small>
            </div>
            <span class="tag teal">{{ res.stockStatus || '待确认' }}</span>
          </button>
          <div v-if="!profile.resources.length" class="empty compact-empty">暂无关联货源</div>
        </section>

        <section v-else-if="activeTab === 'quotes'" class="profile-list">
          <div v-for="q in profile.quoteLogs" :key="q.id" class="profile-row">
            <div>
              <strong>{{ q.customerName }} · {{ q.spec || '算力报价' }}</strong>
              <small>{{ String(q.sentAt || '').slice(0, 16).replace('T', ' ') }} · {{ q.channel || '微信' }}</small>
            </div>
            <span class="tag blue num">{{ q.price ? '¥' + Number(q.price).toLocaleString('zh-CN') + ' ' + (q.unit || '') : '一单一议' }}</span>
          </div>
          <div v-if="!profile.quoteLogs.length" class="empty compact-empty">暂无对客报价日志</div>
        </section>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { STAGES } from '../data.js'

const props = defineProps({
  query: { type: Object, required: true },
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['close', 'navigate', 'notify'])

const profile = computed(() => props.api.getEntityProfile(props.query, {
  hideDemo: Boolean(props.state.settings?.hideDemo),
  dataState: props.state
}))

function isPartnerContact(c) {
  const ch = String(c?.channelType || '')
  if (ch === '下游客户' || ch === '上游机房') return false
  if (ch.includes('同行') || ch.includes('渠道')) return true
  return Boolean(profile.value.intermediaryRole) && !ch
}
const partnerContacts = computed(() => (profile.value.contacts || []).filter(isPartnerContact))
const relatedPartyContacts = computed(() => (profile.value.contacts || []).filter(c => !isPartnerContact(c)))

const primaryIdentity = computed(() => {
  const role = String(profile.value.intermediaryRole || '').trim()
  if (role === '上游找货同行') return { label: '上游找货同行', cls: 'role-upstream' }
  if (role === '下游带客同行') return { label: '下游带客同行', cls: 'role-downstream' }
  if (role === '双向合作同行') return { label: '双向合作同行', cls: 'role-both' }
  if (role) return { label: role, cls: 'role-both' }
  const sub = String(profile.value.subtitle || '')
  const channels = profile.value.contacts.map(c => c.channelType).filter(Boolean)
  if (sub.includes('上游找货')) return { label: '上游找货同行', cls: 'role-upstream' }
  if (sub.includes('下游带客')) return { label: '下游带客同行', cls: 'role-downstream' }
  if (sub.includes('双向合作')) return { label: '双向同行', cls: 'role-both' }
  if (profile.value.stats.demands > 0 && profile.value.stats.resources === 0) return { label: '下游客户', cls: 'role-downstream' }
  if (profile.value.stats.resources > 0 && profile.value.stats.demands === 0) return { label: '上游机房', cls: 'role-upstream' }
  if (channels.includes('下游客户')) return { label: '下游客户', cls: 'role-downstream' }
  if (channels.includes('上游机房')) return { label: '上游机房', cls: 'role-upstream' }
  if (channels.includes('调货同行')) return { label: '调货同行', cls: 'role-both' }
  return { label: '关联联系人', cls: 'role-neutral' }
})

const quickFollowupTargets = computed(() => {
  const list = []
  profile.value.deals.forEach(d => list.push({ key: `deal:${d.id}`, type: 'deal', id: d.id, label: `商机：${d.title}` }))
  profile.value.demands.forEach(dem => list.push({ key: `demand:${dem.id}`, type: 'demand', id: dem.id, label: `需求：${dem.customerName || dem.modelText || dem.id}` }))
  profile.value.resources.forEach(res => list.push({ key: `resource:${res.id}`, type: 'resource', id: res.id, label: `货源：${res.supplierName || res.modelText || res.id}` }))
  return list
})
const quickTargetKey = ref('')
const quickFollowupText = ref('')
watch(quickFollowupTargets, (list) => {
  if (!list.some(t => t.key === quickTargetKey.value)) {
    quickTargetKey.value = list[0]?.key || ''
  }
}, { immediate: true })
function submitQuickFollowup() {
  const content = quickFollowupText.value.trim()
  if (!content) return emit('notify', '请输入跟进内容')
  const target = quickFollowupTargets.value.find(t => t.key === quickTargetKey.value) || quickFollowupTargets.value[0]
  if (!target) return emit('notify', '暂无可关联的业务单据')
  try {
    props.api.addFollowUp(target.type, target.id, { content, channel: '手动' })
    quickFollowupText.value = ''
    emit('notify', '跟进记录已保存')
  } catch (e) { emit('notify', e.message || '保存失败') }
}

function onDrawerKeydown(e) {
  if (e.key === 'Escape' && !e.defaultPrevented) {
    e.preventDefault()
    emit('close')
  }
}
onMounted(() => window.addEventListener('keydown', onDrawerKeydown))
onUnmounted(() => window.removeEventListener('keydown', onDrawerKeydown))

const availableTabs = computed(() => {
  const s = profile.value.stats
  return [
    { key: 'deals', label: '关联商机', count: s.deals },
    { key: 'demands', label: '历史需求', count: s.demands },
    { key: 'resources', label: '推过货源', count: s.resources },
    { key: 'quotes', label: '报价日志', count: s.quoteLogs }
  ]
})

const activeTab = ref('deals')
watch(profile, (p) => {
  const s = p.stats
  if (s.deals > 0) activeTab.value = 'deals'
  else if (s.demands > 0) activeTab.value = 'demands'
  else if (s.resources > 0) activeTab.value = 'resources'
  else if (s.quoteLogs > 0) activeTab.value = 'quotes'
  else activeTab.value = 'deals'
}, { immediate: true })

function go(route, id) {
  emit('navigate', route, id)
  emit('close')
}

async function copyVal(val, label) {
  try {
    await navigator.clipboard?.writeText(String(val))
    emit('notify', `已复制${label}：${val}`)
  } catch {
    emit('notify', `${label}：${val}`)
  }
}
</script>

<style scoped>
.role-solid-badge {
  display: inline-flex; align-items: center; min-height: 22px; padding: 2px 9px;
  border-radius: 6px; font-size: 0.84rem; font-weight: 600; white-space: nowrap;
}
.role-solid-badge.role-upstream { background: #15805B; color: #FFFFFF; }
.role-solid-badge.role-downstream { background: #1D6FD6; color: #FFFFFF; }
.role-solid-badge.role-both { background: #6D42B5; color: #FFFFFF; }
.role-solid-badge.role-neutral { background: var(--surface-tint); color: var(--ink-2); }

.profile-hero-card {
  display: grid; gap: 10px; padding: 14px 16px;
  border: 1px solid var(--line); border-left: 4px solid var(--brand);
  border-radius: var(--r); background: var(--surface-soft);
}
.profile-hero-card.role-upstream { border-left-color: #15805B; }
.profile-hero-card.role-downstream { border-left-color: #1D6FD6; }
.profile-hero-card.role-both { border-left-color: #6D42B5; }
.profile-hero-title { display: flex; justify-content: space-between; align-items: center; font-size: 0.9rem; color: var(--ink); }
.profile-contact-group { display: grid; gap: 6px; }
.profile-group-label { font-size: 0.84rem; font-weight: 600; color: var(--ink-2); }
.profile-contacts-grid { display: grid; gap: 8px; }
.profile-contact-item {
  display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 9px 11px; border-radius: var(--r-sm); background: var(--card); border: 1px solid var(--line-soft);
}
.profile-contact-item strong { font-size: 0.92rem; color: var(--ink); }
.profile-contact-item small { display: block; font-size: 0.86rem; margin-top: 2px; }

.profile-tabs {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  padding: 4px; border-radius: 10px; background: var(--surface-tint); border: 1px solid var(--line-soft);
}
.ptab-btn {
  flex: 1; min-width: 90px; padding: 7px 10px; border: 0; border-radius: 7px;
  background: transparent; color: var(--ink-2); font-size: 0.84rem; font-weight: 500;
  transition: all 0.12s;
}
.ptab-btn.active { background: var(--card); color: var(--brand-ink); font-weight: 600; box-shadow: 0 1px 3px rgba(16, 38, 46, 0.08); }
.ptab-btn span { margin-left: 3px; opacity: 0.75; font-size: 0.84rem; }

.profile-list { display: grid; gap: 8px; }
.profile-row, .profile-link-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 12px;
  border-radius: var(--r-sm);
  border: 1px solid var(--line-soft);
  background: var(--card);
  text-align: left;
  color: var(--ink);
}
.profile-link-row:hover { border-color: var(--brand); background: var(--surface-soft); }
.profile-row strong, .profile-link-row strong { display: block; font-size: 0.9rem; }
.profile-row small, .profile-link-row small { display: block; margin-top: 2px; color: var(--ink-3); font-size: 0.84rem; }
@media (max-width: 640px) { .profile-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
