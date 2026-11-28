<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="关联实体全貌反查">
      <div class="drawer-head">
        <div>
          <h2>{{ profile.title }}</h2>
          <span class="muted small">{{ profile.subtitle }}</span>
        </div>
        <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
      </div>

      <div class="drawer-body">
        <div class="profile-stats">
          <div class="p-stat">
            <span class="small muted">历史需求</span>
            <strong class="num">{{ profile.stats.demands }}</strong>
          </div>
          <div class="p-stat">
            <span class="small muted">推过货源</span>
            <strong class="num">{{ profile.stats.resources }}</strong>
          </div>
          <div class="p-stat">
            <span class="small muted">关联商机</span>
            <strong class="num">{{ profile.stats.deals }}</strong>
          </div>
          <div class="p-stat">
            <span class="small muted">报价日志</span>
            <strong class="num">{{ profile.stats.quoteLogs }}</strong>
          </div>
        </div>

        <section class="profile-sec">
          <div class="section-title"><h2>关联联系方式</h2><span>{{ profile.contacts.length }} 条</span></div>
          <div v-if="profile.contacts.length" class="profile-list">
            <div v-for="(c, idx) in profile.contacts" :key="idx" class="profile-row">
              <div>
                <strong>{{ c.name || '未命名' }}</strong>
                <small>{{ [c.channelType, c.company, c.roleTitle || c.title].filter(Boolean).join(' · ') }}</small>
              </div>
              <div class="actions">
                <button v-if="c.phone" class="btn btn-sm" type="button" @click="copyVal(c.phone, '电话')">{{ c.phone }}</button>
                <button v-if="c.wechat" class="btn btn-sm" type="button" @click="copyVal(c.wechat, '微信')">微信 {{ c.wechat }}</button>
              </div>
            </div>
          </div>
          <div v-else class="empty compact-empty">暂无联系方式记录</div>
        </section>

        <section class="profile-sec">
          <div class="section-title"><h2>关联商机</h2><span>{{ profile.deals.length }} 笔</span></div>
          <div v-if="profile.deals.length" class="profile-list">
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
          </div>
          <div v-else class="empty compact-empty">暂无关联商机</div>
        </section>

        <section class="profile-sec">
          <div class="section-title"><h2>历史需求</h2><span>{{ profile.demands.length }} 条</span></div>
          <div v-if="profile.demands.length" class="profile-list">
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
          </div>
          <div v-else class="empty compact-empty">暂无关联需求</div>
        </section>

        <section class="profile-sec">
          <div class="section-title"><h2>推过的货源</h2><span>{{ profile.resources.length }} 批</span></div>
          <div v-if="profile.resources.length" class="profile-list">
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
          </div>
          <div v-else class="empty compact-empty">暂无关联货源</div>
        </section>

        <section v-if="profile.quoteLogs.length" class="profile-sec">
          <div class="section-title"><h2>近期对客报价日志</h2><span>{{ profile.quoteLogs.length }} 条</span></div>
          <div class="profile-list">
            <div v-for="q in profile.quoteLogs" :key="q.id" class="profile-row">
              <div>
                <strong>{{ q.customerName }} · {{ q.spec || '算力报价' }}</strong>
                <small>{{ String(q.sentAt || '').slice(0, 16).replace('T', ' ') }} · {{ q.channel || '微信' }}</small>
              </div>
              <span class="tag blue num">{{ q.price ? '¥' + Number(q.price).toLocaleString('zh-CN') + ' ' + (q.unit || '') : '一单一议' }}</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed } from 'vue'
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
.profile-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}
.p-stat {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
  display: grid;
  gap: 2px;
}
.p-stat strong { font-size: 1.15rem; color: var(--ink); }
.profile-sec { margin-top: 14px; }
.profile-list { display: grid; gap: 6px; }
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
