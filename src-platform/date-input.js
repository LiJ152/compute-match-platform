// 日期智能解析、快捷推算与中文日历网格生成（纯函数）

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatIsoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isValidYmd(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

export function parseIsoDate(iso) {
  const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!isValidYmd(y, mo, d)) return null;
  return new Date(y, mo - 1, d);
}

export function addDaysToIso(baseIso, days) {
  const base = parseIsoDate(baseIso) || new Date();
  const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Number(days || 0));
  return formatIsoDate(dt);
}

export function addMonthsToIso(baseIso, months) {
  const base = parseIsoDate(baseIso) || new Date();
  const targetMonthIndex = base.getMonth() + Number(months || 0);
  const firstOfTarget = new Date(base.getFullYear(), targetMonthIndex, 1);
  const lastDayOfTarget = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  const day = Math.min(base.getDate(), lastDayOfTarget);
  return formatIsoDate(new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), day));
}

export function getNextMondayIso(now = new Date()) {
  const day = now.getDay();
  const offset = day === 0 ? 1 : (8 - day);
  return addDaysToIso(formatIsoDate(now), offset);
}

export function getNextMonthFirstIso(now = new Date()) {
  return formatIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
}

/**
 * 容错解析各种日常手打日期格式，合法则返回 YYYY-MM-DD，空串返回 ""，非法返回 null
 */
export function parseFlexibleDateInput(raw, now = new Date()) {
  const text = String(raw ?? "").trim();
  if (!text) return "";

  const todayIso = formatIsoDate(now);
  const lower = text.replace(/\s+/g, "");

  if (/^(今天|今日)$/.test(lower)) return todayIso;
  if (/^(明天|明日)$/.test(lower)) return addDaysToIso(todayIso, 1);
  if (/^后天$/.test(lower)) return addDaysToIso(todayIso, 2);
  if (/^昨天$/.test(lower)) return addDaysToIso(todayIso, -1);
  if (/^下周一$/.test(lower)) return getNextMondayIso(now);

  const relMatch = lower.match(/^([+-]?)(\d{1,3})天([前后])?$/);
  if (relMatch) {
    const num = Number(relMatch[2]);
    if (relMatch[3] === "前" || relMatch[1] === "-") return addDaysToIso(todayIso, -num);
    return addDaysToIso(todayIso, num);
  }
  const plusOnly = lower.match(/^\+(\d{1,3})$/);
  if (plusOnly) return addDaysToIso(todayIso, Number(plusOnly[1]));

  const ymdFull = lower.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})[日号]?$/);
  if (ymdFull) {
    const y = Number(ymdFull[1]);
    const mo = Number(ymdFull[2]);
    const d = Number(ymdFull[3]);
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  const ymdCompact = lower.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (ymdCompact) {
    const y = Number(ymdCompact[1]);
    const mo = Number(ymdCompact[2]);
    const d = Number(ymdCompact[3]);
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  const mdSplit = lower.match(/^(\d{1,2})[-/.月](\d{1,2})[日号]?$/);
  if (mdSplit) {
    const y = now.getFullYear();
    const mo = Number(mdSplit[1]);
    const d = Number(mdSplit[2]);
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  const mdCompact = lower.match(/^(\d{2})(\d{2})$/);
  if (mdCompact) {
    const y = now.getFullYear();
    const mo = Number(mdCompact[1]);
    const d = Number(mdCompact[2]);
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  return null;
}

/**
 * 生成以周一为首列的 42 格中文月历数组
 */
export function buildCalendarCells(year, month, todayIso = formatIsoDate(new Date())) {
  const firstDay = new Date(year, month - 1, 1);
  const weekdayMon0 = (firstDay.getDay() + 6) % 7; // 0 = 周一, 6 = 周日
  const start = new Date(year, month - 1, 1 - weekdayMon0);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = formatIsoDate(dt);
    cells.push({
      iso,
      day: dt.getDate(),
      inMonth: dt.getMonth() === month - 1 && dt.getFullYear() === year,
      isToday: iso === todayIso
    });
  }
  return cells;
}

export function getDatePresets(presetType = "followup", now = new Date()) {
  const todayIso = formatIsoDate(now);
  if (presetType === "validity") {
    return [
      { label: "今天", iso: todayIso },
      { label: "+7天", iso: addDaysToIso(todayIso, 7) },
      { label: "+15天", iso: addDaysToIso(todayIso, 15) },
      { label: "+30天", iso: addDaysToIso(todayIso, 30) }
    ];
  }
  if (presetType === "lease") {
    return [
      { label: "今天", iso: todayIso },
      { label: "下月1日", iso: getNextMonthFirstIso(now) },
      { label: "+3个月", iso: addMonthsToIso(todayIso, 3) },
      { label: "+6个月", iso: addMonthsToIso(todayIso, 6) },
      { label: "+1年", iso: addMonthsToIso(todayIso, 12) }
    ];
  }
  if (presetType === "record") {
    return [
      { label: "今天", iso: todayIso },
      { label: "昨天", iso: addDaysToIso(todayIso, -1) },
      { label: "3天前", iso: addDaysToIso(todayIso, -3) },
      { label: "7天前", iso: addDaysToIso(todayIso, -7) }
    ];
  }
  return [
    { label: "今天", iso: todayIso },
    { label: "明天", iso: addDaysToIso(todayIso, 1) },
    { label: "3天后", iso: addDaysToIso(todayIso, 3) },
    { label: "7天后", iso: addDaysToIso(todayIso, 7) },
    { label: "下周一", iso: getNextMondayIso(now) }
  ];
}
