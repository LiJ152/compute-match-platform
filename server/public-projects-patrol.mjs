import {
  beijingDateNow,
  beijingIsoNow,
  sanitizeNoForbidden,
  normalizeUrl,
  computeContentHash,
  upsertPublicProject,
  hydrateProjectView,
  isMaskedContactValue
} from "./public-projects.mjs";

// ==================== 全国公开算力项目轮换找源引擎（第二阶段 · 零外部依赖） ====================

// 全国可配置算力节点省份轮换池：新疆设为主场高频（weight=2），其余省份公平轮换，绝不因非新疆扣分或隐藏
export const NATIONAL_PATROL_REGIONS = [
  { province: "新疆维吾尔自治区", cities: ["克拉玛依", "乌鲁木齐", "昌吉", "哈密"], weight: 2 },
  { province: "甘肃省", cities: ["庆阳", "兰州"], weight: 1 },
  { province: "宁夏回族自治区", cities: ["中卫", "银川"], weight: 1 },
  { province: "内蒙古自治区", cities: ["乌兰察布", "呼和浩特", "鄂尔多斯"], weight: 1 },
  { province: "贵州省", cities: ["贵安", "贵阳"], weight: 1 },
  { province: "安徽省", cities: ["芜湖", "合肥"], weight: 1 },
  { province: "四川省", cities: ["成都", "雅安"], weight: 1 },
  { province: "广东省", cities: ["韶关", "深圳", "广州"], weight: 1 },
  { province: "浙江省", cities: ["杭州", "宁波"], weight: 1 },
  { province: "江苏省", cities: ["南京", "苏州", "无锡"], weight: 1 },
  { province: "上海市", cities: ["上海", "临港"], weight: 1 },
  { province: "河北省", cities: ["张家口", "廊坊", "怀来"], weight: 1 },
  { province: "北京市", cities: ["北京"], weight: 1 },
  { province: "陕西省", cities: ["西安"], weight: 1 },
  { province: "湖北省", cities: ["武汉"], weight: 1 },
  { province: "重庆市", cities: ["重庆"], weight: 1 },
  { province: "山东省", cities: ["济南", "青岛"], weight: 1 },
  { province: "福建省", cities: ["福州", "厦门"], weight: 1 },
  { province: "青海省", cities: ["西宁"], weight: 1 },
  { province: "湖南省", cities: ["长沙"], weight: 1 }
];

const LOW_QUALITY_PAGE_RE = /(?:百度百科|知乎专栏|股市|股票|涨停|跌停|东方财富|同花顺|雪球|股吧|证券时报|财联社|快讯|如何选|多少钱|排行榜|一文看懂|汉语文字|汉语汉字|汉典|的意思与解释)/i;
const PROJECT_SUBSTANCE_RE = /(?:智算中心|算力中心|超算中心|先进计算中心|绿色算力|算力基地|算力港|算力枢纽|数据中心|算力集群|GPU\s*集群|智算基地|智算项目|算力项目|裸金属)/i;
const STAGE_EVIDENCE_RE = /(?:正式投运|投入运营|正式运营|点亮|启用|设备上架|组网调试|试运行|设备进场|联调|在建|EPC|招标|中标|施工许可|机电安装|备案|签约|规划|拟建|立项)/;
const DOWNSTREAM_DEMAND_RE = /(?:算力租赁|GPU\s*服务器租赁|模型训练|推理服务|算力采购|智算采购|公开招标|询价公告|竞争性磋商|算力券|算力合作需求|科研计算|自动驾驶.{0,12}算力|渲染.{0,12}算力)/i;
const DOWNSTREAM_SOFT_NOISE_RE = /(?:招聘|诚聘|岗位|公司简介|企业介绍|融资新闻|行业动态|峰会|论坛召开)/;
const MODEL_HINT_RE = /(H200|H100|H800|H20|B200|A100|A800|L40S?|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?|(?:RTX\s*)?(?:5090|4090D?))/gi;

const PHONE_EXTRACT_RE = /(?<!\d)(1[3-9]\d(?:\*{4}|\d{4})\d{4}|0\d{2,3}-\d{7,8}|400-?\d{3}-?\d{4})(?!\d)/g;
const EMAIL_EXTRACT_RE = /\b([A-Za-z0-9._%+-]{2,}@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})\b/g;
const WECHAT_EXTRACT_RE = /(?:微\s*信|(?<![A-Za-z0-9])(?:vx|wx|v号|加v))[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/gi;
const QQ_EXTRACT_RE = /(?:(?<![A-Za-z0-9])(?:QQ|企鹅))(?!\s*群)(?:号|联系|：|:|\s){1,4}([1-9]\d{4,9})(?![\d万亿元台卡])/gi;
const CREDIT_CODE_RE = /\b(9[123]\d{6}[0-9A-HJ-NPQRTUWXY]{10})\b/;
const BAD_WECHAT_RE = /^(?:idia-smi|nvidia|smi|vram|nvlink|http|https|www\.|cuda|roce)/i;
const RISK_TEXT_RE = /(?:失信被执行|失信人|限制高消费|限高|股权冻结|重大被执行|强制执行|严重欠税|重大行政处罚)/;

const PROJECT_NAME_RE = /([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{2,26}(?:智算中心|算力中心|超算中心|先进计算中心|绿色算力基地|算力基地|算力港|算力枢纽|智算基地|数据中心|算力项目|智算项目)(?:[（(]?[一二三四五六七八九十\d]+期[）)]?)?)/;
const COMPANY_NAME_RE = /([\u4e00-\u9fa5A-Za-z0-9（）()]{3,28}(?:有限责任公司|股份有限公司|集团有限公司|科技有限公司|算力有限公司|智算有限公司|数据有限公司|有限公司))/g;
const INVALID_CO_PREFIX_RE = /^(?:关于|在|建设|打造|依托|合作|招标代理|采购代理|代理|人民政府|发展改革|大数据局|工信局|科技局)/;

function compactText(s = "") {
  return String(s || "").replace(/\s+/g, " ").trim();
}

export function pickNextPatrolRegions(patrolState = {}, { provinces = [], batchSize = 2, includeXinjiang = false } = {}) {
  const manualList = (Array.isArray(provinces) ? provinces : [])
    .map((p) => String(p || "").trim())
    .filter(Boolean);

  if (manualList.length > 0) {
    const selected = manualList.map((name) => {
      const hit = NATIONAL_PATROL_REGIONS.find((r) => r.province === name || r.province.includes(name) || name.includes(r.province.replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "")));
      if (hit) return hit;
      const cleanCity = name.replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "");
      return { province: name, cities: [cleanCity || name], weight: 1 };
    });
    return { selected, nextCursor: Number(patrolState?.cursorIndex) || 0 };
  }

  // 构建公平轮换槽位：新疆权重 2，其余 19 省各占 1 槽，按游标循环推进，全国全覆盖不遗漏
  const slots = [];
  for (const r of NATIONAL_PATROL_REGIONS) {
    const w = Math.max(1, Number(r.weight) || 1);
    for (let i = 0; i < w; i += 1) slots.push(r);
  }
  const start = (Number(patrolState?.cursorIndex) || 0) % slots.length;
  const picked = [];
  const seenProv = new Set();
  let cursor = start;
  const targetCount = Math.max(1, Math.min(4, Number(batchSize) || 2));

  if (includeXinjiang) {
    const xj = NATIONAL_PATROL_REGIONS[0];
    picked.push(xj);
    seenProv.add(xj.province);
  }

  let guard = 0;
  while (picked.length < targetCount && guard < slots.length * 2) {
    const candidate = slots[cursor % slots.length];
    cursor = (cursor + 1) % slots.length;
    guard += 1;
    if (!seenProv.has(candidate.province)) {
      picked.push(candidate);
      seenProv.add(candidate.province);
    }
  }

  return { selected: picked, nextCursor: cursor };
}

export function buildPublicProjectQueries(region, { direction = "upstream", keyword = "", activeDemands = [] } = {}) {
  const shortProv = String(region?.province || "").replace(/(?:维吾尔|壮族|回族)?自治区$|省$|市$/, "").trim();
  const primaryCity = String(region?.cities?.[0] || shortProv).trim();
  const kwExtra = String(keyword || "").trim();

  // 从活跃在谈需求中提取首个卡型词做精准加词（不强限，保留宽召回）
  let demandModelHint = "";
  if (!kwExtra && Array.isArray(activeDemands) && activeDemands.length) {
    for (const d of activeDemands) {
      const m = String(d?.modelText || d?.model || "").match(/(H200|H100|H800|A100|910B|4090)/i);
      if (m) {
        demandModelHint = m[1];
        break;
      }
    }
  }
  const suffix = kwExtra ? ` ${kwExtra}` : (demandModelHint ? ` ${demandModelHint}` : "");

  if (direction === "downstream") {
    return [
      {
        direction: "downstream",
        province: region.province,
        city: primaryCity,
        query: `${primaryCity} 算力租赁 GPU服务器 采购 招标${suffix}`.trim(),
        template: "downstream_procurement"
      },
      {
        direction: "downstream",
        province: region.province,
        city: primaryCity,
        query: `${shortProv} 算力券 模型训练 推理服务 合作需求${suffix}`.trim(),
        template: "downstream_demand"
      }
    ];
  }

  return [
    {
      direction: "upstream",
      province: region.province,
      city: primaryCity,
      query: `${primaryCity} 智算中心 算力中心 正式投运 点亮 上架调试${suffix}`.trim(),
      template: "upstream_operating"
    },
    {
      direction: "upstream",
      province: region.province,
      city: primaryCity,
      query: `${shortProv} 智算中心 算力基地 备案 EPC 中标 有限公司${suffix}`.trim(),
      template: "upstream_pipeline"
    }
  ];
}

export function classifyPublicSourceType(url = "", title = "", excerpt = "") {
  const u = String(url || "").toLowerCase();
  const txt = `${title || ""} ${excerpt || ""}`;
  if (/xiaohongshu|zhihu|v2ex|nodeseek|hostloc|tieba|bilibili|douyin|mp\.weixin\.qq\.com/i.test(u)) {
    return "social_public";
  }
  if (/ccgp\.gov\.cn|ggzy|bidding|zfcg|bidcenter|chinabidding/i.test(u) || /(?:招标公告|中标公告|成交公告|EPC总承包|施工许可|中标候选人)/.test(txt)) {
    return "tender_epc";
  }
  if (/miit\.gov\.cn|dxzhgl\.miit/i.test(u) || /(?:互联网数据中心业务许可证|增值电信业务经营许可证)/.test(txt)) {
    return "miit_license";
  }
  if (/tianyancha|qcc\.com|gsxt\.gov\.cn|zxgk\.court\.gov\.cn|creditchina/i.test(u) || RISK_TEXT_RE.test(txt)) {
    return "public_registry";
  }
  if (/\.gov\.cn|fgw\.|gxt\.|drc\./i.test(u) && /(?:备案|规划|拟建|项目清单|立项公示|招商)/.test(txt) && !/(?:正式投运|点亮|上线运行|投入运营|设备上架|试运行)/.test(txt)) {
    return "gov_filing";
  }
  if (/\.gov\.cn|xinhuanet|news\.cn|people\.com\.cn|cctv\.com|chinanews|cnr\.cn|gmw\.cn/i.test(u) || /(?:正式投运|投入运营|点亮|上线运行|设备上架|组网调试|试运行|开工建设|主体封顶)/.test(txt)) {
    return "authoritative_media";
  }
  if (/(?:备案|签约|规划|拟建|立项)/.test(txt)) {
    return "gov_filing";
  }
  return "official_site";
}

export function extractPublicContactsFromText(text = "", { sourceUrl = "", sourceContext = "公开页面原文", publishedAt = "" } = {}) {
  const raw = String(text || "");
  if (!raw) return [];
  const contacts = [];
  const seen = new Set();

  const pushContact = (contactType, contactValue, ctx) => {
    const val = String(contactValue || "").trim();
    if (!val) return;
    const key = `${contactType}:${val.toLowerCase().replace(/[\s-]/g, "")}`;
    if (seen.has(key)) return;
    seen.add(key);
    contacts.push({
      contactType,
      contactValue: val,
      isMasked: isMaskedContactValue(contactType, val),
      sourceUrl,
      sourceContext: ctx || sourceContext,
      sourcePublishedAt: publishedAt
    });
  };

  for (const m of raw.matchAll(PHONE_EXTRACT_RE)) {
    pushContact("phone", m[1], /项目联系人|招标联系人|采购联系人/.test(raw) ? "项目联系人" : sourceContext);
    if (contacts.length >= 4) break;
  }
  for (const m of raw.matchAll(EMAIL_EXTRACT_RE)) {
    const mail = m[1];
    if (/(?:example\.com|test\.com|noreply|no-reply|webmaster|abuse@)/i.test(mail)) continue;
    pushContact("email", mail, sourceContext);
    if (contacts.length >= 6) break;
  }
  for (const m of raw.matchAll(WECHAT_EXTRACT_RE)) {
    if (!BAD_WECHAT_RE.test(m[1])) pushContact("wechat", m[1], sourceContext);
  }
  for (const m of raw.matchAll(QQ_EXTRACT_RE)) {
    pushContact("qq", m[1], sourceContext);
  }

  return contacts;
}

export function extractStructuredProjectFromWebItem(item = {}, {
  direction = "upstream",
  province = "",
  city = "",
  today = beijingDateNow()
} = {}) {
  const title = compactText(item.title || "");
  const snippet = compactText(item.snippet || item.excerpt || "");
  const pageText = compactText(item.pageText || "");
  const url = String(item.url || "").trim();
  const publishedAt = String(item.pubDate || item.publishedAt || "").slice(0, 10);

  if (!title && !snippet) return null;
  if (LOW_QUALITY_PAGE_RE.test(title)) return null;

  const combined = `${title}\n${snippet}\n${pageText.slice(0, 2500)}`;

  // 严格业务准入：上游不能只凭公司名含“智算/算力”建档，必须存在实质项目/机房与阶段信号
  if (direction === "upstream") {
    const hasSubstance = PROJECT_SUBSTANCE_RE.test(combined);
    const hasStageSignal = STAGE_EVIDENCE_RE.test(combined);
    if (!hasSubstance || !hasStageSignal) return null;
  } else {
    // 下游必须有算力相关需求或招标词；纯无关软文过滤
    const hasCompute = /(?:算力|GPU|智算|大模型|推理|训练|H100|H200|A100|910B)/i.test(combined);
    const hasDemand = DOWNSTREAM_DEMAND_RE.test(combined) || /(?:需求|采购|招标|租赁|算力券|合作)/.test(combined);
    if (!hasCompute || !hasDemand) return null;
  }

  // 提取标准项目名（绝不把残句/搜索词硬当项目名）
  const projMatch = `${title} ${snippet}`.match(PROJECT_NAME_RE);
  const companies = [];
  const seenCo = new Set();
  for (const m of combined.matchAll(COMPANY_NAME_RE)) {
    const name = compactText(m[1]);
    if (!name || name.length < 5 || name.length > 32 || INVALID_CO_PREFIX_RE.test(name) || seenCo.has(name)) continue;
    seenCo.add(name);
    companies.push(name);
    if (companies.length >= 3) break;
  }

  const shortProv = String(province || "").replace(/(?:维吾尔|壮族|回族)?自治区$|省$|市$/, "").trim();
  const buildFallbackName = (co) => {
    const cleanCo = String(co || "").replace(/^.*?(?:旗下|由|依托|公司)/, (m) => (m.endsWith("旗下") ? "" : m)).trim() || co;
    const hasGeo = (city && cleanCo.includes(city)) || (shortProv && cleanCo.includes(shortProv));
    return `${hasGeo ? "" : (city || shortProv)}${cleanCo}${direction === "upstream" ? "算力项目" : "算力需求"}`.slice(0, 42);
  };
  const projectName = projMatch
    ? sanitizeNoForbidden(projMatch[1]).slice(0, 42)
    : (companies[0] ? buildFallbackName(companies[0]) : "");
  if (!projectName || projectName.length < 5) return null;

  const sourceType = classifyPublicSourceType(url, title, `${snippet} ${pageText.slice(0, 800)}`);
  const creditCode = (combined.match(CREDIT_CODE_RE) || [])[1] || "";
  const models = [...new Set([...combined.matchAll(MODEL_HINT_RE)].map((m) => m[1].toUpperCase()))].slice(0, 4);
  const contacts = extractPublicContactsFromText(combined, {
    sourceUrl: url,
    sourceContext: sourceType === "tender_epc" ? "招标/采购公告公开联系" : "公开报道/官网",
    publishedAt
  });

  const isSoftDownstream = direction === "downstream" && DOWNSTREAM_SOFT_NOISE_RE.test(title) && !DOWNSTREAM_DEMAND_RE.test(combined);
  const purpose = direction === "downstream"
    ? (isSoftDownstream ? "business" : "demand")
    : (RISK_TEXT_RE.test(combined) ? "risk" : "stage");

  // 仅当来源属于政府/权威媒体报道时，结合全文关键词精准提取阶段（备案与EPC由核心引擎严格封顶，自述不抬升）
  let claimedStage = "";
  if (sourceType === "authoritative_media") {
    if (/(?:正式投运|投入运营|正式运营|点亮|上线运行|交付使用)/.test(combined)) claimedStage = "operating_public";
    else if (/(?:设备上架|组网调试|试运行|设备进场|联调)/.test(combined)) claimedStage = "commissioning";
    else if (/(?:在建|开工|封顶|EPC|施工许可|机电安装|中标|招标)/.test(combined)) claimedStage = "construction";
    else if (/(?:备案|签约|规划|拟建|立项)/.test(combined)) claimedStage = "planned";
  }

  const entities = companies.map((name, idx) => ({
    name,
    creditCode: idx === 0 ? creditCode : "",
    role: direction === "downstream" ? "需求方" : (idx === 0 ? "运营方" : "关联方"),
    evidenceUrl: url
  }));

  const evidences = [{
    title: sanitizeNoForbidden(title || projectName).slice(0, 120),
    sourceType,
    sourceUrl: url,
    publishedAt,
    fetchedAt: today,
    excerpt: sanitizeNoForbidden(snippet || title).slice(0, 320),
    purpose,
    claimedStage
  }];

  return {
    projectName,
    direction,
    province,
    city,
    modelHints: models.join(" / "),
    resourceRole: direction === "downstream" ? "demand_owner" : "unknown",
    entities,
    contacts,
    evidences
  };
}

export async function runNationalPublicProjectsPatrol(store, {
  provinces = [],
  direction = "upstream",
  keyword = "",
  batchSize = 2,
  includeXinjiang = false,
  marketCfg = {},
  activeDemands = [],
  runUnifiedWebSearch,
  fetchSafeHtml = null,
  operator = "system_patrol",
  today = beijingDateNow()
} = {}) {
  if (typeof runUnifiedWebSearch !== "function") {
    throw new Error("缺少公网检索执行器 runUnifiedWebSearch");
  }

  const { selected, nextCursor } = pickNextPatrolRegions(store.patrolState, {
    provinces,
    batchSize,
    includeXinjiang
  });

  const dirs = direction === "both" ? ["upstream", "downstream"] : [direction === "downstream" ? "downstream" : "upstream"];
  const executedProvinces = selected.map((r) => r.province);
  let scannedItems = 0;
  let filteredLowQuality = 0;
  let fetchErrors = 0;
  let createdProjects = 0;
  let updatedProjects = 0;
  let addedEvidences = 0;
  let addedContacts = 0;
  let idempotentSkipped = 0;
  const touchedProjectIds = new Set();
  const providerTrail = new Set();

  for (const reg of selected) {
    for (const dir of dirs) {
      const jobs = buildPublicProjectQueries(reg, { direction: dir, keyword, activeDemands });
      for (const job of jobs) {
        let resSearch = null;
        try {
          resSearch = await runUnifiedWebSearch(job.query, marketCfg, { freshness: "oneYear", count: 5 });
        } catch {
          fetchErrors += 1;
          continue;
        }
        if (resSearch?.providerUsed) providerTrail.add(resSearch.providerUsed);
        const rows = Array.isArray(resSearch?.items) ? resSearch.items : [];
        scannedItems += rows.length;

        for (const it of rows) {
          const normUrl = normalizeUrl(it?.url || "");
          const preliminaryHash = computeContentHash({
            sourceUrl: it?.url || "",
            title: it?.title || "",
            excerpt: it?.snippet || "",
            publishedAt: it?.pubDate || ""
          });

          // URL / 内容哈希前置幂等短路：避免重复抓取同一网页
          const alreadyEv = store.evidences.find((ev) =>
            (normUrl && normalizeUrl(ev.sourceUrl) === normUrl)
            || (preliminaryHash && ev.contentHash === preliminaryHash)
          );
          if (alreadyEv) {
            idempotentSkipped += 1;
            continue;
          }

          let pageText = "";
          if (typeof fetchSafeHtml === "function" && it?.url && !LOW_QUALITY_PAGE_RE.test(it.title || "")) {
            try {
              const html = await fetchSafeHtml(it.url, 4500);
              if (html) {
                pageText = html
                  .replace(/<script[\s\S]*?<\/script>/gi, " ")
                  .replace(/<style[\s\S]*?<\/style>/gi, " ")
                  .replace(/<[^>]+>/g, " ")
                  .replace(/\s+/g, " ")
                  .slice(0, 4000);
              }
            } catch {
              fetchErrors += 1;
            }
          }

          const draft = extractStructuredProjectFromWebItem(
            { ...it, pageText },
            { direction: dir, province: reg.province, city: job.city, today }
          );
          if (!draft) {
            filteredLowQuality += 1;
            continue;
          }

          try {
            const up = upsertPublicProject(store, draft, { operator, today });
            touchedProjectIds.add(up.project.id);
            if (up.isNew) createdProjects += 1;
            else updatedProjects += 1;
            addedEvidences += up.addedEvidences;
            addedContacts += up.addedContacts;
            if (!up.isNew && up.addedEvidences === 0 && up.addedContacts === 0 && up.addedEntities === 0) {
              idempotentSkipped += 1;
            }
          } catch {
            filteredLowQuality += 1;
          }
        }
      }
    }
  }

  const nowIso = beijingIsoNow();
  const summary = {
    executedAt: nowIso,
    executedDateBeijing: today,
    timezone: "Asia/Shanghai",
    provinces: executedProvinces,
    directions: dirs,
    providersUsed: [...providerTrail],
    scannedItems,
    filteredLowQuality,
    fetchErrors,
    createdProjects,
    updatedProjects,
    addedEvidences,
    addedContacts,
    idempotentSkipped,
    touchedProjectIds: [...touchedProjectIds]
  };

  // 仅自动全国轮换时推进游标（手动指定某省试跑不打乱全国轮换队列）
  if (!Array.isArray(provinces) || provinces.length === 0) {
    store.patrolState.cursorIndex = nextCursor;
  }
  store.patrolState.lastRunAt = nowIso;
  store.patrolState.lastRunSummary = summary;
  store.auditLogs.unshift({
    auditId: `au_${Date.now().toString(36)}`,
    action: "national_patrol_run",
    operator,
    at: nowIso,
    provinces: executedProvinces,
    scannedItems,
    createdProjects,
    addedEvidences,
    idempotentSkipped
  });

  return summary;
}

// ==================== 社媒渠道协同：只补联系或未核宣传证据，绝不改阶段与核验态 ====================

export function linkSocialLeadToPublicProject(store, {
  targetProjectId = "",
  lead = {},
  operator = "admin",
  today = beijingDateNow()
} = {}) {
  if (!lead || typeof lead !== "object") {
    throw new Error("缺少待归并的社媒线索数据");
  }
  const direction = lead.leadRole === "upstream" ? "upstream" : "downstream";
  const contacts = [];
  if (String(lead.phone || "").trim()) contacts.push({ contactType: "phone", contactValue: String(lead.phone).trim(), contactLevel: "public_social", sourceUrl: lead.sourceUrl || "", sourceContext: `${lead.platform || "社媒"}公开账号`, sourcePublishedAt: lead.publishedAt || today });
  if (String(lead.email || "").trim()) contacts.push({ contactType: "email", contactValue: String(lead.email).trim(), contactLevel: "public_social", sourceUrl: lead.sourceUrl || "", sourceContext: `${lead.platform || "社媒"}公开账号`, sourcePublishedAt: lead.publishedAt || today });
  if (String(lead.wechat || "").trim()) contacts.push({ contactType: "wechat", contactValue: String(lead.wechat).trim(), contactLevel: "public_social", sourceUrl: lead.sourceUrl || "", sourceContext: `${lead.platform || "社媒"}公开账号`, sourcePublishedAt: lead.publishedAt || today });
  if (String(lead.qq || "").trim()) contacts.push({ contactType: "qq", contactValue: String(lead.qq).trim(), contactLevel: "public_social", sourceUrl: lead.sourceUrl || "", sourceContext: `${lead.platform || "社媒"}公开账号`, sourcePublishedAt: lead.publishedAt || today });

  const socialEvidence = {
    title: sanitizeNoForbidden(lead.postTitle || `${lead.platform || "社媒"}线索：${lead.nickname || ""}`).slice(0, 110),
    sourceType: "social_public",
    sourceUrl: String(lead.sourceUrl || "").trim(),
    publishedAt: String(lead.publishedAt || today).slice(0, 10),
    fetchedAt: today,
    excerpt: sanitizeNoForbidden(lead.summary || lead.rawText || "").slice(0, 320),
    purpose: "business",
    isSelfClaimed: true
  };

  // 如果指定了已有项目主档，直接向该项目补充联系方式与社媒未核宣传证据（严守：不改变阶段与人工核验态）
  if (targetProjectId) {
    const existing = store.projects.find((p) => p.id === targetProjectId && !p.mergedIntoId);
    if (!existing) throw new Error("指定的公开项目主档不存在或已被归并");
    const prevStage = existing.projectStage;
    const prevVerify = existing.verifyStatus;

    const out = upsertPublicProject(store, {
      id: existing.id,
      direction: existing.direction,
      projectName: existing.projectName,
      contacts,
      evidences: [socialEvidence]
    }, { operator, today });

    // 双重保证：社媒内容绝不篡改既有项目阶段与人工核验状态
    existing.projectStage = prevStage;
    existing.verifyStatus = prevVerify;
    store.auditLogs.unshift({
      auditId: `au_${Date.now().toString(36)}`,
      action: "social_link_attach",
      operator,
      at: beijingIsoNow(),
      projectId: existing.id,
      socialLeadId: lead.id || "",
      platform: lead.platform || ""
    });
    const view = hydrateProjectView(store, existing, { today });
    return { mode: "attached", project: view, addedContacts: out.addedContacts, addedEvidences: out.addedEvidences };
  }

  // 未指定目标项目时，作为新公开项目候选建档（因来源为 social_public，自动进入储备待补项目证据，绝不标现货）
  const region = String(lead.regionHint || "").trim();
  const out = upsertPublicProject(store, {
    projectName: sanitizeNoForbidden(lead.nickname || lead.winnerCompany || `${region}公开算力线索`),
    direction,
    city: region,
    modelHints: sanitizeNoForbidden(lead.modelText || ""),
    entities: lead.nickname ? [{ name: sanitizeNoForbidden(lead.nickname), role: direction === "upstream" ? "未知" : "需求方" }] : [],
    contacts,
    evidences: [socialEvidence]
  }, { operator, today });

  store.auditLogs.unshift({
    auditId: `au_${Date.now().toString(36)}`,
    action: "social_link_create",
    operator,
    at: beijingIsoNow(),
    projectId: out.project.id,
    socialLeadId: lead.id || ""
  });

  return {
    mode: out.isNew ? "created_pending_evidence" : "attached",
    project: out.project,
    addedContacts: out.addedContacts,
    addedEvidences: out.addedEvidences,
    newMergeCandidates: out.newMergeCandidates
  };
}
