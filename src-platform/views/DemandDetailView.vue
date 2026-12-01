<template>
  <section class="page" v-if="demand">
    <TopbarPortal>
      <template #left>
        <button class="link-button" type="button" @click="$emit('navigate','demands')">‹ 返回需求库</button>
        <span v-if="demand.isDemo" class="demo-pill">演示记录</span>
      </template>
    </TopbarPortal>

    <div class="detail-head">
      <div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <h1>{{ demand.customerName }}</h1>
          <span :class="['tag',statusClass(demand.status)]">{{ demand.status || '待核验' }}</span>
        </div>
        <p>{{ demandBrand(demand) || '品牌待补' }} · {{ demandSpec(demand) }} · {{ demand.serviceType || '业务线待补' }}</p>
      </div>
      <div class="page-head-actions">
        <button v-if="demand.customerName" class="btn" type="button" @click="$emit('open-profile',{company:demand.customerName})">客户全貌</button>
        <button class="btn" type="button" @click="openSourcingPreview">发群寻卡</button>
        <button class="btn btn-pri" type="button" @click="$emit('navigate','match',demand.id)">快速配货</button>
        <button class="btn btn-orange" type="button" @click="createDeal">新建商机</button>
      </div>
    </div>
    <div v-if="showSourcingPreview" class="callout" style="margin-bottom:12px;display:grid;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <b>发群寻卡文案（已脱敏，可直接发上游/同行群）</b>
        <div class="actions">
          <button class="btn btn-sm btn-pri" type="button" @click="copySourcingText">复制文案</button>
          <button class="link-button" type="button" @click="showSourcingPreview=false">收起</button>
        </div>
      </div>
      <label class="checkline" style="margin:0">
        <input v-model="hideBudget" type="checkbox" @change="refreshSourcingText" />
        <span>隐藏客户预算（发群写“预算一单一议”，防上游顶格报价）</span>
      </label>
      <textarea v-model="sourcingText" class="textarea" style="min-height:130px"></textarea>
    </div>
    <div v-if="demand.status==='无效·暂停'" class="banner red" style="margin-bottom:12px"><strong>无效 / 暂停</strong><span>原因：{{ demand.invalidReason || '未记录原因' }}</span></div>
    <div v-else-if="missing.length" class="banner" style="margin-bottom:12px"><strong>资料待补</strong><span>以下字段尚未完善：{{ missing.join('、') }}。可以继续跟进或匹配，缺项会保留标记。</span></div>
    <div class="two-col">
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>需求与商务约束</b><button class="btn btn-sm" @click="editing=!editing">{{ editing?'取消编辑':'编辑需求' }}</button></div>
          <div class="card-body" v-if="!editing">
            <div class="detail-grid">
              <div class="detail-item"><label>类别 / 品牌 / 系列</label><strong>{{ [demand.category,demand.brand,demand.productLine].filter(Boolean).join(' · ')||'待补' }}</strong></div>
              <div class="detail-item"><label>客户说的品牌</label><strong>{{ demandBrand(demand) || '待补' }}</strong></div>
              <div class="detail-item"><label>型号 / 规格（客户原话）</label><strong>{{ demandSpec(demand) }} <span v-if="demand.model && demand.model!=='其他'" class="muted">精确 {{ demand.model }}</span><span v-if="demand.modelSubstitutable?.length" class="muted">可替代 {{ demand.modelSubstitutable.join('、') }}</span></strong></div>
              <div class="detail-item"><label>规模</label><strong>{{ quantity }}</strong></div>
              <div class="detail-item"><label>用途 / 服务类型</label><strong>{{ demand.purpose || '待补' }} · {{ demand.serviceType || '待补' }}</strong></div>
              <div class="detail-item"><label>组网需求 / 付款偏好</label><strong>{{ demand.networkNeed || '待确认' }} · {{ demand.paymentPreference || '待确认' }}</strong></div>
              <div class="detail-item"><label>租期 / 开始日期</label><strong>{{ demand.rentMonths ? demand.rentMonths+' 个月':'待补' }} · {{ demand.startDate || '待补' }}</strong></div>
              <div class="detail-item"><label>预算口径</label><strong>{{ demand.budget ? money(demand.budget)+' / '+(demand.budgetPeriod||''):'待补' }} · {{ demand.budgetTaxIncluded?'含税':'未税' }}</strong></div>
              <div class="detail-item"><label>地域要求</label><strong>{{ regionLabel(demand.region) || '待补' }}</strong></div>
              <div class="detail-item"><label>发票要求 / 投标截止</label><strong>{{ demand.invoiceRequirement || '待补' }} · {{ demand.bidDeadline || '无截止日期' }}</strong></div>
              <div class="detail-item"><label>负责人 / 来源</label><strong>{{ demand.owner || '待补' }} · {{ demand.source || '手动录入' }}</strong></div>
            </div>
          </div>
          <div class="card-body" v-else>
            <div class="form-grid cols-3">
              <label class="field"><span>客户名称</span><input v-model="draft.customerName" class="input"></label>
              <label class="field"><span>业务线</span><select v-model="draft.serviceType" class="select"><option>裸金属整机</option><option>服务器租赁</option><option>卡时服务</option><option>卡月服务</option><option>算力机柜租赁</option></select></label>
              <label class="field"><span>用途</span><input v-model="draft.purpose" class="input" placeholder="如训练、推理、渲染"></label>
              <label class="field"><span>需求来源</span><select v-model="draft.source" class="select"><option v-for="s in DEMAND_SOURCES" :key="s">{{ s }}</option></select></label>
              <label v-if="draft.source==='中介介绍'" class="field"><span>介绍中介</span><select v-model="draft.intermediaryId" class="select"><option value="">选择中介</option><option v-for="item in state.intermediaries" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
              <label class="field"><span>总卡数</span><input v-model.number="draft.totalCards" class="input" type="number" min="0"></label>
              <label class="field"><span>整机台数</span><input v-model.number="draft.machineCount" class="input" type="number" min="0"></label>
              <label class="field"><span>期望单机卡数</span><input v-model.number="draft.cardsPerMachine" class="input" type="number" min="0"></label>
              <label class="field"><span>租期（月）</span><input v-model.number="draft.rentMonths" class="input" type="number" min="0"></label>
              <div class="field"><span>期望起租日</span><DatePicker v-model="draft.startDate" preset="lease" aria-label="期望起租日" /></div>
              <div class="field"><span>投标/响应截止</span><DatePicker v-model="draft.bidDeadline" preset="followup" aria-label="投标/响应截止" /></div>
              <label class="field"><span>预算（元）</span><input v-model.number="draft.budget" class="input" type="number" min="0"></label>
              <label class="field"><span>预算周期</span><select v-model="draft.budgetPeriod" class="select"><option>月</option><option>总额</option><option>年</option></select></label>
              <label class="field"><span>预算含税口径</span><select v-model="draft.budgetTaxIncluded" class="select"><option :value="true">含税</option><option :value="false">未税</option></select></label>
              <label class="field"><span>发票要求</span><select v-model="draft.invoiceRequirement" class="select"><option>不限</option><option>专票</option><option>普票</option></select></label>
              <label class="field"><span>组网需求</span><select v-model="draft.networkNeed" class="select"><option v-for="n in DEMAND_NETWORK_NEEDS" :key="n">{{ n }}</option></select></label>
              <label class="field"><span>付款偏好</span><select v-model="draft.paymentPreference" class="select"><option v-for="p in DEMAND_PAYMENT_PREFS" :key="p">{{ p }}</option></select></label>
              <label class="field"><span>状态</span><select v-model="draft.status" class="select"><option v-for="s in statuses" :key="s">{{s}}</option></select></label>
              <label v-if="draft.status==='无效·暂停'" class="field span-2"><span>无效 / 暂停原因（必填）</span><input v-model="draft.invalidReason" class="input" placeholder="必须填写无效或暂停原因"></label>
            </div>
            <div class="form-grid cols-2" style="margin-top:10px">
              <label class="field"><span>客户说的品牌</span><select v-model="draft.customerBrand" class="select"><option value="">待补</option><option v-for="b in CUSTOMER_BRANDS" :key="b">{{ b }}</option></select></label>
              <label class="field"><span>型号 / 规格（客户原话）</span><input v-model="draft.modelText" class="input" placeholder="如 4090 八卡整机 / H200 / 昇腾 910B"></label>
              <label v-if="draft.customerBrand==='其他'" class="field"><span>自定义品牌</span><input v-model="draft.customerBrandCustom" class="input" placeholder="客户提到的品牌"></label>
            </div>
            <details class="spec-details">
              <summary>精确芯片型号（可选，供精准匹配；切换上级清空下级）</summary>
              <ModelCascade v-model="modelPick" :catalog="state.settings.modelCatalog"/>
            </details>
            <div class="field" style="margin-top:10px"><span>地域（省市字典 + 自定义标签）</span><RegionPicker v-model="draft.region"/></div>
            <div class="region-edit-block">
              <div class="form-grid cols-2">
                <label class="field"><span>地域接受模式</span>
                  <select v-model="draft.regionAcceptance.mode" class="select">
                    <option value="未询问">未询问</option>
                    <option value="接受全国">接受全国</option>
                    <option value="rules">按规则</option>
                  </select>
                </label>
              </div>
              <div v-if="draft.regionAcceptance.mode==='rules'" class="region-rule-row">
                <input v-model="regionRule.name" class="input" placeholder="省 / 市 / 标签">
                <select v-model="regionRule.attitude" class="select"><option>未询问</option><option>接受</option><option>有条件</option><option>拒绝</option></select>
                <input v-model="regionRule.reason" class="input" placeholder="原因 / 客户原话">
                <button class="btn btn-sm" type="button" @click="addRegionRule">添加规则</button>
              </div>
              <div class="rule-chips" v-if="draft.regionAcceptance.rules?.length">
                <span v-for="(rule,index) in draft.regionAcceptance.rules" :key="index" :class="['tag', attitudeClass(rule.attitude)]">{{ rule.region }} · {{ rule.attitude }} <button type="button" @click="draft.regionAcceptance.rules.splice(index,1)" aria-label="移除地域规则">×</button></span>
              </div>
            </div>
            <div class="form-actions"><button class="btn" @click="editing=false">取消</button><button class="btn btn-pri" @click="saveEdit">保存修改</button></div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>地域规则</b><span class="muted small">规则独立记录接受 / 有条件 / 拒绝 / 未询问</span></div>
          <div class="card-body">
            <div class="region-row"><span class="tag blue">{{ ['nationwide', '接受全国'].includes(demand.regionAcceptance?.mode) ? '接受全国' : demand.regionAcceptance?.mode === 'rules' ? '按规则' : (demand.regionAcceptance?.mode || '未询问') }}</span><span v-if="!rules.length" class="muted small">暂无具体地域规则</span></div>
            <div v-for="rule in rules" :key="rule.region+rule.attitude" class="region-row">
              <strong>{{ rule.region }}</strong><span :class="['tag',attitudeClass(rule.attitude)]">{{ rule.attitude }}</span><span class="muted">{{ rule.reason || rule.originalText || '未备注原因' }}</span>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-h">
            <b>跟进时间线</b>
            <span v-if="demand.nextFollowUpAt" class="tag blue">下次跟进 {{ demand.nextFollowUpAt }}</span>
            <span v-else class="muted small">回车极速保存跟进</span>
          </div>
          <div class="card-body">
            <div class="quick-followup-box" style="margin-bottom:12px;padding:10px 12px;border-radius:var(--r-sm);background:var(--surface-soft);border:1px solid var(--line-soft);display:grid;gap:8px">
              <div style="display:grid;grid-template-columns:minmax(0,1fr) 88px auto;gap:8px;align-items:center">
                <input v-model="followupText" class="input" placeholder="输入客户跟进结果，按 Enter 立即保存…" @keydown.enter.prevent="saveFollowup">
                <select v-model="followupChannel" class="select" style="min-height:34px;padding:4px 8px" aria-label="跟进渠道"><option>微信</option><option>电话</option><option>会议</option><option>邮件</option></select>
                <button class="btn btn-pri btn-sm" type="button" @click="saveFollowup">保存</button>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="small muted">下次跟进：</span>
                <DatePicker v-model="nextFollowup" :compact="true" preset="followup" style="width:154px" aria-label="下次跟进日期" />
                <button v-for="p in [{k:'tomorrow',l:'明天'},{k:'plus3',l:'3天后'},{k:'nextMonday',l:'下周一'}]" :key="p.k" type="button" :class="['qv-pill', { active: nextFollowup === presetFollowDate(p.k) }]" style="padding:3px 10px;font-size:12px" @click="nextFollowup = presetFollowDate(p.k)">{{ p.l }}</button>
              </div>
            </div>
            <div v-if="followups.length" class="timeline"><div v-for="log in followups" :key="log.id||log.at" class="timeline-item"><span class="timeline-date">{{ formatTime(log.at || log.createdAt) || '未记录日期' }}</span><span class="timeline-content">{{ log.content || log.note || log.text || '跟进已记录' }} <span class="muted">· {{ log.by || demand.owner || '负责人待补' }}</span></span></div></div>
            <div v-else class="empty">还没有跟进记录</div>
          </div>
        </section>
      </div>
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>核验清单</b><span :class="['tag',missing.length?'amber':'teal']">{{ missing.length?'待补 '+missing.length:'已完成' }}</span></div>
          <div class="card-body">
            <button v-for="(label,index) in checklistLabels" :key="label" type="button" class="check-row check-btn" @click="toggleChecklist(index)">
              <span :class="['check-mark',demand.checklist?.[index]?'done':'']">{{ demand.checklist?.[index]?'✓':'·' }}</span><span>{{ label }}</span><span class="muted">{{ demand.checklist?.[index]?'已核对':'点击核对' }}</span>
            </button>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>客户意向留痕</b><span class="muted small">{{ (demand.intentEvents||[]).length }} 条</span></div>
          <div class="card-body">
            <div v-for="ev in demand.intentEvents||[]" :key="ev.id" class="history-row">
              <strong>{{ ev.type }} · {{ ev.status }}</strong>
              <small>{{ ev.proposedAt || '' }} {{ ev.note || '' }}</small>
            </div>
            <div v-if="!demand.intentEvents?.length" class="muted small" style="margin-bottom:8px">尚未记录要报价 / 看机房 / 试机意向</div>
            <div class="form-grid" style="margin-top:6px">
              <select v-model="intentType" class="select"><option>要报价</option><option>看机房</option><option>试机</option></select>
              <input v-model="intentNote" class="input" placeholder="客户原话或备注">
            </div>
            <button class="btn btn-sm" style="margin-top:7px" @click="addDemandIntent">登记意向</button>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>关联商机</b><span>{{ relatedDeals.length }}</span></div>
          <div class="card-body">
            <button v-for="deal in relatedDeals" :key="deal.id" class="related-row" @click="$emit('navigate','deal-detail',deal.id)"><strong>{{ deal.title }}</strong><span class="tag blue">{{ stageName(deal.stage) }}</span><small>{{ deal.nextStep || '待补下一步' }}</small></button>
            <div v-if="!relatedDeals.length" class="empty">尚未转为商机</div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>联系人</b><button class="btn btn-sm" @click="showContact=true">＋ 添加</button></div>
          <div class="card-body">
            <div v-for="(contact,index) in demand.contacts||[]" :key="contact.id||index" class="contact-row">
              <span class="contact-avatar">{{ (contact.name||contact||'?').slice(0,1) }}</span>
              <span style="flex:1"><strong>{{ contact.name||contact }}</strong><small>{{ contact.title||'联系人' }} · {{ contact.phone||'电话待补' }}<template v-if="contact.wechat"> · 微信 {{ contact.wechat }}</template><template v-if="contact.preferredChannel"> · 首选{{ contact.preferredChannel }}</template></small></span>
              <button class="link-button" @click="removeContact(index)">移除</button>
            </div>
            <div v-if="!demand.contacts?.length" class="empty">联系人信息待补</div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>修改历史</b><span>{{ history.length }}</span></div>
          <div class="card-body"><div v-for="item in history.slice(0,8)" :key="item.id||item.at+item.field" class="history-row"><strong>{{ formatFieldLabel(item.field) }}</strong><small>{{ formatFieldValue(item.oldValue) }} → {{ formatFieldValue(item.newValue) }}</small><small class="muted">{{ item.by||'当前用户' }} · {{ formatTime(item.at) }}</small></div><div v-if="!history.length" class="muted small">暂无字段修改记录</div></div>
        </section>
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--line-soft)">
      <template v-if="!confirmingDelete">
        <button class="btn btn-sm btn-danger" type="button" @click="confirmingDelete = true">删除需求</button>
      </template>
      <template v-else>
        <span class="small muted">确认删除「{{ demand.customerName }}」？不可撤销</span>
        <button class="btn btn-sm btn-danger" type="button" @click="removeDemand">确认删除</button>
        <button class="btn btn-sm" type="button" @click="confirmingDelete = false">取消</button>
      </template>
    </div>
    <div v-if="showContact" class="modal-backdrop" @click.self="showContact=false"><section class="modal-card"><h2>添加联系人</h2><div class="form-grid"><label class="field"><span>姓名</span><input v-model="contactForm.name" class="input"></label><label class="field"><span>职务</span><input v-model="contactForm.title" class="input"></label><label class="field"><span>电话</span><input v-model="contactForm.phone" class="input"></label><label class="field"><span>微信 / QQ</span><input v-model="contactForm.wechat" class="input"></label><label class="field span-2"><span>首选联系渠道</span><select v-model="contactForm.preferredChannel" class="select"><option>微信</option><option>电话</option><option>邮件</option><option>其他</option></select></label></div><div class="modal-actions"><button class="btn" @click="showContact=false">取消</button><button class="btn btn-pri" @click="addContact">保存联系人</button></div></section></div>
  </section>
  <section v-else class="page"><div class="empty"><strong>没有找到这条需求</strong><button class="btn" @click="$emit('navigate','demands')">返回需求库</button></div></section>
</template>
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { STAGES, DEMAND_SOURCES, CUSTOMER_BRANDS, DEMAND_NETWORK_NEEDS, DEMAND_PAYMENT_PREFS, formatFieldLabel, formatFieldValue, formatRegionDisplay } from '../data.js'
import ModelCascade from '../components/ModelCascade.vue'
import RegionPicker from '../components/RegionPicker.vue'
import TopbarPortal from '../components/TopbarPortal.vue'
import DatePicker from '../components/DatePicker.vue'
const props=defineProps({state:{type:Object,required:true},api:{type:Object,required:true},selectedId:{type:String,default:''}})
const emit=defineEmits(['navigate','notify','open-profile'])
const demand=computed(()=>props.state.demands.find(item=>item.id===props.selectedId))
const statuses=['待核验','需求确认中','已转撮合单','无效·暂停']
const editing=ref(false),showContact=ref(false),confirmingDelete=ref(false),followupText=ref(''),followupChannel=ref('微信'),nextFollowup=ref('')
const intentType=ref('要报价'),intentNote=ref(''),showSourcingPreview=ref(false),hideBudget=ref(true),sourcingText=ref('')
function refreshSourcingText(){
  sourcingText.value=props.api.buildGroupSourcingText(demand.value,{hideBudget:hideBudget.value})
}
function openSourcingPreview(){
  refreshSourcingText()
  showSourcingPreview.value=true
}
async function copySourcingText(){
  try{await navigator.clipboard?.writeText(sourcingText.value);emit('notify','已复制脱敏「发群寻卡文案」到剪贴板')}catch{emit('notify','复制失败，请在上方文本框手动复制')}
}
const regionRule=reactive({name:'',attitude:'未询问',reason:''})
const draft=reactive({regionAcceptance:{mode:'未询问',rules:[]}})
const modelPick=computed({get:()=>({category:draft.category||'GPU',brand:draft.brand||'',productLine:draft.productLine||'',model:draft.model||'',customModel:draft.customModel||''}),set:v=>{draft.category=v.category;draft.brand=v.brand;draft.productLine=v.productLine;draft.model=v.model;draft.customModel=v.customModel}})
const contactForm=reactive({name:'',title:'',phone:'',wechat:'',preferredChannel:'微信'})
const checklistLabels=['产品线与型号','数量和单位','租期与开始日期','预算口径','地域要求','截止时间','发票要求']
const rules=computed(()=>demand.value?.regionAcceptance?.rules||[])
const history=computed(()=>demand.value?.fieldChanges||[])
const followups=computed(()=>{const combined=[...(demand.value?.logs||[]),...props.state.followups.filter(x=>x.entityType==='demand'&&x.entityId===props.selectedId)];const unique=new Map();for(const item of combined){const key=item.id||[item.at||item.createdAt,item.content||item.note||item.text].join('|');unique.set(key,item)}return [...unique.values()].sort((a,b)=>String(b.at||b.createdAt).localeCompare(String(a.at||a.createdAt)))})
const hideDemo=computed(()=>Boolean(props.state.settings?.hideDemo))
const relatedDeals=computed(()=>props.state.deals.filter(d=>d.demandId===props.selectedId&&(!hideDemo.value||!d.isDemo)))
const missing=computed(()=>{if(!demand.value)return[];const d=demand.value;return [['customerName','客户名称'],['rentMonths','租期'],['budget','预算'],['invoiceRequirement','发票要求']].filter(([k])=>!d[k]&&d[k]!==0).map(([,label])=>label).concat((d.totalCards||d.machineCount)?[]:['数量']).concat(regionLabel(d.region)?[]:['地域要求']).concat((d.model||d.modelText||d.customerBrand)?[]:['品牌/型号'])})
function demandSpec(d){return d?.modelText||(d?.model==='其他'?(d?.customModel||'其他型号'):d?.model)||'规格待补'}
function demandBrand(d){const b=d?.customerBrand==='其他'?(d?.customerBrandCustom||'其他品牌'):d?.customerBrand;return b||d?.brand||''}
const quantity=computed(()=>demand.value?.totalCards?demand.value.totalCards+' 卡':demand.value?.machineCount?demand.value.machineCount+' 台':'待补')
function cloneJson(value){return JSON.parse(JSON.stringify(value))}
watch(demand,(value)=>{if(value){Object.assign(draft,cloneJson(value));if(!draft.regionAcceptance)draft.regionAcceptance={mode:'未询问',rules:[]}}},{immediate:true})
function addRegionRule(){if(!regionRule.name.trim())return;if(!draft.regionAcceptance)draft.regionAcceptance={mode:'rules',rules:[]};draft.regionAcceptance.rules.push({region:regionRule.name.trim(),attitude:regionRule.attitude,reason:regionRule.reason.trim()});regionRule.name='';regionRule.reason=''}
function toggleChecklist(index){const next={...(demand.value.checklist||{}),[index]:!demand.value.checklist?.[index]};props.api.saveDemand({...cloneJson(demand.value),checklist:next})}
function addDemandIntent(){try{props.api.saveIntentEvent('demand',demand.value.id,{type:intentType.value,status:'提出',note:intentNote.value});intentNote.value='';emit('notify','意向事件已留痕')}catch(e){emit('notify',e.message)}}
function saveEdit(){try{props.api.saveDemand({...cloneJson(draft),id:demand.value.id,regionAcceptance:cloneJson(draft.regionAcceptance)});editing.value=false;emit('notify','需求信息已保存')}catch(error){emit('notify',error.message||'保存失败')}}
function presetFollowDate(key){return props.api.computeQuickFollowUpDate?props.api.computeQuickFollowUpDate(key):''}
function saveFollowup(){if(!followupText.value.trim()){emit('notify','请填写跟进内容');return}try{props.api.addFollowUp('demand',demand.value.id,{content:followupText.value,channel:followupChannel.value,nextFollowUpAt:nextFollowup.value,by:demand.value.owner,origin:'manual'});followupText.value='';emit('notify','跟进已保存')}catch(error){emit('notify',error.message||'保存失败')}}
function addContact(){if(!contactForm.name.trim()){emit('notify','请填写姓名');return}const contacts=[...(demand.value.contacts||[]),{...contactForm}];props.api.saveDemand({...cloneJson(demand.value),contacts});Object.assign(contactForm,{name:'',title:'',phone:'',wechat:'',preferredChannel:'微信'});showContact.value=false;emit('notify','联系人已添加')}
function removeContact(index){const contacts=(demand.value.contacts||[]).filter((_,i)=>i!==index);props.api.saveDemand({...cloneJson(demand.value),contacts});emit('notify','联系人已移除')}
function formatTime(at){return at?String(at).replace('T',' ').slice(0,16):'刚刚'}
function createDeal(){emit('navigate','new-deal',demand.value.id)}
function removeDemand(){
  confirmingDelete.value=false
  try{props.api.deleteDemand(demand.value.id);emit('notify','需求已删除');emit('navigate','demands')}
  catch(e){emit('notify',e.message||'删除失败')}
}
function money(n){return'¥'+Number(n).toLocaleString('zh-CN',{maximumFractionDigits:0})}
function regionLabel(value){return formatRegionDisplay(value,' · ')}
function statusClass(s){return s==='已转撮合单'?'teal':s==='无效·暂停'?'gray':s==='需求确认中'?'blue':'amber'}
function attitudeClass(a){return a==='拒绝'?'red':a==='有条件'?'amber':a==='接受'?'teal':'gray'}
function stageName(s){return STAGES?.[s]||'阶段 '+(Number(s)+1)}
</script>
<style scoped>
.region-row{display:flex;align-items:center;gap:9px;padding:7px 0;border-bottom:1px solid var(--line-soft);font-size:.88rem}.region-row strong{min-width:80px;color:var(--ink);font-weight:600}
.spec-details{margin-top:10px;border:1px solid var(--line-soft);border-radius:8px;padding:8px 12px}.spec-details summary{cursor:pointer;color:var(--ink-2);font-size:.86rem}.spec-details[open] summary{margin-bottom:8px}
.check-row{display:grid;grid-template-columns:18px 1fr auto;gap:7px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line-soft);font-size:.88rem;color:var(--ink-2)}.check-btn{width:100%;border:0;background:transparent;text-align:left;cursor:pointer}.check-mark{display:grid;width:16px;height:16px;place-items:center;border-radius:50%;background:var(--amber-soft);color:var(--amber)}.check-mark.done{background:var(--teal-soft);color:var(--teal)}
.region-edit-block{margin-top:10px;padding:10px;border-radius:var(--r-sm);background:var(--surface-soft)}.region-rule-row{display:grid;grid-template-columns:1fr 110px 1.4fr auto;gap:7px;margin-top:8px}.rule-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.rule-chips button{padding:0;border:0;background:transparent;color:inherit;font-size:.92rem}
.related-row{display:grid;width:100%;grid-template-columns:1fr auto;gap:5px;padding:8px 0;border:0;border-bottom:1px dashed var(--line-soft);background:transparent;text-align:left}.related-row strong{font-size:.88rem}.related-row small{grid-column:1/-1;color:var(--ink-3);font-size:.86rem}
.contact-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line-soft)}.contact-avatar{display:grid;width:24px;height:24px;place-items:center;border-radius:50%;background:var(--brand-soft);color:var(--brand);font-size:.86rem}.contact-row span:last-child{display:grid;gap:3px}.contact-row strong{font-size:.88rem}.contact-row small{color:var(--ink-3);font-size:.86rem}
.history-row{display:grid;gap:3px;padding:6px 0;border-bottom:1px solid var(--line-soft);font-size:.86rem}.history-row strong{font-size:.88rem;font-weight:600}
</style>
