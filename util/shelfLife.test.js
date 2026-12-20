/**
 * Shelf life screens.
 *
 *   node --test util/shelfLife.test.js
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const U = require("./shelfLife");

describe("shelf life screen rules", () => {
  it("text", () => {
    assert.equal(U.shelfLifeText({ shelf_life_value: 9, shelf_life_unit: "months", shelf_life_days: 270 }), "9 months (270 days)");
    assert.equal(U.shelfLifeText({ shelf_life_value: 1, shelf_life_unit: "years", shelf_life_days: 365 }), "1 year (365 days)");
    assert.equal(U.shelfLifeText({ shelf_life_value: 45, shelf_life_unit: "days", shelf_life_days: 45 }), "45 days");
    assert.equal(U.shelfLifeText(null), "-");
  });
  it("save body", () => {
    assert.deepEqual(
      U.buildShelfLifeBody({ item: { product_id: 100001 }, barcode: "8901063010314", captureMode: "barcode", value: "9", unit: "months" }).body,
      { capture_mode: "barcode", source: "best_before", value: 9, unit: "months", item_code: 100001, scanned_barcode: "8901063010314" }
    );
    assert.equal(U.buildShelfLifeBody({ notInMasterName: " Pickle ", value: "1", unit: "years" }).body.item_name, "Pickle");
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "0", unit: "days" }).error);
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "2.5", unit: "days" }).error);
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "2", unit: "weeks" }).error);
    assert.ok(U.buildShelfLifeBody({ value: "2", unit: "days" }).error);
  });
  it("from MFG and expiry dates", () => {
    assert.deepEqual(U.shelfLifeFromDates({ precision: "day", mfg: "2026-10-01", expiry: "2027-03-30" }), { value: 180, unit: "days", days: 180 });
    assert.deepEqual(U.shelfLifeFromDates({ precision: "month", mfg: "2026-10", expiry: "2027-07" }), { value: 9, unit: "months", days: 270 });
    assert.deepEqual(U.shelfLifeFromDates({ precision: "month", mfg: "", expiry: "2027-07" }), {});
    assert.ok(U.shelfLifeFromDates({ precision: "month", mfg: "2027-07", expiry: "2027-07" }).error);
    assert.deepEqual(
      U.buildShelfLifeBody({ item: { product_id: 7 }, captureMode: "barcode", source: "dates", precision: "month", mfg: "2026-10", expiry: "2027-07" }).body,
      { capture_mode: "barcode", source: "dates", precision: "month", mfg: "2026-10", expiry: "2027-07", item_code: 7 }
    );
    assert.ok(U.buildShelfLifeBody({ item: { product_id: 7 }, source: "dates", precision: "day", mfg: "2026-10-01" }).error);
    assert.equal(U.printedAs({ source: "dates", date_precision: "month", mfg_date: "2026-10-01", expiry_date: "2027-07-31" }), "MFG 2026-10 → EXP 2027-07");
    assert.equal(U.printedAs({ source: "best_before" }), "Best before");
  });

  it("fills the form from the photo reading; badge for how it was entered", () => {
    assert.deepEqual(U.formFromPhoto({ source: "best_before", value: 9, unit: "months" }), { source: "best_before", value: "9", unit: "months" });
    assert.deepEqual(U.formFromPhoto({ source: "dates", precision: "month", mfg: "2026-10", expiry: "2027-07" }), {
      source: "dates", precision: "month", mfg: "2026-10", expiry: "2027-07",
    });
    assert.equal(U.formFromPhoto(null), null);
    assert.equal(U.formFromPhoto({ source: "best_before", value: 0, unit: "months" }), null);
    assert.equal(U.dateSourceOf({ date_source: "ai_accepted" }).label, "Photo (AI)");
    assert.equal(U.dateSourceOf({}).label, "Typed");
  });

  it("net weight: optional, g or ml, positive", () => {
    const base = { item: { product_id: 7 }, source: "best_before", value: "4", unit: "months" };
    assert.equal(U.buildShelfLifeBody(base).body.net_qty, undefined);
    assert.deepEqual(
      (({ net_qty, net_qty_unit }) => ({ net_qty, net_qty_unit }))(U.buildShelfLifeBody({ ...base, netQty: "52", netUnit: "g" }).body),
      { net_qty: 52, net_qty_unit: "g" }
    );
    assert.equal(U.buildShelfLifeBody({ ...base, netQty: "500", netUnit: "ml" }).body.net_qty_unit, "ml");
    assert.ok(U.buildShelfLifeBody({ ...base, netQty: "0" }).error);
    assert.equal(U.netQtyText({ net_qty: "52.00", net_qty_unit: "g" }), "52 g");
    assert.equal(U.netQtyText({ net_qty: "12.50", net_qty_unit: "ml" }), "12.5 ml");
    assert.equal(U.netQtyText({ net_qty: null }), "");
  });
});
