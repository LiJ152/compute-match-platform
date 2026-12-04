// 首页「AI 副驾驶」盘面候选清单与本地兜底（纯函数，不改动任何业务数据）
import { calculateProfit } from "./calculations.js";
import { evaluateMatch } from "./store/match.js";
import { buildDealFollowUpText, formatLocalDate } from "./store/templates.js";

const DAY_MS = 86_400_000;
const SETTLED = new Set(["已付清", "已支付", "已收付", "已收款", "已结清"]);
const CLOSED_DEMAND = new Set(["已转撮合单", "无效·暂停"]);
const STAGE_LABELS = ["有需求", "找货源", "上游报价", "报给下游", "试机/看机房", "谈判", "签约", "交付", "服务费结算"];

export const COPILOT_KIND_TONE = {
  "fee-late": "red",
  "poc-due": "amber",
  "deal-overdue": "red",
  "fee-due": "amber",
  "lease-renew": "blue",
  "deal-stale": "amber",
  "match-pair": "teal",
  "deal-big": "teal"
};

function dayDiff(dateStr, today) {
  if (!dateStr) return null;
  const a = new Date(String(dateStr).slice(0, 10) + "T00:00:00").getTime();
  const b = new Date(String(today).slice(0, 10) + "T00:00:00").getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((a - b) / DAY_MS);
}

function wan(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 10000) return `¥${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万`;
  return `¥${Math.round(v).toLocaleString("zh-CN")}`;
}

function latestActiveQuote(list = [], side) {
  return [...(list || [])]
    .filter((q) => (!side || q.side === side) && !q.supersededAt && q.status !== "已被新版本取代" && Number(q.amount) > 0)
    .sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0] || null;
}

function lastActivityMs(deal, followups = []) {
  const stamps = [deal.updatedAt, deal.createdAt];
  (deal.logs || []).forEach((l) => stamps.push(l?.at));
  (followups || []).forEach((f) => { if (f.entityType === "deal" && f.entityId === deal.id) stamps.push(f.at); });
  let max = 0;
  stamps.forEach((s) => { const ms = Date.parse(s || ""); if (Number.isFinite(ms) && ms > max) max = ms; });
  return max;
}

function isDealFullySettled(deal) {
  if (deal?.fee?.status !== "已结清") return false;
  return (deal.intermediaryFees || []).every((e) => SETTLED.has(e.status || e.fee?.status));
}

function isOpenDeal(deal) {
  if (!deal || deal.status === "已关闭") return false;
  if (deal.leaseState === "retired" || deal.leaseState === "renewed") return false;
  if ((deal.delivery?.status === "已验收" || Number(deal.stage) >= 8) && isDealFullySettled(deal)) return false;
  return true;
}

function specOf(demand, resource) {
  return demand?.modelText || demand?.model || resource?.modelText || resource?.model || "算力机器";
}

function machinesOf(deal, demand) {
  return Number(deal?.contract?.quantity || demand?.machineCount || 0) || 0;
}

function monthlyBudget(demand) {
  const b = Number(demand?.budget);
  if (!(b > 0)) return 0;
  const months = Math.max(1, Number(demand?.rentMonths) || 1);
  if (demand?.budgetPeriod === "年") return b / 12;
  if (demand?.budgetPeriod === "总额") return b / months;
  return b;
}

function monthlyUpstream(quote, demand, resource) {
  if (!quote) return 0;
  const unit = String(quote.unit || "").replace(/\s+/g, "");
  const cpm = Number(resource?.cardsPerMachine) || 8;
  const machines = Number(demand?.machineCount) || (Number(demand?.totalCards) ? Math.ceil(Number(demand.totalCards) / cpm) : 1);
  const cards = Number(demand?.totalCards) || machines * cpm;
  if (unit.includes("台/月")) return Number(quote.amount) * Math.max(1, machines);
  if (unit.includes("卡/月")) return Number(quote.amount) * Math.max(1, cards);
  return 0;
}

function defaultProfit(deal, taxConfig, role) {
  try {
    return Number(calculateProfit({
      fee: deal.fee || {},
      intermediaryFees: deal.intermediaryFees || [],
      taxConfig: deal.taxConfigSnapshot || taxConfig,
      role
    }).netIncome || 0);
  } catch {
    return Number(deal.profit?.netIncome || 0);
  }
}

/**
 * 从真实盘面算出「今天能动手、离钱最近或快丢掉」的候选清单，每条带固定编号 ref。
 * AI 只能从这些 ref 里挑选，避免编造不存在的单子。
 */
export function buildCopilotCandidates(state = {}, { role = "boss", today = formatLocalDate(), hideDemo = false, limit = 12 } = {}) {
  const isBoss = role === "boss";
  const vis = (x) => !hideDemo || !x?.isDemo;
  const demands = (state.demands || []).filter(vis);
  const resources = (state.resources || []).filter(vis);
  const deals = (state.deals || []).filter(vis);
  const followups = state.followups || [];
  const nowMs = new Date(String(today) + "T12:00:00").getTime();
  const findDemand = (id) => demands.find((d) => d.id === id) || (state.demands || []).find((d) => d.id === id);
  const findRes = (deal) => {
    const rid = deal.primaryResourceId || deal.candidateResourceIds?.[0] || "";
    return (state.resources || []).find((r) => r.id === rid) || null;
  };
  const out = [];

  deals.filter(isOpenDeal).forEach((deal) => {
    const demand = findDemand(deal.demandId) || {};
    const resource = findRes(deal) || {};
    const customer = deal.contract?.customerEntity || demand.customerName || deal.title || "客户";
    const spec = specOf(demand, resource);
    const machines = machinesOf(deal, demand);
    const title = `${customer} · ${spec}${machines ? ` ${machines}台` : ""}`;
    const stage = Number(deal.stage) || 0;
    const net = isBoss ? defaultProfit(deal, state.taxConfig, role) : 0;
    const profitBonus = Math.min(200, Math.max(0, net) / 1000);

    // 1) 服务费分期：已逾期或 7 天内到期
    (deal.fee?.nodes || []).forEach((node) => {
      if (SETTLED.has(node.status) || !node.plannedAt) return;
      const diff = dayDiff(node.plannedAt, today);
      if (diff === null || diff > 7) return;
      const late = diff < 0;
      const amount = Number(node.amount) || 0;
      out.push({
        ref: `fee:${deal.id}:${node.id || node.name || "node"}`,
        kind: late ? "fee-late" : "fee-due",
        tag: late ? `催回款 · 逾期${Math.abs(diff)}天` : diff === 0 ? "催回款 · 今天到期" : `催回款 · ${diff}天后到期`,
        title: `${customer} · ${node.name || "服务费"}`,
        facts: [`服务费分期「${node.name || "服务费"}」${amount ? `金额 ${wan(amount)}，` : ""}${late ? `已逾期 ${Math.abs(diff)} 天` : `计划 ${node.plannedAt} 收款`}`, `开票状态：${node.invoiceStatus || "未开"}`],
        reason: late ? `这笔服务费已逾期 ${Math.abs(diff)} 天，今天先礼貌确认打款排期，需要开票的话一起把开票信息要齐` : `${diff === 0 ? "今天" : `${diff} 天后`}到期，提前提醒对方财务走流程，先开票的话今天把开票信息确认好`,
        score: (late ? 900 : diff <= 3 ? 750 : 550) + Math.min(150, amount / 1000) - (late ? 0 : diff * 5),
        route: "deal-detail",
        id: deal.id,
        wechatSeed: `您好，${customer} 这边的居间服务费「${node.name || "服务费"}」${amount ? `（金额 ${wan(amount)}）` : ""}已到计划结算节点，麻烦财务这边协助安排对公打款，如需先开票请随时告知开票信息。`
      });
    });

    // 2) 在租：30 天内到期
    const leaseEnd = deal.contract?.leaseEndAt;
    const leaseDiff = leaseEnd ? dayDiff(leaseEnd, today) : null;
    if (leaseDiff !== null && leaseDiff <= 30 && (deal.delivery?.status === "已验收" || stage >= 7 || deal.leaseState)) {
      out.push({
        ref: `lease:${deal.id}`,
        kind: "lease-renew",
        tag: leaseDiff < 0 ? `保续租 · 已到期${Math.abs(leaseDiff)}天` : leaseDiff === 0 ? "保续租 · 今天到期" : `保续租 · ${leaseDiff}天后到期`,
        title,
        facts: [`在租合同 ${leaseEnd} 到期`, machines ? `在租 ${machines} 台` : "", isBoss && net ? `本期预计净赚 ${wan(net)}` : ""].filter(Boolean),
        reason: `合同${leaseDiff < 0 ? "已经到期" : `还有 ${leaseDiff} 天到期`}，先问清续不续、续多久，同时跟机房确认二期价格，别让同行截胡`,
        score: (leaseDiff <= 7 ? 720 : 450) + (30 - Math.max(0, leaseDiff)) * 3 + profitBonus,
        route: "leases",
        id: deal.id,
        wechatSeed: `${customer}您好，贵司当前在租的 ${spec} 预计 ${leaseEnd} 到期。麻烦这两天确认一下是否需要续租，我这边提前帮您和机房沟通下一期的续签价格和排期。`
      });
    }

    // 3) 在谈阶段（交付前）：每单只出一条最紧急的
    if (stage >= 7) return;
    const due = deal.nextStepDue || "";
    const dueDiff = due ? dayDiff(due, today) : null;
    const lastMs = lastActivityMs(deal, followups);
    const staleDays = lastMs ? Math.max(0, Math.floor((nowMs - lastMs) / DAY_MS)) : 0;
    const pocActive = deal.poc && ["预约中", "试机中"].includes(deal.poc.status) && deal.poc.endAt;
    const pocDiff = pocActive ? dayDiff(deal.poc.endAt, today) : null;
    const cu = latestActiveQuote(deal.quotes, "customer");
    const baseFacts = [
      `阶段：${STAGE_LABELS[stage] || "推进中"}`,
      machines ? `规模 ${machines} 台` : "",
      demand.rentMonths ? `租期 ${demand.rentMonths} 个月` : "",
      cu ? `对客报价 ${wan(cu.amount)} ${cu.unit || ""}`.trim() : "",
      isBoss && net ? `预计净赚 ${wan(net)}` : "",
      deal.nextStep ? `下一步：${deal.nextStep}` : ""
    ].filter(Boolean);
    const seed = buildDealFollowUpText({ deal, demand, resource, staleDays });
    let item = null;
    if (pocDiff !== null && pocDiff <= 2) {
      item = {
        kind: "poc-due",
        tag: pocDiff <= 0 ? "防丢单 · 试机到期" : `防丢单 · 试机剩${pocDiff}天`,
        reason: "试机快结束了，今天要到客户的测试结论；测得满意就趁热约签约，别让客户拿着测试结果去比价",
        score: 850 + profitBonus,
        facts: [...baseFacts, `试机截止 ${deal.poc.endAt}`]
      };
    } else if (dueDiff !== null && dueDiff < 0) {
      item = {
        kind: "deal-overdue",
        tag: `防丢单 · 超期${Math.abs(dueDiff)}天`,
        reason: `约定的下一步已超期 ${Math.abs(dueDiff)} 天${deal.nextStep ? `（${deal.nextStep}）` : ""}，今天主动联系把节奏拉回来`,
        score: 800 + Math.min(60, Math.abs(dueDiff) * 6) + profitBonus,
        facts: [...baseFacts, `约定 ${due} 前推进，已超期`]
      };
    } else if (staleDays >= 3) {
      item = {
        kind: "deal-stale",
        tag: `防丢单 · 沉睡${staleDays}天`,
        reason: `已经 ${staleDays} 天没动静，再拖就凉了；换个角度问问卡在预算、区域还是配置上`,
        score: 600 + Math.min(150, staleDays * 10) + profitBonus,
        facts: [...baseFacts, `已 ${staleDays} 天无跟进`]
      };
    } else if (isBoss && net > 0) {
      item = {
        kind: "deal-big",
        tag: `抓大单 · 预计净赚${wan(net)}`,
        reason: `这单预计净赚 ${wan(net)}，${deal.nextStep ? `按计划推进「${deal.nextStep}」` : "今天推进一步"}，争取早签早落袋`,
        score: 300 + profitBonus,
        facts: baseFacts
      };
    } else if (dueDiff === 0) {
      item = {
        kind: "deal-overdue",
        tag: "今日跟进",
        reason: `今天约好要跟进${deal.nextStep ? `「${deal.nextStep}」` : ""}，别忘了`,
        score: 500,
        facts: [...baseFacts, "约定今天跟进"]
      };
    }
    if (item) {
      out.push({ ref: `deal:${deal.id}`, title, route: "deal-detail", id: deal.id, wechatSeed: seed, ...item });
    }
  });

  // 4) 待配需求 × 上架货源：挑毛利空间最大的配对（不暴露机房名称）
  const openDealDemandIds = new Set(deals.filter((d) => d.status !== "已关闭").map((d) => d.demandId));
  const listed = resources.filter((r) => (r.listingStatus || "上架") === "上架");
  const pairs = [];
  demands.forEach((demand) => {
    if (CLOSED_DEMAND.has(demand.status) || openDealDemandIds.has(demand.id)) return;
    let best = null;
    listed.forEach((res) => {
      let ev;
      try { ev = evaluateMatch(demand, res, undefined, role); } catch { return; }
      if (!ev || ev.conclusion === "不符合") return;
      const q = latestActiveQuote(res.quotes);
      const budget = monthlyBudget(demand);
      const up = monthlyUpstream(q, demand, res);
      const margin = budget > 0 && up > 0 ? budget - up : 0;
      const rank = (ev.conclusion === "符合" ? 2 : 1) * 1000 + Math.max(0, margin) / 100;
      if (!best || rank > best.rank) best = { res, ev, margin, rank };
    });
    if (best) pairs.push({ demand, ...best });
  });
  pairs.sort((a, b) => b.rank - a.rank).slice(0, 2).forEach(({ demand, res, ev, margin }) => {
    const customer = demand.customerName || "客户";
    const spec = specOf(demand, res);
    const region = res.region || res.regionText || "";
    out.push({
      ref: `match:${demand.id}:${res.id}`,
      kind: "match-pair",
      tag: margin > 0 && isBoss ? `抢配对 · 月毛利约${wan(margin)}` : "抢配对 · 条件对得上",
      title: `${customer} · ${spec}${demand.machineCount ? ` ${demand.machineCount}台` : ""}`,
      facts: [
        `客户需求 ${spec}${demand.machineCount ? ` ${demand.machineCount}台` : ""}${demand.rentMonths ? `，租期 ${demand.rentMonths} 个月` : ""}`,
        `库里有一批货源匹配度「${ev.conclusion}」${region ? `，节点在${String(region).slice(0, 12)}` : ""}`,
        isBoss && margin > 0 ? `按客户预算粗算月毛利空间约 ${wan(margin)}` : ""
      ].filter(Boolean),
      reason: "客户需求还没转成商机，库里正好有对得上的机器，今天把配置和报价发过去，先把客户占住",
      score: 400 + (isBoss ? Math.min(150, Math.max(0, margin) / 1000) : 0),
      route: "match",
      id: demand.id,
      wechatSeed: `${customer}您好，您之前提的 ${spec} 需求，我这边刚对上一批合适的机器${region ? `（${String(region).slice(0, 12)}节点）` : ""}，支持安排远程测试，方便的话我把配置和报价整理发您看看？`
    });
  });

  // 5) 找客鱼塘：5天内截止招采大单 & 高意向未联系真买家
  const fishpondLeads = (state.fishpondLeads || []).filter(vis);
  const urgentTenders = [];
  const hotFreshLeads = [];
  fishpondLeads.forEach((lead) => {
    if (!lead || lead.status === "converted" || lead.status === "archived") return;
    if (lead.deadline) {
      const diff = dayDiff(lead.deadline, today);
      if (diff !== null && diff >= 0 && diff <= 5) {
        urgentTenders.push({ lead, diff });
        return;
      }
    }
    if ((lead.status || "fresh") === "fresh" && lead.needLevel === "high") {
      hotFreshLeads.push(lead);
    }
  });

  urgentTenders.sort((a, b) => a.diff - b.diff).slice(0, 2).forEach(({ lead, diff }) => {
    const unit = lead.nickname || "采购单位";
    const spec = lead.modelText || "算力服务器";
    const budgetFact = lead.budget ? `公告预算 ${wan(lead.budget)}` : "";
    out.push({
      ref: `fishpond:${lead.id}`,
      kind: "fishpond-tender",
      tag: diff === 0 ? "抢招采 · 今日截止" : `抢招采 · 剩${diff}天截止`,
      title: `${unit} · ${spec}`,
      facts: [
        `采购需求：${spec}${lead.machineCount ? ` ${lead.machineCount}台` : ""}`,
        `报价截止：${lead.deadline}（剩 ${diff} 天）`,
        budgetFact,
        lead.phone ? `已提取采购电话 ${lead.phone}` : ""
      ].filter(Boolean),
      reason: `这条招采询价还剩 ${diff} 天截止，今天先电话确认配置细则与资质门槛，合适就马上转入正式需求配货`,
      score: 760 - diff * 15,
      route: "fishpond",
      id: lead.id,
      wechatSeed: `老师您好，看到贵单位发布的「${lead.postTitle || spec}」采购公告，我们有一线合规机房的 ${spec} 整机资源（支持含税专票与远程验收测试），想跟您确认一下本次参数细则与报价提交方式？`
    });
  });

  hotFreshLeads.slice(0, 2).forEach((lead) => {
    const buyer = lead.nickname || "意向买家";
    const spec = lead.modelText || "算力整机";
    out.push({
      ref: `fishpond:${lead.id}`,
      kind: "fishpond-lead",
      tag: "挖新客 · 高意向待联系",
      title: `${buyer} · ${spec}${lead.machineCount ? ` ${lead.machineCount}台` : ""}`,
      facts: [
        `来源渠道：${lead.platform || "找客鱼塘"}`,
        `意向需求：${spec}${lead.machineCount ? ` ${lead.machineCount}台` : ""}${lead.rentMonths ? ` · ${lead.rentMonths}个月` : ""}`,
        lead.budget ? `客户预算约 ${wan(lead.budget)}` : ""
      ].filter(Boolean),
      reason: "这位买家需求明确且尚未联系，趁别人还没搭上话，先把脱敏区间参考价发过去接上头",
      score: 475,
      route: "fishpond",
      id: lead.id,
      wechatSeed: `您好，看到您在找 ${spec}${lead.machineCount ? `（${lead.machineCount}台）` : ""}，我们目前有可协调排期的整机节点，支持正规专票和按需实测吞吐，方便发份详细配置单给您参考吗？`
    });
  });

  return out.sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
}

/** 本地规则挑卡：按分数挑，同一种类最多 2 张，尽量覆盖不同类型的事 */
export function pickLocalBriefCards(candidates = [], n = 3) {
  const picked = [];
  const kindCount = {};
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  sorted.forEach((c) => {
    if (picked.length >= n) return;
    if ((kindCount[c.kind] || 0) >= 2) return;
    kindCount[c.kind] = (kindCount[c.kind] || 0) + 1;
    picked.push(c);
  });
  sorted.forEach((c) => {
    if (picked.length >= n || picked.includes(c)) return;
    picked.push(c);
  });
  return picked.map((c) => toCard(c, null));
}

function toCard(candidate, ai) {
  return {
    ref: candidate.ref,
    kind: candidate.kind,
    tone: COPILOT_KIND_TONE[candidate.kind] || "blue",
    // 标签里的金额与天数始终用本地精确数据，避免 AI 改错数字
    tag: candidate.tag,
    title: candidate.title,
    reason: String(ai?.reason || "").trim().slice(0, 80) || candidate.reason,
    wechat: String(ai?.wechat || "").trim().slice(0, 200) || candidate.wechatSeed,
    route: candidate.route,
    id: candidate.id,
    source: ai ? "ai" : "local"
  };
}

/** 合并 AI 结果：只认清单里的 ref，去重；不够 n 张用本地规则补齐 */
export function mergeAiBriefCards(aiCards = [], candidates = [], n = 3) {
  const byRef = new Map(candidates.map((c) => [c.ref, c]));
  const used = new Set();
  const cards = [];
  (Array.isArray(aiCards) ? aiCards : []).forEach((ai) => {
    if (cards.length >= n || !ai || typeof ai !== "object") return;
    const cand = byRef.get(String(ai.ref || "").trim());
    if (!cand || used.has(cand.ref)) return;
    used.add(cand.ref);
    cards.push(toCard(cand, ai));
  });
  if (cards.length < n) {
    pickLocalBriefCards(candidates.filter((c) => !used.has(c.ref)), n - cards.length).forEach((c) => cards.push(c));
  }
  return cards;
}

/** 发给 AI 的精简候选（不含跳转信息与兜底话术） */
export function toAiCandidatePayload(candidates = []) {
  return candidates.map((c) => ({ ref: c.ref, kind: c.kind, tag: c.tag, title: c.title, facts: c.facts }));
}

/** 微信回话「关联商机」时给 AI 的账本背景；非老板视角不带底价与净赚 */
export function buildReplyDealContext(state = {}, dealId = "", { role = "boss" } = {}) {
  const deal = (state.deals || []).find((d) => d.id === dealId);
  if (!deal) return null;
  const isBoss = role === "boss";
  const demand = (state.demands || []).find((d) => d.id === deal.demandId) || {};
  const rid = deal.primaryResourceId || deal.candidateResourceIds?.[0] || "";
  const resource = (state.resources || []).find((r) => r.id === rid) || {};
  const cu = latestActiveQuote(deal.quotes, "customer");
  const up = latestActiveQuote(deal.quotes, "upstream") || latestActiveQuote(resource.quotes);
  const highlights = [
    resource.region ? `节点地域：${String(resource.region).slice(0, 16)}` : "",
    resource.clusterNetwork ? `组网：${resource.clusterNetwork}` : "",
    resource.deliveryMode ? `交付：${resource.deliveryMode}` : "",
    resource.trialSupported ? "支持远程试机" : "",
    resource.vram ? `显存：${resource.vram}` : ""
  ].filter(Boolean);
  const ctx = {
    customer: deal.contract?.customerEntity || demand.customerName || "",
    contact: String(demand.contact || "").trim(),
    model: specOf(demand, resource),
    machines: machinesOf(deal, demand) || null,
    rentMonths: Number(deal.contract?.leaseMonths || demand.rentMonths) || null,
    stage: STAGE_LABELS[Number(deal.stage) || 0] || "",
    customerPrice: cu ? `${cu.amount} ${cu.unit || ""}`.trim() : "",
    highlights,
    nextStep: deal.nextStep || ""
  };
  if (isBoss && up) ctx.upstreamFloorPrice = `${up.amount} ${up.unit || ""}`.trim();
  return ctx;
}
