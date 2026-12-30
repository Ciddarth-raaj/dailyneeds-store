/** node --test util/retailPilotChange.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { changeLines, changeGuidance, checkState, tallyMismatch, debitNoteChangeLabel, debitNoteChangeGuidance } = require("./retailPilotChange");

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

test("the check line: matches, differs, not checked yet, or none", () => {
  const at = "2026-12-30T08:30:00Z";
  const dn = (over) => ({ mprh_pr_no: "REC-92C30Y", ...over });
  assert.equal(checkState(dn({ retailpilot_check: { checked_at: at, differences: [] } })).status, "matches");
  const d = checkState({ retailpilot: true, retailpilot_check: { checked_at: at, differences: [{ field: "Total GST", type: "amount", from: 10, to: 45.71 }] } });
  assert.deepEqual([d.status, d.checkedAt, d.lines], ["differs", at, ["Total GST: 10.00 → 45.71"]]);
  assert.equal(checkState(dn({ retailpilot_check: null })).status, "unchecked");
  assert.equal(checkState({ mprh_pr_no: "77881" }), null, "a GoFrugal debit note");
  assert.equal(checkState({ retailpilot: false }), null, "a GoFrugal bill");
  assert.equal(checkState(dn({ retailpilot_change: { changes: [] } })), null, "the red box says it");
});

test("a total in Tally that is not the total here", () => {
  assert.deepEqual(tallyMismatch({ VoucherNo: "1710", InvoiceValue: 24484, total_amount: "960.00" }), { tally: "24,484.00", dnds: "960.00" });
  assert.equal(tallyMismatch({ VoucherNo: "1710", InvoiceValue: 960.4, total_amount: 960 }), null);
  assert.equal(tallyMismatch({ InvoiceValue: 24484, total_amount: 960 }), null, "not in Tally");
});
