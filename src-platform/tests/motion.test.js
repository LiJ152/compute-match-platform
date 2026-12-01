import test from "node:test";
import assert from "node:assert/strict";
import {
  easeOutQuart,
  interpolateNumber,
  prefersReducedMotion,
  formatAnimatedNumber,
  isSuccessToastText
} from "../motion.js";

test("easeOutQuart 与 interpolateNumber 数值平滑插值且边界准确", () => {
  assert.equal(easeOutQuart(0), 0);
  assert.equal(easeOutQuart(1), 1);
  assert.ok(easeOutQuart(0.5) > 0.9);
  assert.equal(interpolateNumber(100, 200, 0), 100);
  assert.equal(interpolateNumber(100, 200, 1), 200);
  assert.equal(prefersReducedMotion(), false);
});

test("formatAnimatedNumber 与 isSuccessToastText 格式化与正向反馈识别准确", () => {
  assert.equal(formatAnimatedNumber(72000, "money0"), "¥72,000");
  assert.equal(formatAnimatedNumber(4439.7, "money2"), "¥4,439.70");
  assert.equal(formatAnimatedNumber(12, "int"), "12");
  assert.equal(isSuccessToastText("已复制今日战报"), true);
  assert.equal(isSuccessToastText("已标记到账"), true);
  assert.equal(isSuccessToastText("保存成功"), true);
  assert.equal(isSuccessToastText("请先填写客户名称"), false);
});
