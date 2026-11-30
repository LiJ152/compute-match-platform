const clone = (value) => JSON.parse(JSON.stringify(value));

export const STAGES = ["有需求", "找货源", "上游报价", "报给下游", "试机/看机房", "谈判", "签约", "交付", "服务费结算"];

// 字典版本：v3 补全主流品牌（AMD/Intel/景嘉微/象帝先/平头哥 + 整机品牌字典）；v2 按知识库核验修正层级与型号
export const CATALOG_VERSION = 3;
export const DEFAULT_MODEL_CATALOG = {
  GPU: {
    NVIDIA: {
      Hopper: ["H200 SXM 141G", "H200 NVL 141G", "H100 SXM 80G", "H100 PCIe 80G", "H100 NVL 94G", "H800 SXM 80G", "H800 PCIe 80G", "H20 96G", "H20 141G"],
      Blackwell: ["B200 180G", "B100 192G", "GB200 NVL72", "RTX 5090"],
      Ampere: ["A100 40G SXM", "A100 80G SXM", "A100 80G PCIe", "A800 40G", "A800 80G", "A30", "A10"],
      Ada: ["RTX 4090 24G", "RTX 4090D", "L20 48G", "L40 48G", "L40S", "L4"],
      消费级: ["RTX 3090 24G", "RTX 3080", "RTX 4080"]
    },
    AMD: { Instinct: ["MI355X 288G", "MI350X 288G", "MI325X 256G", "MI300X 192G", "MI250 128G", "MI210 64G"] },
    Intel: { Gaudi: ["Gaudi 3 128G", "Gaudi 2 96G"], "数据中心 GPU": ["Flex 170 16G", "Max 1100 48G"] },
    景嘉微: { JM9: ["JM9271", "JM9231"], JM7: ["JM7200"], JM11: ["JY1032 64G", "JY1008 16G"] },
    象帝先: { 天钧: ["天钧一号", "天钧二号", "天钧三号"] },
    其他: { 其他: ["其他"] }
  },
  NPU: {
    华为昇腾: {
      "Atlas A2（910B）": ["Atlas 800T A2 训练服务器", "Atlas 800I A2 推理服务器 32G", "Atlas 800I A2 推理服务器 64G", "Atlas 300I A2", "910B 32G", "910B 64G"],
      "Atlas A3（910C）": ["Atlas 800T A3 超节点", "Atlas 800I A3 超节点", "Atlas 900 A3 SuperPoD", "910C"],
      "Atlas 训练（910）": ["Atlas 800 训练服务器 9000", "Atlas 800 训练服务器 9010", "Atlas 300T 训练卡", "910"],
      "Atlas 推理（310P）": ["Atlas 300I Pro", "Atlas 300I Duo", "Atlas 300V Pro", "310P"]
    },
    寒武纪: { 思元: ["思元 590", "思元 370-S4 24G", "思元 370-S8 48G", "思元 270"] },
    海光: { 深算: ["K100", "K100-AI 64G", "BW1000 64G"] },
    沐曦: { 曦云: ["C500", "C550"], 曦思: ["N100"] },
    摩尔线程: { MTT: ["S4000", "S3000", "S80"] },
    天数智芯: { 天垓: ["天垓 100", "天垓 150"], 智铠: ["智铠 100"] },
    燧原: { 云燧: ["T20", "T21", "i20", "S60 48G"] },
    壁仞: { 壁砺: ["BR100", "BR104"] },
    昆仑芯: { 昆仑: ["P800 96G", "R200"] },
    平头哥: { 含光: ["含光 800"] },
    其他: { 其他: ["其他"] }
  }
};

// 算力服务器整机 / 板卡品牌（市面主流，可选填）
export const SERVER_BRANDS = ["NVIDIA 原厂 (DGX / HGX)", "浪潮", "新华三", "联想", "中科曙光", "超聚变", "中兴", "华为", "宝德", "同方", "长城", "技嘉", "华硕", "微星", "戴尔", "慧与", "超微", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台", "其他"];

// 客户口径品牌（芯片品牌 + 整机/板卡品牌合并去重；客户沟通以品牌为主）
export const CUSTOMER_BRANDS = [...new Set(["NVIDIA", "AMD", "Intel", "华为昇腾", "寒武纪", "海光", "沐曦", "摩尔线程", "天数智芯", "燧原", "壁仞", "昆仑芯", "平头哥", "景嘉微", "象帝先", ...SERVER_BRANDS])];

// 旧记录型号 → 新字典映射（迁移用；未命中者落「其他+自定义文本」，原文不丢）
export const MODEL_UPGRADE_RENAMES = {
  NVIDIA: {
    A100: { model: "A100 80G SXM" }, A800: { model: "A800 80G" },
    B200: { model: "B200 180G" }, B100: { model: "B100 192G" },
    "RTX 4090": { model: "RTX 4090 24G" }, "RTX 3090": { model: "RTX 3090 24G" },
    L20: { model: "L20 48G" }, L40: { model: "L40 48G" },
    "RTX 5090": { model: "RTX 5090", productLine: "Blackwell" }
  },
  华为昇腾: {
    "910B": { model: "910B 64G", productLine: "Atlas A2（910B）" },
    "910C": { model: "910C", productLine: "Atlas A3（910C）" },
    "310P": { model: "310P", productLine: "Atlas 推理（310P）" },
    "910": { model: "910", productLine: "Atlas 训练（910）" }
  },
  寒武纪: { 590: { model: "思元 590" } },
  摩尔线程: { S4000: { model: "S4000", productLine: "MTT" } },
  天数智芯: { 天垓: { model: "天垓 100", productLine: "天垓" } },
  燧原: { 云燧: { model: "T20", productLine: "云燧" } }
};

// 业务线统一命名（跨页一致）
export const SERVICE_TYPES = ["裸金属整机", "服务器租赁", "卡时服务", "卡月服务", "算力机柜租赁"];
export const DEMAND_SOURCES = ["手动", "公开采购", "聊天文本", "转介绍", "中介介绍"];
export const INTERMEDIARY_FEE_STATUSES = ["未约定", "已约定·待支付", "部分支付", "已付清", "争议"];
export const QUOTE_UNITS = ["元 / 台 / 月", "元 / 卡 / 月", "元 / 卡 / 小时", "元 / 柜 / 月", "元 / 一次性"];
export const FEE_UNITS = ["元 / 单", "元 / 月", "元 / 一次性"];
export const PAYMENT_METHODS = ["待确认", "押一付一", "押一付三", "季付", "半年付", "年付", "月结后付", "其他"];
export const DELIVERY_MODES = ["待确认", "现货即时开机", "3天内交付", "1周内交付", "期货排期"];
export const CLUSTER_NETWORK_TYPES = ["待确认", "IB 组网（多机互联）", "RoCE 组网（多机互联）", "普通以太网（单机独立）", "不支持多机互联"];
export const DEMAND_NETWORK_NEEDS = ["待确认", "单机独立即可", "需多机高速互联（IB / RoCE）", "需打通专线 / VPC"];
export const DEMAND_PAYMENT_PREFS = ["待确认", "接受预付 / 押金", "月结", "需账期后付", "年付求折扣"];
export const DEFAULT_QUICK_PHRASES = [
  {
    id: "qp_reg",
    title: "防跳单书面报备",
    content: "【客户报备确认】您好，今向您报备意向客户（以我方登记编号及微信沟通记录为准），需求算力如期推进中，保护期按双方约定 90 天执行，请协助确认收到，谢谢！"
  },
  {
    id: "qp_poc",
    title: "催客户试机结论",
    content: "您好，这边测试机环境已经稳定运行一段时间了，麻烦问下贵司技术团队目前的压测/吞吐结果如何？如果测试符合预期，咱们这边可以尽快推进合同细节与排期确认。"
  },
  {
    id: "qp_up",
    title: "催上游回书面底价",
    content: "老板您好，下游客户这边方案已经进入比选阶段，麻烦今天方便的话发一份带有效期的含税书面底价和当前可租排期确认，我们好尽快帮您把这单往试机推进。"
  },
  {
    id: "qp_hello",
    title: "初次对接开场白",
    content: "您好，我们专注 GPU / 国产算力整机与集群居间撮合，供需直签、透明合规。您这边近期有算力租赁需求或机房空闲整机资源，随时发我型号与区域，我们快速为您匹配！"
  }
];

export function catalogHas(catalog, category, brand, line, model) {
  const models = catalog?.[category]?.[brand]?.[line];
  return Array.isArray(models) && models.includes(model);
}

export function upgradeRecordModel(record, catalog) {
  if (!record || !record.model || record.model === "其他") return;
  const category = record.category || "GPU";
  const brand = record.brand || "";
  if (catalogHas(catalog, category, brand, record.productLine, record.model)) return;
  const rename = MODEL_UPGRADE_RENAMES[brand]?.[record.model];
  if (rename) {
    const line = rename.productLine || record.productLine;
    if (catalogHas(catalog, category, brand, line, rename.model)) {
      record.productLine = line;
      record.model = rename.model;
      return;
    }
  }
  record.customModel = record.customModel || record.model;
  record.productLine = "其他";
  record.model = "其他";
}

export function renameSubstitutes(list, brand) {
  if (!Array.isArray(list)) return list;
  return list.map((name) => MODEL_UPGRADE_RENAMES[brand]?.[name]?.model || name);
}

// 升级字典：新默认为基；旧字典里「默认没有的品牌」（老板自定义）原样保留
export function upgradeCatalog(oldCatalog) {
  const merged = clone(DEFAULT_MODEL_CATALOG);
  for (const [category, brands] of Object.entries(oldCatalog || {})) {
    for (const [brand, lines] of Object.entries(brands || {})) {
      if (!merged[category]?.[brand]) {
        merged[category] = { ...(merged[category] || {}), [brand]: clone(lines) };
      }
    }
  }
  return merged;
}
