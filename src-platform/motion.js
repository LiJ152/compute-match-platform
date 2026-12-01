// 轻量微动效与数字滚动纯函数工具

export function easeOutQuart(t) {
  const x = Math.min(1, Math.max(0, Number(t) || 0));
  return 1 - Math.pow(1 - x, 4);
}

export function interpolateNumber(from, to, progress) {
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  return a + (b - a) * easeOutQuart(progress);
}

export function prefersReducedMotion() {
  try {
    return Boolean(globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

export function formatAnimatedNumber(value, format = "int") {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  if (format === "money2") {
    return "¥" + num.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (format === "money0") {
    return "¥" + Math.round(num).toLocaleString("zh-CN", { maximumFractionDigits: 0 });
  }
  return Math.round(num).toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}

export function isSuccessToastText(text) {
  return /(已复制|已保存|已到账|已结清|已标记|已同步|已入库|已推进|已更新|已发送|已生成|已建|已改|完成|通过|成功)/.test(
    String(text || "")
  );
}
