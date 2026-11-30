<template>
  <main class="login-gate">
    <section class="card gate-card" role="main" aria-label="系统登录">
      <div class="gate-head">
        <div class="brand-mark" aria-hidden="true">
          <svg class="brand-glyph" viewBox="0 0 24 24" width="24" height="24" fill="none">
            <path d="M5 18L11.5 6H14.5L8 18H5Z" fill="#FFFFFF"/>
            <path d="M11 18L17.5 6H20L13.5 18H11Z" fill="#5EEAD4"/>
          </svg>
        </div>
        <div>
          <h1>算力整合平台</h1>
          <p>{{ cloudMode ? '云端私有工作台 · 请输入单人管理账号登录' : '本地预览模式 · 点击即可进入工作台' }}</p>
        </div>
      </div>

      <form v-if="cloudMode" class="gate-form" @submit.prevent="submitLogin">
        <label class="field">
          <span>登录账号</span>
          <input v-model.trim="username" class="input" autocomplete="username" required placeholder="默认 admin" />
        </label>
        <label class="field">
          <span>登录密码</span>
          <input v-model="password" class="input" type="password" autocomplete="current-password" required placeholder="请输入登录密码" />
        </label>
        <div v-if="errorMsg" class="banner red" style="padding:8px 12px;font-size:.82rem">{{ errorMsg }}</div>
        <button class="btn btn-orange gate-submit" type="submit" :disabled="submitting">
          {{ submitting ? '正在验证...' : '登录工作台' }}
        </button>
      </form>

      <div v-else class="gate-form">
        <button class="btn btn-orange gate-submit" type="button" @click="$emit('enter')">进入工作台</button>
      </div>

      <div class="gate-foot">
        <i class="led-dot green"></i>
        <small class="muted">{{ cloudMode ? '数据加密保存于私有服务器，每日自动快照备份' : '当前为本地离线模式' }}</small>
      </div>
    </section>
  </main>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({
  cloudMode: { type: Boolean, default: false }
})
const emit = defineEmits(['enter', 'authenticated'])

const username = ref('admin')
const password = ref('')
const errorMsg = ref('')
const submitting = ref(false)

async function submitLogin() {
  errorMsg.value = ''
  submitting.value = true
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value, password: password.value })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      errorMsg.value = data.error || '账号或密码错误'
      return
    }
    emit('authenticated', data)
  } catch {
    errorMsg.value = '无法连接到云端服务，请检查网络或服务状态'
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.login-gate { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
.gate-card { width: min(420px, 100%); padding: 28px 28px 22px; display: grid; gap: 20px; }
.gate-head { display: flex; align-items: center; gap: 14px; }
.brand-mark {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: linear-gradient(160deg, #13303A 0%, #0D222A 100%);
  border: 1px solid rgba(27, 77, 92, 0.25);
  box-shadow: 0 6px 16px rgba(13, 34, 42, 0.18);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.gate-head h1 { margin: 0; font-size: 1.32rem; font-weight: 700; color: var(--ink); }
.gate-head p { margin: 4px 0 0; font-size: .82rem; color: var(--ink-3); }
.gate-form { display: grid; gap: 13px; }
.gate-submit { width: 100%; height: 40px; margin-top: 4px; font-size: .92rem; }
.gate-foot { display: flex; align-items: center; gap: 8px; padding-top: 12px; border-top: 1px dashed var(--line-soft); }
</style>
