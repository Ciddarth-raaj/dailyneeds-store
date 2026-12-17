/**
 *   node --test util/accountTender.test.js
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { getCardSales } = require("./accountTender");
const { getAccountDifference } = require("./accountDifference");

test("Card Sales is Card + EDC + UPI", () => {
  assert.equal(
    getCardSales({ card_amount: "448", edc_amount: 44145, upi_amount: "55190" }),
    99783
  );
  assert.equal(getCardSales({ card_amount: 0.1, edc_amount: 0.2 }), 0.3);
  assert.equal(getCardSales({}), 0);
});

test("slip of 16-12-2026 reconciles to -41 (excess)", () => {
  const values = {
    total_sales: 163655,
    cash_handover_500: 119,
    cash_handover_200: 4,
    cash_handover_100: 1,
    loyalty: 1214,
    sales_return: 2299,
    card_amount: 448,
    edc_amount: 44145,
    upi_amount: 55190,
  };
  values.card_sales = getCardSales(values);
  assert.equal(getAccountDifference(values), -41);
});
