<template>
  <div class="demo-bar">测试版 · 数据是编的，存在本机浏览器里</div>
  <router-view v-slot="{ Component }">
    <component :is="Component" @record="openRecord" />
  </router-view>

  <div v-if="!isBoss() && route.meta.tab" class="fab" @click="openRecord()">
    <van-icon name="edit" /> 记一笔
  </div>

  <van-tabbar v-if="route.meta.tab" route :placeholder="false" safe-area-inset-bottom>
    <van-tabbar-item to="/today" icon="todo-list-o" :badge="lateCount || ''">今天</van-tabbar-item>
    <van-tabbar-item to="/deals" icon="exchange">单子</van-tabbar-item>
    <van-tabbar-item to="/contacts" icon="friends-o">上下游</van-tabbar-item>
    <van-tabbar-item to="/mine" icon="user-o">我的</van-tabbar-item>
  </van-tabbar>

  <RecordSheet v-model:show="recordShow" :deal-id="recordDeal" />
</template>

<script setup>
import { ref, computed, provide } from 'vue'
import { useRoute } from 'vue-router'
import { db, isBoss, daysLate } from './store'
import RecordSheet from './components/RecordSheet.vue'

const route = useRoute()
const recordShow = ref(false)
const recordDeal = ref('')
const lateCount = computed(() => db.deals.filter(k => daysLate(k) > 0).length)

function openRecord(id = '') {
  recordDeal.value = typeof id === 'string' ? id : (route.params.id || '')
  recordShow.value = true
}
provide('openRecord', openRecord)
</script>

<style>
.fab {
  position: fixed; z-index: 20; right: max(16px, calc(50% - 224px)); bottom: calc(68px + env(safe-area-inset-bottom));
  background: #1d4ed8; color: #fff; border-radius: 24px; padding: 11px 18px; font-size: 15px; font-weight: 600;
  box-shadow: 0 4px 14px rgba(29, 78, 216, .35); display: flex; align-items: center; gap: 6px; cursor: pointer;
}
.fab:active { transform: scale(.96); }
.van-tabbar { max-width: 480px; left: 50% !important; transform: translateX(-50%); }
</style>
