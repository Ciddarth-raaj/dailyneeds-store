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
      { capture_mode: "barcode", value: 9, unit: "months", item_code: 100001, scanned_barcode: "8901063010314" }
    );
    assert.equal(U.buildShelfLifeBody({ notInMasterName: " Pickle ", value: "1", unit: "years" }).body.item_name, "Pickle");
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "0", unit: "days" }).error);
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "2.5", unit: "days" }).error);
    assert.ok(U.buildShelfLifeBody({ notInMasterName: "P", value: "2", unit: "weeks" }).error);
    assert.ok(U.buildShelfLifeBody({ value: "2", unit: "days" }).error);
  });
});
