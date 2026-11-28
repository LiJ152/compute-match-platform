<template>
  <section class="page">
    <div class="page-head">
      <div><h1>工作台</h1><p>今日待办、资料复核与撮合进度汇总 <span v-if="!state.settings?.hideDemo" class="demo-pill">含演示数据</span></p></div>
      <div class="page-head-actions"><button class="btn" @click="$emit('record')">聊天导入</button><button class="btn btn-pri" @click="$emit('navigate','new-deal')">新建撮合单</button></div>
    </div>
    <div class="kpis">
      <article class="card kpi"><i class="accent"></i><div class="l">预计税后净收入</div><div class="v num">{{ canSeeNetIncome ? money(netIncome) : '老板视角可见' }}</div><div class="hint">{{ canSeeNetIncome ? '当前可测算撮合单 · 示例税率待财务确认' : '商务视角不展示净收入与税率参数' }}</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--brand)"></i><div class="l">应收服务费</div><div class="v num">{{ canSeeMoney ? money(receivable) : '商务数据可见' }}</div><div class="hint">按服务费结算节点汇总</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--purple)"></i><div class="l">应付中介费</div><div class="v num">{{ canSeeMoney ? money(payable) : '商务数据可见' }}</div><div class="hint">{{ intermediaryCount }} 家中介 · 在途费用</div></article>
      <article class="card kpi"><i class="accent" style="background:var(--amber)"></i><div class="l">目标进度</div><div class="v num">{{ canSeeNetIncome ? progress+'%' : '老板视角可见' }}</div><div class="hint">{{ canSeeNetIncome ? '按当前演示设置 '+money(netIncome)+' / '+money(target) : '商务视角不展示净收入与目标换算值' }}</div></article>
    </div>
    <div class="two-col">
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>今天要做</b><span class="tag red">{{ overdue.length }} 项超期</span></div>
          <div class="card-body">
            <div v-if="!todoGroups.length" class="empty"><strong>暂无待办</strong>新增下一步和期限后会显示在这里。</div>
            <div v-for="group in todoGroups" :key="group.title" style="margin-bottom:12px">
              <div class="section-title" style="margin:0 0 6px"><h2>{{ group.title }}</h2><span>{{ group.items.length }} 项</span></div>
              <button v-for="deal in group.items" :key="deal.id" class="todo-row" @click="$emit('navigate','deal-detail',deal.id)">
                <i :class="{late: group.title==='超期'}"></i><span class="todo-main"><strong>{{ deal.title }}</strong><small>{{ deal.nextStep || '待补下一步' }}</small></span>
                <span :class="['tag', group.title==='超期'?'red':group.title==='今日'?'amber':'gray']">{{ dueText(deal) }}</span>
              </button>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>撮合单快照</b><button class="link-button" @click="$emit('navigate','deals')">查看全部 →</button></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th style="width:25%">撮合单</th><th style="width:17%">阶段</th><th style="width:18%">需求 / 资源</th><th style="width:24%">下一步</th><th style="width:16%">状态</th></tr></thead>
            <tbody><tr v-for="deal in state.deals.slice(0,5)" :key="deal.id" :class="{demo:deal.isDemo}" @click="$emit('navigate','deal-detail',deal.id)">
              <td><span class="row-title">{{ deal.title }}</span><span class="row-sub">{{ deal.id }}</span></td>
              <td><span class="tag blue">{{ stageName(deal.stage) }}</span></td>
              <td>{{ demandName(deal) }}<span class="row-sub">{{ resourceName(deal) }}</span></td>
              <td>{{ deal.nextStep || '待补下一步' }}<span class="row-sub">{{ deal.nextStepDue || '无截止日期' }}</span></td>
              <td><span :class="['tag', isLate(deal)?'red':deal.stage>=7?'teal':'amber']">{{ isLate(deal)?'超期':deal.stage>=7?'签约 / 交付':'跟进中' }}</span></td>
            </tr></tbody>
          </table></div>
        </section>
      </div>
      <div class="stack">
        <section class="card">
          <div class="card-h"><b>待复核 / 待补资料</b><span class="tag amber">{{ reviewItems.length }} 项</span></div>
          <div class="card-body">
            <div v-for="resource in reviewItems.slice(0,5)" :key="resource.id" class="review-row" @click="$emit('navigate','resources',resource.id)">
              <span class="review-icon">!</span><span><strong>{{ resource.supplierName || '待补供应方' }} · {{ resource.model || '型号待补' }}</strong><small>{{ resource.verifiedStatus || '待核验' }} · {{ resource.region || '地域待补' }}</small></span><span class="review-arrow">›</span>
            </div>
            <div v-if="!reviewItems.length" class="empty">当前没有待复核资源</div>
            <button class="link-button" @click="$emit('navigate','resources')">进入资源库复核 →</button>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>应收 / 应付节点</b><button class="link-button" @click="$emit('navigate','deals')">撮合单 →</button></div>
          <div class="card-body">
            <div class="node-summary"><span class="node-dot blue-dot"></span><span>待收服务费</span><strong>{{ canSeeMoney ? money(receivable) : '商务数据可见' }}</strong></div>
            <div class="node-summary"><span class="node-dot purple-dot"></span><span>待付中介费</span><strong>{{ canSeeMoney ? money(payable) : '商务数据可见' }}</strong></div>
            <div class="callout" style="margin-top:8px">按各单结算节点统计，未登记的税率以待财务确认示例值参与测算。</div>
          </div>
        </section>
        <section class="card">
          <div class="card-h"><b>资源与需求</b><span class="tag gray">当前演示</span></div>
          <div class="card-body mini-metrics">
            <button @click="$emit('navigate','demands')"><strong>{{ state.demands.length }}</strong><small>需求记录</small></button>
            <button @click="$emit('navigate','resources')"><strong>{{ state.resources.length }}</strong><small>资源记录</small></button>
            <button @click="$emit('navigate','deals')"><strong>{{ state.deals.length }}</strong><small>撮合单</small></button>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import { STAGES } from '../data.js'
const props=defineProps({state:{type:Object,required:true},api:{type:Object,required:true}})
defineEmits(['navigate','record'])
const today=new Date(new Date().toDateString())
const day=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)}
const overdue=computed(()=>props.state.deals.filter(isLate))
const groups=computed(()=>[
  {title:'超期',items:props.state.deals.filter(isLate)},
  {title:'今日',items:props.state.deals.filter(d=>d.stage<8&&d.nextStepDue===day(0))},
  {title:'7 天内',items:props.state.deals.filter(d=>d.stage<8&&d.nextStepDue>day(0)&&d.nextStepDue<=day(7))},
  {title:'无截止',items:props.state.deals.filter(d=>d.stage<8&&!d.nextStepDue)},
])
const todoGroups=computed(()=>groups.value.filter(g=>g.items.length))
const reviewItems=computed(()=>props.state.resources.filter(r=>!['已书面核验','书面已确认'].includes(r.verifiedStatus)))
const canSeeMoney=computed(()=>['me','boss'].includes(props.state.role))
const receivable=computed(()=>props.state.deals.filter(d=>d.stage<8).reduce((n,d)=>n+Number(d.fee?.amount||0),0))
const payable=computed(()=>props.state.deals.reduce((n,d)=>n+(d.intermediaryFees||[]).reduce((s,f)=>s+Number(f.fee?.amount||f.amount||0),0),0))
const intermediaryCount=computed(()=>props.state.intermediaries.length)
const target=computed(()=>Number(props.state.settings?.netIncomeTarget||1000000))
const canSeeNetIncome=computed(()=>props.state.role==='boss')
const netIncome=computed(()=>canSeeNetIncome.value?props.state.deals.reduce((sum,deal)=>{try{return sum+Number(props.api.calculateProfit({fee:deal.fee,intermediaryFees:deal.intermediaryFees,taxConfig:props.state.taxConfig,role:props.state.role}).netIncome||0)}catch{return sum+Number(deal.profit?.netIncome||0)}},0):0)
const progress=computed(()=>Math.min(100,Math.round(netIncome.value/target.value*100)))
function money(value){return Number.isFinite(Number(value))?'¥'+Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2}):'待测算'}
function stageName(stage){return STAGES?.[stage]||'阶段 '+(Number(stage)+1)}
function isLate(d){return d.stage<8&&d.nextStepDue&&new Date(d.nextStepDue)<today}
function dueText(d){if(isLate(d))return'超期';if(d.nextStepDue===day(0))return'今天';if(d.nextStepDue)return d.nextStepDue.slice(5).replace('-','/');return'无截止'}
function demandName(d){return props.state.demands.find(x=>x.id===d.demandId)?.customerName||'需求待关联'}
function resourceName(d){return props.state.resources.find(x=>x.id===d.primaryResourceId)?.model||'资源待关联'}
</script>
<style scoped>
.todo-row{display:flex;width:100%;align-items:center;gap:9px;padding:7px 2px;border:0;border-bottom:1px solid var(--line-soft);background:#fff;text-align:left}.todo-row>i{width:6px;height:6px;border-radius:50%;background:var(--amber)}.todo-row>i.late{background:var(--red)}
.todo-main{display:grid;gap:3px;flex:1}.todo-main strong{color:var(--ink);font-size:11px;font-weight:600}.todo-main small{color:var(--ink-3);font-size:10px}
.review-row{display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--line-soft);cursor:pointer}.review-icon{display:grid;width:20px;height:20px;place-items:center;border-radius:50%;background:var(--amber-soft);color:#a86a0a;font-size:10px}.review-row>span:nth-child(2){display:grid;gap:3px;flex:1}.review-row strong{font-size:10px;font-weight:600}.review-row small{color:var(--ink-3);font-size:9px}.review-arrow{color:var(--ink-3)}
.node-summary{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line-soft);font-size:10px;color:var(--ink-2)}.node-summary strong{margin-left:auto;color:var(--ink);font-variant-numeric:tabular-nums}.node-dot{width:7px;height:7px;border-radius:50%}.blue-dot{background:var(--brand)}.purple-dot{background:var(--purple)}
.mini-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.mini-metrics button{display:grid;gap:4px;padding:8px;border:0;border-radius:6px;background:#f7f9fc;text-align:center}.mini-metrics strong{font-size:18px;color:var(--ink)}.mini-metrics small{font-size:9px;color:var(--ink-3)}
tbody tr{cursor:pointer}
</style>
