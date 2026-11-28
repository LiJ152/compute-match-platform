<template>
  <main class="login-page">
    <section class="login-story">
      <div class="brand" style="border:0;padding:0;margin:0 0 28px">
        <div class="brand-mark"><span></span><span></span><span></span></div>
        <div class="brand-copy"><strong>算力整合平台</strong><small>资源核验 · 供需匹配 · 居间跟进</small></div>
      </div>
      <h1>算力资源撮合工作台</h1>
      <p>面向平台内部商务协作，支持需求与资源管理、逐项匹配、撮合进度记录及服务费测算。供需双方直接签约，平台单列居间服务费。</p>
      <div class="demo-pill">演示环境 · 所有示例记录均有标记</div>
    </section>
    <section class="login-card">
      <div class="muted small" style="margin-bottom:12px">平台演示入口</div>
      <h2>进入工作台</h2>
      <p>当前移动测试版没有独立账号登录服务，此入口仅切换本机演示视角。</p>
      <label class="field" style="margin:22px 0 12px"><span class="field-label">进入视角</span>
        <select v-model="role" class="select"><option value="me">我的视角 · 商务负责人</option><option value="boss">老板视角 · 演示全量数据</option></select>
      </label>
      <button class="btn btn-pri" style="width:100%;height:38px" @click="enter">进入平台</button>
      <div class="divider"></div>
      <div class="callout">演示角色仅用于本机界面验证，不代表已接入账号认证或正式权限管理。</div>
    </section>
  </main>
</template>
<script setup>
import { computed } from 'vue'
import { state } from '../data.js'
const emit = defineEmits(['enter'])
const role = computed({ get: () => state.role || 'me', set: value => { state.role = value } })
function enter(){ emit('enter') }
</script>
