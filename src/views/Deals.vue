<template>
  <div class="page">
    <div class="head">
      <div class="top">
        <h1>单子</h1>
        <van-button v-if="!isBoss()" size="small" type="primary" round icon="plus" @click="newShow = true">新单</van-button>
      </div>
      <p>在推进 {{ active }} 单</p>
    </div>
    <van-tabs v-model:active="tab" sticky swipeable shrink>
      <van-tab title="全部" name="all" />
      <van-tab v-for="(s, i) in STAGES" :key="s" :title="s + (count(i) ? ' ' + count(i) : '')" :name="i" />
    </van-tabs>
    <van-search v-model="kw" placeholder="搜客户、上游、需求" shape="round" />
    <DealRow v-for="k in list" :key="k.id" :deal="k" />
    <van-empty v-if="!list.length" description="这一档没有单子" />
    <NewDeal v-model:show="newShow" />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { db, STAGES, D, upNames, isBoss } from '../store'
import DealRow from '../components/DealRow.vue'
import NewDeal from '../components/NewDeal.vue'

const tab = ref('all'), kw = ref(''), newShow = ref(false)
const count = i => db.deals.filter(k => k.stage === i).length
const active = computed(() => db.deals.filter(k => k.stage < 6).length)
const list = computed(() => {
  const q = kw.value.trim()
  return db.deals
    .filter(k => tab.value === 'all' || k.stage === tab.value)
    .filter(k => !q || [D(k.down)?.name, D(k.down)?.need, upNames(k), k.next].join(' ').includes(q))
    .sort((a, b) => a.due.localeCompare(b.due))
})
</script>

<style scoped>
.top { display: flex; justify-content: space-between; align-items: center; }
</style>
