<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <section class="modal-card tax-settings-modal" role="dialog" aria-modal="true" aria-label="全局业务与税率设置">
      <div class="card-h">
        <b>全局业务与税率设置</b>
        <span class="tag amber">示例值 · 待财务确认</span>
        <button class="link-button" type="button" @click="$emit('close')">关闭</button>
      </div>
      <div class="card-body">
        <div class="section-title" style="margin-top:0"><h2>税率参数</h2><span>变更只用于新单，历史撮合单保留创建时快照</span></div>
        <div class="tax-config-grid">
          <label class="field">服务器租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.serverRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">卡时 / 卡月服务 <span class="input-suffix"><input v-model.number="taxForm.defaults.computeService" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">算力机柜租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.cabinetRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">居间服务费 <span class="input-suffix"><input v-model.number="taxForm.defaults.brokerage" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">公司中介 <span class="input-suffix"><input v-model.number="taxForm.defaults.companyIntermediary" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">个人代开参考下限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMin" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">个人代开参考上限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMax" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">附加率 <span class="input-suffix"><input v-model.number="taxForm.additionalRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">所得税率 <span class="input-suffix"><input v-model.number="taxForm.incomeTaxRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">印花税率 <span class="input-suffix"><input v-model.number="taxForm.stampRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
          <label class="field">纳税人身份
            <select v-model="taxForm.taxpayerType" class="select"><option>一般纳税人</option><option>小规模纳税人</option></select>
          </label>
          <label class="field">中介费用预警阈值 <span class="input-suffix"><input v-model.number="taxForm.intermediaryLimitRatio" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
        </div>

        <div class="section-title"><h2>工作台规则与默认值</h2><span>影响督办分流与新建资源默认地域</span></div>
        <div class="tax-config-grid">
          <label class="field">税后净收入目标 <span class="input-suffix"><input v-model.number="netIncomeTarget" class="input" type="number" min="1" step="1000"><i>元</i></span></label>
          <label class="field">低预算线上触达阈值 <span class="input-suffix"><input v-model.number="lowBudgetThreshold" class="input" type="number" min="0" step="1000"><i>元</i></span></label>
          <label class="field">低预算判定口径
            <select v-model="lowBudgetBasis" class="select">
              <option value="monthly">按月折算预算</option>
              <option value="total">按合同总预算</option>
            </select>
          </label>
          <label class="field">界面基准字号
            <select v-model.number="fontSize" class="select">
              <option :value="12">12px（紧凑）</option>
              <option :value="13">13px（偏小）</option>
              <option :value="14">14px（默认）</option>
              <option :value="15">15px（舒适）</option>
              <option :value="16">16px（大号）</option>
              <option :value="18">18px（超大）</option>
            </select>
          </label>
        </div>
        <div class="field" style="margin-top:12px"><span>默认供应方所在地（新建资源自动继承，可逐条覆盖）</span><RegionPicker v-model="defaultRegion" /></div>
        <div class="tax-config-actions">
          <span class="small muted">低预算阈值以下线索仅进线上触达队列，不生成电话任务。</span>
          <button class="btn btn-pri" type="button" @click="saveAll">保存全局设置</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import RegionPicker from './RegionPicker.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true }
})
const emit = defineEmits(['close', 'saved', 'notify'])

const taxForm = reactive({ ...props.state.taxConfig, defaults: { ...props.state.taxConfig.defaults } })
const defaultRegion = ref(props.state.settings?.defaultRegion || '')
const netIncomeTarget = ref(Number(props.state.settings?.netIncomeTarget) || 1000000)
const lowBudgetThreshold = ref(Number(props.state.settings?.lowBudgetThreshold ?? 100000))
const lowBudgetBasis = ref(props.state.settings?.lowBudgetBasis || 'monthly')
const fontSize = ref(Number(props.state.settings?.fontSize) || 14)

watch(() => props.state.taxConfig, (value) => {
  Object.assign(taxForm, value, { defaults: { ...value.defaults } })
}, { deep: true })

function saveAll() {
  try {
    props.api.changeTaxConfig({
      ...taxForm,
      defaults: { ...taxForm.defaults },
      confirmationStatus: '待财务确认'
    })
    props.api.saveSettings({
      defaultRegion: defaultRegion.value,
      netIncomeTarget: Number(netIncomeTarget.value) || 1000000,
      lowBudgetThreshold: Number(lowBudgetThreshold.value) >= 0 ? Number(lowBudgetThreshold.value) : 100000,
      lowBudgetBasis: lowBudgetBasis.value,
      fontSize: fontSize.value
    })
    emit('saved', '全局设置已保存，税率标记仍为待财务确认')
    emit('close')
  } catch (error) {
    emit('notify', error.message || '全局设置保存失败')
  }
}
</script>

<style scoped>
.tax-settings-modal { width: min(880px, calc(100% - 32px)); max-height: 88vh; overflow: auto; }
.tax-config-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px 12px; }
.tax-config-grid .field { font-size:.78rem; }
.input-suffix { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.input-suffix .input { min-width: 0; }
.input-suffix i { color: var(--ink-3); font-size:.78rem; font-style: normal; }
.tax-config-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 13px; padding-top: 11px; border-top: 1px solid var(--line-soft); }
@media (max-width: 1280px) { .tax-config-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 760px) { .tax-config-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tax-config-actions { align-items: flex-start; flex-direction: column; } }
</style>
