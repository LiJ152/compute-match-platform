import test from "node:test";
import assert from "node:assert/strict";
import { calculateProfit, DEFAULT_TAX_CONFIG } from "../calculations.js";

test("calculates the v2.1 §5.4 example exactly in cents", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, priceMode: "含税", taxRate: 6 },
    intermediaries: [
      { amount: 3180, priceMode: "含税", taxRate: 6, invoiceType: "专票", payer: "平台" },
      { amount: 1000, priceMode: "含税", taxRate: 0, invoiceType: "无票", payer: "平台", taxBearer: "平台", pointRate: 3 }
    ],
    taxConfig: {
      ...DEFAULT_TAX_CONFIG,
      additionalRate: 12,
      stampRate: 0,
      incomeTaxRate: 25,
      taxpayerType: "一般纳税人"
    }
  });

  assert.equal(result.serviceFeeNetCents, 1_000_000);
  assert.equal(result.outputVatCents, 60_000);
  assert.equal(result.deductibleInputVatCents, 18_000);
  assert.equal(result.vatPayableCents, 42_000);
  assert.equal(result.surchargeCents, 5_040);
  assert.equal(result.intermediaryCostsCents, 403_000);
  assert.equal(result.grossProfitCents, 591_960);
  assert.equal(result.incomeTaxCents, 147_990);
  assert.equal(result.netIncomeCents, 443_970);
  assert.equal(result.netIncomeAmount, 4439.7);
  assert.ok(Math.abs(result.netMarginPercent - 41.88396226415095) < 1e-10);
  assert.equal(result.netIncome, 4439.7);
  assert.ok(Math.abs(result.netProfitMargin - 0.4188396226415095) < 1e-10);
});

test("treats input VAT as non-deductible for small-scale taxpayers", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [
      { amount: 3180, taxRate: 6, invoiceType: "专票", payer: "平台" }
    ],
    taxConfig: { ...DEFAULT_TAX_CONFIG, taxpayerType: "小规模纳税人", incomeTaxRate: 0, additionalRate: 0 }
  });

  assert.equal(result.deductibleInputVatCents, 0);
  assert.equal(result.vatPayableCents, 60_000);
  assert.equal(result.intermediaryCostsCents, 318_000);
});

test("supports zero intermediaries and excludes fees paid by another party", () => {
  const withoutIntermediaries = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [],
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0 }
  });
  const paidByCustomer = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [
      { amount: 1000, taxRate: 6, invoiceType: "专票", payer: "客户" }
    ],
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0 }
  });

  assert.equal(withoutIntermediaries.intermediaryCostsCents, 0);
  assert.equal(paidByCustomer.intermediaryCostsCents, 0);
  assert.equal(paidByCustomer.deductibleInputVatCents, 0);
});

test("does not mutate the example tax parameters when calculating historical records", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [],
    taxConfig: { ...DEFAULT_TAX_CONFIG, incomeTaxRate: 0 }
  });

  assert.equal(result.netIncomeCents, 992_800);
  assert.equal(DEFAULT_TAX_CONFIG.incomeTaxRate, 25);
  assert.equal(DEFAULT_TAX_CONFIG.confirmationStatus, "待财务确认");
});
