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
    // 跳过大厂自带机房的巨无霸官方库
    if (/^(?:alibaba|aliyun|tencent|huawei|mindspore|baidu|paddlepaddle|bytedance|volcengine|openai|meta-llama|google|microsoft|nvidia|huggingface)$/i.test(orgSlug)) continue;

    const key = orgSlug.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const cnCompanyM = `${title} ${snippet}`.match(/([\u4e00-\u9fa5]{2,16}(?:科技|智能|人工智能|AI|实验室|大模型|团队|研究院|有限公司))/);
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
        `site:github.com 大模型 微调 OR 推理 OR 多模态 中文 科技有限公司 OR 官网${kwSuffix}`,
        `site:modelscope.cn 大模型 视频生成 OR 语音 OR Agent 科技${kwSuffix}`
      ];
    case "ai_funding_hiring":
      return [
        `${year} 大模型 具身智能 AI创业公司 招聘 GPU集群 OR 推理加速工程师 邮箱${kwSuffix}`,
        `${year} 人工智能 科技有限公司 急招 大模型训练工程师 CUDA H100 OR 4090${kwSuffix}`,
        `${year} AI算力 租用 阿里云 OR 火山引擎 排队 OR 贵 求推荐 裸金属${kwSuffix}`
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
    const incCo = normalizeCompanyKey(inc.winnerCompany || inc.nickname);
    const incPhone = String(inc.phone || "").replace(/\D/g, "");
    const incWx = norm(inc.wechat);
    const incDomain = extractEmailDomain(inc.email || inc.contactEmail);
    const isCorpDom = incDomain && !/^(?:qq\.com|163\.com|126\.com|gmail\.com|foxmail\.com|outlook\.com)$/i.test(incDomain);

    return result.findIndex((cur) => {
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
