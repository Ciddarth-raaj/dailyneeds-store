/**
 * Add E-Payment import.
 *
 *   node --test util/epaymentImport.test.js
 */
const test = require("node:test");
const assert = require("node:assert");
const { parseEpaymentRows } = require("./epaymentImport");

const headers = ["Transaction_Date", "POS_ID", "Bank/Gateway", "Amount"];
const row = (tid, gateway, amount, date = "'2026-12-22 09:39:46'") => ({
  Transaction_Date: date,
  POS_ID: tid,
  "Bank/Gateway": gateway,
  Amount: amount,
});
const parse = (...rows) => parseEpaymentRows({ headers, rows });

test("sums each gateway per TID, counting RBDC and HFPP as card", () => {
  const { date, posList, unknownGateways } = parse(
    row("'1'", "'HDUR'", "100.00"),
    row("'1'", "'HFPP'", "20.00"),
    row("'1'", "'RBDC'", "1,030.50"),
    row("'2'", "'SEDC'", "5.00"),
    row("'2'", "'PPBL'", "6.00"),
    row("", "'HDUR'", "999.00")
  );

  assert.deepStrictEqual(posList, [
    { paytm_tid: "1", hdur: 100, hfpp: 1050.5, sedc: 0, ppbl: 0, is_imported: true },
    { paytm_tid: "2", hdur: 0, hfpp: 0, sedc: 5, ppbl: 6, is_imported: true },
  ]);
  assert.deepStrictEqual(unknownGateways, []);
  assert.deepStrictEqual(
    [date.getFullYear(), date.getMonth(), date.getDate()],
    [2026, 11, 22]
  );
});

test("reports unknown gateways instead of dropping them silently", () => {
  const { unknownGateways } = parse(
    row("'1'", "'NEWX'", "10.00"),
    row("'2'", "'NEWX'", "15.00"),
    row("'2'", "", "1.00")
  );
  assert.deepStrictEqual(unknownGateways, [
    { code: "NEWX", count: 2, amount: 25 },
    { code: "(blank)", count: 1, amount: 1 },
  ]);
});

test("rejects files it cannot read correctly", () => {
  assert.throws(() => parse(), /no transactions/);
  assert.throws(
    () => parseEpaymentRows({ headers: ["Amount"], rows: [{}] }),
    /Missing columns: Transaction_Date, POS_ID, Bank\/Gateway/
  );
  assert.throws(() => parse(row("'1'", "'HDUR'", "1", "11/12/2026")), /date/);
  assert.throws(() => parse(row("'1'", "'HDUR'", "1", "2026-13-12")), /date/);
  assert.throws(() => parse(row("'1'", "'HDUR'", "")), /Invalid amount/);
});
