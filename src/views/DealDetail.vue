<template>
  <div v-if="k" class="detail">
    <van-nav-bar :title="D(k.down)?.name" left-arrow @click-left="back" safe-area-inset-top />
    <div class="hero">
      <div class="need">{{ D(k.down)?.need }}<span v-if="k.qty" class="mute"> · {{ k.qty }}</span></div>
      <van-steps :active="k.stage" active-color="#1d4ed8" class="steps">
        <van-step v-for="s in STAGES" :key="s">{{ s }}</van-step>
      </van-steps>
    </div>

    <van-cell-group inset class="grp">
      <van-cell title="下一步" :label="k.next" :is-link="!isBoss()" @click="edit('next')" />
      <van-cell title="期限" :is-link="!isBoss()" @click="!isBoss() && (dateShow = true)">
        <template #value><span :class="{ late: daysLate(k) > 0 }">{{ k.due.slice(5).replace('-', '/') }} · {{ dueLabel(k) }}</span></template>
      </van-cell>
    </van-cell-group>

    <van-cell-group inset class="grp" title="两头">
      <van-cell v-for="u in ups" :key="u.id" :title="'上游 · ' + u.name" :label="u.stock" :value="u.who" />
      <van-cell v-if="!ups.length" title="上游" value="还没找到" />
      <van-cell :title="'下游 · ' + D(k.down)?.name" :label="D(k.down)?.note" :value="D(k.down)?.who" />
    </van-cell-group>

    <van-cell-group v-if="!isBoss() || showMoney" inset class="grp" title="钱">
      <van-cell title="进价" :value="money(k.buy)" :is-link="!isBoss()" @click="edit('buy')" />
      <van-cell title="报价" :value="money(k.sell)" :is-link="!isBoss()" @click="edit('sell')" />
      <van-cell title="差价"><template #value><span class="gain">{{ gain(k) != null ? money(gain(k)) : '—' }}</span></template></van-cell>
    </van-cell-group>

    <div class="sect"><span>跟进记录</span><span>{{ k.log.length }} 条</span></div>
    <div class="logs">
      <div v-for="(l, i) in k.log" :key="i" class="log">
        <div class="dot" />
        <div class="t">{{ l.t }}</div>
        <div class="d mute">{{ l.d.slice(5).replace('-', '/') }}</div>
      </div>
    </div>

    <div v-if="!isBoss()" class="bottom">
      <van-button plain type="primary" @click="onStep" :disabled="k.stage >= 6">推进到「{{ STAGES[Math.min(k.stage + 1, 6)] }}」</van-button>
      <van-button type="primary" icon="edit" style="flex:1" @click="openRecord(k.id)">记一笔</van-button>
    </div>

    <van-dialog v-model:show="dlg.show" :title="dlg.title" show-cancel-button @confirm="saveEdit">
      <van-field v-model="dlg.val" :type="dlg.num ? 'number' : 'textarea'" autosize :placeholder="dlg.ph" />
    </van-dialog>
    <van-popup v-model:show="dateShow" position="bottom" round>
      <van-date-picker :model-value="k.due.split('-')" title="期限" @confirm="({ selectedValues }) => { k.due = selectedValues.join('-'); dateShow = false }" @cancel="dateShow = false" />
    </van-popup>
  </div>
  <van-empty v-else description="这一单不存在" />
</template>

<script setup>
import { computed, inject, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showToast } from 'vant'
import { db, STAGES, D, U, dealOf, daysLate, dueLabel, gain, isBoss, stepStage } from '../store'

const route = useRoute(), router = useRouter()
const openRecord = inject('openRecord')
const k = computed(() => dealOf(route.params.id))
const ups = computed(() => k.value.up.map(U).filter(Boolean))
const showMoney = computed(() => db.bossSeesMoney)
const money = v => v == null ? '—' : `${v} ${k.value.unit}`
const dateShow = ref(false)
const dlg = reactive({ show: false, key: '', title: '', val: '', num: false, ph: '' })

function back() { history.length > 1 ? router.back() : router.push('/today') }
function onStep() { stepStage(k.value); showToast('已推进到「' + STAGES[k.value.stage] + '」') }
function edit(key) {
  if (isBoss()) return
  const map = { next: ['下一步', false, '要做什么'], buy: ['进价（' + (k.value.unit || '单位') + '）', true, '上游给的价'], sell: ['报价（' + (k.value.unit || '单位') + '）', true, '报给下游的价'] }
  const [title, num, ph] = map[key]
  Object.assign(dlg, { show: true, key, title, num, ph, val: k.value[key] ?? '' })
}
function saveEdit() {
  const v = dlg.num ? (dlg.val === '' ? null : +dlg.val) : String(dlg.val).trim()
  k.value[dlg.key] = v
}
</script>

<style scoped>
.detail { padding-bottom: calc(80px + env(safe-area-inset-bottom)); }
.hero { background: #fff; padding: 12px 16px 4px; }
.need { font-size: 15px; font-weight: 600; }
.steps { padding: 10px 0 0; }
.steps :deep(.van-step__title) { font-size: 11px; }
.grp { margin-top: 12px; }
.logs { background: #fff; margin: 0 16px; border-radius: 8px; padding: 6px 14px; }
.log { position: relative; padding: 10px 0 10px 16px; border-bottom: 1px solid #f3f4f6; }
.log:last-child { border: 0; }
.dot { position: absolute; left: 0; top: 17px; width: 7px; height: 7px; border-radius: 50%; background: #d1d5db; }
.log:first-child .dot { background: #1d4ed8; }
.t { font-size: 14px; line-height: 1.55; }
.d { font-size: 12px; margin-top: 2px; }
.bottom { position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; display: flex; gap: 10px;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: #fff; box-shadow: 0 -1px 0 #eee; box-sizing: border-box; z-index: 10; }
</style>
