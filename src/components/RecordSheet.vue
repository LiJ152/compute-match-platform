<template>
  <van-popup :show="show" @update:show="v => emit('update:show', v)" position="bottom" round
    :style="{ maxHeight: '90vh' }" closeable safe-area-inset-bottom @open="onOpen">
    <div class="sheet">
      <div class="title">记一笔</div>

      <van-field label="哪一单" is-link readonly :model-value="dealText" placeholder="选一单" @click="pickShow = true" />
      <van-field v-model="text" type="textarea" rows="5" autosize maxlength="2000"
        placeholder="在微信里长按聊天记录 → 多选 → 复制，粘贴到这里。也可以直接打字。" />
      <div class="tools">
        <van-button size="small" plain type="primary" icon="records-o" @click="paste">从剪贴板粘贴</van-button>
        <van-button size="small" plain @click="text = DEMO">填示例聊天</van-button>
      </div>

      <van-button v-if="!parsed" block type="primary" :disabled="!text.trim() || !dealId" @click="parse">整理一下</van-button>

      <template v-if="parsed">
        <div class="hint">测试版用简单规则整理，正式版换成 AI。下面每一项都可以改。</div>
        <van-cell-group inset class="res">
          <van-field v-model="parsed.sum" label="记录" type="textarea" autosize />
          <van-field v-model="parsed.next" label="下一步" placeholder="不改就留空" />
          <van-field :model-value="parsed.due" label="期限" is-link readonly placeholder="不改就留空" @click="dateShow = true" />
          <van-field v-if="parsed.stock" v-model="parsed.stock" label="上游库存" />
        </van-cell-group>
        <div class="btns">
          <van-button plain @click="parsed = null">重新整理</van-button>
          <van-button type="primary" style="flex:1" @click="save">保存</van-button>
        </div>
      </template>
    </div>

    <van-popup v-model:show="pickShow" position="bottom" round>
      <van-picker :columns="dealCols" @confirm="({ selectedValues }) => { dealId = selectedValues[0]; pickShow = false }" @cancel="pickShow = false" />
    </van-popup>
    <van-popup v-model:show="dateShow" position="bottom" round>
      <van-date-picker :model-value="dateVal" title="期限" @confirm="onDate" @cancel="dateShow = false" />
    </van-popup>
  </van-popup>
</template>

<script setup>
import { ref, computed } from 'vue'
import { showToast } from 'vant'
import { db, D, U, dealOf, addLog, today } from '../store'
import { parseChat, DEMO } from '../parse'

const props = defineProps({ show: Boolean, dealId: String })
const emit = defineEmits(['update:show'])
const dealId = ref(''), text = ref(''), parsed = ref(null)
const pickShow = ref(false), dateShow = ref(false)

const dealCols = computed(() => db.deals.map(k => ({ text: `${D(k.down)?.name} · ${D(k.down)?.need}`, value: k.id })))
const dealText = computed(() => { const k = dealOf(dealId.value); return k ? `${D(k.down)?.name} · ${D(k.down)?.need}` : '' })
const dateVal = computed(() => (parsed.value?.due || today()).split('-'))

function onOpen() { dealId.value = props.dealId || ''; parsed.value = null }
async function paste() {
  try { text.value = await navigator.clipboard.readText() } catch { showToast('浏览器不让读剪贴板，请长按输入框粘贴') }
}
function parse() {
  const k = dealOf(dealId.value)
  parsed.value = parseChat(text.value, k)
}
function onDate({ selectedValues }) { parsed.value.due = selectedValues.join('-'); dateShow.value = false }
function save() {
  const k = dealOf(dealId.value), p = parsed.value
  addLog(k, p.sum.trim() || text.value.trim().slice(0, 200))
  if (p.next) k.next = p.next
  if (p.due) k.due = p.due
  if (p.stock && p.upId) { U(p.upId).stock = p.stock; U(p.upId).checked = today() }
  showToast('已保存')
  text.value = ''; parsed.value = null
  emit('update:show', false)
}
</script>

<style scoped>
.sheet { padding: 16px 0 20px; }
.title { font-size: 18px; font-weight: 700; padding: 0 16px 8px; }
.tools { display: flex; gap: 8px; padding: 8px 16px 12px; }
.sheet > .van-button { margin: 0 16px; width: calc(100% - 32px); }
.hint { font-size: 12px; color: #9ca3af; padding: 14px 16px 6px; }
.res { margin: 0 12px; background: #f9fafb; }
.btns { display: flex; gap: 10px; padding: 14px 16px 0; }
</style>
