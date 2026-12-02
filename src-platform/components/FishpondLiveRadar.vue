<template>
  <section class="card fp-live-radar-card">
    <div class="fp-step-head">
      <div class="fp-step-title-row">
        <span class="fp-step-num" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        </span>
        <div>
          <strong class="fp-step-title">按场景与机型实时精搜全国买方</strong>
          <p class="fp-step-sub">直连高校/科研租赁询价、刚中标民营集成商与算力券待花钱企业，自动拦截三大运营商/大厂与无效硬件大标</p>
        </div>
      </div>

      <div class="fp-head-actions">
        <button
          type="button"
          :class="['btn', 'btn-sm', showBookmarks ? 'btn-pri' : '']"
          @click="$emit('toggle-bookmarks')"
        >
          常看帖子收藏夹 ({{ bookmarkCount }})
        </button>
      </div>
    </div>

    <!-- 5 大实效找客场景（4 路民营真客 + 高校按需） -->
    <div class="fp-scene-grid" role="tablist" aria-label="找客方向切换">
      <button
        v-for="item in LIVE_DISCOVERY_SCENES_V2"
        :key="item.id"
        type="button"
        role="tab"
        :aria-selected="scene === item.id"
        :class="['fp-scene-card', { active: scene === item.id }]"
        @click="selectScene(item.id)"
      >
        <div class="fp-scene-top">
          <strong class="fp-scene-title">{{ item.label }}</strong>
          <span class="fp-scene-badge">{{ item.badge }}</span>
        </div>
        <span class="fp-scene-desc">{{ item.desc }}</span>
      </button>
    </div>

    <!-- 搜索控制栏 -->
    <form class="fp-search-bar" @submit.prevent="runDiscover(false)">
      <div class="fp-search-input-wrap">
        <input
          v-model="localKeyword"
          class="input fp-search-input"
          placeholder="输入卡型或地区（如 H200 / 4090 / 昇腾 / 山东），留空直接搜全部算力项目"
        />
        <div class="fp-quick-models">
          <span class="small muted">常搜：</span>
          <button
            v-for="preset in quickPresets"
            :key="preset.label"
            type="button"
            :class="['fp-model-pill', { active: localKeyword === preset.value }]"
            @click="applyPreset(preset.value)"
          >{{ preset.label }}</button>
        </div>
      </div>

      <div class="fp-search-controls">
        <div class="mini-seg" role="tablist" aria-label="时间范围">
          <button
            v-for="opt in dayOptions"
            :key="opt.days"
            type="button"
            :class="['mini-seg-btn', { active: days === opt.days }]"
            @click="days = opt.days"
          >{{ opt.label }}</button>
        </div>

        <button type="submit" class="btn btn-pri fp-discover-btn" :disabled="loading">
          <svg v-if="!loading" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          {{ loading ? '正在直连官招与全网筛真客…' : '站内立即搜真客' }}
        </button>

        <button
          v-if="hasSearched && !loading"
          type="button"
          class="btn fp-refresh-btn"
          title="跳过 15 分钟缓存，重新实时抓取最新网页"
          @click="runDiscover(true)"
        >刷新重抓</button>
      </div>
    </form>

    <!-- 站内实测结果列表 -->
    <div v-if="errorMsg" class="fp-discover-error small">
      <span>{{ errorMsg }}</span>
      <button type="button" class="link-button small" @click="runDiscover(true)">重试</button>
    </div>

    <div v-if="loading" class="fp-discover-loading">
      <div class="fp-spinner" aria-hidden="true"></div>
      <div>
        <strong>正在并发扫描全国政府采购网与国内公开询价页…</strong>
        <p class="small muted" style="margin:3px 0 0">正在逐篇进入公告正文提取采购单位、预算万元数、截止日期与联系电话，并剔除卖卡广告</p>
      </div>
    </div>

    <div v-else-if="hasSearched" class="fp-results-wrap">
      <div class="fp-results-bar">
        <div class="fp-results-stats small">
          <span>共扫描网页 <b>{{ stats.scannedCount }}</b> 条</span>
          <span>· 自动拦截广告与无关页 <b>{{ stats.filteredAdCount }}</b> 条</span>
          <span>· 筛出真实采购/求租线索 <b>{{ discoveredLeads.length }}</b> 条</span>
          <span v-if="meta.aiFiltered" class="tag teal">AI 已逐条验真</span>
          <span v-if="meta.cached" class="tag gray">缓存秒开</span>
        </div>

        <button
          v-if="unsavedLeads.length > 1"
          type="button"
          class="btn btn-sm btn-pri-soft"
          @click="importAllUnsaved"
        >一键把 {{ unsavedLeads.length }} 条新线索全收入待联系</button>
      </div>

      <div v-if="discoveredLeads.length" class="fp-discovered-grid">
        <article
          v-for="(item, idx) in discoveredLeads"
          :key="item.sourceUrl || idx"
          class="fp-disc-card"
        >
          <div class="fp-disc-top">
            <div class="fp-disc-badges">
              <span class="tag" :class="item.sourceKind === 'tender' ? 'blue' : 'teal'">
                {{ item.platform || (item.sourceKind === 'tender' ? '官招公告' : '全网买方') }}
              </span>
              <span v-if="item.reachabilityLabel" class="tag" :class="item.phone ? 'teal' : 'amber'">
                {{ item.reachabilityLabel }}
              </span>
              <span v-if="item.deadline" :class="['tag', item.daysLeft !== null && item.daysLeft <= 3 ? 'red' : 'amber']">
                截止 {{ item.deadline }}{{ item.daysLeft !== null ? `（剩${item.daysLeft}天）` : '' }}
              </span>
              <span v-else-if="item.metaTime" class="tag gray">{{ item.metaTime }}</span>
              <span v-if="item.needLevel === 'high'" class="tag teal">高意向</span>
            </div>

            <div class="fp-disc-ops">
              <a
                v-if="item.sourceUrl"
                :href="item.sourceUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="fp-orig-link"
              >查看原公告 ↗</a>

              <button
                v-if="findSavedMatch(item)"
                type="button"
                class="btn btn-sm fp-saved-pill"
                @click="$emit('focus-lead', findSavedMatch(item).id)"
              >✓ 已在名单 · 查看</button>
              <button
                v-else
                type="button"
                class="btn btn-sm"
                @click="$emit('import-lead', item)"
              >+ 收入待联系</button>

              <button
                type="button"
                class="btn btn-sm btn-pri"
                @click="$emit('convert-lead', item)"
              >转正式需求 →</button>

              <button
                type="button"
                class="fp-bad-lead-btn"
                title="标记为非真客户并拉黑学习"
                @click="$emit('report-invalid', item)"
              >✕ 不是真客户</button>
            </div>
          </div>

          <div class="fp-disc-main">
            <strong class="fp-disc-buyer">{{ item.nickname }}</strong>
            <span v-if="item.postTitle && item.postTitle !== item.nickname" class="fp-disc-title">{{ item.postTitle }}</span>
          </div>

          <div class="fp-disc-specs small">
            <b class="fp-spec-model">{{ item.modelText || '算力服务器/租赁项目' }}</b>
            <span v-if="item.machineCount">· {{ item.machineCount }} 台</span>
            <span v-if="item.rentMonths">· {{ item.rentMonths }} 个月</span>
            <span v-if="item.budget" class="fp-budget-pill">预算 ¥{{ Number(item.budget).toLocaleString('zh-CN') }}</span>
            <button
              v-if="item.phone"
              type="button"
              class="fp-copy-chip"
              title="点击复制采购联系电话"
              @click="$emit('copy-contact', item.phone, `已复制采购电话 ${item.phone}`)"
            >电话：{{ item.phone }} 复制</button>
            <button
              v-if="item.email"
              type="button"
              class="fp-copy-chip"
              title="点击复制邮箱"
              @click="$emit('copy-contact', item.email, `已复制邮箱 ${item.email}`)"
            >邮箱：{{ item.email }} 复制</button>
            <a
              v-if="!item.phone && primaryLookupUrl(item)"
              :href="primaryLookupUrl(item)"
              target="_blank"
              rel="noopener noreferrer"
              class="fp-copy-chip"
              style="text-decoration:none"
            >查该单位电话 ↗</a>
          </div>

          <p v-if="item.summary && item.summary !== item.postTitle" class="fp-disc-summary">{{ item.summary }}</p>

          <div v-if="item.reasonWhyReal" class="fp-reason-line small">
            <span class="fp-reason-dot" aria-hidden="true"></span>
            <span>判真依据：{{ item.reasonWhyReal }}</span>
          </div>
        </article>
      </div>

      <div v-else class="fp-disc-empty small muted">
        当前条件下未扫到符合标准的近期真买方（已自动过滤卖卡软文与过期页）。建议把关键词留空、切到「近 30 天」或换个场景再试。
      </div>
    </div>

    <!-- 诚实直达条：需要登录看实时评论区的社区直跳原站搜索 -->
    <div class="fp-community-strip">
      <span class="small muted">去刷小红书 / 知乎 / 贴吧实时评论区（配合右上角浏览器收客插件 1 秒送回工作台）：</span>
      <div class="fp-community-links">
        <a
          v-for="link in communityLinks"
          :key="link.id"
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          class="fp-comm-link"
          :title="link.hint"
        >{{ link.label }} ↗</a>
      </div>
    </div>

    <!-- 折叠收藏夹插槽 -->
    <slot name="bookmarks"></slot>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import {
  LIVE_DISCOVERY_SCENES_V2,
  buildCommunityDirectLinks,
  buildEnterpriseLookupLinks,
  isSameFishpondBuyer
} from '../data.js'

const props = defineProps({
  existingLeads: { type: Array, default: () => [] },
  initialKeyword: { type: String, default: '' },
  bookmarkCount: { type: Number, default: 0 },
  showBookmarks: { type: Boolean, default: false }
})

const emit = defineEmits([
  'import-lead',
  'import-batch',
  'convert-lead',
  'focus-lead',
  'copy-contact',
  'toggle-bookmarks',
  'report-invalid',
  'notify'
])

const scene = ref('voucher_table')
const localKeyword = ref(props.initialKeyword || '')
const days = ref(30)
const lastStandardDays = ref(7)
const loading = ref(false)
const hasSearched = ref(false)
const errorMsg = ref('')
const discoveredLeads = ref([])
const stats = ref({ scannedCount: 0, filteredAdCount: 0 })
const meta = ref({ cached: false, aiFiltered: false, provider: 'builtin' })

const quickPresets = [
  { label: '全部算力', value: '' },
  { label: 'H200', value: 'H200' },
  { label: 'H100', value: 'H100' },
  { label: '4090', value: '4090' },
  { label: '昇腾 910B', value: '昇腾' },
  { label: 'A800', value: 'A800' }
]

const dayOptions = [
  { days: 3, label: '近 3 天' },
  { days: 7, label: '近 7 天' },
  { days: 30, label: '近 30 天' }
]

const communityLinks = computed(() => buildCommunityDirectLinks(localKeyword.value))

function findSavedMatch(item) {
  return (props.existingLeads || []).find((cur) => isSameFishpondBuyer(cur, item)) || null
}

const unsavedLeads = computed(() =>
  discoveredLeads.value.filter((item) => !findSavedMatch(item))
)

function primaryLookupUrl(item) {
  if (!item || item.sourceKind === 'comment') return ''
  const links = buildEnterpriseLookupLinks(item.winnerCompany || item.nickname || '')
  return links[0]?.url || ''
}

function selectScene(nextScene) {
  const prevScene = scene.value
  const wasPolicy = prevScene === 'policy_company' || prevScene === 'ai_company'
  const isPolicy = nextScene === 'policy_company' || nextScene === 'ai_company'
  if (!wasPolicy && isPolicy) {
    lastStandardDays.value = days.value
    if (days.value < 30) days.value = 30
  } else if (wasPolicy && !isPolicy) {
    days.value = lastStandardDays.value || 7
  }
  scene.value = nextScene
  if (hasSearched.value && !loading.value) {
    runDiscover(false)
  }
}

function applyPreset(val) {
  localKeyword.value = val
  runDiscover(false)
}

async function runDiscover(forceRefresh = false) {
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await fetch('/api/fishpond/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scene: scene.value,
        keyword: localKeyword.value.trim(),
        days: days.value,
        forceRefresh: Boolean(forceRefresh)
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.ok === false) {
      errorMsg.value = data.error || '联网搜客暂时超时，请点重试或稍后再试'
      return
    }
    discoveredLeads.value = Array.isArray(data.leads) ? data.leads : []
    stats.value = {
      scannedCount: Number(data.scannedCount) || 0,
      filteredAdCount: Number(data.filteredAdCount) || 0
    }
    meta.value = {
      cached: Boolean(data.cached),
      aiFiltered: Boolean(data.aiFiltered),
      provider: data.provider || 'builtin'
    }
    hasSearched.value = true
    if (discoveredLeads.value.length) {
      emit('notify', `站内搜出 ${discoveredLeads.value.length} 条真实找卡/招采线索，已自动拦截 ${stats.value.filteredAdCount} 条广告噪音`)
    }
  } catch {
    errorMsg.value = '连接本地搜客服务失败，请确认后台服务已启动'
  } finally {
    loading.value = false
  }
}

function importAllUnsaved() {
  if (!unsavedLeads.value.length) return
  emit('import-batch', unsavedLeads.value)
}

function removeDiscoveredLead(target, { clearPhoneOnly = false } = {}) {
  if (!target) return
  if (clearPhoneOnly) {
    discoveredLeads.value = discoveredLeads.value.map((item) => {
      const same = (target.sourceUrl && item.sourceUrl === target.sourceUrl)
        || (target.nickname && item.nickname === target.nickname && item.postTitle === target.postTitle)
      if (!same) return item
      return { ...item, phone: '', contactPhone: '', reachabilityLabel: '实名民营·待查官网' }
    })
    return
  }
  discoveredLeads.value = discoveredLeads.value.filter((item) => {
    if (target.sourceUrl && item.sourceUrl === target.sourceUrl) return false
    if (target.nickname && item.nickname === target.nickname && item.postTitle === target.postTitle) return false
    return true
  })
}

watch(() => props.initialKeyword, (kw) => {
  const clean = String(kw || '').trim()
  if (clean && clean !== localKeyword.value) {
    localKeyword.value = clean
    runDiscover(false)
  }
}, { immediate: true })

defineExpose({ runDiscover, removeDiscoveredLead })
</script>

<style scoped>
.fp-live-radar-card {
  padding: 18px 20px;
  display: grid;
  gap: 14px;
}
.fp-step-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.fp-step-title-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
.fp-step-num {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: linear-gradient(180deg, #215F73 0%, #15404E 100%);
  color: #FFFFFF;
  font-size: 0.92rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
  box-shadow: 0 2px 6px rgba(21, 64, 78, 0.22);
}
.fp-step-title {
  display: block;
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.3;
}
.fp-step-sub {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: var(--ink-3);
  line-height: 1.45;
}
.fp-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fp-scene-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}
.fp-scene-card {
  text-align: left;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #D5E1EB;
  background: #FFFFFF;
  display: grid;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}
.fp-scene-card:hover {
  border-color: #96B5C3;
  background: #F7FBFD;
}
.fp-scene-card.active {
  border-color: var(--brand);
  background: linear-gradient(180deg, #EFF8FB 0%, #F7FCFE 100%);
  box-shadow: 0 3px 10px rgba(21, 64, 78, 0.09);
}
.fp-scene-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fp-scene-title {
  font-size: 0.94rem;
  color: var(--ink);
  font-weight: 700;
  white-space: nowrap;
}
.fp-scene-badge {
  font-size: 0.74rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: #E6F5F0;
  color: #0F6E51;
  white-space: nowrap;
}
.fp-scene-desc {
  font-size: 0.81rem;
  color: var(--ink-3);
  line-height: 1.45;
}

.fp-search-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border-radius: 12px;
  background: #F4F8FB;
  border: 1px solid #DCE7F0;
}
.fp-search-input-wrap {
  flex: 1 1 420px;
  display: grid;
  gap: 8px;
}
.fp-search-input {
  min-height: 40px;
  background: #FFFFFF;
}
.fp-quick-models {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-model-pill {
  border: 1px solid #D1DEE8;
  background: #FFFFFF;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 0.79rem;
  cursor: pointer;
  transition: all 0.14s ease;
}
.fp-model-pill:hover {
  border-color: var(--brand);
  color: var(--brand-ink);
}
.fp-model-pill.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
  font-weight: 600;
}

.fp-search-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-discover-btn {
  min-height: 40px;
  padding: 0 20px;
  border-radius: 10px;
  font-size: 0.93rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}
.fp-refresh-btn {
  min-height: 40px;
  padding: 0 14px;
  border-radius: 10px;
  white-space: nowrap;
}

.fp-discover-loading {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 11px;
  background: #F1F8FB;
  border: 1px solid #CBE1EC;
}
.fp-spinner {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2.5px solid #B8D6E3;
  border-top-color: var(--brand);
  animation: fp-spin 0.8s linear infinite;
  flex-shrink: 0;
}
@keyframes fp-spin {
  to { transform: rotate(360deg); }
}

.fp-discover-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #FEF2F2;
  border: 1px solid #FECACA;
  color: #991B1B;
}

.fp-results-wrap {
  display: grid;
  gap: 10px;
}
.fp-results-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 9px;
  background: #EFF7FA;
  border: 1px solid #D2E6EE;
}
.fp-results-stats {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  color: var(--ink-2);
}
.fp-results-stats b {
  color: var(--brand-ink);
}

.fp-discovered-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  max-height: 430px;
  overflow-y: auto;
  padding-right: 2px;
}
.fp-disc-card {
  border: 1px solid #D6E3EC;
  border-radius: 12px;
  background: #FFFFFF;
  padding: 13px 15px;
  display: grid;
  gap: 8px;
  align-content: start;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.fp-disc-card:hover {
  border-color: #94B6C5;
  box-shadow: 0 4px 12px rgba(19, 61, 75, 0.06);
}
.fp-disc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-disc-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-disc-ops {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-orig-link {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--brand);
  text-decoration: none;
  padding: 3px 7px;
  border-radius: 6px;
}
.fp-orig-link:hover {
  background: #EBF5F8;
  text-decoration: underline;
}
.fp-saved-pill {
  background: #ECFDF5;
  border-color: #A7F3D0;
  color: #065F46;
}
.fp-bad-lead-btn {
  border: 1px solid #FECACA;
  background: #FFF5F5;
  color: #B91C1C;
  border-radius: 7px;
  padding: 4px 9px;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.fp-bad-lead-btn:hover {
  background: #FEE2E2;
  border-color: #F87171;
}
.fp-disc-main {
  display: grid;
  gap: 2px;
}
.fp-disc-buyer {
  font-size: 0.98rem;
  color: var(--ink);
  line-height: 1.35;
}
.fp-disc-title {
  font-size: 0.85rem;
  color: var(--ink-2);
  line-height: 1.4;
}
.fp-disc-specs {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  color: var(--ink-2);
}
.fp-spec-model {
  color: var(--brand-ink);
}
.fp-budget-pill {
  padding: 2px 8px;
  border-radius: 6px;
  background: #FEF3C7;
  color: #92400E;
  font-weight: 600;
}
.fp-copy-chip {
  border: 1px solid #BFDBFE;
  background: #EFF6FF;
  color: #1D4ED8;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 0.79rem;
  font-weight: 500;
  cursor: pointer;
}
.fp-copy-chip:hover {
  background: #DBEAFE;
}
.fp-disc-summary {
  margin: 0;
  font-size: 0.85rem;
  color: var(--ink-2);
  line-height: 1.5;
  background: #F8FAFC;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid #E7EEF4;
}
.fp-reason-line {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #0F6E51;
  font-weight: 500;
}
.fp-reason-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10B981;
  flex-shrink: 0;
}
.fp-disc-empty {
  padding: 16px;
  border-radius: 10px;
  background: #F8FAFC;
  border: 1px dashed #CBD5E1;
  text-align: center;
}

.fp-community-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed #DCE6EF;
}
.fp-community-links {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-comm-link {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ink-2);
  text-decoration: none;
  padding: 4px 10px;
  border-radius: 999px;
  background: #F1F6FA;
  border: 1px solid #D7E3ED;
  transition: all 0.14s ease;
}
.fp-comm-link:hover {
  border-color: var(--brand);
  color: var(--brand-ink);
  background: #EBF5F8;
}

.btn-pri-soft {
  background: #EBF5F8;
  color: var(--brand-ink);
  border-color: #BFD8E0;
}
.mini-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: #E4ECF2;
  border: 1px solid #D3DFE9;
  gap: 3px;
}
.mini-seg-btn {
  border: 0;
  background: transparent;
  border-radius: 6px;
  padding: 5px 11px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
}
.mini-seg-btn.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(15, 36, 46, 0.10);
}

@media (max-width: 1120px) {
  .fp-scene-grid, .fp-discovered-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .fp-discovered-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .fp-scene-grid {
    grid-template-columns: 1fr;
  }
}
</style>
