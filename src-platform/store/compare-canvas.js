// 多节点货源对比 & 算力装机多方案对比 · 1080px 微信高清脱敏长图原生 Canvas 渲染器
// 铁律：严禁泄露机房真名、供应商名称、原始拿货底价与 5 个红线违禁词

const FORBIDDEN_WORDS_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/g;

export function cleanPosterText(raw = "") {
  return String(raw || "")
    .replace(FORBIDDEN_WORDS_RE, "按排期核实")
    .replace(/\s+/g, " ")
    .trim();
}

export function desensitizeRegionLabel(region) {
  const text = typeof region === "string"
    ? region
    : [region?.province, region?.city, region?.area].filter(Boolean).join("");
  if (!text) return "主流合规节点";
  if (/北京|天津|河北|廊坊|张家口|怀来|内蒙|乌兰察布|呼和浩特|山西|大同/.test(text)) return "华北节点";
  if (/上海|江苏|苏州|无锡|昆山|南京|浙江|杭州|宁波|安徽|芜湖|合肥|福建|山东/.test(text)) return "华东节点";
  if (/广东|深圳|广州|东莞|韶关|佛山|香港|广西|海南/.test(text)) return "华南节点";
  if (/四川|成都|重庆|贵州|贵阳|贵安|云南/.test(text)) return "西南节点";
  if (/宁夏|中卫|甘肃|庆阳|青海|新疆|陕西|西安/.test(text)) return "西北节点";
  if (/湖北|武汉|湖南|长沙|河南|郑州|江西/.test(text)) return "华中节点";
  return "合规智算节点";
}

function getLatestResourceQuote(resource = {}) {
  const quotes = [...(resource.quotes || [])].reverse();
  return quotes.find((q) => q && !q.supersededAt && q.status !== "已被新版本取代") || quotes[0] || null;
}

export function formatDesensitizedCustomerQuote(resource = {}) {
  const q = getLatestResourceQuote(resource);
  const base = Number(q?.amount || resource.unitPrice || 0);
  if (!Number.isFinite(base) || base <= 0) return "按租期与卡数现核实价";
  const unit = String(q?.unit || "元 / 台 / 月").replace(/\s+/g, "");
  // 严格不暴露拿货底价，按 8%~15% 对客区间价展示
  const low = base * 1.08;
  const high = base * 1.15;
  if (unit.includes("小时") || base < 100) {
    return `约 ¥${low.toFixed(1)}~${high.toFixed(1)}/${unit.replace(/^元\//, "")}`;
  }
  if (low >= 10000) {
    return `约 ¥${(low / 10000).toFixed(1)}~${(high / 10000).toFixed(1)}万/${unit.replace(/^元\//, "")}`;
  }
  return `约 ¥${Math.round(low / 100) * 100}~${Math.round(high / 100) * 100}/${unit.replace(/^元\//, "")}`;
}

/**
 * 将勾选的 2~4 批货源转换为 100% 脱敏的多节点对比数据（纯函数，便于单测验证 0 泄密）
 */
export function buildDesensitizedNodeCompareSpec(resources = []) {
  const list = (Array.isArray(resources) ? resources : []).slice(0, 4);
  const labels = ["方案 A", "方案 B", "方案 C", "方案 D"];
  const columns = list.map((r, idx) => {
    const region = desensitizeRegionLabel(r.region);
    const q = getLatestResourceQuote(r);
    const model = cleanPosterText(r.modelText || r.model || r.customModel || "多卡整机");
    const cards = Number(r.cardsPerMachine || 8);
    const machines = Number(r.rentableMachines || 0);
    const network = cleanPosterText(
      r.clusterNetwork && r.clusterNetwork !== "待确认"
        ? r.clusterNetwork.split("（")[0]
        : (r.machineSpec?.bandwidth || "高速组网可按需核实")
    );
    const delivery = cleanPosterText(r.deliveryMode || "按排期交付");
    const invoice = cleanPosterText(q?.invoiceType && q.invoiceType !== "待补" ? `${q.invoiceType}` : "支持正规专票");
    const elec = r.feeInclusions?.electricityIncluded ? "含基础电费" : "电费口径按合同单列";
    const trial = r.trialSupported ? "支持先远程测吞吐" : "支持看配置验收";
    const visit = r.siteVisitAllowed ? "可预约看机" : "线上实测验收";
    return {
      code: labels[idx] || `方案 ${idx + 1}`,
      region,
      model,
      scale: `${machines > 0 ? `${machines} 台可用` : "按排期核量"} · ${cards}卡/台`,
      network,
      delivery,
      invoiceAndElec: `${invoice} · ${elec}`,
      trialAndVisit: `${trial} / ${visit}`,
      priceRange: formatDesensitizedCustomerQuote(r),
      validNote: q?.validUntil ? `参考期至 ${q.validUntil}` : "以签约当日实时核价为准"
    };
  });

  return {
    title: "多节点算力方案对比单",
    subtitle: "供需直签 · 正规含税专票 · 均支持先跑业务脚本实测后再签约",
    columns,
    rows: [
      { label: "算力大区", values: columns.map((c) => c.region) },
      { label: "显卡规格", values: columns.map((c) => c.model) },
      { label: "可配规模", values: columns.map((c) => c.scale) },
      { label: "互联组网", values: columns.map((c) => c.network) },
      { label: "交付节奏", values: columns.map((c) => c.delivery) },
      { label: "票电口径", values: columns.map((c) => c.invoiceAndElec) },
      { label: "测试保障", values: columns.map((c) => c.trialAndVisit) },
      { label: "参考区间", values: columns.map((c) => c.priceRange), highlight: true }
    ],
    footerNote: "注：以上为当前市场参考区间，具体实价随租期与卡数阶梯优惠；如需安排远程试机请告知预计卡数与起租时间。"
  };
}

/**
 * 将装机库对比篮 2~3 套方案转换为脱敏微信对比长图数据
 */
export function buildRigBasketCompareSpec(basket = []) {
  const list = (Array.isArray(basket) ? basket : []).slice(0, 3);
  const labels = ["方案 A", "方案 B", "方案 C"];
  const columns = list.map((item, idx) => ({
    code: labels[idx] || `方案 ${idx + 1}`,
    region: cleanPosterText(item.sceneName || item.tag || "推荐配置"),
    model: cleanPosterText(item.modelLabel || item.label || item.name || "多卡整机"),
    vram: cleanPosterText(item.vramText || (item.totalVramGb ? `${item.totalVramGb} GB 总显存` : "大显存集群")),
    scale: cleanPosterText(item.scaleText || `${item.machineCount || 1} 台 × ${item.cardsPerMachine || 8} 卡`),
    power: cleanPosterText(item.powerText || (item.totalPowerKw ? `约 ${item.totalPowerKw} kW` : "按标准高密机柜配电")),
    network: cleanPosterText(item.networkText || "高速互联"),
    fitNote: cleanPosterText(item.fitText || "支持主流大模型微调与并发推理"),
    priceRange: cleanPosterText(item.monthlyBudgetText || item.priceText || "按卡数与租期核实价")
  }));

  return {
    title: "算力装机多方案选型对比",
    subtitle: "显存、功耗与月租预算一图看清 · 支持远程试机压测后拍板",
    columns,
    rows: [
      { label: "核心型号", values: columns.map((c) => c.model) },
      { label: "集群规模", values: columns.map((c) => c.scale) },
      { label: "总显存容量", values: columns.map((c) => c.vram) },
      { label: "网络互联", values: columns.map((c) => c.network) },
      { label: "功耗参考", values: columns.map((c) => c.power) },
      { label: "适配场景", values: columns.map((c) => c.fitNote) },
      { label: "参考月预算", values: columns.map((c) => c.priceRange), highlight: true }
    ],
    footerNote: "注：具体配置可按业务显存与吞吐目标微调，均开具正规含税专票，欢迎发模型参数免费出实测建议。"
  };
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(cleanPosterText(text));
  const lines = [];
  let current = "";
  let truncated = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        truncated = true;
        current = "";
        break;
      }
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  // 防止标点符号（如孤立句号/逗号）落在新行行首
  for (let i = lines.length - 1; i > 0; i--) {
    if (/^[。，、；：！？）】》.,;:!?)}\]]+$/.test(lines[i])) {
      lines[i - 1] += lines[i];
      lines.splice(i, 1);
    }
  }
  if (truncated && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 2 ? `${last.slice(0, -1)}…` : `${last}…`;
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * 渲染 1080px 宽微信高清对比长图到给定 Canvas
 */
export function renderComparePosterCanvas(canvas, spec) {
  if (!canvas || !spec || !Array.isArray(spec.columns) || !spec.columns.length) return;
  const W = 1080;
  const PAD = 48;
  const HEADER_H = 198;
  const COL_HEAD_H = 104;
  const ROW_H = 104;
  const FOOTER_H = 124;
  const rows = Array.isArray(spec.rows) ? spec.rows : [];
  const H = HEADER_H + 36 + COL_HEAD_H + rows.length * ROW_H + FOOTER_H + 40;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 背景底色
  ctx.fillStyle = "#F3F7F9";
  ctx.fillRect(0, 0, W, H);

  // 顶部深墨青商务页头
  const grad = ctx.createLinearGradient(0, 0, W, HEADER_H);
  grad.addColorStop(0, "#0F3845");
  grad.addColorStop(1, "#1D5E70");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HEADER_H);

  // 顶部装饰细亮条
  ctx.fillStyle = "#5EEAD4";
  ctx.fillRect(PAD, 42, 56, 5);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 42px "Segoe UI Variable Display", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(cleanPosterText(spec.title || "算力方案对比单"), PAD, 106);

  ctx.fillStyle = "rgba(255,255,255,0.84)";
  ctx.font = '400 22px "Segoe UI Variable", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(cleanPosterText(spec.subtitle || ""), PAD, 148);

  // 右上日期徽标
  const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const badgeText = `参考日期 ${todayStr}`;
  ctx.font = '600 20px "Segoe UI Variable", "Noto Sans SC", sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 32;
  drawRoundedRect(ctx, W - PAD - badgeW, 44, badgeW, 38, 19);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fill();
  ctx.fillStyle = "#E2F7F5";
  ctx.fillText(badgeText, W - PAD - badgeW + 16, 70);

  // 主对比卡片容器
  const cardX = PAD;
  const cardY = HEADER_H + 28;
  const cardW = W - PAD * 2;
  const cardH = COL_HEAD_H + rows.length * ROW_H;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#D4E3EB";
  ctx.lineWidth = 2;
  ctx.stroke();

  const labelColW = 180;
  const colCount = spec.columns.length;
  const valueColW = (cardW - labelColW) / colCount;

  // 列头区
  drawRoundedRect(ctx, cardX, cardY, cardW, COL_HEAD_H, 18);
  ctx.fillStyle = "#EEF6F9";
  ctx.fill();
  ctx.fillStyle = "#EEF6F9";
  ctx.fillRect(cardX, cardY + COL_HEAD_H - 18, cardW, 18);

  ctx.fillStyle = "#475569";
  ctx.font = '700 22px "Segoe UI Variable", "Noto Sans SC", sans-serif';
  ctx.fillText("对比维度", cardX + 24, cardY + 60);

  spec.columns.forEach((col, idx) => {
    const cx = cardX + labelColW + idx * valueColW;
    // 竖分隔线
    ctx.strokeStyle = "#DCE8EE";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cardY);
    ctx.lineTo(cx, cardY + cardH);
    ctx.stroke();

    // 方案胶囊
    drawRoundedRect(ctx, cx + 18, cardY + 18, 96, 30, 15);
    ctx.fillStyle = idx === 0 ? "#164E5F" : "#E1EFF4";
    ctx.fill();
    ctx.fillStyle = idx === 0 ? "#FFFFFF" : "#134E5E";
    ctx.font = '700 18px "Segoe UI Variable", "Noto Sans SC", sans-serif';
    ctx.fillText(col.code, cx + 36, cardY + 39);

    ctx.fillStyle = "#0F172A";
    ctx.font = '700 22px "Segoe UI Variable", "Noto Sans SC", sans-serif';
    const subLines = wrapTextLines(ctx, col.region || col.model, valueColW - 36, 1);
    ctx.fillText(subLines[0] || "", cx + 18, cardY + 82);
  });

  // 各对比行
  rows.forEach((row, rIdx) => {
    const ry = cardY + COL_HEAD_H + rIdx * ROW_H;
    if (row.highlight) {
      ctx.fillStyle = "#ECFDF5";
      ctx.fillRect(cardX + 1, ry, cardW - 2, ROW_H);
    } else if (rIdx % 2 === 1) {
      ctx.fillStyle = "#F9FBFD";
      ctx.fillRect(cardX + 1, ry, cardW - 2, ROW_H);
    }

    // 顶分隔线
    ctx.strokeStyle = "#E4EDF2";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX, ry);
    ctx.lineTo(cardX + cardW, ry);
    ctx.stroke();

    // 行标题
    ctx.fillStyle = row.highlight ? "#065F46" : "#475569";
    ctx.font = '700 22px "Segoe UI Variable", "Noto Sans SC", sans-serif';
    ctx.fillText(row.label, cardX + 24, ry + 60);

    // 各列值
    (row.values || []).forEach((val, cIdx) => {
      const cx = cardX + labelColW + cIdx * valueColW;
      ctx.fillStyle = row.highlight ? "#047857" : "#0F172A";
      ctx.font = row.highlight
        ? '700 21px "Segoe UI Variable", "Noto Sans SC", sans-serif'
        : '500 20px "Segoe UI Variable", "Noto Sans SC", sans-serif';
      const lines = wrapTextLines(ctx, val, valueColW - 34, 3);
      const startY = lines.length === 1 ? ry + 60 : lines.length === 2 ? ry + 45 : ry + 32;
      lines.forEach((ln, li) => {
        ctx.fillText(ln, cx + 18, startY + li * 27);
      });
    });
  });

  // 底部合规说明
  const footY = cardY + cardH + 38;
  ctx.fillStyle = "#475569";
  ctx.font = '400 20px "Segoe UI Variable", "Noto Sans SC", sans-serif';
  const footLines = wrapTextLines(ctx, spec.footerNote || "", W - PAD * 2, 3);
  footLines.forEach((ln, idx) => {
    ctx.fillText(ln, PAD, footY + idx * 30);
  });
}
