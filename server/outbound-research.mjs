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

const UPSTREAM_CARRIER_RE = /(?:中国移动|中国联通|中国电信|中国铁塔|中国广电|移动云|联通云|天翼云|政企客户分公司|通信集团|通信有限公司|广播电视网络)/;
const UPSTREAM_PUBLIC_CLOUD_RE = /(?:阿里云|腾讯云|华为云|百度智能云|火山引擎|京东云|金山云|UCloud|优刻得|AWS|Azure|Google\s*Cloud)/i;
const UPSTREAM_GOV_NOISE_RE = /(?:人民政府|大数据(?:应用发展)?(?:管理)?局|发展和改革|经信局|工信局|科技局|财政局|数据局|招标代理|采购代理|医院|海关|疾控|气象局|规划院|新闻网|日报社)/;
const UPSTREAM_DIY_REJECT_RE = /(?:自己装机|组装电脑|打游戏|黑神话|吃鸡|显卡天梯|出闲置单卡|单卡二手|个人显卡出|网吧退机|矿卡|个人转租1张|个人单卡|家用主机|笔记本|学生党.*按小时|1\s*张\s*4090|单张\s*4090|单卡\s*(?:4090|3090|5090))/i;
const UPSTREAM_EMPTY_SPAM_RE = /(?:全型号.{0,6}(?:都有|齐全|最低价|欢迎私|私我)|各类显卡.{0,6}都有|全网最低价.{0,8}私|需要.{0,4}私我|要卡.{0,4}滴滴|全系列.{0,6}可租.{0,8}私)/;
const UPSTREAM_SUPPLY_SIGNAL_RE = /(?:自有|自持|自家|直营|直出|直租|一手|源头|包柜|机房|智算中心|超算中心|算力中心|算力池|IDC|机柜|空机|可租|出租|放盘|清仓|余卡|可排期|包月|整机|8卡|八卡|IB|InfiniBand|RoCE|NVLink|算力券供给方|算力服务商|看机房|考察|验机|试机|专票|包电|裸金属)/i;
const UPSTREAM_FIRSTHAND_RE = /(?:自有|自持|自家机房|机房直出|机房直租|直营机房|源头机房|一手直签|一手实盘|包柜|智算中心|超算中心|算力中心|算力池|随时可看机|欢迎考察|支持看机房|实地考察|可参观机房|算力券供给方|算力服务商|白名单)/i;
const UPSTREAM_MODEL_RE = /(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|(?:RTX\s*)?(?:5090|4090D?|3090)|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?)/i;
const UPSTREAM_CITY_RE = /(北京|上海|深圳|广州|杭州|苏州|南京|无锡|宁波|合肥|芜湖|成都|重庆|武汉|西安|郑州|济南|青岛|天津|沈阳|大连|哈尔滨|长沙|厦门|福州|昆明|贵阳|贵安|庆阳|中卫|呼和浩特|乌兰察布|克拉玛依|哈密|韶关|张家口|廊坊|怀来|鄂尔多斯|青海|西宁|宁夏|内蒙古|新疆|甘肃|贵州|长三角|京津冀|大湾区|粤港澳)/;
const VOUCHER_SUPPLY_LIST_RE = /(?:算力券.{0,12}(?:供给方|服务商|提供方|算力池|机构|合作)|算力服务商(?:名单|目录|名录)|算力供给方(?:名单|目录|名录)|智算中心(?:名单|目录|名录))/;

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
  if (UPSTREAM_GOV_NOISE_RE.test(nickname) || (UPSTREAM_GOV_NOISE_RE.test(ownText) && !VOUCHER_SUPPLY_LIST_RE.test(full))) {
    return { accepted: false, rejectReason: "政府机关或媒体报道，非可合作机房" };
  }
  if (UPSTREAM_DIY_REJECT_RE.test(ownText)) {
    return { accepted: false, rejectReason: "个人二手单卡/组装机" };
  }
  if (UPSTREAM_PUBLIC_CLOUD_RE.test(nickname) || (UPSTREAM_PUBLIC_CLOUD_RE.test(ownText) && !/智算中心|机房直出|包柜|自持/.test(ownText))) {
    return { accepted: false, rejectReason: "大厂公有云官方自营" };
  }

  const isCarrier = UPSTREAM_CARRIER_RE.test(nickname) || UPSTREAM_CARRIER_RE.test(raw);
  const modelM = ownText.match(UPSTREAM_MODEL_RE) || title.match(UPSTREAM_MODEL_RE);
  const modelText = modelM ? modelM[1].replace(/\s+/g, " ").trim() : (String(item.modelText || "").trim() || "GPU 算力整机");
  const machineM = ownText.match(/(\d+)\s*(?:台|机|节点)/);
  const cardsM = ownText.match(/(\d+)\s*卡/);
  const machineCount = item.machineCount != null ? Number(item.machineCount) : (machineM ? Number(machineM[1]) : null);
  const totalCards = item.totalCards != null ? Number(item.totalCards) : (cardsM ? Number(cardsM[1]) : null);
  const regionM = ownText.match(UPSTREAM_CITY_RE);
  const regionHint = String(item.regionHint || (regionM ? regionM[1] : "")).trim();
  const canVisitDc = Boolean(item.canVisitDc || /(?:看机房|实地考察|欢迎考察|参观机房|验机|远程压测|免费测|支持测试)/.test(ownText));
  const quote = extractServerUpstreamQuote(ownText);
  const quoteAmount = item.quoteAmount ?? quote.quoteAmount;
  const quoteUnit = item.quoteUnit || quote.quoteUnit;
  const priceMode = item.priceMode || quote.priceMode;
  const taxIncludedEst = item.taxIncludedEst ?? quote.taxIncludedEst;

  const hasConcreteParam = Boolean(regionHint || machineCount || totalCards || quoteAmount || canVisitDc);
  const isWhitelist = item.leadSubKind === "voucher_supply" || /算力券供给方|算力服务商|白名单/.test(full);

  if (UPSTREAM_EMPTY_SPAM_RE.test(ownText) && !hasConcreteParam && !isWhitelist) {
    return { accepted: false, rejectReason: "无城市无数量无报价的空壳广告" };
  }
  if (!UPSTREAM_SUPPLY_SIGNAL_RE.test(ownText) && !isWhitelist && !quoteAmount) {
    return { accepted: false, rejectReason: "未体现上游机房供给特征" };
  }

  if (isCarrier) {
    return {
      accepted: true,
      leadRole: "upstream",
      upstreamTier: "tier_c_carrier",
      upstreamTierLabel: "运营商机房",
      isCarrier: true,
      needLevel: "normal",
      modelText,
      machineCount,
      totalCards,
      regionHint,
      canVisitDc,
      quoteAmount,
      quoteUnit,
      priceMode,
      taxIncludedEst
    };
  }

  const isFirsthand = isWhitelist
    || (UPSTREAM_FIRSTHAND_RE.test(full) && (hasConcreteParam || /(?:智算中心|超算中心|算力中心|机房)/.test(nickname)))
    || (canVisitDc && Boolean(regionHint) && Boolean(machineCount || quoteAmount));

  return {
    accepted: true,
    leadRole: "upstream",
    upstreamTier: isFirsthand ? "tier_a" : "tier_b",
    upstreamTierLabel: isWhitelist ? "白名单合规机房" : (isFirsthand ? "疑似一手实盘" : "核心渠道·待验手数"),
    isCarrier: false,
    needLevel: isFirsthand ? "high" : "normal",
    modelText,
    machineCount,
    totalCards,
    regionHint,
    canVisitDc,
    quoteAmount,
    quoteUnit,
    priceMode,
    taxIncludedEst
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
  blockedNames = null
} = {}) {
  const rawTitle = String(title || "").trim();
  const text = String(tableExcerpt || "").trim();
  if (!text) return [];
  const headerCombined = `${rawTitle}\n${text.slice(0, 500)}`;
  if (!VOUCHER_SUPPLY_LIST_RE.test(headerCombined)) return [];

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
      const entityName = String(m[1] || "").replace(/^[\d一二三四五六七八九十、.\s：:|]+/, "").trim();
      if (!entityName || entityName.length < 4 || entityName.length > 42) continue;
      if (UPSTREAM_GOV_NOISE_RE.test(entityName) || UPSTREAM_PUBLIC_CLOUD_RE.test(entityName)) continue;
      const key = normalizeCompanyKey(entityName);
      if (!key || seen.has(key)) continue;

      const phoneM = line.match(PHONE_RE);
      const lineCityM = line.match(UPSTREAM_CITY_RE);
      const regionHint = (lineCityM ? lineCityM[1] : "") || pageCity;
      const graded = classifyServerUpstreamCandidate({
        nickname: entityName,
        postTitle: rawTitle,
        rawText: `${rawTitle} ${line}`,
        leadSubKind: "voucher_supply",
        regionHint
      }, { blockedNames });
      if (!graded.accepted) continue;

      seen.add(key);
      out.push({
        leadRole: "upstream",
        sourceKind: "web_lead",
        leadSubKind: "voucher_supply",
        platform: "算力券白名单",
        nickname: entityName,
        winnerCompany: entityName,
        postTitle: rawTitle.slice(0, 110) || "算力券供给方官方白名单",
        sourceUrl,
        publishedAt: publishedAt || today || "",
        metaTime: publishedAt || "官方白名单",
        upstreamTier: graded.upstreamTier,
        upstreamTierLabel: graded.upstreamTierLabel,
        isCarrier: graded.isCarrier,
        regionHint: graded.regionHint,
        canVisitDc: true,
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
        whyNowHook: `入选「${rawTitle.slice(0, 32) || "算力券供给方白名单"}」合规算力服务商，具备正规开票与整机租赁资质`,
        reasonWhyReal: graded.isCarrier ? "三大运营商属地算力节点（默认折叠备用）" : "官方算力券白名单合规机房，支持专票与直签",
        signalChannels: ["算力券供给方白名单"],
        reachabilityLevel: phoneM ? "direct_contact" : "named_entity",
        reachabilityLabel: phoneM ? "白名单附直连电话" : "合规机房·可查官网对接",
        summary: line.slice(0, 160),
        rawText: `${rawTitle ? `【${rawTitle}】` : ""}${line}`.slice(0, 240)
      });
      if (out.length >= 25) return out;
    }
  }
  return out;
}

/**
 * 后端上游 3 路公开巡源引擎：
 * 1) 省市「算力券供给方 / 算力服务商」官方白名单表格裂变 + 民营机房官网补联
 * 2) 硬核 IDC 与开发者论坛公开机房放盘（V2EX / NodeSeek / Hostloc / 稀土掘金）
 * 3) 微信公众号 & 地方智算中心公开招商/清仓盘
 */
export async function runUpstreamDiscoverySweep({
  keyword = "",
  marketCfg = {},
  aiCfg = {},
  runUnifiedWebSearch = null,
  fetchSafeHtml = null,
  extractHtmlTablePreservingText = null,
  callDeepSeek = null,
  blockedNames = null,
  today = new Date().toISOString().slice(0, 10)
} = {}) {
  if (typeof runUnifiedWebSearch !== "function") {
    return { ok: true, scannedCount: 0, filteredCount: 0, leads: [] };
  }
  const kw = String(keyword || "").trim().slice(0, 30);
  const kwSuffix = kw ? ` ${kw}` : "";
  const year = String(today || new Date().toISOString()).slice(0, 4) || String(new Date().getFullYear());
  const rawLeads = [];
  let scannedCount = 0;
  let filteredCount = 0;

  const queries = [
    {
      route: "voucher_supply",
      platform: "算力券白名单",
      q: `${year} 算力券 供给方名单 OR 算力服务商名单 公示 智算中心${kwSuffix}`,
      freshness: "oneYear"
    },
    {
      route: "idc_forum",
      platform: "IDC硬核论坛",
      q: `(site:v2ex.com OR site:nodeseek.com OR site:hostloc.com OR site:juejin.cn) (GPU服务器出租 OR 算力租赁 OR 4090 OR H100 OR H200) (机房 OR 整机 OR 包月)${kwSuffix}`,
      freshness: "oneMonth"
    },
    {
      route: "wechat_dc",
      platform: "微信公众号",
      q: `(site:mp.weixin.qq.com OR 智算中心) (机房直租 OR 整机出租 OR 算力清仓 OR 空机可租) (H200 OR H100 OR 4090 OR 910B)${kwSuffix}`,
      freshness: "oneMonth"
    }
  ];

  for (const job of queries) {
    let searchRes = null;
    try {
      searchRes = await runUnifiedWebSearch(job.q, marketCfg, { freshness: job.freshness, count: 8 });
    } catch {
      continue;
    }
    const items = Array.isArray(searchRes?.items) ? searchRes.items : [];
    scannedCount += items.length;

    for (const it of items) {
      const url = String(it?.url || "").trim();
      const title = String(it?.title || "").trim();
      const snippet = String(it?.snippet || "").trim();
      if (!title && !snippet) continue;

      if (job.route === "voucher_supply") {
        let splitRows = splitVoucherSupplyTableCompanies(`${title}\n${snippet}`, {
          title,
          sourceUrl: url,
          publishedAt: it.pubDate || today,
          today,
          blockedNames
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
                blockedNames
              });
            }
          } catch {}
        }
        if (splitRows.length > 0) {
          rawLeads.push(...splitRows);
        } else {
          filteredCount += 1;
        }
        continue;
      }

      const detectedPlatform = /v2ex\.com/i.test(url) ? "V2EX"
        : /nodeseek\.com/i.test(url) ? "NodeSeek"
          : /hostloc\.com/i.test(url) ? "Hostloc"
            : /juejin\.cn/i.test(url) ? "稀土掘金"
              : /mp\.weixin\.qq\.com/i.test(url) ? "微信公众号"
                : job.platform;

      const coM = `${title} ${snippet}`.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,18}(?:智算中心|算力中心|超算中心|数据中心|科技有限公司|计算有限公司|网络科技有限公司))/);
      const nickname = coM ? coM[1] : `${detectedPlatform} · ${title.slice(0, 22)}`;
      const phoneM = `${title} ${snippet}`.match(PHONE_RE);
      const wxM = `${title} ${snippet}`.match(/(?:微信|vx|wx)[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/i);
      const emailM = `${title} ${snippet}`.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/);

      const graded = classifyServerUpstreamCandidate({
        nickname,
        postTitle: title,
        rawText: `${title} ${snippet}`
      }, { blockedNames });
      if (!graded.accepted) {
        filteredCount += 1;
        continue;
      }

      rawLeads.push({
        leadRole: "upstream",
        sourceKind: "web_lead",
        leadSubKind: job.route,
        platform: detectedPlatform,
        nickname: nickname.slice(0, 60),
        winnerCompany: coM ? coM[1] : "",
        postTitle: title.slice(0, 110),
        sourceUrl: url,
        publishedAt: it.pubDate || today,
        metaTime: it.pubDate || "公开巡源",
        upstreamTier: graded.upstreamTier,
        upstreamTierLabel: graded.upstreamTierLabel,
        isCarrier: graded.isCarrier,
        regionHint: graded.regionHint,
        canVisitDc: graded.canVisitDc,
        modelText: graded.modelText,
        machineCount: graded.machineCount,
        totalCards: graded.totalCards,
        quoteAmount: graded.quoteAmount,
        quoteUnit: graded.quoteUnit,
        priceMode: graded.priceMode,
        taxIncludedEst: graded.taxIncludedEst,
        phone: phoneM ? phoneM[1] : "",
        contactPhone: phoneM ? phoneM[1] : "",
        wechat: wxM ? wxM[1] : "",
        email: emailM ? emailM[1] : "",
        needLevel: graded.needLevel,
        whyNowHook: `${detectedPlatform}公开放盘${graded.regionHint ? `（${graded.regionHint}）` : ""}${graded.quoteAmount ? `，初报 ¥${graded.quoteAmount.toLocaleString("zh-CN")}${graded.quoteUnit}` : ""}`,
        reasonWhyReal: graded.upstreamTierLabel,
        signalChannels: [detectedPlatform],
        reachabilityLevel: (phoneM || wxM || emailM) ? "direct_contact" : "named_entity",
        reachabilityLabel: (phoneM || wxM) ? "贴内附联系方式" : "可循原帖对接",
        summary: snippet.slice(0, 160) || title.slice(0, 160),
        rawText: `${title} ${snippet}`.slice(0, 240)
      });
    }
  }

  // 对白名单民营机房前 3 家补查官网商务电话/邮箱
  let enrichCount = 0;
  for (const lead of rawLeads) {
    if (enrichCount >= 3) break;
    if (lead.leadSubKind === "voucher_supply" && !lead.isCarrier && !lead.phone && !lead.email && lead.winnerCompany) {
      enrichCount += 1;
      try {
        await waterfallEnrichCompanyContact(lead, {
          runUnifiedWebSearch,
          fetchSafeHtml,
          callDeepSeek,
          aiCfg,
          marketCfg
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
    leads: deduped.slice(0, 35)
  };
}
