// 显卡型号 / 规格快捷联想与全库检索（复用 38 款装机知识库）

export const HOT_MODEL_CHIPS = [
  "H200 8卡",
  "H20 8卡",
  "H800 8卡",
  "A800 8卡",
  "RTX 4090 8卡",
  "RTX 5090 8卡",
  "昇腾 910B"
];

export const MODEL_BRAND_GROUPS = ["全部", "NVIDIA", "华为昇腾", "国产算力", "AMD / Intel"];

export const CARD_COUNT_OPTIONS = [
  { cards: 8, label: "8卡" },
  { cards: 4, label: "4卡" },
  { cards: 1, label: "单卡" }
];

const QUERY_ALIASES = {
  英伟达: "nvidia",
  nv: "nvidia",
  昇腾: "华为昇腾",
  ascend: "华为昇腾",
  华为: "华为昇腾",
  寒武纪: "寒武纪",
  海光: "海光",
  沐曦: "沐曦",
  摩尔: "摩尔线程",
  天数: "天数智芯",
  壁仞: "壁仞",
  燧原: "燧原",
  昆仑: "昆仑芯"
};

export function inferCardsFromModelText(text) {
  const s = String(text || "");
  if (!s.trim()) return 8;
  if (/(?:单卡|1\s*卡|1x)/i.test(s)) return 1;
  if (/(?:2\s*卡|双卡|2x)/i.test(s)) return 2;
  if (/(?:4\s*卡|四卡|4x)/i.test(s)) return 4;
  return 8;
}

export function applyCardCountToModelText(text, cards) {
  const raw = String(text || "").trim();
  const c = Number(cards) || 8;
  const suffix = c === 1 ? "单卡" : `${c}卡`;
  if (!raw) return "";
  if (/(?:单卡|双卡|四卡|八卡|[1248]\s*卡)/i.test(raw)) {
    return raw.replace(/(?:单卡|双卡|四卡|八卡|[1248]\s*卡)/i, suffix).replace(/\s+/g, " ").trim();
  }
  return `${raw} ${suffix}`.trim();
}

export function matchBrandGroup(spec, group) {
  if (!group || group === "全部") return true;
  const brand = String(spec?.brand || "");
  if (group === "NVIDIA") return brand === "NVIDIA";
  if (group === "华为昇腾") return brand === "华为昇腾";
  if (group === "AMD / Intel") return brand === "AMD" || brand === "Intel";
  return brand !== "NVIDIA" && brand !== "华为昇腾" && brand !== "AMD" && brand !== "Intel";
}

export function searchSpecModels(benchmarks = [], query = "", brandGroup = "全部") {
  const rawQ = String(query || "").trim().toLowerCase();
  const mappedQ = QUERY_ALIASES[rawQ] || rawQ;
  const tokens = mappedQ.split(/\s+/).filter(Boolean);

  return (benchmarks || []).filter((item) => {
    if (!matchBrandGroup(item, brandGroup)) return false;
    if (!tokens.length) return true;
    const hay = [
      item.brand,
      item.category,
      item.productLine,
      item.model,
      item.oemModels,
      item.interconnect,
      item.coolingType,
      item.vramGb ? `${item.vramGb}g ${item.vramGb}gb` : "",
      item.vramType,
      item.sceneHint
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

export function formatSpecModelText(spec, cards = 8) {
  if (!spec) return "";
  const c = Number(cards) || Number(spec.defaultCards) || 8;
  const base = spec.brand === "华为昇腾" && !String(spec.model || "").includes("昇腾")
    ? `昇腾 ${spec.model}`
    : String(spec.model || "");
  const suffix = c === 1 ? "单卡" : `${c}卡`;
  if (/(?:单卡|[1248]卡)/.test(base)) return base;
  return `${base} ${suffix}`.trim();
}
