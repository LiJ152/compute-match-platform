import test from "node:test";
import assert from "node:assert/strict";
import {
  formatIsoDate,
  addDaysToIso,
  addMonthsToIso,
  getNextMondayIso,
  parseFlexibleDateInput,
  buildCalendarCells,
  getDatePresets
} from "../date-input.js";
import {
  HOT_MODEL_CHIPS,
  inferCardsFromModelText,
  applyCardCountToModelText,
  searchSpecModels,
  formatSpecModelText
} from "../model-picker.js";
import { DEFAULT_SPEC_BENCHMARKS } from "../store/spec-kb.js";

test("parseFlexibleDateInput 支持手打简写、紧凑数字与中文口语并拦截非法日期", () => {
  const fixedNow = new Date(2026, 11, 1); // 2026-12-01 周二
  assert.equal(parseFlexibleDateInput("", fixedNow), "");
  assert.equal(parseFlexibleDateInput("20261205", fixedNow), "2026-12-05");
  assert.equal(parseFlexibleDateInput("2026/12/5", fixedNow), "2026-12-05");
  assert.equal(parseFlexibleDateInput("12-5", fixedNow), "2026-12-05");
  assert.equal(parseFlexibleDateInput("12.5", fixedNow), "2026-12-05");
  assert.equal(parseFlexibleDateInput("12月5日", fixedNow), "2026-12-05");
  assert.equal(parseFlexibleDateInput("今天", fixedNow), "2026-12-01");
  assert.equal(parseFlexibleDateInput("明天", fixedNow), "2026-12-02");
  assert.equal(parseFlexibleDateInput("+7天", fixedNow), "2026-12-08");
  assert.equal(parseFlexibleDateInput("下周一", fixedNow), "2026-12-07");

  assert.equal(parseFlexibleDateInput("2004/月/日", fixedNow), null);
  assert.equal(parseFlexibleDateInput("2026-02-30", fixedNow), null);
  assert.equal(parseFlexibleDateInput("99-99", fixedNow), null);
});

test("addMonthsToIso 月末防溢出且 buildCalendarCells 生成 42 格周一首列日历", () => {
  assert.equal(addMonthsToIso("2026-01-31", 1), "2026-02-28");
  assert.equal(addDaysToIso("2026-12-30", 3), "2027-01-02");
  assert.equal(getNextMondayIso(new Date(2026, 11, 1)), "2026-12-07");

  const cells = buildCalendarCells(2026, 12, "2026-12-01");
  assert.equal(cells.length, 42);
  assert.equal(cells[0].iso, "2026-11-30"); // 2026-12-01 是周二，首列周一为 11-30
  assert.equal(cells[1].iso, "2026-12-01");
  assert.equal(cells[1].isToday, true);
  assert.equal(cells[1].inMonth, true);

  const presets = getDatePresets("validity", new Date(2026, 11, 1));
  assert.deepEqual(presets.map((p) => p.label), ["今天", "+7天", "+15天", "+30天"]);
  assert.equal(presets[1].iso, "2026-12-08");
  assert.equal(formatIsoDate(new Date(2026, 11, 1)), "2026-12-01");
});

test("model-picker 支持 38 款机型搜索、品牌别名与卡数无缝切换", () => {
  assert.equal(HOT_MODEL_CHIPS.length, 7);
  assert.equal(DEFAULT_SPEC_BENCHMARKS.length >= 38, true);

  const nv = searchSpecModels(DEFAULT_SPEC_BENCHMARKS, "英伟达", "全部");
  assert.ok(nv.length >= 15);
  const h200 = searchSpecModels(DEFAULT_SPEC_BENCHMARKS, "h200", "NVIDIA");
  assert.ok(h200.length >= 1);
  assert.equal(formatSpecModelText(h200[0], 8), "H200 SXM 141G 8卡");

  const npu = searchSpecModels(DEFAULT_SPEC_BENCHMARKS, "910b", "华为昇腾");
  assert.ok(npu.length >= 1);
  assert.ok(formatSpecModelText(npu[0], 8).includes("昇腾"));

  assert.equal(inferCardsFromModelText("RTX 4090 4卡"), 4);
  assert.equal(inferCardsFromModelText("H200 单卡"), 1);
  assert.equal(applyCardCountToModelText("H200 SXM 141G 8卡", 4), "H200 SXM 141G 4卡");
  assert.equal(applyCardCountToModelText("H200 SXM 141G 4卡", 1), "H200 SXM 141G 单卡");
  assert.equal(applyCardCountToModelText("B200", 8), "B200 8卡");
});
