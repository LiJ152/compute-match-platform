import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import Vant from 'vant'
import 'vant/lib/index.css'
import './app.css'
import App from './App.vue'
import Today from './views/Today.vue'
import Deals from './views/Deals.vue'
import Contacts from './views/Contacts.vue'
import DealDetail from './views/DealDetail.vue'
import Mine from './views/Mine.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/today' },
    { path: '/today', component: Today, meta: { tab: true } },
    { path: '/deals', component: Deals, meta: { tab: true } },
    { path: '/contacts', component: Contacts, meta: { tab: true } },
    { path: '/mine', component: Mine, meta: { tab: true } },
    { path: '/deal/:id', component: DealDetail },
  ],
})
createApp(App).use(router).use(Vant).mount('#app')
