/**
 * Expiry log screens.
 *
 *   node --test util/expiryLog.test.js
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const U = require("./expiryLog");

describe("expiry log screen rules", () => {
  it("today is India's date even on a UTC clock", () => {
    assert.equal(U.istToday(Date.UTC(2026, 11, 19, 18, 45)), "2026-12-20");
    assert.equal(U.istToday(Date.UTC(2026, 11, 19, 18, 15)), "2026-12-19");
  });
  it("days left text", () => {
    assert.equal(U.daysLeftText(null), "No date");
    assert.equal(U.daysLeftText(-3), "Expired 3d ago");
    assert.equal(U.daysLeftText(0), "Expires today");
    assert.equal(U.daysLeftText(12), "12d");
  });
  it("only open entries past expiry are red; closed ones are not", () => {
    assert.equal(U.isOverdue({ status: "open", days_left: -1 }), true);
    assert.equal(U.isOverdue({ status: "sold", days_left: -1 }), false);
    assert.equal(U.isOverdue({ status: "open", days_left: null }), false);
    assert.equal(U.isNear({ status: "open", days_left: 30 }, 45), true);
    assert.equal(U.isNear({ status: "open", days_left: 46 }, 45), false);
  });
  it("month-only expiry is tagged", () => {
    assert.equal(U.expiryText({ expiry_date: "2027-03-31", date_precision: "month" }), "2027-03 (month only)");
    assert.equal(U.expiryText({ expiry_date: null }), "No date");
  });
  it("save body: item from the master, month-only date", () => {
    const r = U.buildSaveBody({
      item: { product_id: 100001 }, barcode: "8901063010314", captureMode: "barcode",
      mrp: "299", precision: "month", expiryMonth: "2027-03", qty: "4",
    });
    assert.deepEqual(r.body, {
      capture_mode: "barcode", precision: "month", qty: 4, item_code: 100001,
      scanned_barcode: "8901063010314", mrp: 299, expiry: "2027-03",
    });
  });
  it("save body: not in master needs a name; bad qty and missing date refused", () => {
    assert.ok(U.buildSaveBody({ precision: "none", qty: "1" }).error);
    assert.ok(U.buildSaveBody({ notInMasterName: "Pickle", precision: "day", qty: "1" }).error);
    assert.ok(U.buildSaveBody({ notInMasterName: "Pickle", precision: "none", qty: "0" }).error);
    assert.ok(U.buildSaveBody({ notInMasterName: "Pickle", precision: "none", qty: "1.5" }).error);
  });
  it("query string skips empty filters", () => {
    assert.equal(U.toQueryString({ status: "open", days: "", outlet_id: 3, q: null }), "status=open&outlet_id=3");
  });
});

describe("purchase return and shelf life", () => it("flags and text", () => {
  const X = U;
  assert.equal(X.isNoReturn(0), true);
  assert.equal(X.isNoReturn("0"), true);
  assert.equal(X.isNoReturn(1), false);
  assert.equal(X.isNoReturn(null), false);
  assert.deepEqual(X.returnOf(0), { label: "NO RETURN", colorScheme: "red" });
  assert.equal(X.returnOf(null).label, "Not set");
  assert.equal(X.shelfDaysText(365), "365 days (1 year)");
  assert.equal(X.shelfDaysText(180), "180 days (6 months)");
  assert.equal(X.shelfDaysText(1080), "1080 days (36 months)");
  assert.equal(X.shelfDaysText(45), "45 days");
  assert.equal(X.shelfDaysText(1), "1 day");
  assert.equal(X.shelfDaysText(null), "");
}));
