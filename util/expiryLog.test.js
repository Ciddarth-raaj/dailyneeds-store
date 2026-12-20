/**
 * EXPIRY LOG - buckets and report rows.
 *
 *   TZ=Asia/Kolkata node --test util/expiryLog.test.js
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  toDateOnly,
  daysLeft,
  daysLeftText,
  expiryStatus,
  flattenExpiryLog,
  summarize,
} = require("./expiryLog");

test("a DATE sent as server-midnight timestamp keeps its calendar day", () => {
  // 31 March at midnight in India, as the API serialises it.
  assert.equal(toDateOnly("2027-03-30T18:30:00.000Z"), "2027-03-31");
  assert.equal(toDateOnly("2027-03-31"), "2027-03-31");
  assert.equal(toDateOnly(""), "");
  assert.equal(toDateOnly("nonsense"), "");
});

test("days left and buckets", () => {
  assert.equal(daysLeft("2026-12-27", "2026-12-20"), 7);
  assert.equal(daysLeft("2026-12-19", "2026-12-20"), -1);
  assert.equal(expiryStatus(-1).key, "expired");
  assert.equal(expiryStatus(0).key, "week");
  assert.equal(expiryStatus(7).key, "week");
  assert.equal(expiryStatus(8).key, "month");
  assert.equal(expiryStatus(90).key, "quarter");
  assert.equal(expiryStatus(91).key, "later");
  assert.equal(expiryStatus(null).key, "unknown");
  assert.equal(daysLeftText(-3), "Expired 3 days ago");
  assert.equal(daysLeftText(0), "Expires today");
  assert.equal(daysLeftText(1), "1 day left");
});

test("report: one row per branch, entries without qty still listed, soonest first", () => {
  const rows = flattenExpiryLog(
    [
      {
        products_expiry_checker_id: 1,
        product_id: 7,
        expiry_date: "2027-03-30T18:30:00.000Z",
        source: "photo_scan",
        ref_file: "a",
        ref_file_2: "b",
        product: { de_name: "ATTA 5KG" },
        items: [
          { branch_id: 3, qty: 4, is_verified: true, branch: { outlet_name: "Anna Nagar" }, created_by_employee: { employee_name: "Ravi" } },
          { branch_id: 4, qty: 2, branch: { outlet_name: "Adyar" } },
        ],
      },
      { products_expiry_checker_id: 2, product_id: 9, expiry_date: "2026-12-18", product: { de_name: "MILK" }, items: [] },
    ],
    "2026-12-20"
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].product_name, "MILK");
  assert.equal(rows[0].status.key, "expired");
  assert.equal(rows[0].qty, null);
  assert.equal(rows[1].expiry_date, "2027-03-31");
  assert.equal(rows[1].days_left, 101);
  assert.equal(rows[1].source, "Photo scan");
  assert.deepEqual(rows[1].photos, ["a", "b"]);
  const s = summarize(rows);
  assert.equal(s.expired.count, 1);
  assert.equal(s.later.count, 2);
  assert.equal(s.later.qty, 6);
});
