// 测试版数据层：示例数据 + 浏览器本地存储（正式版换成 PocketBase）
import { reactive, watch } from 'vue'

export const STAGES = ['有需求', '找货源', '上游报价', '报给下游', '谈判', '签约', '交付']
const KEY = 'cuohe-test-v1'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const shift = n => {
  const d = new Date(); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 示例数据：名字、价格都是编的；日期按今天往前后推，打开时总能看到超期和到期的单
function seed() {
  return {
    role: 'me',
    up: [
      { id: 'u1', name: 'A 智算中心（实际运营方）', place: '乌鲁木齐', who: '王经理', phone: '', stock: '模拟一手资源：H200 八卡物理整机 4 台，可租 2 台；书面资源单已核；可试机，最小起租 1 台', price: 'H200 13.8 万/台/月，报价有效期 7 天', checked: shift(-1) },
      { id: 'u2', name: 'B GPU 服务器资产方', place: '上海', who: '李总', phone: '', stock: '模拟一手资源：RTX 4090 八卡物理整机 3 台，当前可租 3 台；可接待看机房', price: '9.5 万/台/月', checked: shift(-6) },
      { id: 'u3', name: 'C 智算中心（实际运营方）', place: '深圳', who: '赵工', phone: '', stock: '昇腾 910B 八卡物理整机 2 台；可租数量和签约出租关系待核，暂不进入正式匹配', price: '未报价', checked: shift(-14) },
    ],
    down: [
      { id: 'd1', name: '某高速公司', need: 'H100 八卡物理整机裸金属租赁 2 台×12个月，用于离线模型训练', who: '项目采购负责人', phone: '', note: '模拟在招项目；部署地新疆；响应截止 ' + shift(13) + '；预算和资格待核' },
      { id: 'd2', name: '某高校科研团队', need: 'GPU 裸金属物理整机 1 台×6个月，用于科研训练；目标 H100 或等效配置', who: '陈老师', phone: '', note: '模拟终端需求；计划 3 个月内上线；预算资金来源待确认' },
      { id: 'd3', name: '某 AI 公司', need: 'H200 八卡物理整机裸金属租赁 2 台×36个月，用于模型训练', who: '刘总', phone: '', note: '预算上限 15 万/台/月；计划 2 个月内部署' },
      { id: 'd4', name: '某视频平台', need: 'RTX 4090 八卡物理整机裸金属租赁 4 台×12个月，用于离线渲染', who: '周经理', phone: '', note: '按月租；部署城市和上线日期待确认' },
    ],
    deals: [
      { id: 'k1', down: 'd3', up: ['u1'], stage: 4, buy: 13.8, sell: 14.9, unit: '万/台/月', qty: '2 台 × 36 个月',
        next: '把上游书面报价转给刘总', due: shift(-1),
        log: [ { d: shift(-1), t: '王经理确认 H200 还剩 4 台，13.8 万/台/月，年付，书面报价明天给。' },
               { d: shift(-2), t: '给刘总报 14.9 万，他想压到 14.5。' },
               { d: shift(-4), t: '刘总在微信上问 H200 八卡，要 2 台长租。' } ] },
      { id: 'k2', down: 'd4', up: ['u2'], stage: 3, buy: 9.5, sell: 10.5, unit: '万/台/月', qty: '4 台 × 12 个月',
        next: '核实周经理的台数、上线日期和部署城市', due: today(),
        log: [ { d: today(), t: '周经理确认需要 4 台 4090 八卡物理整机，正与技术确认部署日期。' },
               { d: shift(-1), t: '李总确认 4090 八卡物理整机 3 台可租，书面报价待收。' } ] },
      { id: 'k3', down: 'd1', up: ['u1', 'u3'], stage: 1, buy: null, sell: null, unit: '万/台/月', qty: '12 个月',
        next: '找上游拿书面报价和资质', due: shift(2),
        log: [ { d: shift(-3), t: '看到高速公司招标，不接受联合体，要找能直接投标的上游。' } ] },
      { id: 'k4', down: 'd2', up: [], stage: 0, buy: null, sell: null, unit: '', qty: '',
        next: '确认项目负责人、预算资金来源和上线时间', due: shift(-2),
        log: [ { d: shift(-6), t: '自动搜集：某高校发布采购意向，75 万。' } ] },
    ],
  }
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s && s.deals) return migrateLegacyScopeData(s)
  } catch {}
  return seed()
}

function migrateLegacyScopeData(s) {
  const apiSample = s.down?.find(d => d.id === 'd2')
  if (apiSample?.name === '某高校' && apiSample.need === 'GPU 云 + 大模型 API') {
    apiSample.need = 'GPU 裸金属物理整机 1 台×6个月，用于科研训练；目标 H100 或等效配置'
    apiSample.note = `${apiSample.note || ''}；需确认台数、上线时间和资金来源`.replace(/^；/, '')
    const deal = s.deals.find(k => k.id === 'k4')
    if (deal?.next === '问陈老师 GPU 和 API 各要多少') deal.next = '确认物理整机配置、台数、上线时间和负责人'
  }

  const cardTimeSample = s.up?.find(u => u.id === 'u2')
  if (cardTimeSample?.name === 'B 云算力' && cardTimeSample.stock === 'RTX 4090 200 卡' && cardTimeSample.price === '1.60 元/卡时') {
    cardTimeSample.name = 'B GPU 服务器资产方'
    cardTimeSample.stock = '模拟一手资源：RTX 4090 八卡物理整机 3 台，当前可租 3 台；可接待看机房'
    cardTimeSample.price = '9.5 万/台/月'
    const deal = s.deals.find(k => k.id === 'k2')
    if (deal?.unit === '元/卡时' && deal.qty === '100 卡，按月') {
      deal.buy = 9.5
      deal.sell = 10.5
      deal.unit = '万/台/月'
      deal.qty = '4 台 × 12 个月'
      deal.log = deal.log.map(entry => ({
        ...entry,
        t: entry.t.includes('1.85 元/卡时')
          ? '已报 10.5 万/台/月，周经理正在确认部署日期。'
          : entry.t.includes('1.60 元/卡时')
            ? '李总确认 4090 八卡物理整机 3 台可租，书面报价待收。'
            : entry.t,
      }))
    }
  }
  return s
}

export const db = reactive(load())
watch(db, v => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true })

export function resetDemo() { Object.assign(db, seed()) }
export { today }

export const U = id => db.up.find(x => x.id === id)
export const D = id => db.down.find(x => x.id === id)
export const dealOf = id => db.deals.find(x => x.id === id)
export const isBoss = () => db.role === 'boss'

export const daysLate = k => {
  if (k.stage >= 6 || !k.due) return 0
  return Math.round((new Date(today()) - new Date(k.due)) / 864e5)
}
export const dueLabel = k => {
  const n = daysLate(k)
  if (k.stage >= 6) return '已交付'
  if (n > 0) return `超期 ${n} 天`
  if (n === 0) return '今天'
  if (n === -1) return '明天'
  return k.due.slice(5).replace('-', '/')
}
export const upNames = k => k.up.length ? k.up.map(i => U(i)?.name).join('、') : '上游待找'
export const gain = k => k.buy != null && k.sell != null ? +(k.sell - k.buy).toFixed(2) : null

export function addLog(k, t) { k.log.unshift({ d: today(), t }) }
export function stepStage(k) {
  if (k.stage < STAGES.length - 1) { k.stage++; addLog(k, `推进到「${STAGES[k.stage]}」`) }
}
let seq = Date.now()
export const newId = p => p + (seq++).toString(36)
