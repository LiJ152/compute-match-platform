// 纯 Node 原生 AI 四跳自主侦察、算力券表格逐行裂变、三阶瀑布挖决策人与以货定客策略引擎
// 严守 0 外部 npm 依赖、0 业务红线违禁词、0 凭据硬编码

export const DEFAULT_AUTOPATROL_SCENES = [
  "voucher_table",
  "github_ai",
  "ai_funding_hiring",
  "bid_winner"
];

const VOUCHER_INVALID_LIST_RE = /(?:服务商名单|服务商目录|供给方名单|供给方目录|算力提供方|算力服务机构|拟兑现名单|兑现公示|拨付公示|资金拨付|补贴结算|事后报销|报销公示)/;
const PRIVATE_COMPANY_NAME_RE = /([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,36}?(?:人工智能有限公司|智能科技有限公司|科技有限公司|信息技术有限公司|数据科技有限公司|网络科技有限公司|软件有限公司|算法科技有限公司|机器人有限公司|计算技术有限公司|生物科技有限公司|电子科技有限公司|股份有限公司|有限责任公司|有限公司))/g;
const NON_BUYER_ORG_RE = /(?:中国移动|中国联通|中国电信|通信集团|通信有限公司|广播电视网络|阿里云|腾讯云|华为云|百度智能云|火山引擎|天翼云|移动云|联通云|人民政府|大数据(?:应用发展)?(?:管理)?局|发展和改革|经信局|工信局|科技局|财政局|数据局|招标代理|采购代理|代理有限公司|医院|海关|疾控|气候中心|气象局|特检院|规划院)/;

const JUNK_EMAIL_LOCAL_RE = /^(?:no-?reply|donotreply|do-not-reply|noreply|mailer-daemon|postmaster|bounce|example|test|demo|sample|yourname|xxx|123456|null|undefined)$/i;
const JUNK_EMAIL_DOMAIN_RE = /^(?:example\.(?:com|org|net)|test\.com|localhost|users\.noreply\.github\.com|noreply\.github\.com|github\.com|modelscope\.cn|csdn\.net|baidu\.com|360\.cn|ccgp\.gov\.cn|w3\.org|sentry\.io)$/i;

const EMAIL_RE = /([A-Za-z0-9._%+-]{2,40}@[A-Za-z0-9.-]{2,60}\.[A-Za-z]{2,10})/g;
const PHONE_RE = /(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/;

export function normalizeCompanyKey(name = "") {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[（()）\s·\-_—]/g, "")
    .replace(/(?:有限责任公司|股份有限公司|有限公司)$/i, "");
}

export function extractEmailDomain(email = "") {
  const m = String(email || "").trim().toLowerCase().match(/@([a-z0-9.-]+\.[a-z]{2,10})$/);
  return m ? m[1] : "";
}

export function inferContactRoleFromText(email = "", contextText = "") {
  const local = String(email || "").split("@")[0].toLowerCase();
  const ctx = String(contextText || "");
  if (/(?:^|\b)(?:cto|infra|ai|ml|gpu|cluster|tech|engineering|dev|arch|lab)(?:\b|$)/i.test(local) || /(?:CTO|首席技术官|技术负责人|算法负责人|算力负责人|基础架构|Infra负责人)/i.test(ctx)) {
    return "CTO / 技术负责人";
  }
  if (/(?:^|\b)(?:ceo|founder|boss)(?:\b|$)/i.test(local) || /(?:创始人|联合创始人|CEO|董事长|总经理)/i.test(ctx)) {
    return "创始人 / 老板";
  }
  if (/(?:^|\b)(?:procurement|purchase|caigou|supply|sourcing|ops)(?:\b|$)/i.test(local) || /(?:采购负责人|采购部|供应链|IT采购)/i.test(ctx)) {
    return "采购 / 运维";
  }
  if (/(?:^|\b)(?:hr|recruit|jobs|career|talent|zhaopin)(?:\b|$)/i.test(local) || /(?:招聘邮箱|简历投递|HR|招聘负责人)/i.test(ctx)) {
    return "HR / 技术招聘";
  }
  if (/(?:^|\b)(?:bd|business|contact|info|hello|hi|sales|cooperation|partner|market)(?:\b|$)/i.test(local) || /(?:商务合作|联系我们|企业合作|对外合作)/i.test(ctx)) {
    return "商务 / 企业直连";
  }
  return "公开直连邮箱";
}

export function validateBusinessEmail(rawEmail = "", { companyName = "", contextText = "" } = {}) {
  const email = String(rawEmail || "").trim().replace(/[),.;:'"<>]+$/g, "");
  if (!/^[A-Za-z0-9._%+-]{2,40}@[A-Za-z0-9.-]{2,60}\.[A-Za-z]{2,10}$/.test(email)) {
    return { valid: false, reason: "format" };
  }
  const [local, domainRaw] = email.split("@");
  const domain = domainRaw.toLowerCase();
  if (JUNK_EMAIL_LOCAL_RE.test(local) || JUNK_EMAIL_DOMAIN_RE.test(domain)) {
    return { valid: false, reason: "placeholder_or_platform" };
  }
  if (/\.(?:png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(domain)) {
    return { valid: false, reason: "asset_false_positive" };
  }
  const isPersonalMail = /^(?:qq\.com|163\.com|126\.com|gmail\.com|foxmail\.com|sina\.com|aliyun\.com|outlook\.com|hotmail\.com|icloud\.com|yeah\.net)$/.test(domain);
  const role = inferContactRoleFromText(email, contextText);
  return {
    valid: true,
    email,
    domain,
    isCorporateDomain: !isPersonalMail,
    contactRole: role,
    companyMatched: Boolean(companyName) && !isPersonalMail
  };
}

/**
 * 算力券「拟申领/刚获批待花钱」表格逐行裂变器
 * 把一份政府算力券拟发放/拟申领公示正文表格里的 1~30 家民营企业逐行拆成独立真买家卡
 */
export function splitVoucherTableCompanies(tableExcerpt = "", {
  title = "",
  url = "",
  publishedAt = "",
  platform = "算力券拟申领名单",
  isInvalidEntity = null
} = {}) {
  const rawTitle = String(title || "").trim();
  const rawText = String(tableExcerpt || "").trim();
  if (!rawText) return [];
  if (VOUCHER_INVALID_LIST_RE.test(`${rawTitle} ${rawText.slice(0, 320)}`)) return [];

  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  const seen = new Set();

  for (const line of lines) {
    if (VOUCHER_INVALID_LIST_RE.test(line)) continue;
    PRIVATE_COMPANY_NAME_RE.lastIndex = 0;
    let m;
    while ((m = PRIVATE_COMPANY_NAME_RE.exec(line)) !== null) {
      const company = m[1].trim();
      if (!company || company.length < 5) continue;
      if (NON_BUYER_ORG_RE.test(company)) continue;
      const key = normalizeCompanyKey(company);
      if (!key || seen.has(key)) continue;

      // 提取同行算力券核定/拟发放额度（支持 50万元 / 80万 / 50.00）
      let budget = null;
      const wanM = line.match(/(?:额度|金额|拟发放|拟支持|补贴|算力券)[^0-9]{0,10}(\d+(?:\.\d+)?)\s*万/)
        || line.match(/\|\s*(\d+(?:\.\d+)?)\s*万元?\s*(?:\||$)/)
        || line.match(/(\d+(?:\.\d+)?)\s*万元/);
      if (wanM) {
        const val = Math.round(Number(wanM[1]) * 10000);
        if (Number.isFinite(val) && val >= 10000 && val <= 100_000_000) budget = val;
      }

      const modelHit = line.match(/(H200|H100|H800|H20|A100|A800|4090|5090|910[BC]?|昇腾|智算|大模型)/i);
      const modelText = modelHit ? modelHit[1] : "GPU/智算算力租赁";
      const quotaNote = budget ? `（拟获算力券额度约 ¥${(budget / 10000).toFixed(budget % 10000 === 0 ? 0 : 1)} 万）` : "";
      const whyNowHook = `刚入选「${rawTitle.slice(0, 32) || "算力券拟申领公示"}」${quotaNote}，窗口期内需对接合规专票机房花掉额度`;

      const candidate = {
        sourceKind: "web_lead",
        leadSubKind: "policy_subsidy",
        platform,
        nickname: company,
        winnerCompany: company,
        buyerUnit: "",
        title: rawTitle || `${company} 算力券拟申领`,
        postTitle: rawTitle || `${company} 算力券拟申领`,
        sourceUrl: url,
        publishedAt,
        metaTime: publishedAt || "近期公示",
        modelText,
        budget,
        deadline: "",
        daysLeft: null,
        isExpired: false,
        contactName: "",
        phone: "",
        contactPhone: "",
        phoneVerifiedForWinner: false,
        email: "",
        contactEmail: "",
        contactRole: "",
        contactSource: "",
        needLevel: budget >= 200000 ? "high" : "normal",
        whyNowHook,
        reasonWhyReal: whyNowHook.slice(0, 90),
        signalChannels: ["算力券表格裂变"],
        reachabilityLevel: "named_entity",
        reachabilityLabel: "实名民营·待查官网",
        summary: line.slice(0, 160),
        rawText: `${rawTitle ? `【${rawTitle}】` : ""}${line}`.slice(0, 220)
      };

      if (typeof isInvalidEntity === "function" && isInvalidEntity(candidate)) continue;
      seen.add(key);
      out.push(candidate);
      if (out.length >= 30) return out;
    }
  }
  return out;
}

/**
 * GitHub / 魔搭（ModelScope）中文大模型与多模态活跃国内团队提取器
 */
export function extractGithubOrgCandidates(items = [], { today = "" } = {}) {
  const out = [];
  const seen = new Set();
  for (const it of Array.isArray(items) ? items : []) {
    const url = String(it?.url || "").trim();
    const title = String(it?.title || "").trim();
    const snippet = String(it?.snippet || "").trim();
    if (!url || !title) continue;
    const isGithub = /github\.com\/([A-Za-z0-9_.-]+)(?:\/([A-Za-z0-9_.-]+))?/i.exec(url);
    const isModelscope = /modelscope\.cn\/(?:organization|models|studios)\/([A-Za-z0-9_.-]+)/i.exec(url);
    if (!isGithub && !isModelscope) continue;

    const orgSlug = (isGithub ? isGithub[1] : isModelscope[1]) || "";
    const repoName = isGithub && isGithub[2] ? isGithub[2] : "";
    if (!orgSlug || /^(?:topics|search|explore|trending|marketplace|features|pricing|about|orgs|login)$/i.test(orgSlug)) continue;
    // 跳过大厂自带机房的巨无霸官方库（含阿里魔搭通义官方 iic/qwen/damo 等）
    if (/^(?:alibaba|aliyun|iic|qwen|damo|modelscope|tencent|huawei|mindspore|baidu|paddlepaddle|bytedance|volcengine|deepseek-ai|openai|meta-llama|google|microsoft|nvidia|huggingface)$/i.test(orgSlug)) continue;

    const key = orgSlug.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const cnCompanyM = `${title} ${snippet}`.match(/([\u4e00-\u9fa5]{2,16}(?:科技有限公司|人工智能有限公司|智能科技有限公司|信息技术有限公司|有限公司|科技|智能|人工智能|实验室|团队|研究院))/);
    const displayName = cnCompanyM ? cnCompanyM[1] : `${orgSlug}${repoName ? ` (${repoName})` : ""} AI 团队`;
    if (NON_BUYER_ORG_RE.test(displayName)) continue;

    const modelHit = `${title} ${snippet}`.match(/(H200|H100|H800|A100|A800|4090|5090|910B|72B|70B|671B|32B|多模态|视频生成|微调|推理|大模型)/i);
    const modelText = modelHit
      ? (/72B|70B|671B|预训练/.test(modelHit[1]) ? "H200 / H100 八卡整机" : (/4090|5090|推理|视频生成|多模态/.test(modelHit[1]) ? "RTX 4090 / H20 整机" : `${modelHit[1]} 训练推理算力`))
      : "GPU 算力整机";

    const emailHits = [...`${title} ${snippet}`.matchAll(EMAIL_RE)]
      .map((m) => validateBusinessEmail(m[1], { companyName: displayName, contextText: snippet }))
      .filter((v) => v.valid);
    const bestMail = emailHits[0] || null;
    const repoLabel = repoName ? `${orgSlug}/${repoName}` : orgSlug;
    const whyNowHook = `近期在${isGithub ? "GitHub" : "魔搭社区"}持续更新「${repoLabel}」${modelHit ? `（涉及 ${modelHit[1]}）` : ""}，属一线高活跃自研 AI 团队`;

    out.push({
      sourceKind: "web_lead",
      leadSubKind: "github_ai",
      platform: isGithub ? "GitHub 中文大模型" : "魔搭开源社区",
      nickname: displayName.slice(0, 60),
      winnerCompany: cnCompanyM ? cnCompanyM[1] : "",
      githubOrg: orgSlug,
      title: title.slice(0, 110),
      postTitle: title.slice(0, 110),
      sourceUrl: url,
      publishedAt: it.pubDate || today || "",
      metaTime: it.pubDate || "近期活跃",
      modelText,
      budget: null,
      deadline: "",
      daysLeft: null,
      isExpired: false,
      contactName: "",
      phone: "",
      contactPhone: "",
      email: bestMail ? bestMail.email : "",
      contactEmail: bestMail ? bestMail.email : "",
      contactRole: bestMail ? bestMail.contactRole : "CTO / 技术负责人",
      contactSource: bestMail ? (isGithub ? "GitHub 公开主页" : "魔搭主页") : "",
      needLevel: bestMail ? "high" : "normal",
      whyNowHook,
      reasonWhyReal: whyNowHook.slice(0, 90),
      signalChannels: [isGithub ? "GitHub 开源活跃" : "魔搭活跃团队"],
      reachabilityLevel: bestMail ? "direct_contact" : "named_entity",
      reachabilityLabel: bestMail ? "查得技术负责人邮箱" : "开源团队·待挖邮箱",
      summary: snippet.slice(0, 160) || title.slice(0, 160),
      rawText: `${title} ${snippet}`.slice(0, 220)
    });
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * 4 路纯民营真客水源查询构造器（保留 gov_tender 仅作手动按需精搜）
 */
export function buildOutboundDiscoveryQueries(scene = "voucher_table", {
  keyword = "",
  year = String(new Date().getFullYear()),
  modelHint = ""
} = {}) {
  const kw = String(keyword || modelHint || "").trim().slice(0, 36);
  const kwSuffix = kw ? ` ${kw}` : "";
  switch (scene) {
    case "voucher_table":
    case "policy_company":
      return [
        `${year} 算力券 拟发放 拟支持 企业名单 科技有限公司 公示${kwSuffix}`,
        `${year} 算力券 拟申领 名单 人工智能 科技有限公司${kwSuffix}`,
        `${year} 智算券 补贴 拟资助 民营企业 名单 公示${kwSuffix}`
      ];
    case "github_ai":
      return [
        `github 大模型 微调 推理 多模态 开源 人工智能 团队${kwSuffix}`,
        `modelscope 魔搭 开源大模型 视频生成 人工智能 科技公司${kwSuffix}`
      ];
    case "ai_funding_hiring":
      return [
        `${year} 大模型 具身智能 AI创业公司 招聘 GPU集群 推理加速工程师 邮箱${kwSuffix}`,
        `${year} 人工智能 科技有限公司 招聘 大模型训练工程师 CUDA H100 4090${kwSuffix}`,
        `${year} AI算力 租用 裸金属 GPU集群 采购 合作${kwSuffix}`
      ];
    case "bid_winner":
      return [
        `${year} 智算 算力服务 中标公告 科技有限公司${kwSuffix}`,
        `${year} 大模型 算力部署 成交公告 信息技术有限公司${kwSuffix}`
      ];
    case "web_buyer":
      return [
        `${year} 算力服务器 租赁 询价 比选 公告${kwSuffix}`,
        `${year} 求租 GPU服务器 算力租赁 整机 ${kw || "H200 4090"}`
      ];
    case "gov_tender":
    default:
      return [
        `${year} 高校 实验室 算力租赁 GPU算力服务 询价公告 采购预算${kwSuffix}`
      ];
  }
}

/**
 * 「以货定客」卡型反推引擎：按手头在架/临期空机卡型自动定制最匹配民营客群侦察战役
 */
export function buildCargoToBuyerStrategy(resource = {}) {
  const rawModel = String(resource?.modelText || resource?.model || resource?.customModel || "GPU 算力整机").trim();
  const upper = rawModel.toUpperCase();
  const machines = Number(resource?.rentableMachines || resource?.stock?.qty || resource?.quantity) || 1;
  const regionText = typeof resource?.region === "string"
    ? resource.region
    : [resource?.region?.province, resource?.region?.city].filter(Boolean).join(" ");

  if (/910[BC]?|昇腾|ATLAS/.test(upper)) {
    return {
      modelFamily: "昇腾 910B 国产算力",
      targetPersona: "信创/政务/国企项目刚中标民营集成商 + 各地算力券拟申领企业",
      scenes: ["bid_winner", "voucher_table"],
      keyword: "昇腾 910B 国产算力",
      pitchAngle: `合规国产算力整机（${machines}台可排期），支持开具全额专票配合算力券核销与验收`,
      regionText
    };
  }
  if (/H200|H100|H800|B200|A100|A800/.test(upper)) {
    const chip = (upper.match(/(H200|H100|H800|B200|A100|A800)/) || [])[1] || "H200";
    return {
      modelFamily: `${chip} 高端训练集群`,
      targetPersona: "近 60 天刚融资/扩招大模型与具身智能团队 + GitHub 活跃自研大模型团队 + 算力券大额企业",
      scenes: ["ai_funding_hiring", "github_ai", "voucher_table"],
      keyword: `${chip} 大模型 训练`,
      pitchAngle: `${chip} 多机高速互联整机（${machines}台可排期），支持远程压测吞吐与灵活包月`,
      regionText
    };
  }
  if (/4090|5090|L40|L20|H20|3090/.test(upper)) {
    const chip = (upper.match(/(5090|4090D?|L40S?|L20|H20|3090)/) || [])[1] || "4090";
    return {
      modelFamily: `${chip} 高性价比推理/微调整机`,
      targetPersona: "多模态/视频生成/Agent 开源活跃团队 + 吐槽云按量太贵的推理应用公司 + 算力券中小企业",
      scenes: ["github_ai", "ai_funding_hiring", "voucher_table"],
      keyword: `${chip} 推理 微调`,
      pitchAngle: `${chip} 八卡整机包月（${machines}台可排期），比公有云按量省钱且支持远程实测`,
      regionText
    };
  }
  return {
    modelFamily: rawModel,
    targetPersona: "算力券拟申领民营企业 + 刚中标缺卡集成商 + 活跃 AI 研发团队",
    scenes: ["voucher_table", "ai_funding_hiring", "bid_winner"],
    keyword: rawModel.slice(0, 20),
    pitchAngle: `${rawModel}（${machines}台可排期），供需直签正规开票，支持远程实测`,
    regionText
  };
}

/**
 * 三阶瀑布挖决策人直连邮箱与电话：
 * 1) 企业官网（关于/联系/加入页） -> 2) GitHub 组织主页/公开仓库邮箱 -> 3) 公开招聘简章技术/HR 联系方式
 * 严禁编造，校验域名与占位邮箱，顺带提取 1 条真实可核实业务钩子 whyNowHook
 */
export async function waterfallEnrichCompanyContact(lead, {
  runUnifiedWebSearch,
  fetchSafeHtml = null,
  callDeepSeek = null,
  aiCfg = {},
  marketCfg = {},
  buyerOrAgentPhones = []
} = {}) {
  if (!lead || typeof lead !== "object") return lead;
  if (lead.sourceKind === "comment") return lead;
  const companyName = String(lead.winnerCompany || lead.nickname || "").trim();
  const githubOrg = String(lead.githubOrg || "").trim();
  if (!companyName && !githubOrg) return lead;
  if (NON_BUYER_ORG_RE.test(companyName)) return lead;

  const forbiddenPhoneSet = new Set((buyerOrAgentPhones || []).map((p) => String(p || "").trim()).filter(Boolean));
  const candidates = []; // { source, url, title, snippet, emails: [], phone: "" }

  const inspectSnippets = (items = [], stageLabel = "") => {
    for (const r of Array.isArray(items) ? items : []) {
      const title = String(r.title || "").trim();
      const snippet = String(r.snippet || "").trim();
      const url = String(r.url || "").trim();
      const combined = `${title} ${snippet}`;
      const matchTarget = (companyName && combined.includes(companyName))
        || (companyName.length >= 6 && combined.includes(companyName.replace(/(?:有限责任公司|股份有限公司|有限公司)$/, "")))
        || (githubOrg && combined.toLowerCase().includes(githubOrg.toLowerCase()));
      if (!matchTarget) continue;
      if (/代理机构|招标代理|采购代理/.test(combined) && !/官网|联系我们|关于我们|招聘|github/i.test(`${combined} ${url}`)) continue;

      const cleanNoMask = combined.replace(/1[3-9]\d\*{3,6}\d{2,4}/g, " ");
      const foundEmails = [...cleanNoMask.matchAll(EMAIL_RE)]
        .map((m) => validateBusinessEmail(m[1], { companyName, contextText: combined }))
        .filter((v) => v.valid);
      const foundPhoneM = cleanNoMask.match(PHONE_RE);
      const foundPhone = foundPhoneM && !forbiddenPhoneSet.has(foundPhoneM[1]) ? foundPhoneM[1] : "";
      if (foundEmails.length || foundPhone) {
        candidates.push({
          stage: stageLabel,
          url,
          title,
          snippet,
          emails: foundEmails,
          phone: foundPhone
        });
      }
    }
  };

  // 第 1 阶：企业官网（关于/联系/加入页）
  if (companyName && typeof runUnifiedWebSearch === "function") {
    try {
      const res1 = await runUnifiedWebSearch(`"${companyName}" 官网 联系我们 OR 商务合作 邮箱 OR 电话`, marketCfg, { freshness: "oneYear", count: 5 });
      inspectSnippets(res1?.items, "企业官网");
      // 若摘要里还没直接露出邮箱，尝试抓取第 1 条非门户官网页静态 HTML 找 mailto/联系邮箱
      if (candidates.length === 0 && typeof fetchSafeHtml === "function") {
        const siteItem = (res1?.items || []).find((r) => r.url && !/(?:ccgp\.gov\.cn|qichacha|tianyancha|aiqicha|baidu\.com|zhihu\.com|csdn\.net)/i.test(r.url));
        if (siteItem?.url) {
          const html = await fetchSafeHtml(siteItem.url, 4000);
          if (html) {
            const plain = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
            inspectSnippets([{ title: siteItem.title || companyName, snippet: plain.slice(0, 3000), url: siteItem.url }], "企业官网");
          }
        }
      }
    } catch {}
  }

  // 第 2 阶：GitHub 组织主页与核心作者公开邮箱
  if (candidates.every((c) => c.emails.length === 0) && typeof runUnifiedWebSearch === "function") {
    try {
      const q2 = githubOrg
        ? `site:github.com "${githubOrg}" email OR contact OR "@" `
        : `site:github.com "${companyName.replace(/(?:有限责任公司|股份有限公司|有限公司)$/, "")}" email OR contact`;
      const res2 = await runUnifiedWebSearch(q2, marketCfg, { freshness: "oneYear", count: 4 });
      inspectSnippets(res2?.items, "GitHub 公开主页");
    } catch {}
  }

  // 第 3 阶：公开招聘简章技术/HR 联系方式
  if (candidates.length === 0 && companyName && typeof runUnifiedWebSearch === "function") {
    try {
      const res3 = await runUnifiedWebSearch(`"${companyName}" 招聘 大模型 OR 算法 OR GPU 简历投递 邮箱`, marketCfg, { freshness: "oneYear", count: 4 });
      inspectSnippets(res3?.items, "公开招聘简章");
    } catch {}
  }

  if (candidates.length === 0) {
    if (!lead.phone && !lead.email) {
      lead.reachabilityLabel = lead.leadSubKind === "github_ai" ? "开源团队·待挖邮箱" : "实名民营·待查官网";
    }
    return lead;
  }

  // 优先选企业自域名邮箱 > CTO/创始人角色 > 电话
  const rankedEmails = candidates
    .flatMap((c) => c.emails.map((e) => ({ ...e, stage: c.stage, snippet: c.snippet })))
    .sort((a, b) => {
      if (a.isCorporateDomain !== b.isCorporateDomain) return a.isCorporateDomain ? -1 : 1;
      const roleScore = (r) => (r.includes("CTO") ? 0 : (r.includes("创始人") ? 1 : (r.includes("商务") ? 2 : 3)));
      return roleScore(a.contactRole) - roleScore(b.contactRole);
    });
  const bestPhoneCand = candidates.find((c) => c.phone) || null;
  let verifiedEmail = rankedEmails[0]?.email || "";
  let verifiedPhone = bestPhoneCand?.phone || "";
  let contactRole = rankedEmails[0]?.contactRole || (bestPhoneCand ? "企业公开电话" : "");
  let contactSource = rankedEmails[0]?.stage || bestPhoneCand?.stage || "";
  let verifiedHook = lead.whyNowHook || "";

  // 若配置了 DeepSeek，再过一道归属与真实钩子核验（宁缺毋滥，严禁编造）
  if (aiCfg?.apiKey && typeof callDeepSeek === "function") {
    try {
      const sys = [
        "你是民营企业决策人联系方式核验员。请严格对照候选网页片段，确认邮箱和电话是否 100% 属于目标企业自身（官网/GitHub/公开招聘），严禁采用招标代理、甲方机关、同名干扰公司或占位邮箱。",
        "同时若片段里出现了目标企业近期的真实动态（如刚发新模型、刚招大模型工程师、刚中标、刚拿算力券），提炼 1 句 ≤45 字可核实的 whyNowHook；没看到真实动态就原样保留空串，绝不编造！",
        '严格返回 JSON：{ "verifiedEmail": "", "verifiedPhone": "", "contactRole": "CTO / 技术负责人|创始人 / 老板|商务 / 企业直连|采购 / 运维|HR / 技术招聘|", "whyNowHook": "" }'
      ].join("\n");
      const rawAi = await callDeepSeek({
        ...aiCfg,
        temperature: 0,
        jsonMode: true,
        messages: [
          { role: "system", content: sys },
          {
            role: "user",
            content: JSON.stringify({
              companyName: companyName || githubOrg,
              existingHook: lead.whyNowHook || "",
              candidates: candidates.slice(0, 4).map((c) => ({
                stage: c.stage,
                url: c.url,
                title: c.title,
                snippet: c.snippet.slice(0, 400),
                emails: c.emails.map((e) => e.email),
                phone: c.phone
              }))
            })
          }
        ]
      });
      const parsed = JSON.parse(rawAi);
      const rawAll = candidates.map((c) => `${c.title} ${c.snippet}`).join(" ");
      const aiEmailCheck = validateBusinessEmail(parsed?.verifiedEmail || "", { companyName, contextText: rawAll });
      if (parsed?.verifiedEmail !== undefined) {
        verifiedEmail = aiEmailCheck.valid && rawAll.toLowerCase().includes(aiEmailCheck.email.toLowerCase()) ? aiEmailCheck.email : "";
      }
      if (parsed?.verifiedPhone !== undefined) {
        const p = String(parsed.verifiedPhone || "").trim();
        verifiedPhone = /^(?:1[3-9]\d{9}|0\d{2,3}-\d{7,8})$/.test(p) && rawAll.includes(p) && !forbiddenPhoneSet.has(p) ? p : "";
      }
      if (parsed?.contactRole) contactRole = String(parsed.contactRole).trim().slice(0, 24);
      if (parsed?.whyNowHook && !/(锁货|锁库存|锁量|锁定|保证现货)/.test(parsed.whyNowHook)) {
        verifiedHook = String(parsed.whyNowHook).trim().slice(0, 80);
      }
    } catch {
      // AI 异常时沿用严格同名规则提取结果
    }
  }

  if (verifiedPhone) {
    lead.phone = verifiedPhone;
    lead.contactPhone = verifiedPhone;
    lead.phoneVerifiedForWinner = true;
  }
  if (verifiedEmail) {
    lead.email = verifiedEmail;
    lead.contactEmail = verifiedEmail;
  }
  if (contactRole) lead.contactRole = contactRole;
  if (contactSource) lead.contactSource = contactSource;
  if (verifiedHook) {
    lead.whyNowHook = verifiedHook;
    if (!lead.reasonWhyReal) lead.reasonWhyReal = verifiedHook;
  }
  if (verifiedPhone || verifiedEmail) {
    lead.reachabilityLevel = "direct_contact";
    lead.reachabilityLabel = verifiedEmail && contactRole.includes("CTO")
      ? "查得 CTO/技术邮箱"
      : (verifiedPhone ? "查得企业直连电话" : `查得${contactRole || "企业邮箱"}`);
  } else {
    lead.reachabilityLabel = lead.leadSubKind === "github_ai" ? "开源团队·待挖邮箱" : "实名民营·待查官网";
  }
  return lead;
}

/**
 * 跨渠道同买家自动合档升温（按公司全称归一化 / 手机号 / 微信号 / 企业邮箱域名）
 */
export function mergeCrossChannelLeads(existingLeads = [], incomingLeads = []) {
  const result = Array.isArray(existingLeads) ? existingLeads.map((x) => ({ ...x })) : [];
  const norm = (s) => String(s || "").trim().toLowerCase();
  const findMatchIdx = (inc) => {
    const incRole = inc.leadRole === "upstream" ? "upstream" : "downstream";
    const incCo = normalizeCompanyKey(inc.winnerCompany || inc.nickname);
    const incPhone = String(inc.phone || "").replace(/\D/g, "");
    const incWx = norm(inc.wechat);
    const incDomain = extractEmailDomain(inc.email || inc.contactEmail);
    const isCorpDom = incDomain && !/^(?:qq\.com|163\.com|126\.com|gmail\.com|foxmail\.com|outlook\.com)$/i.test(incDomain);

    return result.findIndex((cur) => {
      const curRole = cur.leadRole === "upstream" ? "upstream" : "downstream";
      if (curRole !== incRole) return false;
      if (incPhone && String(cur.phone || "").replace(/\D/g, "") === incPhone) return true;
      if (incWx && norm(cur.wechat) === incWx) return true;
      if (incCo && incCo.length >= 4 && normalizeCompanyKey(cur.winnerCompany || cur.nickname) === incCo) return true;
      if (isCorpDom && extractEmailDomain(cur.email || cur.contactEmail) === incDomain) return true;
      return false;
    });
  };

  let addedCount = 0;
  let upgradedCount = 0;
  for (const rawInc of Array.isArray(incomingLeads) ? incomingLeads : []) {
    if (!rawInc || typeof rawInc !== "object") continue;
    const idx = findMatchIdx(rawInc);
    if (idx < 0) {
      result.unshift({
        ...rawInc,
        signalChannels: Array.isArray(rawInc.signalChannels) && rawInc.signalChannels.length
          ? [...new Set(rawInc.signalChannels)]
          : [rawInc.platform || "全网侦察"]
      });
      addedCount += 1;
    } else {
      const cur = result[idx];
      const mergedChannels = [...new Set([
        ...(Array.isArray(cur.signalChannels) ? cur.signalChannels : [cur.platform || "全网侦察"]),
        ...(Array.isArray(rawInc.signalChannels) ? rawInc.signalChannels : [rawInc.platform || "全网侦察"])
      ].filter(Boolean))];
      const multiHit = mergedChannels.length > (Array.isArray(cur.signalChannels) ? cur.signalChannels.length : 1);
      const nextHook = rawInc.whyNowHook && cur.whyNowHook && !cur.whyNowHook.includes(rawInc.whyNowHook.slice(0, 14))
        ? `${cur.whyNowHook}；叠加信号：${rawInc.whyNowHook}`.slice(0, 110)
        : (cur.whyNowHook || rawInc.whyNowHook || "");
      result[idx] = {
        ...cur,
        phone: cur.phone || rawInc.phone || "",
        contactPhone: cur.contactPhone || rawInc.contactPhone || cur.phone || rawInc.phone || "",
        email: cur.email || rawInc.email || "",
        contactEmail: cur.contactEmail || rawInc.contactEmail || cur.email || rawInc.email || "",
        contactRole: cur.contactRole || rawInc.contactRole || "",
        contactSource: cur.contactSource || rawInc.contactSource || "",
        budget: cur.budget || rawInc.budget || null,
        whyNowHook: nextHook,
        signalChannels: mergedChannels,
        needLevel: multiHit ? "high" : (cur.needLevel === "high" || rawInc.needLevel === "high" ? "high" : "normal"),
        reachabilityLevel: (cur.phone || rawInc.phone || cur.email || rawInc.email) ? "direct_contact" : cur.reachabilityLevel
      };
      upgradedCount += 1;
    }
  }
  return { leads: result, addedCount, upgradedCount };
}

// ==================== 上游机房 / 算力中心 3 路寻源与严进分级引擎 ====================

const UPSTREAM_CARRIER_RE = /(?:中国移动|中国联通|中国联合网络通信|中国电信|中国铁塔|中国广电|联通(?:（[^）]{1,12}）|\([^)]{1,12}\))?产业互联网|联通数科|中移(?:系统集成|互联网|信息|在线|设计院|物联网|软件|智算)?|中电信|电信数智|中电(?:鸿信|万维|福富)|移动云|联通云|天翼云|政企客户分公司|通信集团|通信有限公司|电信股份|移动通信集团|联合网络通信|广播电视网络)/;
const UPSTREAM_BUYER_SUBSIDY_NOTICE_RE = /(?:拟资助|拟支持|拟发放|拟兑现|拟立项|拟补助|补贴公示|补助公示|资金公示|算力券.{0,12}(?:申领|发放|兑现|补贴|拟支持|拟资助|申报|名单))/;
const UPSTREAM_SUPPLY_LIST_TITLE_RE = /(?:供给方|服务商|提供方|资源池|入围机房|合作机房|算力服务机构|算力中心名单|智算中心名单|许可证发放)/;
const UPSTREAM_PUBLIC_CLOUD_RE = /(?:阿里云|腾讯云|华为云|百度智能云|火山引擎|京东云|金山云|UCloud|优刻得|AWS|Azure|Google\s*Cloud)/i;
const UPSTREAM_GOV_NOISE_RE = /(?:人民政府|大数据(?:应用发展)?(?:管理)?局|发展和改革|经信局|工信局|科技局|财政局|数据局|招标代理|采购代理|代理有限公司|医院|海关|疾控|气象局|气象信息中心|规划院|新闻网|日报社|巡视组|纪检|党委|工商银行|农业银行|建设银行|中国银行|交通银行|邮储银行|招商银行|中信银行|工银理财|农银理财|建银理财|证券股份|基金管理|保险股份|信托有限|大学|学院|中学|小学|报社|日报|京报网|新华社|人民网|中新网)/;
const UPSTREAM_NEWS_NOISE_RE = /(?:巡视组|党组|纪检|正式发布|正式上线|启动仪式|揭牌仪式|峰会开幕|论坛召开|京报网|新华社|人民网|中新网|证券时报|财联社|东方财富网|同花顺|股吧)/;
const MIIT_IDC_PAGE_RE = /(?:互联网数据中心|IDC|增值电信|许可证|牌照|新牌)/i;
const CARRIER_PARTNER_PAGE_RE = /(?:智算|IDC|算力|机房|数据中心).{0,40}(?:入围|中选|中标|合作|采购|招募)|(?:入围|中选|中标|合作).{0,40}(?:智算|IDC|算力|机房)/i;
const VALID_WECHAT_RE = /(?:微\s*信|(?<![A-Za-z0-9])(?:vx|wx|v号|v信|加v))[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/i;
const BAD_WECHAT_ID_RE = /^(?:idia-smi|nvidia|smi|vram|nvlink|http|https|mailto|www\.|cuda|roce)/i;

function extractSafeWechat(text = "") {
  const m = String(text || "").match(VALID_WECHAT_RE);
  if (!m || !m[1]) return "";
  const id = m[1].trim();
  if (BAD_WECHAT_ID_RE.test(id)) return "";
  return id;
}

function compactCjkText(str = "") {
  return String(str || "")
    .replace(/([\u4e00-\u9fa5])[ \t]+([\u4e00-\u9fa5])/g, "$1$2")
    .replace(/([\u4e00-\u9fa5])[ \t]+([\u4e00-\u9fa5])/g, "$1$2")
    .replace(/[ \t]+/g, " ")
    .trim();
}
const UPSTREAM_DIY_REJECT_RE = /(?:自己装机|组装电脑|打游戏|黑神话|吃鸡|显卡天梯|出闲置单卡|单卡二手|个人显卡出|网吧退机|矿卡|个人转租1张|个人单卡|家用主机|笔记本|学生党.*按小时|1\s*张\s*4090|单张\s*4090|单卡\s*(?:4090|3090|5090))/i;
const UPSTREAM_EMPTY_SPAM_RE = /(?:全型号.{0,6}(?:都有|齐全|最低价|欢迎私|私我)|各类显卡.{0,6}都有|全网最低价.{0,8}私|需要.{0,4}私我|要卡.{0,4}滴滴|全系列.{0,6}可租.{0,8}私)/;
const UPSTREAM_SUPPLY_SIGNAL_RE = /(?:自有|自持|自家|直营|直出|直租|一手|源头|包柜|机房|智算中心|超算中心|算力中心|算力池|IDC|机柜|空机|可租|出租|放盘|清仓|余卡|可排期|包月|整机|8卡|八卡|IB|InfiniBand|RoCE|NVLink|算力券供给方|算力服务商|看机房|考察|验机|试机|专票|包电|裸金属)/i;
const UPSTREAM_FIRSTHAND_RE = /(?:自有|自持|自家机房|机房直出|机房直租|直营机房|源头机房|一手直签|一手实盘|包柜|智算中心|超算中心|算力中心|算力池|随时可看机|欢迎考察|支持看机房|实地考察|可参观机房|算力券供给方|算力服务商|白名单)/i;
const UPSTREAM_MODEL_RE = /(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|(?:RTX\s*)?(?:5090|4090D?|3090)|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?)/i;
const UPSTREAM_CITY_RE = /(北京|上海|深圳|广州|杭州|苏州|南京|无锡|宁波|合肥|芜湖|成都|重庆|武汉|西安|郑州|济南|青岛|天津|沈阳|大连|哈尔滨|长沙|厦门|福州|昆明|贵阳|贵安|庆阳|中卫|呼和浩特|乌兰察布|乌鲁木齐|昌吉|克拉玛依|哈密|韶关|张家口|廊坊|怀来|鄂尔多斯|青海|西宁|宁夏|内蒙古|新疆|甘肃|贵州|长三角|京津冀|大湾区|粤港澳)/;
const VOUCHER_SUPPLY_LIST_RE = /(?:算力券.{0,12}(?:供给方|服务商|提供方|算力池|机构|合作)|算力服务商(?:名单|目录|名录)|算力供给方(?:名单|目录|名录)|智算中心(?:名单|目录|名录)|互联网数据中心业务.{0,12}(?:许可证|发放名单|公示)|合作机房.{0,12}(?:入围|中选|候选人)|算力互联网.{0,12}服务商)/;
const UPSTREAM_CLEARANCE_RE = /(?:清仓|机柜到期|月底甩|季底甩|急租回血|退租急出|降价急出|出售算力设备|甩卖|余量急出|回血特价|不再经营算力)/i;
const UPSTREAM_NEW_LICENSE_RE = /(?:工信部|电信业务市场|互联网数据中心业务|IDC\s*新牌|新发牌|许可证发放名单|白·新牌)/i;
const UPSTREAM_FUTURES_RE = /(?:期货|期卡|远期交付|下月到货|预定排期|一月期货|两月期货|期货盘)/i;

export function detectServerSpecConflicts(text = "") {
  const raw = String(text || "");
  const conflicts = [];
  if (/\bH200\b/i.test(raw) && /\b80\s*G(?:B)?\b/i.test(raw) && !/141\s*G/i.test(raw)) {
    conflicts.push("配置矛盾：H200 标配为 141G 显存，对方误写 80G");
  }
  if (/\b(?:H100|H800|A100|A800)\b/i.test(raw) && /\b141\s*G(?:B)?\b/i.test(raw) && !/\b(?:H200|H20)\b/i.test(raw)) {
    conflicts.push("配置矛盾：H100/H800/A100 标配为 80G 显存，非 141G");
  }
  if (/\b(?:H100|H200|H800)\b/i.test(raw) && /\bSXM[24]\b/i.test(raw)) {
    conflicts.push("配置矛盾：H100/H200/H800 应为 SXM5（SXM4 是 A100）");
  }
  if (/\bH800\b/i.test(raw) && /900\s*GB\/s/i.test(raw)) {
    conflicts.push("配置矛盾：H800 NVLink 带宽已限 400 GB/s，宣称 900 GB/s 不实");
  }
  if (/\bB200\b/i.test(raw) && /\b288\s*G(?:B)?\b/i.test(raw) && !/\bB300\b/i.test(raw)) {
    conflicts.push("配置矛盾：B200 显存为 192G，288G 为 B300");
  }
  if (/\bGB200\b/i.test(raw) && /(?:8\s*卡|八卡)\s*(?:整机|HGX)/i.test(raw)) {
    conflicts.push("配置矛盾：GB200 为超节点模组，非 8 卡 HGX 整机");
  }
  if (/(?:4090|5090)/i.test(raw) && /(?:NVLink|400G\s*IB|IB\s*400G)/i.test(raw) && !/(?:H200|H100|H800|A100|A800|B200)/i.test(raw)) {
    conflicts.push("配置矛盾：消费级 4090/5090 不支持原厂 NVLink / 400G IB");
  }
  if (/\b8558\b/.test(raw) && /5600/.test(raw) && /(?:32\s*[×xX*条根]|[×xX*]\s*32\b)/.test(raw)) {
    conflicts.push("配置矛盾：8558 平台 32 条满插通常降频至 4800，写 DDR5-5600 自相矛盾");
  }
  if (/910B/i.test(raw) && /\b24\s*G(?:B)?\b/i.test(raw) && !/(?:32\s*G|64\s*G)/i.test(raw)) {
    conflicts.push("型号冒充预警：24G 显存为昇腾 310P 推理卡，非 910B");
  }
  if (/(?:拆机|单卡散卖).{0,8}SXM|SXM.{0,8}(?:拆机|单卡)/i.test(raw)) {
    conflicts.push("高危假货预警：SXM 模组无法单卡拆卖，拆机 SXM 必假");
  }
  return conflicts;
}

export function evaluateServerUpstreamRisks(text = "") {
  const raw = String(text || "");
  const specConflicts = detectServerSpecConflicts(raw);
  const redFlags = [...specConflicts];
  const yellowFlags = [];
  if (/(?:预付全款|全款预付)/i.test(raw)) redFlags.push("红灯：要求预付全款");
  if (/(?:认购返利|算力认购|算力收益权|固定分红)/i.test(raw)) redFlags.push("红灯：疑似资金盘/收益权话术");
  if (/(?:拒绝视频|不能看机|不支持看机|不支持测卡)/i.test(raw)) redFlags.push("红灯：拒绝视频看机或验卡");
  if (/(?:只跟第三方签|只能签第三方)/i.test(raw)) redFlags.push("红灯：仅支持第三方签约");
  if (UPSTREAM_FUTURES_RE.test(raw)) yellowFlags.push("黄灯：期货/远期交付，务必核实到货日");
  if (/(?:先付定金|打定金才给看)/i.test(raw)) yellowFlags.push("黄灯：未验机先要定金");
  if (/(?:全网最低|全型号都有|各种型号都有)/i.test(raw)) yellowFlags.push("黄灯：夸张全型号话术，重点核验手数");
  return {
    riskLevel: redFlags.length ? "red" : (yellowFlags.length ? "yellow" : "none"),
    riskFlags: [...redFlags, ...yellowFlags],
    specConflicts,
    deliveryType: UPSTREAM_FUTURES_RE.test(raw) ? "远期期货" : "现货",
    isClearance: UPSTREAM_CLEARANCE_RE.test(raw)
  };
}

export function extractServerUpstreamQuote(text = "") {
  const s = String(text || "");
  let quoteAmount = null;
  let quoteUnit = "";
  const wMonthM = s.match(/(\d+(?:\.\d+)?)\s*[wW万]\s*(?:\/?\s*(?:台|机)?\s*\/?\s*月|每月|一?个月)/);
  const yuanMonthM = s.match(/(\d{4,6})\s*元?\s*(?:\/?\s*(?:台|机)\s*\/?\s*月|每月)/);
  const cardHourM = s.match(/(\d+(?:\.\d+)?)\s*元?\s*(?:\/|每)\s*(?:卡\s*\/?\s*(?:小时|时)|卡时)/);
  const cardMonthM = s.match(/(\d{3,5})\s*元?\s*(?:\/|每)\s*卡\s*\/?\s*月/);
  if (wMonthM) {
    quoteAmount = Math.round(Number(wMonthM[1]) * 10000);
    quoteUnit = "元/台/月";
  } else if (yuanMonthM) {
    quoteAmount = Math.round(Number(yuanMonthM[1]));
    quoteUnit = "元/台/月";
  } else if (cardMonthM) {
    quoteAmount = Math.round(Number(cardMonthM[1]));
    quoteUnit = "元/卡/月";
  } else if (cardHourM) {
    quoteAmount = Number(cardHourM[1]);
    quoteUnit = "元/卡/时";
  }
  let priceMode = "";
  if (/(?:不含税|未税|净价|裸价|开票另算|加税点)/.test(s)) priceMode = "未税";
  else if (/(?:含税|专票|13%专票|6%专票|普票|可开票|包电含税)/.test(s)) priceMode = "含税";
  const taxIncludedEst = priceMode === "未税" && quoteAmount && quoteAmount >= 100
    ? Math.round(quoteAmount * 1.13)
    : null;
  return { quoteAmount, quoteUnit, priceMode, taxIncludedEst };
}

const INVALID_UPSTREAM_NAME_RE = /^(?:关于|在|如何|什么|为什么|解决|搜索|查询|传统|多个|即开即用|各类|全部|液冷|自建|建设|打造|推进|发展|赋能|构建|并以|通过|依托|围绕|致力于|推动|聚焦|联合|助力|面向|基于|实现|提供|采用|互联网数据中心(?:业务)?|智算中心|算力中心|超算中心|数据中心|云计算中心|人工智能|GPU|H\d+|A\d+)/i;
const INVALID_UPSTREAM_PHRASE_RE = /(?:搜索|名单公示|入围名单|供给方名单|服务商名单|许可证发放|即开即用|解决了|传统自建|如何选|怎么选|多少钱|排行榜|一文看懂|百科|的思维|互联网思维|主流服务商|大规模数据中心)/;
const UPSTREAM_NON_ENTITY_SENTENCE_RE = /(?:的|并以|不仅|要在|依托|主流|运营|思维|模式|方案|体系|生态|赋能|升级|推动|致力于|凭什么|为什么|如何|跻身|打造)/;
const UPSTREAM_NON_COMPUTE_INDUSTRY_RE = /(?:园林|绿化|装修|装饰|物业|保洁|保安|餐饮|食品|酒店|旅游|项目管理|工程监理|工程咨询|造价咨询|建筑设计|勘察设计|施工监理|医疗科技|医疗器械|生物医药|医药|制药|纺织|服装|农业|畜牧|商贸有限公司)/;

export function isValidUpstreamEntityName(raw = "") {
  const name = compactCjkText(raw);
  if (!name || name.length < 4 || name.length > 36) return false;
  if (INVALID_UPSTREAM_NAME_RE.test(name)) return false;
  if (INVALID_UPSTREAM_PHRASE_RE.test(name)) return false;
  if (UPSTREAM_NON_COMPUTE_INDUSTRY_RE.test(name)) return false;
  if (UPSTREAM_GOV_NOISE_RE.test(name) || UPSTREAM_PUBLIC_CLOUD_RE.test(name)) return false;
  // 若以“数据中心/智算中心/算力中心/超算中心”结尾而非“有限公司”，前缀至少 2 个专名汉字且不能是泛词或宣传句碎片
  if (!/(?:有限公司|股份有限公司|有限责任公司|集团|分公司)$/.test(name)) {
    const prefix = name.replace(/(?:智算中心|算力中心|超算中心|数据中心|云计算中心)$/, "").trim();
    if (prefix.length < 2 || /^(?:新型|绿色|大型|国家|全国|区域|城市|省级|市级|本地|国内|海外|高速|全液冷|风冷)$/.test(prefix)) {
      return false;
    }
    if (UPSTREAM_NON_ENTITY_SENTENCE_RE.test(prefix)) {
      return false;
    }
  }
  return true;
}

const UPSTREAM_BAD_EMAIL_RE = /(?:\.edu\.cn$|\.gov\.cn$|zbbmcc|zhaobiao|bidding|tianyancha\.com|qcc\.com|^tender@|^zb@|^cg@|^jubao@|^kf@|^kefu@|^tougao@|^noreply|^no-reply)/i;
const UPSTREAM_BAD_PHONE_RE = /^(?:400-?608-?0000|400-?000-?0000)$/;

/**
 * 政采成交公告严格拆分「中标算力商电话/邮箱」与「甲方采购人/代理机构电话/邮箱」
 * 绝不把高校招标办电话或代理邮箱张冠李戴安在中标算力供应商头上
 */
export function extractCcgpAwardSupplierContact(fullText = "") {
  const clean = String(fullText || "").replace(/\s+/g, " ");
  const buyerOrAgentPhones = new Set();
  const buyerSectionRe = /(?:采购人信息|采购单位|采购单位联系方式|采购代理机构信息|代理机构联系方式|对本次招标提出询问|凡对本次采购提出询问|项目联系人及联系方式|项目联系电话)[\s\S]{0,650}/g;
  for (const m of clean.matchAll(buyerSectionRe)) {
    for (const pm of m[0].matchAll(/(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/g)) {
      buyerOrAgentPhones.add(pm[1].trim());
    }
  }

  let phone = "";
  let email = "";
  const winnerBlockM = clean.match(/(?:中标（成交）信息|中标\(成交\)信息|成交信息|中标供应商|成交供应商|中标人名称|供应商名称)[\s\S]{0,360}/);
  if (winnerBlockM) {
    const winnerBlock = winnerBlockM[0].split(/采购人信息|采购单位|采购代理机构信息|代理机构名称|对本次招标提出询问|凡对本次采购提出询问|主要标的信息|评审专家/)[0] || "";
    const wp = winnerBlock.match(/(?:供应商联系电话|中标人联系电话|成交供应商电话|乙方电话|供应商电话|联系人电话|联系电话)[:：\s]*(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/);
    if (wp && !buyerOrAgentPhones.has(wp[1].trim()) && !UPSTREAM_BAD_PHONE_RE.test(wp[1].trim())) {
      phone = wp[1].trim();
    }
    const wm = winnerBlock.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/);
    if (wm && !UPSTREAM_BAD_EMAIL_RE.test(wm[1].trim())) {
      email = wm[1].trim();
    }
  }
  return { phone, email, buyerOrAgentPhones: [...buyerOrAgentPhones] };
}

function cleanExtractedCompanyName(raw = "") {
  return compactCjkText(raw)
    .replace(/^[\d一二三四五六七八九十、.\s：:|]+/, "")
    .replace(/^.*?(?:公司推荐|服务商推荐|机房推荐|推荐|介绍|分享|关于)[:：\s]*/, "")
    .trim();
}

export function classifyServerUpstreamCandidate(item = {}, { blockedNames = null } = {}) {
  const nickname = String(item.nickname || item.contactName || "").trim();
  const title = String(item.postTitle || item.title || "").trim();
  const raw = String(item.rawText || item.summary || "").trim();
  const ownText = `${nickname} ${raw}`.trim();
  const full = `${nickname} ${title} ${raw}`.trim();
  if (!ownText) return { accepted: false, rejectReason: "空内容" };

  if (blockedNames && blockedNames.size > 0) {
    const lowNick = nickname.toLowerCase();
    if (lowNick && blockedNames.has(lowNick)) {
      return { accepted: false, rejectReason: "已拉黑账号" };
    }
  }
  const isOfficialSupplyRoute = [
    "voucher_supply",
    "miit_idc_new",
    "carrier_partner_dc",
    "stateioc_supply",
    "ccgp_win_supply",
    "cninfo_lease"
  ].includes(String(item.leadSubKind || ""));

  // 严控主体本身不是政府/医院/代理；官方白名单与政采成交公告正文必然出现发榜机关/采购高校，绝不可连坐误杀合法民营机房
  if (UPSTREAM_GOV_NOISE_RE.test(nickname)) {
    return { accepted: false, rejectReason: "主体为政府机关/医院/招标代理，非可合作机房" };
  }
  if (!isOfficialSupplyRoute && UPSTREAM_GOV_NOISE_RE.test(ownText) && !VOUCHER_SUPPLY_LIST_RE.test(full) && !UPSTREAM_SUPPLY_SIGNAL_RE.test(ownText)) {
    return { accepted: false, rejectReason: "政府机关或媒体报道，非可合作机房" };
  }
  if (UPSTREAM_DIY_REJECT_RE.test(ownText)) {
    return { accepted: false, rejectReason: "个人二手单卡/组装机" };
  }
  // 仅拦主体本身为公有云大厂，不因机房文案顺嘴写“比阿里云便宜”而误杀民营机房
  if (UPSTREAM_PUBLIC_CLOUD_RE.test(nickname) || (!isOfficialSupplyRoute && UPSTREAM_PUBLIC_CLOUD_RE.test(title) && !/智算中心|机房直出|包柜|自持|机房直租|算力租赁/.test(ownText))) {
    return { accepted: false, rejectReason: "大厂公有云官方自营" };
  }

  const isNewLicense = Boolean(item.isNewLicense || item.leadSubKind === "miit_idc_new" || UPSTREAM_NEW_LICENSE_RE.test(full));
  const isCarrierPartnerDc = Boolean(item.isCarrierPartnerDc || item.leadSubKind === "carrier_partner_dc")
    && !UPSTREAM_CARRIER_RE.test(nickname);
  const isCarrier = !isCarrierPartnerDc && (UPSTREAM_CARRIER_RE.test(nickname) || UPSTREAM_CARRIER_RE.test(raw));
  const modelM = ownText.match(UPSTREAM_MODEL_RE) || title.match(UPSTREAM_MODEL_RE);
  const modelText = modelM ? modelM[1].replace(/\s+/g, " ").trim() : (String(item.modelText || "").trim() || "GPU 算力整机");
  const machineM = ownText.match(/(\d+)\s*(?:台|机|节点)/);
  const cardsM = ownText.match(/(\d+)\s*卡/);
  const machineCount = item.machineCount != null ? Number(item.machineCount) : (machineM ? Number(machineM[1]) : null);
  const totalCards = item.totalCards != null ? Number(item.totalCards) : (cardsM ? Number(cardsM[1]) : null);
  const regionM = ownText.match(UPSTREAM_CITY_RE);
  const regionHint = String(item.regionHint || (regionM ? regionM[1] : "")).trim();
  const canVisitDc = Boolean(item.canVisitDc || /(?:看机房|实地考察|欢迎考察|参观机房|验机|远程压测|免费测|支持测试|nvidia-smi)/i.test(ownText));
  const quote = extractServerUpstreamQuote(ownText);
  const quoteAmount = item.quoteAmount ?? quote.quoteAmount;
  const quoteUnit = item.quoteUnit || quote.quoteUnit;
  const priceMode = item.priceMode || quote.priceMode;
  const taxIncludedEst = item.taxIncludedEst ?? quote.taxIncludedEst;
  const risk = evaluateServerUpstreamRisks(ownText);
  const allInFlags = {
    tax: Boolean(priceMode === "含税"),
    power: Boolean(/(?:包电|含电|含机柜电费)/.test(ownText)),
    ib: Boolean(/(?:含\s*IB|包\s*IB|带\s*IB|IB\s*互联|RoCE|NVLink)/i.test(ownText)),
    ops: Boolean(/(?:含运维|包运维|驻场运维|7\*24|7×24)/.test(ownText))
  };

  const hasConcreteParam = Boolean(regionHint || machineCount || totalCards || quoteAmount || canVisitDc);
  const isWhitelist = item.leadSubKind === "voucher_supply"
    || item.leadSubKind === "stateioc_supply"
    || item.leadSubKind === "ccgp_win_supply"
    || isNewLicense
    || isCarrierPartnerDc
    || /算力券供给方|算力服务商|白名单|国家算力互联网|政采成交|运营商过审/.test(full);

  if (UPSTREAM_EMPTY_SPAM_RE.test(ownText) && !hasConcreteParam && !isWhitelist) {
    return { accepted: false, rejectReason: "无城市无数量无报价的空壳广告" };
  }
  if (!UPSTREAM_SUPPLY_SIGNAL_RE.test(ownText) && !isWhitelist && !quoteAmount && !risk.isClearance) {
    return { accepted: false, rejectReason: "未体现上游机房供给特征" };
  }

  const shared = {
    leadRole: "upstream",
    modelText,
    machineCount,
    totalCards,
    regionHint,
    canVisitDc,
    quoteAmount,
    quoteUnit,
    priceMode,
    taxIncludedEst,
    allInFlags,
    riskLevel: risk.riskLevel,
    riskFlags: risk.riskFlags,
    specConflicts: risk.specConflicts,
    deliveryType: risk.deliveryType,
    isClearance: Boolean(item.isClearance || risk.isClearance),
    isNewLicense,
    isCarrierPartnerDc
  };

  if (isCarrier) {
    return {
      accepted: true,
      upstreamTier: "tier_c_carrier",
      upstreamTierLabel: "运营商机房",
      isCarrier: true,
      needLevel: "normal",
      ...shared
    };
  }

  const fourElementsReady = Boolean(regionHint) && Boolean(machineCount || totalCards) && Boolean(quoteAmount)
    && (canVisitDc || UPSTREAM_FIRSTHAND_RE.test(ownText));
  const isFirsthand = (isWhitelist || fourElementsReady) && risk.riskLevel !== "red" && risk.deliveryType !== "远期期货";

  const tierLabel = isNewLicense
    ? "白·新牌机房"
    : (isCarrierPartnerDc
      ? "运营商过审机房"
      : (isWhitelist ? "白名单合规机房" : (isFirsthand ? "疑似一手实盘" : (risk.deliveryType === "远期期货" ? "远期期货·待核交付" : "核心渠道·待验手数"))));

  return {
    accepted: true,
    upstreamTier: isFirsthand ? "tier_a" : "tier_b",
    upstreamTierLabel: tierLabel,
    isCarrier: false,
    needLevel: isFirsthand ? "high" : "normal",
    ...shared
  };
}

/**
 * 算力券供给方 / 算力服务商官方白名单逐行裂变器（上游金矿！）
 * 把省市公布的算力券供给方/服务商表格拆成独立上游机房线索：
 * - 民营/地方智算中心 -> 🟢 tier_a（白名单合规机房）
 * - 三大运营商/铁塔 -> ⚪ tier_c_carrier（默认折叠，需时展开）
 * - 政府机关/大厂公有云 -> 剔除
 */
export function splitVoucherSupplyTableCompanies(tableExcerpt = "", {
  title = "",
  sourceUrl = "",
  publishedAt = "",
  today = "",
  blockedNames = null,
  leadSubKind = "voucher_supply",
  platform = "算力券白名单"
} = {}) {
  const rawTitle = compactCjkText(title);
  const text = compactCjkText(tableExcerpt);
  if (!text) return [];
  const headerCombined = `${rawTitle}\n${text.slice(0, 600)}`;
  if (UPSTREAM_NEWS_NOISE_RE.test(rawTitle)) return [];
  if (leadSubKind === "voucher_supply" && !VOUCHER_SUPPLY_LIST_RE.test(headerCombined)) return [];
  if (leadSubKind === "miit_idc_new" && !MIIT_IDC_PAGE_RE.test(headerCombined)) return [];
  if (leadSubKind === "carrier_partner_dc" && !CARRIER_PARTNER_PAGE_RE.test(headerCombined)) return [];

  const cityM = headerCombined.match(UPSTREAM_CITY_RE);
  const pageCity = cityM ? cityM[1] : "";
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4);
  const seen = new Set();
  const out = [];

  for (const line of lines) {
    if (/(?:序号|单位名称|服务商名称|公示日期|联系电话|附件|监督电话)/.test(line) && !/有限公司|智算中心|算力中心|超算中心/.test(line)) {
      continue;
    }
    const matches = [
      ...line.matchAll(PRIVATE_COMPANY_NAME_RE),
      ...line.matchAll(/([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{3,28}?(?:智算中心|超算中心|算力中心|大数据中心|云计算中心))/g)
    ];
    for (const m of matches) {
      const entityName = String(m[1] || "").replace(/^[\d一二三四五六七八九十、.\s：:|]+/, "").replace(/^关于/, "").trim();
      if (!isValidUpstreamEntityName(entityName)) continue;
      const key = normalizeCompanyKey(entityName);
      if (!key || seen.has(key)) continue;

      const phoneM = line.match(PHONE_RE);
      const lineCityM = line.match(UPSTREAM_CITY_RE);
      const regionHint = (lineCityM ? lineCityM[1] : "") || pageCity;
      const graded = classifyServerUpstreamCandidate({
        nickname: entityName,
        postTitle: rawTitle,
        rawText: `${rawTitle} ${line}`,
        leadSubKind,
        regionHint,
        isNewLicense: leadSubKind === "miit_idc_new",
        isCarrierPartnerDc: leadSubKind === "carrier_partner_dc"
      }, { blockedNames });
      if (!graded.accepted) continue;

      seen.add(key);
      out.push({
        leadRole: "upstream",
        sourceKind: "web_lead",
        leadSubKind,
        platform,
        nickname: entityName,
        winnerCompany: entityName,
        postTitle: rawTitle.slice(0, 110) || platform,
        sourceUrl,
        publishedAt: publishedAt || today || "",
        metaTime: publishedAt || platform,
        upstreamTier: graded.upstreamTier,
        upstreamTierLabel: graded.upstreamTierLabel,
        isCarrier: graded.isCarrier,
        isNewLicense: graded.isNewLicense,
        isCarrierPartnerDc: graded.isCarrierPartnerDc,
        isClearance: graded.isClearance,
        deliveryType: graded.deliveryType,
        allInFlags: graded.allInFlags,
        riskLevel: graded.riskLevel,
        riskFlags: graded.riskFlags,
        specConflicts: graded.specConflicts,
        regionHint: graded.regionHint,
        canVisitDc: Boolean(graded.canVisitDc),
        modelText: graded.modelText,
        machineCount: graded.machineCount,
        totalCards: graded.totalCards,
        quoteAmount: graded.quoteAmount,
        quoteUnit: graded.quoteUnit,
        priceMode: graded.priceMode,
        taxIncludedEst: graded.taxIncludedEst,
        phone: phoneM ? phoneM[1] : "",
        contactPhone: phoneM ? phoneM[1] : "",
        wechat: "",
        email: "",
        needLevel: graded.needLevel,
        whyNowHook: leadSubKind === "miit_idc_new"
          ? `新获工信部 IDC 业务牌照（${rawTitle.slice(0, 26) || "近期批次"}），刚建好机房急出租回血`
          : (leadSubKind === "carrier_partner_dc"
            ? `通过运营商智算合作机房入围预审（第三方合规机房），具备高功率机柜与直签能力`
            : `入选「${rawTitle.slice(0, 32) || platform}」合规算力服务商，具备正规开票与整机租赁资质`),
        reasonWhyReal: graded.isCarrier ? "三大运营商属地算力节点（默认折叠备用）" : `${graded.upstreamTierLabel}，支持专票与直签`,
        signalChannels: [platform],
        reachabilityLevel: phoneM ? "direct_contact" : "named_entity",
        reachabilityLabel: phoneM ? "名单附直连电话" : "合规机房·可查官网对接",
        summary: line.slice(0, 160),
        rawText: `${rawTitle ? `【${rawTitle}】` : ""}${line}`.slice(0, 240)
      });
      if (out.length >= 25) return out;
    }
  }
  return out;
}

/**
 * 巡源时效保鲜拦截：默认严卡 90 天内（官方白名单/新牌年度公示放宽至 180 天），丢弃陈年旧帖
 */
export function isUpstreamPatrolItemStale(pubDate = "", text = "", today = new Date().toISOString().slice(0, 10), maxDays = 90) {
  const todayStr = String(today || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const curYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
  if (!Number.isFinite(todayMs)) return false;

  const combined = `${String(pubDate || "")} ${String(text || "")}`;
  // 相对时间如 "3天前"、"12小时前" 直接判新鲜
  if (/(?:刚刚|\d+\s*(?:分钟|小时)前)/.test(combined)) return false;
  const relDaysM = combined.match(/(\d+)\s*天前/);
  if (relDaysM) return Number(relDaysM[1]) > maxDays;

  const dateMatches = [...combined.matchAll(/(202\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/g)];
  if (dateMatches.length > 0) {
    let newestMs = -Infinity;
    for (const dm of dateMatches) {
      const y = Number(dm[1]);
      const mo = Number(dm[2]);
      const d = Number(dm[3]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      const ms = Date.UTC(y, mo - 1, d);
      if (ms <= todayMs + 86_400_000 * 7 && ms > newestMs) newestMs = ms;
    }
    if (Number.isFinite(newestMs)) {
      const ageDays = Math.floor((todayMs - newestMs) / 86_400_000);
      return ageDays > maxDays;
    }
  }

  // 无精确月日但文本里只出现前年或更早年份（如 2022/2023/2024），且没有今年/去年年份 -> 判陈旧
  const years = [...combined.matchAll(/\b(202\d)\b/g)].map((m) => Number(m[1]));
  if (years.length > 0 && Math.max(...years) <= curYear - 2) {
    return true;
  }
  return false;
}

/**
 * 构建用户已有货源库 / 同行库 / 已入库上游的身份集合，供巡源去重过滤
 */
export function buildExistingLibraryKeySet(platformState = {}) {
  const companyKeys = new Set();
  const contacts = new Set();
  const addKey = (name) => {
    const k = normalizeCompanyKey(name);
    if (k && k.length >= 4) companyKeys.add(k);
  };
  const addContact = (phone, wechat) => {
    const dig = String(phone || "").replace(/\D/g, "");
    if (dig.length >= 7) contacts.add(dig);
    const wx = String(wechat || "").trim().toLowerCase();
    if (wx.length >= 3) contacts.add(`wx:${wx}`);
  };

  for (const r of (Array.isArray(platformState?.resources) ? platformState.resources : [])) {
    if (!r || r.isDemo) continue;
    addKey(r.supplierName);
    for (const c of (Array.isArray(r.contacts) ? r.contacts : [])) {
      addContact(c?.phone, c?.wechat);
    }
  }
  for (const peer of (Array.isArray(platformState?.intermediaries) ? platformState.intermediaries : [])) {
    if (!peer || peer.isDemo) continue;
    addKey(peer.name);
    addContact(peer.phone, peer.wechat);
  }
  for (const l of (Array.isArray(platformState?.fishpondLeads) ? platformState.fishpondLeads : [])) {
    if (!l || l.isDemo || l.leadRole !== "upstream") continue;
    if (l.status === "converted" || l.status === "archived") {
      addKey(l.winnerCompany || l.nickname);
      addContact(l.phone, l.wechat);
    }
  }
  return { companyKeys, contacts };
}

export function isLeadInExistingLibrary(lead = {}, libraryKeys = null) {
  if (!libraryKeys || (!libraryKeys.companyKeys?.size && !libraryKeys.contacts?.size)) return false;
  const cleanNick = String(lead.nickname || "").replace(/^[^·]{1,12}·\s*/, "").trim();
  const k1 = normalizeCompanyKey(lead.winnerCompany || "");
  const k2 = normalizeCompanyKey(cleanNick);
  if ((k1 && k1.length >= 4 && libraryKeys.companyKeys.has(k1))
    || (k2 && k2.length >= 4 && libraryKeys.companyKeys.has(k2))) {
    return true;
  }
  const dig = String(lead.phone || lead.contactPhone || "").replace(/\D/g, "");
  if (dig.length >= 7 && libraryKeys.contacts.has(dig)) return true;
  const wx = String(lead.wechat || "").trim().toLowerCase();
  if (wx.length >= 3 && libraryKeys.contacts.has(`wx:${wx}`)) return true;
  return false;
}

/**
 * 后端上游 7 路公开巡源引擎（含 90 天保鲜拦截 + 已有货源/同行库自动去重）：
 * 1) 工信部 IDC 新牌、算力券供给方白名单、运营商合作机房入围名单（表格裂变）
 * 2) 国家算力互联网服务商、政采/高校成交中标商、上市公司/金租出租清仓公告
 * 3) 硬核 IDC 与开发者论坛公开机房放盘（V2EX / NodeSeek / Hostloc / 稀土掘金 / 公众号）
 */
export async function runUpstreamDiscoverySweep({
  keyword = "",
  marketCfg = {},
  aiCfg = {},
  runUnifiedWebSearch = null,
  fetchSafeHtml = null,
  fetchCcgpCandidates = null,
  extractHtmlTablePreservingText = null,
  callDeepSeek = null,
  blockedNames = null,
  existingLibraryKeys = null,
  maxStaleDays = 90,
  today = new Date().toISOString().slice(0, 10)
} = {}) {
  if (typeof runUnifiedWebSearch !== "function") {
    return { ok: true, scannedCount: 0, filteredCount: 0, staleFilteredCount: 0, skippedExistingCount: 0, leads: [] };
  }
  const kw = String(keyword || "").trim().slice(0, 30);
  const kwSuffix = kw ? ` ${kw}` : "";
  const year = String(today || new Date().toISOString()).slice(0, 4) || String(new Date().getFullYear());
  const rawLeads = [];
  let scannedCount = 0;
  let filteredCount = 0;
  let staleFilteredCount = 0;
  let skippedExistingCount = 0;

  const queries = [
    {
      route: "voucher_supply",
      platform: "算力券白名单",
      q: `算力券 供给方名单 算力服务商 公示 智算中心${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(365, maxStaleDays),
      tableList: true
    },
    {
      route: "ccgp_win_supply",
      platform: "政采成交上游",
      q: `site:ccgp.gov.cn 算力服务 成交公告 成交供应商${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(180, maxStaleDays)
    },
    {
      route: "ccgp_win_supply",
      platform: "政采成交上游",
      q: `site:ccgp.gov.cn GPU算力 智算服务 成交公告 成交供应商${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(180, maxStaleDays)
    },
    {
      route: "idc_direct_rent",
      platform: "机房公开直租",
      q: `GPU服务器出租 机房直租 算力租赁 H200 H100 4090 包月${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(180, maxStaleDays)
    },
    {
      route: "miit_idc_new",
      platform: "IDC持牌机房",
      q: `智算中心 算力租赁 算力服务 科技有限公司${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(365, maxStaleDays),
      tableList: true
    },
    {
      route: "carrier_partner_dc",
      platform: "入围合作机房",
      q: `智算中心 算力服务商 入围名单 公示 有限公司${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(365, maxStaleDays),
      tableList: true
    },
    {
      route: "cninfo_lease",
      platform: "上市/金租算力",
      q: `算力服务器 出租 经营租赁 智算中心 有限公司${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(180, maxStaleDays)
    },
    {
      route: "idc_forum",
      platform: "IDC硬核论坛",
      q: `(site:v2ex.com OR site:nodeseek.com OR site:juejin.cn) GPU 算力 出租 4090 H100${kwSuffix}`,
      freshness: "oneYear",
      maxDays: Math.max(180, maxStaleDays)
    }
  ];

  const jobBatches = [];
  if (typeof fetchCcgpCandidates === "function") {
    try {
      const kws = kw ? [kw] : ["算力", "GPU"];
      const ccgpList = await Promise.all(kws.map((k) => fetchCcgpCandidates({ kw: k, bidType: 7, days: 90, pageIndex: 1 }).catch(() => ({ items: [] }))));
      const seenDirect = new Set();
      const directItems = [];
      for (const r of ccgpList) {
        for (const it of (Array.isArray(r?.items) ? r.items : [])) {
          if (!it?.url || seenDirect.has(it.url)) continue;
          if (!/中标|成交/.test(it.title || "")) continue;
          seenDirect.add(it.url);
          directItems.push({
            url: it.url,
            title: it.title || "",
            snippet: it.snippet || "",
            pubDate: it.publishedAt || ""
          });
          if (directItems.length >= 12) break;
        }
        if (directItems.length >= 12) break;
      }
      if (directItems.length > 0) {
        jobBatches.push({
          job: {
            route: "ccgp_win_supply",
            platform: "政采成交上游",
            maxDays: Math.max(180, maxStaleDays)
          },
          items: directItems
        });
      }
    } catch {}
  }

  for (const job of queries) {
    let searchRes = null;
    try {
      searchRes = await runUnifiedWebSearch(job.q, marketCfg, { freshness: job.freshness, count: 6 });
    } catch {
      continue;
    }
    const items = Array.isArray(searchRes?.items) ? searchRes.items : [];
    jobBatches.push({ job, items });
  }

  for (const { job, items } of jobBatches) {
    scannedCount += items.length;

    for (const it of items) {
      const url = String(it?.url || "").trim();
      const title = compactCjkText(it?.title || "");
      const snippet = compactCjkText(it?.snippet || "");
      if (!title && !snippet) continue;

      if (isUpstreamPatrolItemStale(it.pubDate || "", `${title} ${snippet}`, today, job.maxDays || maxStaleDays)) {
        staleFilteredCount += 1;
        filteredCount += 1;
        continue;
      }

      if (UPSTREAM_NEWS_NOISE_RE.test(title) && job.route !== "ccgp_win_supply") {
        filteredCount += 1;
        continue;
      }

      // 拦截买方算力券补贴/拟资助公示，避免把“补贴申报公示”误挂成上游机房的放盘来源
      if (UPSTREAM_BUYER_SUBSIDY_NOTICE_RE.test(title) && !UPSTREAM_SUPPLY_LIST_TITLE_RE.test(title)) {
        filteredCount += 1;
        continue;
      }

      if (job.tableList) {
        let splitRows = splitVoucherSupplyTableCompanies(`${title}\n${snippet}`, {
          title,
          sourceUrl: url,
          publishedAt: it.pubDate || today,
          today,
          blockedNames,
          leadSubKind: job.route,
          platform: job.platform
        });
        if (splitRows.length === 0 && url && typeof fetchSafeHtml === "function") {
          try {
            const html = await fetchSafeHtml(url, 5000);
            if (html) {
              const tableText = typeof extractHtmlTablePreservingText === "function"
                ? extractHtmlTablePreservingText(html)
                : html.replace(/<[^>]+>/g, "\n");
              splitRows = splitVoucherSupplyTableCompanies(tableText.slice(0, 12000), {
                title,
                sourceUrl: url,
                publishedAt: it.pubDate || today,
                today,
                blockedNames,
                leadSubKind: job.route,
                platform: job.platform
              });
            }
          } catch {}
        }
        if (splitRows.length > 0) {
          for (const row of splitRows) {
            if (isLeadInExistingLibrary(row, existingLibraryKeys)) {
              skippedExistingCount += 1;
              filteredCount += 1;
              continue;
            }
            rawLeads.push(row);
          }
          continue;
        }
        // 表格裂变未拆出多行时，不直接丢弃，允许回退到单条企业/机房提取流程继续识别
      }

      const detectedPlatform = /v2ex\.com/i.test(url) ? "V2EX"
        : /nodeseek\.com/i.test(url) ? "NodeSeek"
          : /hostloc\.com/i.test(url) ? "Hostloc"
            : /juejin\.cn/i.test(url) ? "稀土掘金"
              : /mp\.weixin\.qq\.com/i.test(url) ? "微信公众号"
                : job.platform;

      let fullText = `${title}\n${snippet}`;
      let extractedWinner = "";
      const extractAwardSupplier = (txt) => {
        const wm = String(txt || "").match(/(?:成交供应商|中标供应商|中标（成交）供应商|中标\(成交\)供应商|供应商名称|中选单位|中标单位|第一中标候选人|服务商名称)[^：\n:]{0,10}[:：\s]\s*([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,36}?(?:有限公司|有限责任公司|股份有限公司|分公司|智算中心|算力中心))/);
        return wm ? compactCjkText(wm[1]) : "";
      };
      if (job.route === "ccgp_win_supply") {
        extractedWinner = extractAwardSupplier(fullText);
        if (!extractedWinner && url && typeof fetchSafeHtml === "function") {
          try {
            const html = await fetchSafeHtml(url, 5500);
            if (html) {
              const pageText = typeof extractHtmlTablePreservingText === "function"
                ? extractHtmlTablePreservingText(html)
                : html.replace(/<[^>]+>/g, "\n");
              fullText = `${title}\n${compactCjkText(pageText.slice(0, 7000))}`;
              extractedWinner = extractAwardSupplier(fullText);
            }
          } catch {}
        }
        if (!extractedWinner || UPSTREAM_GOV_NOISE_RE.test(extractedWinner)) {
          filteredCount += 1;
          continue;
        }
      }

      // 优先提取民营机房/算力公司名称（严格过滤政府/代理/查询词回显/残句）
      const companyMatches = extractedWinner
        ? (isValidUpstreamEntityName(cleanExtractedCompanyName(extractedWinner)) ? [cleanExtractedCompanyName(extractedWinner)] : [])
        : [...fullText.matchAll(/([\u4e00-\u9fa5A-Za-z0-9]{2,22}(?:智算中心|算力中心|超算中心|数据中心|人工智能有限公司|智能科技有限公司|科技有限公司|计算有限公司|网络科技有限公司|智算有限公司|算力有限公司|股份有限公司|有限责任公司|有限公司))/g)]
            .map((m) => cleanExtractedCompanyName(m[1]))
            .filter((name) => isValidUpstreamEntityName(name));
      const companyCandidate = companyMatches[0] || "";
      if ((job.tableList || job.route === "cninfo_lease" || job.route === "ccgp_win_supply") && !companyCandidate) {
        filteredCount += 1;
        continue;
      }

      let cleanPhone = "";
      let cleanEmail = "";
      let buyerOrAgentPhones = [];
      if (job.route === "ccgp_win_supply") {
        // 政采成交上游严禁全篇盲抓第一个电话（否则必然抓到甲方高校/代理电话）
        const strictContact = extractCcgpAwardSupplierContact(fullText);
        cleanPhone = strictContact.phone;
        cleanEmail = strictContact.email;
        buyerOrAgentPhones = strictContact.buyerOrAgentPhones;
      } else {
        const phoneM = fullText.match(PHONE_RE);
        const emailM = fullText.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/);
        cleanPhone = phoneM && !UPSTREAM_BAD_PHONE_RE.test(phoneM[1]) ? phoneM[1] : "";
        cleanEmail = emailM && !UPSTREAM_BAD_EMAIL_RE.test(emailM[1]) ? emailM[1] : "";
      }
      const wxId = extractSafeWechat(fullText);
      const nickname = companyCandidate || `${detectedPlatform} · ${title.slice(0, 22)}`;

      const graded = classifyServerUpstreamCandidate({
        nickname,
        postTitle: title,
        rawText: fullText.slice(0, 600),
        leadSubKind: job.route,
        isClearance: job.route === "cninfo_lease" && /出售|不再经营|清仓|转让/.test(fullText)
      }, { blockedNames });
      if (!graded.accepted) {
        filteredCount += 1;
        continue;
      }

      // 严禁把无具体机房公司名、无报价、无联系方式的新闻报道错放进上游池
      if (!companyCandidate && !graded.quoteAmount && !cleanPhone && !wxId && !cleanEmail) {
        filteredCount += 1;
        continue;
      }

      const candidateLead = {
        leadRole: "upstream",
        sourceKind: "web_lead",
        leadSubKind: job.route,
        platform: detectedPlatform,
        nickname: nickname.slice(0, 60),
        winnerCompany: companyCandidate,
        postTitle: title.slice(0, 110),
        sourceUrl: url,
        publishedAt: it.pubDate || today,
        metaTime: it.pubDate || "公开巡源",
        upstreamTier: graded.upstreamTier,
        upstreamTierLabel: graded.upstreamTierLabel,
        isCarrier: graded.isCarrier,
        isNewLicense: graded.isNewLicense,
        isCarrierPartnerDc: graded.isCarrierPartnerDc,
        isClearance: graded.isClearance,
        deliveryType: graded.deliveryType,
        allInFlags: graded.allInFlags,
        riskLevel: graded.riskLevel,
        riskFlags: graded.riskFlags,
        specConflicts: graded.specConflicts,
        regionHint: graded.regionHint,
        canVisitDc: graded.canVisitDc,
        modelText: graded.modelText,
        machineCount: graded.machineCount,
        totalCards: graded.totalCards,
        quoteAmount: graded.quoteAmount,
        quoteUnit: graded.quoteUnit,
        priceMode: graded.priceMode,
        taxIncludedEst: graded.taxIncludedEst,
        phone: cleanPhone,
        contactPhone: cleanPhone,
        wechat: wxId,
        email: cleanEmail,
        _buyerOrAgentPhones: buyerOrAgentPhones,
        needLevel: graded.needLevel,
        whyNowHook: job.route === "ccgp_win_supply"
          ? `刚中标「${title.slice(0, 28)}」算力项目，属已验证可交付可开专票的合规上游`
          : (job.route === "cninfo_lease"
            ? `上市公司/金租公开算力设备出租或处置公告，出租回血意愿强`
            : `${detectedPlatform}公开放盘${graded.regionHint ? `（${graded.regionHint}）` : ""}${graded.quoteAmount ? `，初报 ¥${graded.quoteAmount.toLocaleString("zh-CN")}${graded.quoteUnit}` : ""}`),
        reasonWhyReal: graded.upstreamTierLabel,
        signalChannels: [detectedPlatform],
        reachabilityLevel: (cleanPhone || wxId || cleanEmail) ? "direct_contact" : "named_entity",
        reachabilityLabel: (cleanPhone || wxId || cleanEmail) ? "贴内附供应商直连方式" : "实名机房·待查官网对接",
        summary: snippet.slice(0, 160) || title.slice(0, 160),
        rawText: fullText.slice(0, 280)
      };

      if (isLeadInExistingLibrary(candidateLead, existingLibraryKeys)) {
        skippedExistingCount += 1;
        filteredCount += 1;
        continue;
      }
      rawLeads.push(candidateLead);
    }
  }

  // 对无直连电话的民营算力商（含白名单机房、IDC新牌、政采中标上游）前 5 家补查官网真实商务电话/邮箱（排除甲方/代理号）
  let enrichCount = 0;
  for (const lead of rawLeads) {
    if (enrichCount >= 5) break;
    if (
      ["voucher_supply", "ccgp_win_supply", "miit_idc_new"].includes(lead.leadSubKind)
      && !lead.isCarrier
      && !lead.phone
      && !lead.email
      && lead.winnerCompany
    ) {
      enrichCount += 1;
      try {
        await waterfallEnrichCompanyContact(lead, {
          runUnifiedWebSearch,
          fetchSafeHtml,
          callDeepSeek,
          aiCfg,
          marketCfg,
          buyerOrAgentPhones: lead._buyerOrAgentPhones || []
        });
      } catch {}
    }
  }

  const { leads: deduped } = mergeCrossChannelLeads([], rawLeads);
  const tierRank = { tier_a: 3, tier_b: 2, tier_c_carrier: 1 };
  deduped.sort((a, b) => (tierRank[b.upstreamTier] || 0) - (tierRank[a.upstreamTier] || 0));

  return {
    ok: true,
    scannedCount,
    filteredCount,
    staleFilteredCount,
    skippedExistingCount,
    leads: deduped.slice(0, 35)
  };
}
