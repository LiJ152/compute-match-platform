<template>
  <div class="page">
    <div class="head">
      <h1>今天</h1>
      <p>{{ dateText }} · <span :class="{ late: late.length }">{{ late.length ? late.length + ' 单超期' : '没有超期' }}</span> · 今天到期 {{ todayList.length }} 单</p>
    </div>
    <van-pull-refresh v-model="loading" @refresh="onRefresh">
      <template v-if="late.length">
        <div class="sect"><span class="late">超期没跟进</span><span>{{ late.length }}</span></div>
        <DealRow v-for="k in late" :key="k.id" :deal="k" />
      </template>
      <template v-if="todayList.length">
        <div class="sect"><span>今天到期</span><span>{{ todayList.length }}</span></div>
        <DealRow v-for="k in todayList" :key="k.id" :deal="k" />
      </template>
      <template v-if="soon.length">
        <div class="sect"><span>三天内</span><span>{{ soon.length }}</span></div>
        <DealRow v-for="k in soon" :key="k.id" :deal="k" />
      </template>
      <van-empty v-if="!late.length && !todayList.length && !soon.length" image="search" description="今天没有要跟进的单" />
      <div v-if="!isBoss()" class="tip mute">左滑一单可以直接记一笔或推进阶段</div>
    </van-pull-refresh>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { showToast } from 'vant'
import { db, daysLate, isBoss } from '../store'
import DealRow from '../components/DealRow.vue'

const loading = ref(false)
const active = computed(() => db.deals.filter(k => k.stage < 6))
const byDue = (a, b) => a.due.localeCompare(b.due)
const late = computed(() => active.value.filter(k => daysLate(k) > 0).sort(byDue))
const todayList = computed(() => active.value.filter(k => daysLate(k) === 0))
const soon = computed(() => active.value.filter(k => daysLate(k) < 0 && daysLate(k) >= -3).sort(byDue))
const d = new Date()
const dateText = `${d.getMonth() + 1} 月 ${d.getDate()} 日 周${'日一二三四五六'[d.getDay()]}`
function onRefresh() { setTimeout(() => { loading.value = false; showToast('已是最新') }, 400) }
</script>

<style scoped>
.tip { text-align: center; font-size: 12px; padding: 18px 0; }
</style>
