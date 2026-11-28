<template>
  <div class="page">
    <div class="head">
      <div class="top">
        <h1>上下游</h1>
        <van-button v-if="!isBoss()" size="small" type="primary" round icon="plus" @click="openEdit()">添加</van-button>
      </div>
    </div>
    <van-tabs v-model:active="side" sticky>
      <van-tab :title="'上游 ' + db.up.length" name="up" />
      <van-tab :title="'下游 ' + db.down.length" name="down" />
    </van-tabs>
    <van-search v-model="kw" placeholder="搜名称、联系人、卡型" shape="round" />

    <template v-if="side === 'up'">
      <div v-for="u in ups" :key="u.id" class="item" @click="openView(u)">
        <div class="l1"><span class="name">{{ u.name }}</span>
          <span class="chk" :class="{ late: stale(u) }">{{ checkedText(u) }}</span></div>
        <div class="l2">{{ u.stock }}</div>
        <div class="l3"><span class="price">{{ u.price }}</span><span class="mute">{{ u.place }} · {{ u.who }}</span></div>
      </div>
    </template>
    <template v-else>
      <div v-for="d in downs" :key="d.id" class="item" @click="openView(d)">
        <div class="l1"><span class="name">{{ d.name }}</span>
          <span class="chk">{{ dealsOf(d).length ? STAGES[dealsOf(d)[0].stage] : '未建单' }}</span></div>
        <div class="l2">{{ d.need }}</div>
        <div class="l3"><span class="mute">{{ d.who }}{{ d.note ? ' · ' + d.note : '' }}</span></div>
      </div>
    </template>
    <van-empty v-if="(side === 'up' ? ups : downs).length === 0" description="没有找到" />

    <!-- 查看 -->
    <van-popup v-model:show="viewShow" position="bottom" round closeable safe-area-inset-bottom>
      <div v-if="cur" class="sheet">
        <div class="title">{{ cur.name }}</div>
        <van-cell-group>
          <template v-if="side === 'up'">
            <van-cell title="库存" :label="cur.stock" />
            <van-cell title="报价" :value="cur.price" />
            <van-cell title="确认日期" :value="cur.checked" />
            <van-cell title="地点" :value="cur.place" />
          </template>
          <template v-else>
            <van-cell title="需求" :label="cur.need" />
            <van-cell title="备注" :value="cur.note || '—'" />
          </template>
          <van-cell title="联系人" :value="cur.who || '—'" />
          <van-cell v-if="cur.phone" title="电话" :value="cur.phone" is-link :url="'tel:' + cur.phone" />
        </van-cell-group>
        <div class="sect"><span>相关的单</span><span>{{ dealsOf(cur).length }}</span></div>
        <van-cell v-for="k in dealsOf(cur)" :key="k.id" :title="D(k.down)?.name + ' · ' + D(k.down)?.need"
          :label="k.next" :value="STAGES[k.stage]" is-link @click="viewShow = false; $router.push('/deal/' + k.id)" />
        <div v-if="!dealsOf(cur).length" class="none mute">还没有</div>
        <div v-if="!isBoss()" class="btns">
          <van-button v-if="side === 'up'" plain type="primary" @click="markChecked">今天刚确认过</van-button>
          <van-button type="primary" style="flex:1" @click="viewShow = false; openEdit(cur)">修改</van-button>
        </div>
      </div>
    </van-popup>

    <!-- 编辑 -->
    <van-popup v-model:show="editShow" position="bottom" round closeable safe-area-inset-bottom>
      <div class="sheet">
        <div class="title">{{ form.id ? '修改' : '添加' + (side === 'up' ? '上游' : '下游') }}</div>
        <van-cell-group>
          <van-field v-model="form.name" label="名称" required :placeholder="side === 'up' ? '资源方/实际运营方/签约出租方全称' : '终端客户或采购主体全称'" />
          <template v-if="side === 'up'">
            <van-field v-model="form.stock" label="一手资源/可租库存" type="textarea" autosize placeholder="角色及凭证、物理整机配置、可租台数/交期、起租单位、试机与到访条件" />
            <van-field v-model="form.price" label="裸金属报价" placeholder="按台报价、租期、税费及有效期" />
            <van-field v-model="form.place" label="机房地点" />
          </template>
          <template v-else>
            <van-field v-model="form.need" label="物理整机需求" type="textarea" autosize placeholder="用途、GPU/NPU配置、台数、部署地、上线时间、租期" />
            <van-field v-model="form.note" label="项目/预算" placeholder="负责人及采购入口、项目阶段、预算/资金来源、截止时间" />
          </template>
          <van-field v-model="form.who" label="联系人" />
          <van-field v-model="form.phone" label="电话" type="tel" />
        </van-cell-group>
        <div class="btns"><van-button block type="primary" :disabled="!form.name.trim()" @click="saveEdit">保存</van-button></div>
      </div>
    </van-popup>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { showToast } from 'vant'
import { db, STAGES, D, isBoss, today, newId } from '../store'

const side = ref('up'), kw = ref('')
const viewShow = ref(false), editShow = ref(false), cur = ref(null)
const form = ref({ name: '' })

const match = o => !kw.value.trim() || Object.values(o).join(' ').includes(kw.value.trim())
const ups = computed(() => db.up.filter(match).sort((a, b) => (a.checked || '').localeCompare(b.checked || '')))
const downs = computed(() => db.down.filter(match))
const ageDays = u => u.checked ? Math.round((new Date(today()) - new Date(u.checked)) / 864e5) : 99
const stale = u => ageDays(u) > 7
const checkedText = u => { const n = ageDays(u); return n === 0 ? '今天确认' : n >= 99 ? '没确认过' : `${n} 天前确认` }
const dealsOf = o => db.deals.filter(k => side.value === 'up' ? k.up.includes(o.id) : k.down === o.id)

function openView(o) { cur.value = o; viewShow.value = true }
function openEdit(o) {
  form.value = o ? { ...o } : side.value === 'up'
    ? { name: '', stock: '', price: '', place: '', who: '', phone: '', checked: today() }
    : { name: '', need: '', note: '', who: '', phone: '' }
  editShow.value = true
}
function saveEdit() {
  const list = side.value === 'up' ? db.up : db.down
  const f = form.value
  if (f.id) Object.assign(list.find(x => x.id === f.id), f)
  else list.push({ ...f, id: newId(side.value === 'up' ? 'u' : 'd') })
  if (side.value === 'up') list.find(x => x.id === (f.id || list[list.length - 1].id)).checked = today()
  editShow.value = false
  showToast('已保存')
}
function markChecked() { cur.value.checked = today(); showToast('已标记今天确认') }
</script>

<style scoped>
.top { display: flex; justify-content: space-between; align-items: center; }
.item { background: #fff; padding: 12px 16px; border-bottom: 1px solid #f1f2f4; cursor: pointer; }
.item:active { background: #f9fafb; }
.l1 { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.name { font-size: 16px; font-weight: 600; }
.chk { font-size: 12px; color: #9ca3af; white-space: nowrap; }
.l2 { font-size: 14px; margin-top: 4px; }
.l3 { display: flex; gap: 10px; font-size: 12px; margin-top: 4px; }
.price { color: #1d4ed8; }
.sheet { padding: 16px 0 12px; max-height: 85vh; overflow: auto; }
.title { font-size: 18px; font-weight: 700; padding: 0 16px 8px; }
.none { padding: 4px 16px 10px; font-size: 13px; }
.btns { display: flex; gap: 10px; padding: 14px 16px; }
</style>
