import { dateToday } from "./templates.js";

export function wrapCanvasLines(ctx, text, maxWidth) {
  const result = [];
  for (const para of String(text || "").split(/\r?\n/)) {
    if (!para) {
      result.push("");
      continue;
    }
    let line = "";
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        result.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderXhsCoverCanvas(canvas, {
  template = "memo",
  theme = "paper",
  draft = {},
  today = dateToday()
} = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return false;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const W = 1080;
  const H = 1440;
  const palettes = {
    paper: { bg: "#F7F8FA", card: "#FFFFFF", border: "#E2E8F0", ink: "#0F172A", sub: "#475569", accent: "#134E5E", accentBg: "#EBF5F7", badgeInk: "#134E5E" },
    teal: { bg: "#0E262E", card: "#143540", border: "#245261", ink: "#F8FAFC", sub: "#B8D4DC", accent: "#5EEAD4", accentBg: "rgba(94, 234, 212, 0.14)", badgeInk: "#5EEAD4" },
    warm: { bg: "#FBF7F0", card: "#FFFDF9", border: "#EADFCC", ink: "#292118", sub: "#6E5E4E", accent: "#9A4B16", accentBg: "#F9ECE0", badgeInk: "#9A4B16" }
  };
  const p = palettes[theme] || palettes.paper;

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 36);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = p.border;
  ctx.stroke();

  const bullets = String(draft.bulletsText || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (template === "poster") {
    drawRoundedRect(ctx, 96, 98, W - 192, 92, 24);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = theme === "teal" ? "#0E262E" : "#FFFFFF";
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("算力整机排期速报", 136, 156);
    ctx.font = '600 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(today, 790, 155);

    ctx.fillStyle = p.ink;
    ctx.font = '900 80px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    const posterTitleLines = wrapCanvasLines(ctx, draft.coverTitle || "算力整机可排期", W - 216).slice(0, 3);
    let py = 320;
    for (const line of posterTitleLines) {
      ctx.fillText(line, 108, py);
      py += 104;
    }

    py += 16;
    drawRoundedRect(ctx, 108, py - 46, W - 216, 82, 18);
    ctx.fillStyle = p.accentBg;
    ctx.fill();
    ctx.fillStyle = p.badgeInk;
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText((draft.coverSubtitle || "供需直签 · 正规开票 · 支持实测").slice(0, 34), 138, py + 6);
    py += 92;

    const posterItems = bullets.slice(0, 4);
    const colW = (W - 244) / 2;
    const rowH = 200;
    for (let i = 0; i < posterItems.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = 108 + col * (colW + 28);
      const by = py + row * (rowH + 26);
      drawRoundedRect(ctx, bx, by, colW, rowH, 24);
      ctx.fillStyle = theme === "teal" ? "rgba(255,255,255,0.06)" : p.bg;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = p.border;
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.font = '800 26px "Noto Sans SC", sans-serif';
      ctx.fillText(`重点 0${i + 1}`, bx + 32, by + 56);

      ctx.fillStyle = p.ink;
      ctx.font = '700 34px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      const lines = wrapCanvasLines(ctx, posterItems[i], colW - 64).slice(0, 2);
      let ly = by + 114;
      for (const l of lines) {
        ctx.fillText(l, bx + 32, ly);
        ly += 48;
      }
    }

    ctx.fillStyle = p.sub;
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("供需直签 · 正规开票 · 实时核实排期，欢迎评论区交流配置", 108, H - 108);
    return true;
  }

  if (template === "memo") {
    ctx.fillStyle = p.accent;
    ctx.font = '600 32px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("‹ 算力排期备忘录", 108, 146);
    ctx.fillStyle = p.sub;
    ctx.font = '400 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${today} 实时整理`, 750, 144);

    ctx.beginPath();
    ctx.moveTo(104, 182);
    ctx.lineTo(W - 104, 182);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (template === "compare" || template === "weekly_quote" || template === "cloud_vs_monthly" || template === "voucher_pitfall") {
    const headerMeta = {
      compare: { pill: "租机口径对比核对表", right: `${today} 避坑清单`, col1: "核对项", col2: "真实口径与实测建议" },
      weekly_quote: { pill: "本周算力真实行情表", right: `${today} 实盘参考`, col1: "卡型/档位", col2: "含税包电口径与选型参考" },
      cloud_vs_monthly: { pill: "公有云 vs 整机包月算账表", right: `${today} 省钱对比`, col1: "对比项", col2: "真实长跑成本与交付差异" },
      voucher_pitfall: { pill: "算力券核销 5 大避坑清单", right: `${today} 落地指南`, col1: "关键步骤", col2: "核销过关实操提醒" }
    }[template];
    drawRoundedRect(ctx, 104, 112, 376, 56, 28);
    ctx.fillStyle = p.accentBg;
    ctx.fill();
    ctx.fillStyle = p.badgeInk;
    ctx.font = '700 28px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(headerMeta.pill, 132, 150);

    ctx.fillStyle = p.sub;
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(headerMeta.right, 725, 148);
  } else {
    drawRoundedRect(ctx, 104, 112, 310, 56, 28);
    ctx.fillStyle = p.accentBg;
    ctx.fill();
    ctx.fillStyle = p.badgeInk;
    ctx.font = '700 28px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("算力真实成本拆解表", 132, 150);

    ctx.fillStyle = p.sub;
    ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(today, 820, 148);
  }

  ctx.fillStyle = p.ink;
  ctx.font = '800 66px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  const titleLines = wrapCanvasLines(ctx, draft.coverTitle || "算力租机实测参考", W - 216).slice(0, 3);
  let y = 285;
  for (const line of titleLines) {
    ctx.fillText(line, 108, y);
    y += 88;
  }

  y += 10;
  drawRoundedRect(ctx, 108, y - 42, W - 216, 72, 16);
  ctx.fillStyle = p.accentBg;
  ctx.fill();
  ctx.fillStyle = p.badgeInk;
  ctx.font = '600 30px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  const subText = (draft.coverSubtitle || "一线机房直连 · 含税专票 · 支持远程实测").slice(0, 36);
  ctx.fillText(subText, 134, y + 6);
  y += 88;

  if (template === "compare" || template === "weekly_quote" || template === "cloud_vs_monthly" || template === "voucher_pitfall") {
    const colLabels = {
      compare: ["核对项", "真实口径与实测建议"],
      weekly_quote: ["卡型/档位", "含税包电口径与选型参考"],
      cloud_vs_monthly: ["对比项", "真实长跑成本与交付差异"],
      voucher_pitfall: ["避坑项", "算力券核销落地要点"]
    }[template];
    drawRoundedRect(ctx, 108, y, W - 216, 60, 14);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = theme === "teal" ? "#0E262E" : "#FFFFFF";
    ctx.font = '700 26px "Noto Sans SC", sans-serif';
    ctx.fillText(colLabels[0], 142, y + 39);
    ctx.fillText(colLabels[1], 376, y + 39);
    y += 76;

    for (let i = 0; i < bullets.length; i++) {
      const raw = bullets[i];
      const sepIdx = raw.search(/[：:]/);
      const leftLabel = sepIdx > 0 && sepIdx <= 8 ? raw.slice(0, sepIdx) : `要点 ${i + 1}`;
      const rightText = sepIdx > 0 && sepIdx <= 8 ? raw.slice(sepIdx + 1).trim() : raw;
      const itemLines = wrapCanvasLines(ctx, rightText, W - 520).slice(0, 2);
      const boxH = Math.max(102, itemLines.length * 44 + 42);

      drawRoundedRect(ctx, 108, y, W - 216, boxH, 16);
      ctx.fillStyle = i % 2 === 0
        ? (theme === "teal" ? "rgba(255,255,255,0.06)" : p.bg)
        : p.card;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = p.border;
      ctx.stroke();

      ctx.fillStyle = p.badgeInk;
      ctx.font = '700 30px "Noto Sans SC", sans-serif';
      ctx.fillText(leftLabel, 138, y + boxH / 2 + 11);

      ctx.beginPath();
      ctx.moveTo(348, y + 20);
      ctx.lineTo(348, y + boxH - 20);
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.ink;
      ctx.font = '600 31px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      let ly = y + (itemLines.length === 1 ? boxH / 2 + 11 : 48);
      for (const line of itemLines) {
        ctx.fillText(line, 376, ly);
        ly += 44;
      }
      y += boxH + 18;
      if (y > H - 210) break;
    }
  } else {
    for (let i = 0; i < bullets.length; i++) {
      const itemLines = wrapCanvasLines(ctx, bullets[i], W - 310).slice(0, 2);
      const boxH = Math.max(108, itemLines.length * 46 + 48);
      drawRoundedRect(ctx, 108, y, W - 216, boxH, 20);
      ctx.fillStyle = theme === "teal" ? "rgba(255,255,255,0.05)" : p.bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = p.border;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(154, y + boxH / 2, 22, 0, Math.PI * 2);
      ctx.fillStyle = p.accent;
      ctx.fill();
      ctx.fillStyle = theme === "teal" ? "#0E262E" : "#FFFFFF";
      ctx.font = '700 24px "Noto Sans SC", sans-serif';
      ctx.fillText(String(i + 1), 147, y + boxH / 2 + 9);

      ctx.fillStyle = p.ink;
      ctx.font = '600 33px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      let ly = y + (itemLines.length === 1 ? boxH / 2 + 12 : 52);
      for (const line of itemLines) {
        ctx.fillText(line, 198, ly);
        ly += 46;
      }
      y += boxH + 24;
      if (y > H - 220) break;
    }
  }

  ctx.fillStyle = p.sub;
  ctx.font = '500 26px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText("供需直签 · 正规开票 · 实时核实排期，具体按租期配置沟通", 108, H - 108);
  return true;
}

/**
 * 3 秒生成《买家专属脱敏机房对比图》（供热回信客户快速发图对比，严禁泄露机房真名、底价与违禁词）
 */
export function renderBuyerCompareCardCanvas(canvas, {
  buyerName = "贵团队",
  modelText = "GPU 八卡整机",
  options = [],
  today = dateToday()
} = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return false;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const W = 1080;
  const H = 920;
  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = "#F4F7FA";
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 28);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#D5E2EC";
  ctx.stroke();

  drawRoundedRect(ctx, 76, 76, W - 152, 122, 20);
  ctx.fillStyle = "#15404E";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 38px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`${String(buyerName || "贵团队").slice(0, 14)} · 算力节点脱敏对比表`, 110, 134);
  ctx.fillStyle = "#B8DCE4";
  ctx.font = '500 24px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`意向卡型：${String(modelText || "GPU整机").slice(0, 26)}   ｜   整理日期：${today}`, 110, 174);

  const safeOptions = (Array.isArray(options) && options.length ? options : [
    { regionNode: "一线智算节点 A", model: modelText, network: "IB / RoCE 高速互联", invoicePower: "含税专票 · 包电", trialText: "支持远程压测", rangePrice: "按租期一单一议" },
    { regionNode: "一线智算节点 B", model: modelText, network: "裸金属独享互联", invoicePower: "正规专票 · 透明列明", trialText: "支持验机确认", rangePrice: "按租期一单一议" }
  ]).slice(0, 3);

  let y = 232;
  const colX = [100, 305, 555, 795];
  drawRoundedRect(ctx, 76, y, W - 152, 54, 12);
  ctx.fillStyle = "#EAF3F6";
  ctx.fill();
  ctx.fillStyle = "#15404E";
  ctx.font = '700 24px "Noto Sans SC", sans-serif';
  ctx.fillText("脱敏节点", colX[0], y + 35);
  ctx.fillText("卡型与互联", colX[1], y + 35);
  ctx.fillText("开票 / 试机口径", colX[2], y + 35);
  ctx.fillText("参考区间价", colX[3], y + 35);
  y += 70;

  for (let i = 0; i < safeOptions.length; i++) {
    const opt = safeOptions[i];
    const rowH = 152;
    drawRoundedRect(ctx, 76, y, W - 152, rowH, 16);
    ctx.fillStyle = i % 2 === 0 ? "#F9FBFD" : "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#DCE7F0";
    ctx.stroke();

    ctx.fillStyle = "#0F172A";
    ctx.font = '700 28px "Noto Sans SC", sans-serif';
    ctx.fillText(`方案 ${i + 1}`, colX[0], y + 54);
    ctx.fillStyle = "#334155";
    ctx.font = '500 23px "Noto Sans SC", sans-serif';
    ctx.fillText(String(opt.regionNode || "一线节点").slice(0, 10), colX[0], y + 96);

    ctx.fillStyle = "#0F172A";
    ctx.font = '700 25px "Noto Sans SC", sans-serif';
    ctx.fillText(String(opt.model || modelText).slice(0, 14), colX[1], y + 54);
    ctx.fillStyle = "#475569";
    ctx.font = '500 22px "Noto Sans SC", sans-serif';
    ctx.fillText(String(opt.network || "高速多卡互联").slice(0, 14), colX[1], y + 96);

    ctx.fillStyle = "#0F6E51";
    ctx.font = '600 23px "Noto Sans SC", sans-serif';
    ctx.fillText(String(opt.invoicePower || "含税专票包电").slice(0, 13), colX[2], y + 54);
    ctx.fillStyle = "#475569";
    ctx.font = '500 22px "Noto Sans SC", sans-serif';
    ctx.fillText(String(opt.trialText || "支持远程实测").slice(0, 13), colX[2], y + 96);

    ctx.fillStyle = "#9A4B16";
    ctx.font = '800 24px "Noto Sans SC", sans-serif';
    const priceLines = wrapCanvasLines(ctx, String(opt.rangePrice || "一单一议"), 200).slice(0, 2);
    priceLines.forEach((pl, pi) => ctx.fillText(pl, colX[3], y + 58 + pi * 36));

    y += rowH + 16;
  }

  ctx.fillStyle = "#64748B";
  ctx.font = '500 22px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText("说明：以上为供需直签脱敏对比参考，实际排期与含税报价按租期及压测验收结果书面确认。", 88, H - 80);
  return true;
}
