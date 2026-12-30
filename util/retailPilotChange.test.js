/** node --test util/retailPilotChange.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { changeLines, changeGuidance, debitNoteChangeLabel, debitNoteChangeGuidance } = require("./retailPilotChange");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("old and new values, in rupees and DD-MM-YYYY", () => {
  assert.deepEqual(
    changeLines([
      { field: "Taxable 18%", type: "amount", from: 372386.45, to: 372371.98 },
      { field: "Supplier bill date", type: "date", from: "2026-12-17", to: "2026-12-18" },
      { field: "Supplier GSTIN", type: "text", from: "", to: "34AAFCI1726B1Z5" },
    ]),
    [
      "Taxable 18%: 3,72,386.45 → 3,72,371.98",
      "Supplier bill date: 17-12-2026 → 18-12-2026",
      "Supplier GSTIN: - → 34AAFCI1726B1Z5",
    ]
  );
  assert.deepEqual(changeLines(null), []);
});

test("a pushed bill is corrected in Tally; an approved one is unlocked and synced", () => {
  assert.equal(changeGuidance({ VoucherNo: "8551" }).button, "Corrected in Tally");
  assert.equal(changeGuidance({ tally_response: { voucher_no: "8551" } }).button, "Corrected in Tally");
  assert.equal(changeGuidance({ is_approved: 1, tally_response: { voucher_no: null } }).button, "Mark as checked");
});

test("the filter lists changed bills of every date, and the server gets the change that was shown", () => {
  const page = read("pages/purchase/index.jsx");
  assert.match(page, /if \(checkedFilters\.isChanged\) \{\s*(\/\/[^\n]*\n\s*)*return \{ retailpilot_changed: true/);
  assert.match(read("helper/purchase.js"), /retailpilot-change\/resolve`, \{\s*fingerprint,/);
});

test("a debit note: cancelled or changed, and what to do in each case", () => {
  const flagged = (changes, over) => ({ retailpilot_change: { changes }, ...over });
  const cancelled = [{ field: "Status", type: "text", from: "Active", to: "CANCELLED" }];
  const edited = [{ field: "Debit note value", type: "amount", from: 1155, to: 945 }];
  assert.equal(debitNoteChangeLabel({ retailpilot_change: null }), null);
  assert.equal(debitNoteChangeLabel(flagged(cancelled)), "Cancelled in RetailPilot");
  assert.equal(debitNoteChangeLabel(flagged(edited)), "Changed in RetailPilot");
  assert.equal(debitNoteChangeGuidance(flagged(cancelled, { VoucherNo: "1700" })).button, "Cancelled in Tally");
  assert.match(debitNoteChangeGuidance(flagged(cancelled)).text, /Do not approve it/);
  assert.equal(debitNoteChangeGuidance(flagged(edited, { VoucherNo: "1700" })).button, "Corrected in Tally");
  assert.equal(debitNoteChangeGuidance(flagged(edited)).button, "Mark as checked");
});
