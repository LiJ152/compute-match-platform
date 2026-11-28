<template>
  <div class="page">
    <div class="head"><h1>我的</h1><p>测试版没有登录，在这里切换身份试效果</p></div>

    <van-cell-group inset class="grp" title="现在的身份">
      <van-radio-group v-model="db.role">
        <van-cell title="我（跟单）" label="能记录、改单、推进阶段" clickable @click="db.role = 'me'">
          <template #right-icon><van-radio name="me" /></template>
        </van-cell>
        <van-cell title="老板" label="只能看，不能改" clickable @click="db.role = 'boss'">
          <template #right-icon><van-radio name="boss" /></template>
        </van-cell>
      </van-radio-group>
    </van-cell-group>

    <van-cell-group inset class="grp" title="老板能看到什么">
      <van-cell center title="进价、报价、差价" label="关掉后，老板看不到单子里的钱">
        <template #right-icon><van-switch v-model="db.bossSeesMoney" size="20" /></template>
      </van-cell>
    </van-cell-group>

    <van-cell-group inset class="grp" title="测试数据">
      <van-cell title="恢复示例数据" label="清掉你在测试版里改过的内容" is-link @click="reset" />
    </van-cell-group>

    <div class="ver mute">撮合跟进 测试版 0.1</div>
  </div>
</template>

<script setup>
import { showConfirmDialog, showToast } from 'vant'
import { db, resetDemo } from '../store'
function reset() {
  showConfirmDialog({ title: '恢复示例数据？', message: '测试版里新建和改过的内容都会清掉。' })
    .then(() => { resetDemo(); showToast('已恢复') }).catch(() => {})
}
</script>

<style scoped>
.grp { margin-top: 12px; }
.ver { text-align: center; font-size: 12px; padding: 24px 0; }
</style>
