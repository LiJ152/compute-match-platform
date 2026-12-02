import { createRouter, createWebHashHistory } from 'vue-router'

const DummyView = { render: () => null }

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/login', name: 'login', component: DummyView, meta: { page: 'login' } },
  { path: '/dashboard', name: 'dashboard', component: DummyView, meta: { page: 'dashboard' } },
  { path: '/demands', name: 'demands', component: DummyView, meta: { page: 'demands' } },
  { path: '/demands/:id', name: 'demand-detail', component: DummyView, meta: { page: 'demand-detail' } },
  { path: '/resources', name: 'resources', component: DummyView, meta: { page: 'resources' } },
  { path: '/resources/:id', name: 'resource-detail', component: DummyView, meta: { page: 'resources' } },
  { path: '/match', name: 'match', component: DummyView, meta: { page: 'match' } },
  { path: '/match/:id', name: 'match-detail', component: DummyView, meta: { page: 'match' } },
  { path: '/deals', name: 'deals', component: DummyView, meta: { page: 'deals' } },
  { path: '/deals/new', name: 'new-deal', component: DummyView, meta: { page: 'new-deal' } },
  { path: '/deals/:id', name: 'deal-detail', component: DummyView, meta: { page: 'deal-detail' } },
  { path: '/leases', name: 'leases', component: DummyView, meta: { page: 'leases' } },
  { path: '/intermediaries', name: 'intermediaries', component: DummyView, meta: { page: 'intermediaries' } },
  { path: '/fishpond', name: 'fishpond', component: DummyView, meta: { page: 'fishpond' } },
  { path: '/spec-kb', name: 'spec-kb', component: DummyView, meta: { page: 'spec-kb' } },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

export const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export function pageToLocation(target, id = '') {
  if (target === 'login') return { path: '/login' }
  if (target === 'demand-detail' && id) return { path: `/demands/${encodeURIComponent(id)}` }
  if (target === 'deal-detail' && id) return { path: `/deals/${encodeURIComponent(id)}` }
  if (target === 'resources' && id) {
    const raw = String(id)
    if (raw.startsWith('edit:')) return { path: '/resources', query: { edit: raw.slice(5) } }
    return { path: `/resources/${encodeURIComponent(id)}` }
  }
  if (target === 'match' && id) return { path: `/match/${encodeURIComponent(id)}` }
  if (target === 'new-deal') return id ? { path: '/deals/new', query: { demandId: id } } : { path: '/deals/new' }
  if (target === 'leases') return id ? { path: '/leases', query: { focus: id } } : { path: '/leases' }
  if (target === 'fishpond' && id) {
    const raw = String(id)
    if (raw.startsWith('xhs:')) return { path: '/fishpond', query: { tab: 'xhs', sourceId: raw.slice(4) } }
    if (raw.startsWith('kw:')) return { path: '/fishpond', query: { kw: raw.slice(3) } }
    return { path: '/fishpond', query: { lead: raw } }
  }
  const map = {
    dashboard: '/dashboard',
    demands: '/demands',
    resources: '/resources',
    match: '/match',
    deals: '/deals',
    leases: '/leases',
    intermediaries: '/intermediaries',
    fishpond: '/fishpond',
    'spec-kb': '/spec-kb'
  }
  return { path: map[target] || '/dashboard' }
}
