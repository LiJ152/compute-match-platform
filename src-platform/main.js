import { createApp } from 'vue'
import PlatformApp from './App.vue'
import { router } from './router.js'
import './styles.css'

const app = createApp(PlatformApp)
app.config.errorHandler = (err, instance, info) => {
  console.error('[platform-error]', info, err)
  window.dispatchEvent(new CustomEvent('platform:error', {
    detail: err?.message || '页面发生异常，请刷新重试'
  }))
}
app.use(router)
app.mount('#platform-app')
