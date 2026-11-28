<template>
  <section class="page">
    <div class="page-head">
      <div><h1>需求库</h1><p>需求可以先行登记，资料缺失会显示待补；地域偏好按每条规则记录。</p></div>
      <div class="page-head-actions"><button class="btn" @click="$emit('record')">聊天导入</button><button class="btn" @click="$emit('navigate','match')">供需匹配</button><button class="btn btn-pri" @click="showForm=!showForm">{{ showForm?'收起新建':'＋ 新建需求' }}</button></div>
    </div>
    <div v-if="showForm" class="card new-demand">
      <div class="card-h"><b>新建需求</b><span class="tag amber">缺少字段可先保存为待补</span></div>
      <div class="card-body">
        <div class="form-grid cols-3">
          <label class="field required"><span class="field-label">客户名称</span><input v-model="form.customerName" class="input" placeholder="公司或机构名称"></label>
          <label class="field"><span class="field-label">业务线</span><select v-model="form.serviceType" class="select"><option>裸金属整机</option><option>服务器租赁</option><option>卡时服务</option><option>卡月服务</option><option>算力机柜租赁</option></select></label>
          <label class="field"><span class="field-label">用途</span><input v-model="form.purpose" class="input" placeholder="如训练、推理、渲染"></label>
          <label class="field"><span class="field-label">需求来源</span><select v-model="form.source" class="select"><option v-for="s in DEMAND_SOURCES" :key="s">{{ s }}</option></select></label>
          <label v-if="form.source==='中介介绍'" class="field"><span class="field-label">介绍中介</span><select v-model="form.intermediaryId" class="select"><option value="">选择中介</option><option v-for="item in state.intermediaries" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
          <label class="field"><span class="field-label">总卡数</span><input v-model.number="form.totalCards" type="number" min="0" class="input" placeholder="如 16"></label>
          <label class="field"><span class="field-label">整机台数</span><input v-model.number="form.machineCount" type="number" min="0" class="input" placeholder="如 2"></label>
          <label class="field"><span class="field-label">预算金额（元）</span><input v-model.number="form.budget" type="number" min="0" class="input" placeholder="可留空待补"></label>
          <label class="field"><span class="field-label">预算周期</span><select v-model="form.budgetPeriod" class="select"><option>月</option><option>总额</option><option>年</option></select></label>
          <label class="field"><span class="field-label">租期（月）</span><input v-model.number="form.rentMonths" type="number" min="0" class="input" placeholder="待补"></label>
          <label class="field"><span class="field-label">投标/响应截止</span><input v-model="form.bidDeadline" type="date" class="input"></label>
          <label class="field"><span class="field-label">要求发票</span><select v-model="form.invoiceRequirement" class="select"><option>不限</option><option>专票</option><option>普票</option></select></label>
          <label class="field"><span class="field-label">组网需求</span><select v-model="form.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
          <label class="field"><span class="field-label">付款偏好</span><select v-model="form.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
        </div>
        <div class="form-grid cols-2" style="margin-top:10px">
          <label class="field"><span class="field-label">客户说的品牌</span><select v-model="form.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
          <label class="field"><span class="field-label">型号 / 规格（客户原话）</span><input v-model="form.modelText" class="input" placeholder="如 4090 八卡整机 / H200 / 昇腾 910B"></label>
          <label v-if="form.customerBrand==='其他'" class="field"><span class="field-label">自定义品牌</span><input v-model="form.customerBrandCustom" class="input" placeholder="客户提到的品牌"></label>
        </div>
        <details class="spec-details">
          <summary>精确芯片型号（可选，供精准匹配；切换上级清空下级）</summary>
          <ModelCascade v-model="modelPick" :catalog="state.settings.modelCatalog"/>
        </details>
        <div class="field" style="margin-top:10px"><span class="field-label">需求地域（省市字典 + 自定义标签）</span><RegionPicker v-model="form.region"/></div>
        <div class="region-block">
          <div class="field-label">地域接受规则 <span class="muted">· 不预设单一地区</span></div>
          <div class="region-rule-row">
            <input v-model="regionRule.name" class="input" placeholder="省 / 市 / 标签">
            <select v-model="regionRule.attitude" class="select"><option>未询问</option><option>接受</option><option>有条件</option><option>拒绝</option></select>
            <input v-model="regionRule.reason" class="input" placeholder="原因 / 客户原话，可留空">
            <button class="btn btn-sm" @click="addRegionRule">添加规则</button>
          </div>
          <div class="rule-chips"><span v-for="(rule,index) in form.regionAcceptance.rules" :key="index" :class="['tag', rule.attitude==='拒绝'?'red':rule.attitude==='有条件'?'amber':'teal']">{{ rule.region }} · {{ rule.attitude }} <button @click="form.regionAcceptance.rules.splice(index,1)" aria-label="移除地域规则">×</button></span></div>
        </div>
        <div class="form-actions"><button class="btn" @click="showForm=false">取消</button><button class="btn btn-pri" @click="createDemand">保存需求</button></div>
      </div>
    </div>
    <section class="card">
      <div class="toolbar">
        <input v-model="query" class="input" style="width:220px" placeholder="搜索客户、联系人、型号、地域">
        <select v-model="statusFilter" class="select"><option value="">全部状态</option><option v-for="s in statuses" :key="s">{{ s }}</option></select>
        <select v-model="regionFilter" class="select"><option value="">全部地域规则</option><option>接受</option><option>有条件</option><option>拒绝</option><option>未询问</option></select>
        <select v-model="invoiceFilter" class="select"><option value="">全部发票要求</option><option>专票</option><option>普票</option><option>不限</option></select>
        <span class="toolbar-spacer"></span><span class="muted small">{{ filtered.length }} 条需求</span>
      </div>
      <div class="table-wrap"><table class="table demand-table">
        <thead><tr><th style="width:17%">客户 / 负责人</th><th style="width:20%">需求规格</th><th style="width:15%">数量 / 租期</th><th style="width:16%">地域 / 发票</th><th style="width:13%">预算 / 截止</th><th style="width:11%">状态</th><th style="width:8%">完整度</th></tr></thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.id" :class="{demo:item.isDemo}" @click="$emit('navigate','demand-detail',item.id)">
            <td><span class="row-title">{{ item.customerName || '客户待补' }}</span><span class="row-sub">{{ item.owner || '负责人待补' }} · {{ item.source || '手动录入' }}</span></td>
            <td><span class="row-title">{{ demandSpec(item) }}</span><span class="row-sub">{{ demandBrand(item) || [item.category,item.brand,item.productLine].filter(Boolean).join(' · ') || item.serviceType }}</span></td>
            <td>{{ quantity(item) }}<span class="row-sub">{{ item.rentMonths ? item.rentMonths+' 个月' : '租期待补' }}</span></td>
            <td><span class="row-title">{{ regionLabel(item.region) || '地域待补' }}</span><span class="row-sub">{{ item.invoiceRequirement || '发票要求待补' }}</span></td>
            <td>{{ item.budget ? money(item.budget) : '预算待补' }}<span class="row-sub">{{ item.bidDeadline || '无截止日期' }}</span></td>
            <td><span :class="['tag',statusClass(item.status)]">{{ item.status || '待核验' }}</span></td>
            <td><span :class="['tag',missing(item).length?'amber':'teal']">{{ missing(item).length ? '待补 ' + missing(item).length : '完整' }}</span></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="7" class="empty"><strong>没有符合条件的需求</strong>调整筛选条件，或新建需求。</td></tr>
        </tbody>
      </table></div>
      <div class="list-footer"><span>新增需求默认为真实业务记录；演示记录带琥珀色标记，可在顶栏切换「仅看真实」。</span><span>{{ filtered.length }} 条</span></div>
    </section>
  </section>
</template>
<script setup>
import { computed, reactive, ref } from 'vue'
import { DEMAND_SOURCES, CUSTOMER_BRANDS, DEMAND_NETWORK_NEEDS, DEMAND_PAYMENT_PREFS } from '../data.js'
import ModelCascade from '../components/ModelCascade.vue'
import RegionPicker from '../components/RegionPicker.vue'
const props=defineProps({state:{type:Object,required:true},api:{type:Object,required:true}})
const emit=defineEmits(['navigate','notify','record'])
const query=ref(''),statusFilter=ref(''),regionFilter=ref(''),invoiceFilter=ref(''),showForm=ref(false)
const statuses=['待核验','需求确认中','已转撮合单','无效·暂停']
const initial=()=>({customerName:'',region:'',source:'手动',owner:'王磊',contacts:[],serviceType:'服务器租赁',purpose:'',networkNeed:'待确认',paymentPreference:'待确认',customerBrand:'',customerBrandCustom:'',modelText:'',category:'GPU',brand:'',productLine:'',model:'',customModel:'',modelSubstitutable:[],totalCards:null,machineCount:null,cardsPerMachine:null,rentMonths:null,startDate:'',budget:null,budgetPeriod:'月',budgetTaxIncluded:true,bidDeadline:'',invoiceRequirement:'不限',regionAcceptance:{mode:'rules',rules:[]},checklist:{},status:'待核验',isDemo:false})
const form=reactive(initial()),regionRule=reactive({name:'',attitude:'未询问',reason:''})
const modelPick=computed({get:()=>({category:form.category,brand:form.brand,productLine:form.productLine,model:form.model,customModel:form.customModel||''}),set:v=>{form.category=v.category;form.brand=v.brand;form.productLine=v.productLine;form.model=v.model;form.customModel=v.customModel}})
const filtered=computed(()=>props.state.demands.filter(d=>{
 if(props.state.settings?.hideDemo&&d.isDemo)return false
 const q=query.value.toLowerCase()
 const matchesQuery=!q||[d.customerName,d.model,d.modelText,d.customerBrand,d.customerBrandCustom,regionLabel(d.region),d.owner,...(d.contacts||[]).flatMap(c=>[c.name,c.phone,c.wechat].filter(Boolean))].join(' ').toLowerCase().includes(q)
 const rules=d.regionAcceptance?.rules||[]
 return matchesQuery&&(!statusFilter.value||d.status===statusFilter.value)&&(!regionFilter.value||rules.some(r=>r.attitude===regionFilter.value||r.acceptance===regionFilter.value))&&(!invoiceFilter.value||d.invoiceRequirement===invoiceFilter.value)
}))
function addRegionRule(){if(!regionRule.name.trim())return;form.regionAcceptance.rules.push({region:regionRule.name.trim(),attitude:regionRule.attitude,reason:regionRule.reason.trim()});regionRule.name='';regionRule.reason=''}
function missing(d){return ['customerName','serviceType','totalCards','rentMonths','budget','invoiceRequirement'].filter(k=>!d[k]&&d[k]!==0).concat(regionLabel(d.region)?[]:['region']).concat((d.model||d.modelText||d.customerBrand)?[]:['model/brand'])}
function cloneJson(value){return JSON.parse(JSON.stringify(value))}
function createDemand(){if(!form.customerName.trim()){emit('notify','请填写客户名称');return}try{const saved=props.api.saveDemand({...cloneJson(form),regionAcceptance:cloneJson(form.regionAcceptance),status:missing(form).length?'待核验':'需求确认中'});showForm.value=false;Object.assign(form,initial());emit('notify','需求已保存：'+saved.customerName)}catch(error){emit('notify',error.message||'保存失败，请重试')}}
function quantity(d){return d.totalCards?d.totalCards+' 卡':d.machineCount?d.machineCount+' 台':'待补'}
function demandSpec(d){return d.modelText||(d.model==='其他'?(d.customModel||'其他型号'):d.model)||'规格待补'}
function demandBrand(d){const b=d.customerBrand==='其他'?(d.customerBrandCustom||'其他品牌'):d.customerBrand;return b||d.brand||''}
function regionLabel(value){if(typeof value==='string')return value;if(!value||typeof value!=='object')return'';return [value.province,value.city,value.customTag,value.label].filter(Boolean).join(' · ')}
function money(n){return'¥'+Number(n).toLocaleString('zh-CN',{maximumFractionDigits:0})}
function statusClass(s){return s==='已转撮合单'?'teal':s==='无效·暂停'?'gray':s==='需求确认中'?'blue':'amber'}
</script>
<style scoped>
.new-demand{margin-bottom:12px}.spec-details{margin-top:10px;border:1px solid var(--line-soft);border-radius:8px;padding:8px 12px}.spec-details summary{cursor:pointer;color:var(--ink-2);font-size:.86rem}.spec-details[open] summary{margin-bottom:8px}.region-block{margin-top:12px;padding:10px;border-radius:7px;background:#f8f9fc}.region-rule-row{display:grid;grid-template-columns:1fr 120px 1.5fr auto;gap:7px;margin-top:7px}.rule-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.rule-chips button{padding:0;border:0;background:transparent;color:inherit;font-size:.92rem}.form-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:12px}.list-footer{display:flex;justify-content:space-between;padding:9px 12px;border-top:1px solid var(--line-soft);color:var(--ink-3);font-size:.75rem}
.demand-table tbody tr{cursor:pointer}
</style>
