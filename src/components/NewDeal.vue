<template>
  <van-popup :show="show" @update:show="v => emit('update:show', v)" position="bottom" round closeable safe-area-inset-bottom>
    <div class="sheet">
      <div class="title">新单</div>
      <van-cell-group>
        <van-field label="下游客户" is-link readonly :model-value="D(form.down)?.name" placeholder="选客户" @click="pick = 'down'" />
        <van-field v-if="form.down === '_new'" v-model="form.newName" label="客户名称" placeholder="比如：某科技公司" />
        <van-field v-model="form.need" label="要什么" placeholder="裸金属物理整机配置、台数、部署地、上线时间和租期" />
        <van-field label="上游" is-link readonly :model-value="upText" placeholder="可以先不选" @click="pick = 'up'" />
        <van-field v-model="form.next" label="下一步" placeholder="补齐负责人、预算/资金来源或书面库存与交期" />
        <van-field label="期限" is-link readonly :model-value="form.due" @click="pick = 'date'" />
      </van-cell-group>
      <div class="btns"><van-button block type="primary" :disabled="!canSave" @click="save">建好了</van-button></div>
    </div>

    <van-popup :show="pick === 'down'" @update:show="pick = ''" position="bottom" round>
      <van-picker :columns="downCols" @confirm="({ selectedValues }) => { form.down = selectedValues[0]; fillNeed(); pick = '' }" @cancel="pick = ''" />
    </van-popup>
    <van-action-sheet :show="pick === 'up'" @update:show="pick = ''" title="选上游（可多选）">
      <van-checkbox-group v-model="form.up" class="ups">
        <van-cell v-for="u in db.up" :key="u.id" :title="u.name" :label="u.stock" clickable @click="toggle(u.id)">
          <template #right-icon><van-checkbox :name="u.id" @click.stop /></template>
        </van-cell>
      </van-checkbox-group>
      <div class="btns"><van-button block type="primary" @click="pick = ''">好了</van-button></div>
    </van-action-sheet>
    <van-popup :show="pick === 'date'" @update:show="pick = ''" position="bottom" round>
      <van-date-picker :model-value="form.due.split('-')" title="期限" @confirm="({ selectedValues }) => { form.due = selectedValues.join('-'); pick = '' }" @cancel="pick = ''" />
    </van-popup>
  </van-popup>
</template>

<script setup>
import { reactive, ref, computed } from 'vue'
import { showToast } from 'vant'
import { db, D, U, today, newId, addLog } from '../store'

defineProps({ show: Boolean })
const emit = defineEmits(['update:show'])
const pick = ref('')
const blank = () => ({ down: '', newName: '', need: '', up: [], next: '', due: today() })
const form = reactive(blank())

const downCols = computed(() => [...db.down.map(d => ({ text: d.name, value: d.id })), { text: '+ 新客户', value: '_new' }])
const upText = computed(() => form.up.map(i => U(i)?.name).join('、'))
const canSave = computed(() => form.down && (form.down !== '_new' || form.newName.trim()) && form.need.trim())
function fillNeed() { const d = D(form.down); if (d && !form.need) form.need = d.need }
function toggle(id) { const i = form.up.indexOf(id); i < 0 ? form.up.push(id) : form.up.splice(i, 1) }

function save() {
  let downId = form.down
  if (downId === '_new') {
    downId = newId('d')
    db.down.push({ id: downId, name: form.newName.trim(), need: form.need.trim(), who: '', phone: '', note: '' })
  }
  const k = { id: newId('k'), down: downId, up: [...form.up], stage: form.up.length ? 1 : 0, buy: null, sell: null,
    unit: '', qty: '', next: form.next.trim() || '问清需求', due: form.due, log: [] }
  addLog(k, '新建：' + form.need.trim())
  db.deals.push(k)
  Object.assign(form, blank())
  showToast('已建好')
  emit('update:show', false)
}
</script>

<style scoped>
.sheet { padding: 16px 0 12px; }
.title { font-size: 18px; font-weight: 700; padding: 0 16px 8px; }
.btns { padding: 14px 16px; }
.ups { max-height: 50vh; overflow: auto; }
</style>
