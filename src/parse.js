// 测试版的“整理”：只用简单规则，正式版换成 DeepSeek
import { U, D, today } from './store'

export const DEMO = `王经理：H200 那 4 台被订走 2 台，就剩 2 台了
王经理：价格还是 13.8，年付
我：刘总正好要 2 台，书面报价今天能发吗
王经理：下午发你，盖章版`

const addDays = n => {
  const d = new Date(); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function parseChat(text, deal) {
  const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean)
  // 去掉微信复制时带的时间行，比如“2026-11-26 14:03”或“下午 2:03”
  const body = lines.filter(s => !/^(\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s*)?([上下]午\s*)?\d{1,2}:\d{2}(:\d{2})?$/.test(s))
  const sum = body.join('；').slice(0, 300)

  // 期限：提到今天/明天/后天就自动填
  let due = ''
  if (/后天/.test(text)) due = addDays(2)
  else if (/明天/.test(text)) due = addDays(1)
  else if (/今天|下午|今晚|马上/.test(text)) due = today()

  // 只更新物理整机库存数量，不把卡数或算力规模误当成整机台数
  let stock = '', upId = ''
  const m = text.match(/剩\s*(\d+)\s*台/)
  const up = deal?.up?.length ? U(deal.up[0]) : null
  if (m && up) {
    upId = up.id
    const model = (text.match(/(H200|H100|H20|A800|A100|4090|5090|910B)/i) || [])[1]
    stock = model && up.stock.includes(model)
      ? up.stock.replace(new RegExp(model + '[^，,]*?\\d+\\s*台'), s => s.replace(/\d+(?=\s*台$)/, m[1]))
      : `${model ? model + ' ' : ''}剩 ${m[1]} 台；${up.stock}`
  }

  // 下一步：提到报价要发过来，就是“收到后转给下游”
  let next = ''
  const who = deal ? D(deal.down)?.who : ''
  if (/报价/.test(text) && /发|给/.test(text)) next = `收到书面报价后转给${who || '下游'}`
  else if (/确认|商量|问问/.test(text)) next = '等对方确认'

  return { sum, next, due, stock, upId }
}
