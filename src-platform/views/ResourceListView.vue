<template>
  <section class="page">
    <div class="page-head">
      <div><h1>资源库</h1><p>供应方与资源分层登记。库存确认与报价有效期分别记录，确认方式与报价来源决定核验状态。</p></div>
      <div class="page-head-actions"><button class="btn" @click="$emit('record')">聊天导入</button><button v-if="state.role==='boss'" class="btn" @click="openCatalogEditor">维护型号字典</button><button class="btn btn-pri" @click="showForm=!showForm">{{ showForm?'收起新建':'＋ 新建资源' }}</button></div>
    </div>
    <section v-if="showCatalogEditor" class="card catalog-editor">
      <div class="card-h"><b>GPU / NPU 型号字典</b><span class="tag amber">本地可维护配置 · 变更保留在本机演示数据中</span></div>
      <div class="card-body">
        <p class="small muted">按“类别 → 品牌 → 系列 → 型号数组”编辑 JSON。切换上级字段会清空下级已选值。</p>
        <textarea v-model="catalogJson" class="textarea catalog-json" spellcheck="false" aria-label="型号字典 JSON"></textarea>
        <div class="form-actions"><button class="btn" @click="showCatalogEditor=false">取消</button><button class="btn btn-pri" @click="saveCatalog">保存型号字典</button></div>
      </div>
    </section>
    <div v-if="showForm" class="card resource-form">
      <div class="card-h"><b>{{ editingId?'编辑资源':'新建供应方与资源' }}</b><span class="tag amber">库存 / 报价状态独立维护</span></div>
      <div class="card-body">
        <div class="section-title" style="margin-top:0"><h2>供应方</h2><span>主体核验与资源核验分开</span></div>
        <div class="form-grid cols-3">
          <label class="field required"><span>供应方名称</span><input v-model="form.supplierName" class="input" placeholder="公司 / 园区运营方"></label>
          <label class="field"><span>资源归属</span><select v-model="form.ownership" class="select"><option>待确认</option><option>自营</option><option>代理</option><option>园区运营</option></select></label>
          <label class="field"><span>服务类型</span><select v-model="form.serviceType" class="select"><option v-for="t in SERVICE_TYPES" :key="t">{{ t }}</option></select></label>
          <label class="field"><span>主联系人</span><input v-model="contactInput.name" class="input" placeholder="联系人姓名"></label>
          <label class="field"><span>联系电话</span><input v-model="contactInput.phone" class="input" placeholder="手机号"></label>
          <label class="field"><span>微信 / QQ</span><input v-model="contactInput.wechat" class="input" placeholder="微信号"></label>
        </div>
        <div class="field region-field"><span>供应方所在地（省市字典 + 自定义标签，默认继承全局设置）</span><RegionPicker v-model="form.region"/></div>
        <div class="section-title"><h2>品牌与型号</h2><span>按供应方口径登记；芯片型号可选精化</span></div>
        <div class="form-grid cols-3">
          <label class="field"><span>品牌</span><select v-model="form.machineBrand" class="select"><option value="">待补</option><option v-for="b in SERVER_BRANDS" :key="b">{{ b }}</option></select></label>
          <label v-if="form.machineBrand==='其他'" class="field"><span>自定义品牌</span><input v-model="form.machineBrandCustom" class="input" placeholder="品牌 / 整机或显卡型号"></label>
          <label class="field"><span>型号 / 规格（供应方原话）</span><input v-model="form.modelText" class="input" placeholder="如 4090 八卡整机 / H200 SXM 141G"></label>
        </div>
        <details class="spec-details">
          <summary>精确芯片型号（可选，供精准匹配与显存自动带出；上级切换清空下级）</summary>
          <div class="cascade">
            <label class="field"><span>类别</span><select v-model="form.category" class="select" @change="changeCategory"><option value="GPU">GPU</option><option value="NPU">NPU</option></select></label>
            <label class="field"><span>芯片品牌</span><select v-model="form.brand" class="select" @change="changeBrand"><option value="">选择品牌</option><option v-for="brand in brands" :key="brand">{{ brand }}</option></select></label>
            <label class="field"><span>系列 / 产品线</span><select v-model="form.productLine" class="select" @change="changeLine"><option value="">选择系列</option><option v-for="line in lines" :key="line">{{ line }}</option></select></label>
          </div>
          <div class="form-grid cols-3" style="margin-top:10px">
            <label class="field"><span>具体型号</span><select v-model="form.model" class="select" @change="onModel"><option value="">选择型号</option><option v-for="model in models" :key="model">{{ model }}</option><option value="其他">其他</option></select></label>
            <label v-if="form.model==='其他'" class="field"><span>自定义型号</span><input v-model="form.customModel" class="input" placeholder="填写型号并标注规格"></label>
            <label class="field"><span>显存（选型号自动带出，可改）</span><input v-model="form.vram" class="input" placeholder="如 141G"></label>
            <label class="field"><span>替代型号</span><select v-model="form.replacementModels" class="select" multiple size="3"><option v-for="model in allModels" :key="model">{{model}}</option></select></label>
          </div>
        </details>
        <div class="section-title"><h2>规模与当前报价</h2><span>第 1 层 · 30 秒极速建档（可先保存后补）</span></div>
        <div class="form-grid cols-3">
          <label class="field"><span>单机卡数</span><input v-model.number="form.cardsPerMachine" type="number" min="0" class="input"></label>
          <label class="field"><span>可租台数</span><input v-model.number="form.rentableMachines" type="number" min="0" class="input"></label>
          <label class="field"><span>可租卡数（台数 × 单机卡数，自动计算）</span><input :value="autoCards" class="input" readonly tabindex="-1"></label>
          <label class="field"><span>报价金额（元）</span><input v-model.number="quote.amount" type="number" min="0" class="input"></label>
          <label class="field"><span>单位</span><select v-model="quote.unit" class="select"><option>元 / 台 / 月</option><option>元 / 卡 / 月</option><option>元 / 卡 / 小时</option><option>元 / 柜 / 月</option><option>元 / 一次性</option></select></label>
          <label class="field"><span>计价方式</span><select v-model="quote.priceMode" class="select"><option>含税</option><option>未税</option><option>未税+加点</option></select></label>
          <label v-if="state.role==='boss'" class="field"><span>税率 %（待确认示例）</span><input v-model.number="quote.taxRate" type="number" min="0" step="0.01" class="input"></label>
          <label class="field"><span>发票类型</span><select v-model="quote.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
          <label class="field"><span>报价确认来源</span><select v-model="quote.sourceType" class="select"><option value="书面证明">书面证明</option><option value="人工确认">人工确认（待书面）</option><option value="公开来源">公开来源（待核验）</option></select></label>
          <label class="field"><span>报价有效期</span><input v-model="quote.validUntil" type="date" class="input"></label>
        </div>

        <details class="spec-details">
          <summary>第 2 层：商务、付款、组网与库存确认（报价前必问，可先保存后补）</summary>
          <div class="form-grid cols-3" style="margin-top:8px">
            <label class="field"><span>付款方式</span><select v-model="form.paymentMethod" class="select"><option v-for="p in PAYMENT_METHODS" :key="p">{{ p }}</option></select></label>
            <label class="field"><span>交付状态</span><select v-model="form.deliveryMode" class="select"><option v-for="d in DELIVERY_MODES" :key="d">{{ d }}</option></select></label>
            <label class="field"><span>跨节点组网</span><select v-model="form.clusterNetwork" class="select"><option v-for="n in CLUSTER_NETWORK_TYPES" :key="n">{{ n }}</option></select></label>
            <label class="field"><span>最小起租</span><input v-model="form.minRentalUnit" class="input" placeholder="如 1 台 / 8 卡"></label>
            <label class="field"><span>租期要求</span><input v-model="form.rentTerm" class="input" placeholder="如 12 个月起"></label>
            <label class="field"><span>可租起始时间</span><input v-model="form.availableFrom" type="date" class="input"></label>
            <label class="field"><span>签约主体</span><input v-model="form.contractEntity" class="input" placeholder="主体待补"></label>
            <label class="field"><span>{{ state.role==='boss'?'主体发票 / 税率':'主体发票类型' }}</span><select v-model="form.invoiceType" class="select"><option>待补</option><option>专票</option><option>普票</option><option>无票</option></select></label>
            <label v-if="state.role==='boss'" class="field"><span>税率 %（待财务确认示例）</span><input v-model.number="form.taxRate" type="number" min="0" step="0.01" class="input"></label>
            <label class="checkline"><input v-model="form.trialSupported" type="checkbox">支持试机</label>
            <label class="checkline"><input v-model="form.siteVisitAllowed" type="checkbox">允许看机房</label>
          </div>
          <div class="form-grid cols-3" style="margin-top:10px;padding:8px 10px;border-radius:6px;background:#f8f9fc">
            <label class="checkline"><input v-model="form.feeInclusions.electricityIncluded" type="checkbox">报价含电费</label>
            <label class="checkline"><input v-model="form.feeInclusions.bandwidthIncluded" type="checkbox">含基础公网带宽</label>
            <label class="checkline"><input v-model="form.feeInclusions.idleNoCharge" type="checkbox">关机不收占机费</label>
            <label class="field span-3"><span>费用包含补充说明</span><input v-model="form.feeInclusions.note" class="input" placeholder="如：含 100M 共享带宽，扩容存储另算"></label>
          </div>
          <div class="section-title"><h2>库存确认</h2><span>确认时间与报价有效期分开记录</span></div>
          <div class="form-grid cols-3">
            <label class="field"><span>库存数量</span><input v-model.number="form.stock.qty" type="number" min="0" class="input"></label>
            <label class="field"><span>库存确认日期</span><input v-model="form.stock.confirmedAt" type="date" class="input"></label>
            <label class="field"><span>库存确认有效至</span><input v-model="form.stock.validUntil" type="date" class="input"></label>
            <label class="field"><span>库存确认方式</span><select v-model="form.stockConfirmMethod" class="select"><option>待确认</option><option>书面材料</option><option>口头确认</option></select></label>
            <label class="field"><span>库存人工标记</span><select v-model="form.stock.status" class="select"><option value="">正常（按确认方式与有效期判定）</option><option>暂不可用</option><option>建议复核</option></select></label>
            <label class="field"><span>资源状态</span><select v-model="form.listingStatus" class="select"><option>上架</option><option>下架</option><option>暂不可用</option></select></label>
            <label class="field span-3"><span>库存补充说明</span><input v-model="form.stock.note" class="input" placeholder="库存确认的说明"></label>
          </div>
        </details>

        <details class="spec-details">
          <summary>第 3 层：整机深度硬件配置（多机训练 / 标书场景选填）</summary>
          <div class="form-grid cols-3" style="margin-top:8px">
            <label class="field"><span>CPU</span><input v-model="form.machineSpec.cpu" class="input"></label>
            <label class="field"><span>内存</span><input v-model="form.machineSpec.memory" class="input"></label>
            <label class="field"><span>存储</span><input v-model="form.machineSpec.storage" class="input"></label>
            <label class="field"><span>节点内互联</span><select v-model="form.machineSpec.interconnect" class="select"><option value="">待补</option><option>NVLink</option><option>HCCS</option><option>PCIe</option><option>其他</option></select></label>
            <label class="field"><span>跨节点网络带宽</span><input v-model="form.machineSpec.bandwidth" class="input" placeholder="如 8×400G IB"></label>
          </div>
        </details>
        <div class="form-actions"><button class="btn" @click="cancelForm">取消</button><button class="btn" @click="saveResource('draft')">保存草稿</button><button class="btn btn-pri" @click="saveResource('review')">保存并提交核验</button></div>
      </div>
    </div>
    <section class="card">
      <div class="toolbar">
        <input v-model="query" class="input" style="width:230px" placeholder="搜索供应方、型号、地域">
        <select v-model="categoryFilter" class="select"><option value="">GPU / NPU 全部</option><option>GPU</option><option>NPU</option></select>
        <select v-model="stockFilter" class="select"><option value="">全部库存状态</option><option>可租</option><option>待确认</option><option>建议复核</option><option>已过期</option><option>暂不可用</option></select>
        <select v-model="verifiedFilter" class="select"><option value="">全部核验状态</option><option>已书面核验</option><option>待书面材料</option><option>待核验</option></select>
        <span class="muted small">{{ filtered.length }} 项资源</span>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th style="width:16%">供应方 / 主体</th><th style="width:19%">资源型号</th><th style="width:13%">配置</th><th style="width:16%">报价 / 有效期</th><th style="width:13%">库存状态</th><th style="width:13%">核验状态</th><th style="width:10%">操作</th></tr></thead>
        <tbody>
          <tr v-for="resource in filtered" :key="resource.id" :class="{demo:resource.isDemo}" style="cursor:pointer" @click="detailResource=resource">
            <td><span class="row-title">{{ resource.supplierName }}</span><span class="row-sub">{{ regionText(resource.region) || '地域待补' }} · {{ resource.contractEntity || '签约主体待补' }}</span></td>
            <td><span class="row-title">{{ displayModel(resource) }}</span><span class="row-sub">{{ resource.machineBrand || resource.machineBrandCustom || resource.brand || '品牌待补' }} · {{ resource.vram||'显存待补' }}</span></td>
            <td>{{ resource.cardsPerMachine ? resource.cardsPerMachine+' 卡 / 台':'整机配置待补' }}<span class="row-sub">{{ resource.machineSpec?.cpu || 'CPU待补' }} · {{ resource.machineSpec?.memory || '内存待补' }}</span></td>
            <td>{{ currentQuote(resource)?.amount ? money(currentQuote(resource).amount)+' '+currentQuote(resource).unit : '待报价' }}<span class="row-sub">{{ currentQuote(resource)?.status || '报价状态待补' }} · {{ currentQuote(resource)?.validUntil ? '有效至 '+currentQuote(resource).validUntil : '报价有效期待补' }}</span></td>
            <td><span :class="['tag',stockClass(resource.stockStatus)]">{{ resource.stockStatus || '待确认' }}</span><span class="row-sub">确认 {{ resource.stock?.confirmedAt||'待确认' }}</span></td>
            <td><span :class="['tag',verifiedClass(resource.verifiedStatus)]">{{ resource.verifiedStatus || '待核验' }}</span><span class="row-sub">{{ resource.stockConfirmationStatus || '待确认' }}</span></td>
            <td @click.stop><div class="actions"><button class="link-button" @click="detailResource=resource">详情</button><button class="link-button" @click="editResource(resource)">编辑</button></div></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="7" class="empty"><strong>没有符合条件的资源</strong>添加新资源并记录报价与库存确认。</td></tr>
        </tbody>
      </table></div>
      <div class="list-footer"><span>库存确认时间与报价有效期分开显示；未经有效书面材料核验的资源不会标为已书面核验。</span><span>演示资源 {{ filtered.filter(r=>r.isDemo).length }}</span></div>
    </section>
    <ResourceDetailDrawer v-if="detailResource" :resource="detailResource" :is-boss="state.role==='boss'" @close="detailResource=null" @edit="r=>{detailResource=null;editResource(r)}" @notify="$emit('notify',$event)" />
  </section>
</template>
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { DEFAULT_MODEL_CATALOG, SERVICE_TYPES, SERVER_BRANDS, PAYMENT_METHODS, DELIVERY_MODES, CLUSTER_NETWORK_TYPES } from '../data.js'
import RegionPicker from '../components/RegionPicker.vue'
import ResourceDetailDrawer from '../components/ResourceDetailDrawer.vue'
const props=defineProps({state:{type:Object,required:true},api:{type:Object,required:true},selectedId:{type:String,default:''}})
const emit=defineEmits(['notify','record'])
const showForm=ref(false),editingId=ref(''),detailResource=ref(null),query=ref(''),categoryFilter=ref(''),stockFilter=ref(''),verifiedFilter=ref('')
const showCatalogEditor=ref(false),catalogJson=ref('')
const contactInput=reactive({name:'',phone:'',wechat:''})
const form=reactive(makeEmpty()),quote=reactive({amount:null,unit:'元 / 台 / 月',priceMode:'含税',taxRate:13,invoiceType:'待补',sourceType:'人工确认',validUntil:''})
watch(()=>props.selectedId,(id)=>{if(id){const found=props.state.resources.find(r=>r.id===id);if(found)detailResource.value=found}},{immediate:true})
const cloneJson=value=>JSON.parse(JSON.stringify(value))
const catalog=computed(()=>props.state.settings?.modelCatalog||DEFAULT_MODEL_CATALOG)
const brands=computed(()=>Object.keys(catalog.value[form.category]||{}))
const lines=computed(()=>Object.keys(catalog.value[form.category]?.[form.brand]||{}))
const models=computed(()=>catalog.value[form.category]?.[form.brand]?.[form.productLine]||[])
const allModels=computed(()=>Object.values(catalog.value).flatMap(c=>Object.values(c).flatMap(x=>Object.values(x).flat())).filter(x=>x!=='其他'))
const filtered=computed(()=>props.state.resources.filter(r=>{
 if(props.state.settings?.hideDemo&&r.isDemo)return false
 const text=[r.supplierName,r.model,r.modelText,r.customModel,r.machineBrand,r.machineBrandCustom,regionText(r.region),r.brand].join(' ').toLowerCase()
 return (!query.value||text.includes(query.value.toLowerCase()))&&(!categoryFilter.value||r.category===categoryFilter.value)&&(!stockFilter.value||r.stockStatus===stockFilter.value)&&(!verifiedFilter.value||r.verifiedStatus===verifiedFilter.value)
}))
function makeEmpty(){return {supplierName:'',ownership:'待确认',serviceType:'服务器租赁',machineBrand:'',machineBrandCustom:'',modelText:'',category:'GPU',brand:'',productLine:'',model:'',customModel:'',replacementModels:[],vram:'',cardsPerMachine:8,machineSpec:{cpu:'',memory:'',storage:'',bandwidth:'',interconnect:''},rentableMachines:0,rentableCards:0,minRentalUnit:'',rentTerm:'',availableFrom:'',region:props.state.settings?.defaultRegion||'',listingStatus:'上架',stock:{qty:0,confirmedAt:'',validUntil:'',note:'',status:''},stockConfirmMethod:'待确认',contractEntity:'',invoiceType:'待补',taxRate:13,trialSupported:false,siteVisitAllowed:false,paymentMethod:'待确认',deliveryMode:'待确认',clusterNetwork:'待确认',feeInclusions:{electricityIncluded:false,bandwidthIncluded:false,idleNoCharge:false,note:''},verifiedStatus:'待核验',isDemo:false}}
const autoCards=computed(()=>Math.max(0,(Number(form.rentableMachines)||0)*(Number(form.cardsPerMachine)||0)))
function vramFromModel(model){const m=String(model||'').match(/(\d+(?:\.\d+)?)\s*G\b/i);return m?m[1]+'G':''}
function changeCategory(){form.brand='';form.productLine='';form.model='';form.customModel='';form.vram=''}
function changeBrand(){form.productLine='';form.model='';form.customModel='';form.vram=''}
function changeLine(){form.model='';form.customModel='';form.vram=''}
function onModel(){if(form.model==='其他'){form.customModel='';form.vram=''}else{const v=vramFromModel(form.model);if(v)form.vram=v}}
function regionText(region){if(!region)return'';if(typeof region==='string')return region;return [region.province,region.city,region.customTag].filter(Boolean).join(' / ')}
function editResource(resource){Object.assign(form,cloneJson({...makeEmpty(),...resource,region:resource.region||'',machineSpec:{...makeEmpty().machineSpec,...resource.machineSpec},stock:{...makeEmpty().stock,...resource.stock},feeInclusions:{...makeEmpty().feeInclusions,...resource.feeInclusions}}));Object.assign(contactInput,{name:resource.contacts?.[0]?.name||'',phone:resource.contacts?.[0]?.phone||'',wechat:resource.contacts?.[0]?.wechat||''});if(form.model&&form.model!=='其他'&&!models.value.includes(form.model)){form.customModel=form.customModel||form.model;form.productLine='其他';form.model='其他'}editingId.value=resource.id;const latest=[...(resource.quotes||[])].reverse().find(q=>!q.supersededAt&&q.status!=='已被新版本取代')||{};Object.assign(quote,{amount:null,unit:'元 / 台 / 月',priceMode:'含税',taxRate:13,invoiceType:'待补',sourceType:'人工确认',validUntil:'',...latest});showForm.value=true}
function cancelForm(){showForm.value=false;editingId.value='';Object.assign(form,makeEmpty());Object.assign(contactInput,{name:'',phone:'',wechat:''});Object.assign(quote,{amount:null,unit:'元 / 台 / 月',priceMode:'含税',taxRate:13,invoiceType:'待补',sourceType:'人工确认',validUntil:''})}
function openCatalogEditor(){catalogJson.value=JSON.stringify(catalog.value,null,2);showCatalogEditor.value=true}
function saveCatalog(){try{props.api.saveModelCatalog(JSON.parse(catalogJson.value));form.brand='';form.productLine='';form.model='';form.customModel='';form.vram='';showCatalogEditor.value=false;emit('notify','GPU / NPU 型号字典已保存')}catch(error){emit('notify',error instanceof SyntaxError?'JSON 格式无效，请检查逗号与括号。':error.message||'型号字典保存失败')}}
async function saveResource(mode){if(!form.supplierName.trim()){emit('notify','请填写供应方名称');return}if(form.model==='其他'&&!form.customModel.trim()){emit('notify','请填写自定义型号');return}try{
 const val=cloneJson(form);val.rentableCards=autoCards.value;val.quotes=cloneJson(props.state.resources.find(r=>r.id===editingId.value)?.quotes||[])
 const c={name:contactInput.name.trim(),phone:contactInput.phone.trim(),wechat:contactInput.wechat.trim()}
 if(c.name||c.phone||c.wechat){const rest=(val.contacts||[]).slice(1);val.contacts=[c,...rest]}
 if(props.state.role!=='boss')delete val.taxRate
 const latest=[...val.quotes].reverse().find(q=>!q.supersededAt&&q.status!=='已被新版本取代')
 const quoteChanged=Number(quote.amount)>0&&(!latest||Number(latest.amount)!==Number(quote.amount)||latest.unit!==quote.unit||latest.priceMode!==quote.priceMode||latest.invoiceType!==quote.invoiceType||latest.sourceType!==quote.sourceType||(latest.validUntil||'')!==(quote.validUntil||'')||(props.state.role==='boss'&&Number(latest.taxRate)!==Number(quote.taxRate)))
 if(quoteChanged){
   const nowIso=new Date().toISOString()
   val.quotes.forEach(q=>{if(!q.supersededAt&&q.status!=='已过期'){q.status='已被新版本取代';q.supersededAt=nowIso}})
   const maxVer=val.quotes.reduce((m,q)=>Math.max(m,Number(q.version)||0),0)
   const savedQuote={...cloneJson(quote),id:props.api.makeId('quote_'),version:maxVer+1,status:'草稿',createdAt:nowIso}
   if(props.state.role!=='boss')delete savedQuote.taxRate
   val.quotes.push(savedQuote)
 }
 props.api.saveResource(editingId.value?{...val,id:editingId.value}:val)
 cancelForm();emit('notify',mode==='review'?'资源已保存并更新核验状态':'资源草稿已保存')
 }catch(error){emit('notify',error.message||'保存失败，请重试')}}
function displayModel(r){return r.modelText||(r.model==='其他'?(r.customModel||'其他型号'):r.model)||'型号待补'}
function currentQuote(r){return [...(r.quotes||[])].reverse().find(q=>!q.supersededAt&&q.status!=='已被新版本取代')||r.quotes?.[r.quotes.length-1]}
function money(n){return'¥'+Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2})}
function stockClass(s){return s==='可租'?'teal':s==='已过期'||s==='暂不可用'?'red':'amber'}
function verifiedClass(s){return s==='已书面核验'?'teal':s==='过期·暂不可用'?'red':s==='待书面材料'?'amber':'gray'}
</script>
<style scoped>
.resource-form{margin-bottom:13px}.catalog-editor{margin-bottom:13px}.catalog-json{min-height:250px;font-family:monospace;white-space:pre;overflow:auto}.section-title{margin-bottom:8px}.region-field{margin-top:10px}.spec-details{margin:10px 0;border:1px solid var(--line-soft);border-radius:8px;padding:8px 12px}.spec-details summary{cursor:pointer;color:var(--ink-2);font-size:.86rem}.spec-details[open] summary{margin-bottom:8px}.form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.list-footer{display:flex;justify-content:space-between;padding:9px 12px;border-top:1px solid var(--line-soft);color:var(--ink-3);font-size:.75rem}
</style>
