<template>
  <van-swipe-cell :disabled="isBoss()">
    <div class="row" @click="$router.push('/deal/' + deal.id)">
      <div class="bar" :class="{ late: daysLate(deal) > 0 }"></div>
      <div class="body">
        <div class="l1">
          <span class="name">{{ D(deal.down)?.name }}</span>
          <span class="due" :class="{ late: daysLate(deal) > 0, today: daysLate(deal) === 0 }">{{ dueLabel(deal) }}</span>
        </div>
        <div class="need">{{ D(deal.down)?.need }}</div>
        <div class="next"><van-icon name="arrow" size="12" /> {{ deal.next }}</div>
        <div class="l4">
          <span class="stage">{{ STAGES[deal.stage] }}</span>
          <span class="mute">{{ upNames(deal) }}</span>
        </div>
      </div>
    </div>
    <template #right>
      <div class="acts">
        <div class="act rec" @click="openRecord(deal.id)">记一笔</div>
        <div class="act step" @click="onStep">推进</div>
      </div>
    </template>
  </van-swipe-cell>
</template>

<script setup>
import { inject } from 'vue'
import { showToast } from 'vant'
import { STAGES, D, upNames, dueLabel, daysLate, isBoss, stepStage } from '../store'
const props = defineProps({ deal: Object })
const openRecord = inject('openRecord')
function onStep() {
  if (props.deal.stage >= STAGES.length - 1) return showToast('已经是最后一步')
  stepStage(props.deal)
  showToast('已推进到「' + STAGES[props.deal.stage] + '」')
}
</script>

<style scoped>
.row { display: flex; background: #fff; cursor: pointer; }
.row:active { background: #f9fafb; }
.bar { width: 3px; flex: none; }
.bar.late { background: #dc2626; }
.body { flex: 1; min-width: 0; padding: 12px 16px 12px 13px; border-bottom: 1px solid #f1f2f4; }
.l1 { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.name { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.due { font-size: 13px; color: #9ca3af; white-space: nowrap; }
.due.today { color: #1d4ed8; font-weight: 600; }
.need { font-size: 13px; color: #6b7280; margin-top: 1px; }
.next { font-size: 14px; color: #111827; margin-top: 6px; display: flex; gap: 4px; align-items: center; }
.next .van-icon { color: #1d4ed8; }
.l4 { display: flex; gap: 8px; align-items: center; margin-top: 6px; font-size: 12px; }
.stage { background: #eff6ff; color: #1d4ed8; padding: 1px 7px; border-radius: 4px; }
.acts { display: flex; height: 100%; }
.act { width: 72px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 14px; cursor: pointer; }
.rec { background: #1d4ed8; }
.step { background: #047857; }
</style>
