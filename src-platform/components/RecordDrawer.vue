<template>
  <div class="drawer-backdrop" @click.self="$emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="record-title">
      <div class="drawer-head"><div><h2 id="record-title">聊天导入 · 沟通整理</h2><span class="muted small">自动分析草稿，需人工逐项确认</span></div><button class="drawer-close" aria-label="关闭" @click="$emit('close')">×</button></div>
      <div class="drawer-body">
        <label class="field"><span>关联撮合单（可选，用于跟进 / 库存 / 报价整理）</span><select v-model="dealId" class="select"><option value="">不关联，仅导入需求 / 资源</option><option v-for="deal in state.deals" :key="deal.id" :value="deal.id">{{ deal.title }}</option></select></label>
        <div class="field" style="margin-top:13px"><span>粘贴沟通内容</span><textarea v-model="sourceText" class="textarea chat-area" placeholder="粘贴聊天、通话记录或沟通摘要，自动识别品牌、型号、数量、租期、价格与地域"></textarea></div>
        <div class="drawer-actions"><button class="btn" @click="sourceText=DEMO">填入演示文本</button><button class="btn btn-pri" @click="prepare">分析为待确认草稿</button></div>
        <div v-if="draft" class="draft-section">
          <div class="banner blue"><strong>草稿待人工确认</strong><span>自动分析来自本地规则，口头或公开信息不会标记为已核验。</span></div>
          <div class="section-title"><h2>新建登记项</h2><span class="muted small">仅勾选的项目会入库</span></div>
          <div class="draft-card" v-if="draft.demand">
            <label class="checkline"><input v-model="selected.demand" type="checkbox"><strong>新建需求 · 来源聊天文本</strong></label>
            <div class="form-grid" style="margin-top:8px">
              <label class="field"><span>客户名称（必填）</span><input v-model="draft.demand.customerName" class="input" placeholder="聊天对应的客户"></label>
              <label class="field"><span>客户说的品牌</span><select v-model="draft.demand.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
              <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.demand.modelText" class="input"></label>
              <label class="field"><span>台数</span><input v-model.number="draft.demand.machineCount" type="number" min="0" class="input"></label>
              <label class="field"><span>卡数</span><input v-model.number="draft.demand.totalCards" type="number" min="0" class="input"></label>
              <label class="field"><span>租期（月）</span><input v-model.number="draft.demand.rentMonths" type="number" min="0" class="input"></label>
              <label class="field"><span>预算（元 / 月）</span><input v-model.number="draft.demand.budget" type="number" min="0" class="input"></label>
            </div>
            <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.demand.region"/></div>
          </div>
          <div class="draft-card" v-if="draft.resource">
            <label class="checkline"><input v-model="selected.resource" type="checkbox"><strong>新建资源 · 待书面核验</strong></label>
            <div class="form-grid" style="margin-top:8px">
              <label class="field"><span>供应方名称（必填）</span><input v-model="draft.resource.supplierName" class="input" placeholder="聊天对应的供应方"></label>
              <label class="field"><span>品牌</span><select v-model="draft.resource.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
              <label class="field"><span>型号 / 规格（原话）</span><input v-model="draft.resource.modelText" class="input"></label>
              <label class="field"><span>可租台数</span><input v-model.number="draft.resource.rentableMachines" type="number" min="0" class="input"></label>
              <label class="field"><span>报价金额（元）</span><input v-model.number="draft.resource.quoteAmount" type="number" min="0" class="input"></label>
              <label class="field"><span>报价单位</span><input v-model="draft.resource.quoteUnit" class="input"></label>
            </div>
            <div class="field" style="margin-top:8px"><span>地域</span><RegionPicker v-model="draft.resource.region"/></div>
            <div class="muted small" style="margin-top:6px">聊天口述库存与报价按「待确认 / 待书面」入库，不会标为已核验。</div>
          </div>
          <template v-if="dealId">
            <div class="section-title"><h2>跟进内容</h2><span class="tag blue">需确认</span></div>
            <div class="draft-card"><textarea v-model="draft.summary" class="textarea"></textarea><label class="checkline"><input v-model="selected.summary" type="checkbox">保存为跟进记录</label></div>
            <div class="section-title"><h2>撮合单提取项</h2><span class="muted small">仅勾选的项目会入库</span></div>
            <div class="draft-card">
              <label class="checkline"><input v-model="selected.next" type="checkbox"><strong>下一步</strong></label>
              <div class="form-grid" style="margin-top:8px"><label class="field"><span>下一步内容</span><input v-model="draft.next" class="input"></label><label class="field"><span>下次跟进日期</span><input v-model="draft.due" type="date" class="input"></label></div>
            </div>
            <div class="draft-card" v-if="draft.stockQty!==null">
              <label class="checkline"><input v-model="selected.stock" type="checkbox"><strong>库存变动 · 待书面确认</strong></label>
              <label class="field" style="margin-top:8px"><span>登记到资源</span><select v-model="draft.resourceId" class="select"><option value="">选择关联资源</option><option v-for="resource in resourcesForDeal" :key="resource.id" :value="resource.id">{{ resource.supplierName }} · {{ resource.modelText || resource.model }}</option></select></label>
              <div class="form-grid" style="margin-top:8px"><label class="field"><span>聊天中提及的剩余数量</span><input v-model.number="draft.stockQty" type="number" min="0" class="input"></label><label class="field"><span>状态</span><div class="static-field"><span class="tag amber">待确认</span>未提供有效书面材料</div></label></div>
            </div>
            <div class="draft-card" v-if="draft.quoteAmount!==null">
              <label class="checkline"><input v-model="selected.quote" type="checkbox"><strong>报价记录 · 待书面确认</strong></label>
              <div class="form-grid" style="margin-top:8px"><label class="field"><span>报价方向</span><select v-model="draft.quoteSide" class="select"><option value="upstream">上游报价</option><option value="customer">对客报价</option></select></label><label class="field"><span>报价金额（元）</span><input v-model.number="draft.quoteAmount" type="number" min="0" class="input"></label><label class="field"><span>单位</span><input v-model="draft.quoteUnit" class="input"></label></div>
              <div class="muted small" style="margin-top:6px">只登记本次对话提及的金额；税率、票种与有效期需后续补充核验。</div>
            </div>
            <div class="draft-card" v-if="draft.intent">
              <label class="checkline"><input v-model="selected.intent" type="checkbox"><strong>意向事件</strong></label>
              <div class="form-grid" style="margin-top:8px"><label class="field"><span>事项</span><select v-model="draft.intentType" class="select"><option>要报价</option><option>看机房</option><option>试机</option></select></label><label class="field"><span>状态</span><select v-model="draft.intentStatus" class="select"><option>提出</option><option>预约</option><option>已完成</option><option>已取消</option><option>客户取消</option></select></label></div>
            </div>
          </template>
          <div class="drawer-save"><button class="btn" @click="draft=null">重新粘贴</button><button class="btn" @click="$emit('close')">取消</button><button class="btn btn-pri" @click="save">确认并保存</button></div>
        </div>
        <div v-else class="empty note-empty"><strong>等待分析</strong>粘贴内容后生成可编辑的待确认草稿。</div>
      </div>
    </aside>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { DEMO, analyzeChat } from '../chatparse.js'
import { CUSTOMER_BRANDS, SERVER_BRANDS } from '../data.js'
import RegionPicker from './RegionPicker.vue'
const props=defineProps({state:{type:Object,required:true},api:{type:Object,required:true},dealId:{type:String,default:''}})
const emit=defineEmits(['close','saved'])
const sourceText=ref(''),dealId=ref(props.dealId),draft=ref(null)
const selected=ref({summary:true,next:true,stock:true,quote:true,intent:true,demand:true,resource:true})
const activeDeal=computed(()=>props.state.deals.find(d=>d.id===dealId.value))
const resourcesForDeal=computed(()=>{const deal=activeDeal.value;const ids=new Set([deal?.primaryResourceId,...(deal?.candidateResourceIds||[])].filter(Boolean));return props.state.resources.filter(r=>!ids.size||ids.has(r.id))})
watch(()=>props.dealId,value=>{dealId.value=value||''})
function prepare(){
  if(!sourceText.value.trim()){alert('请先粘贴沟通内容');return}
  const parsed=analyzeChat(sourceText.value)
  draft.value={
    ...parsed,
    demand:parsed.demandDraft?{...parsed.demandDraft}:null,
    resource:parsed.resourceDraft?{...parsed.resourceDraft}:null,
    resourceId:resourcesForDeal.value[0]?.id||'',
    quoteSide:'upstream',
    intentStatus:'提出'
  }
  selected.value={summary:true,next:Boolean(parsed.next||parsed.due),stock:Boolean(parsed.stockQty),quote:Boolean(parsed.quoteAmount),intent:parsed.intent,demand:Boolean(parsed.demandDraft),resource:Boolean(parsed.resourceDraft)}
}
function save(){
  const changes=[]
  try{
    if(selected.value.demand&&draft.value.demand){
      if(!draft.value.demand.customerName.trim()){alert('请填写需求客户名称');return}
      props.api.saveDemand({...cloneJson(draft.value.demand),isDemo:false,status:'待核验'})
      changes.push('新需求')
    }
    if(selected.value.resource&&draft.value.resource){
      if(!draft.value.resource.supplierName.trim()){alert('请填写供应方名称');return}
      const r=cloneJson(draft.value.resource)
      const quotes=r.quoteAmount?[{id:props.api.makeId('quote_'),amount:r.quoteAmount,unit:r.quoteUnit,priceMode:'含税',taxRate:props.state.taxConfig.defaults.serverRental??13,invoiceType:'待补',sourceType:'人工确认',validUntil:'',status:'草稿',createdAt:new Date().toISOString()}]:[]
      const stockQty=r.stockQty
      delete r.quoteAmount;delete r.quoteUnit;delete r.stockQty
      props.api.saveResource({...r,stock:{qty:Number(stockQty)||0,confirmedAt:'',validUntil:'',note:'聊天口述库存，待书面确认',status:''},stockConfirmMethod:'待确认',quotes,isDemo:false})
      changes.push('新资源')
    }
    const entityId=dealId.value
    if(entityId){
      if(selected.value.summary&&draft.value.summary.trim()){
        props.api.addFollowUp('deal',entityId,{content:draft.value.summary,channel:'聊天整理',nextFollowUpAt:selected.value.next?draft.value.due:'',by:activeDeal.value?.owner||'',origin:'chat整理·已确认'})
        changes.push('跟进')
      }
      if(selected.value.next&&(draft.value.next||draft.value.due))props.api.saveDeal({...cloneJson(activeDeal.value),nextStep:draft.value.next||activeDeal.value.nextStep,nextStepDue:draft.value.due||activeDeal.value.nextStepDue})
      if(selected.value.stock&&draft.value.stockQty!==null&&draft.value.resourceId){
        const resource=props.state.resources.find(r=>r.id===draft.value.resourceId)
        props.api.saveResource({...cloneJson(resource),stock:{...resource.stock,qty:Number(draft.value.stockQty),confirmedAt:'',sourceType:'人工确认',note:'聊天口述库存，待书面确认'},stockConfirmMethod:'口头确认'})
        changes.push('库存待确认')
      }
      if(selected.value.quote&&draft.value.quoteAmount){
        props.api.saveQuote(entityId,draft.value.quoteSide,{amount:Number(draft.value.quoteAmount),unit:draft.value.quoteUnit||'待补',priceMode:'含税',sourceType:'人工确认',taxRate:null,invoiceType:'待补',validUntil:'',changeReason:'聊天整理，待补书面依据'})
        changes.push('报价待书面')
      }
      if(selected.value.intent&&draft.value.intent){
        const event={id:props.api.makeId('intent_'),type:draft.value.intentType,status:draft.value.intentStatus,createdAt:new Date().toISOString(),origin:'chat整理·已确认',note:'聊天整理草稿，经人工确认'}
        props.api.saveDeal({...cloneJson(activeDeal.value),intentEvents:[...(activeDeal.value.intentEvents||[]),event]})
        changes.push('意向事件')
      }
    }
    emit('saved',changes.length?'已保存：'+changes.join('、'):'没有勾选要保存的内容')
  }catch(error){alert(error.message||'保存失败，可检查必填项后重试')}
}
function cloneJson(value){return JSON.parse(JSON.stringify(value))}
</script>
<style scoped>
.chat-area{min-height:160px}.drawer-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:9px}.draft-section{margin-top:16px}.draft-card{margin:9px 0;padding:11px;border:1px solid var(--line);border-radius:7px;background:#fff}.draft-card>.textarea{margin:0 0 8px}.drawer-save{position:sticky;bottom:-17px;display:flex;justify-content:flex-end;gap:7px;margin:12px -18px -17px;padding:11px 18px;border-top:1px solid var(--line);background:#fff}.note-empty{padding:38px 15px}.static-field{min-height:32px;display:flex;align-items:center;gap:8px;color:var(--ink-3);font-size:10px}
</style>