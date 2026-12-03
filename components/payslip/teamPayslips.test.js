/**
 * TEAM PAYSLIPS - the reporting manager's screen.
 *
 *   node --test components/payslip/teamPayslips.test.js
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const u = require("../../util/teamPayslip");

test("opens on last month, January rolls back to December", () => {
  assert.deepEqual(u.defaultPeriod(new Date(2026, 11, 3)), { year: 2026, month: 11 });
  assert.deepEqual(u.defaultPeriod(new Date(2027, 0, 10)), { year: 2026, month: 12 });
});

test("recent months are newest first and cross the year", () => {
  const m = u.recentMonths(3, new Date(2027, 0, 10));
  assert.deepEqual(m.map((x) => x.label), ["January 2027", "December 2026", "November 2026"]);
  assert.deepEqual(u.parsePeriodKey(u.periodKey(m[1])), { year: 2026, month: 12 });
  assert.equal(u.parsePeriodKey("2026-13"), null);
});

test("only a published payslip can be opened", () => {
  assert.equal(u.statusOf({ published: false }).canOpen, false);
  assert.equal(u.statusOf({ published: true }).label, "Published");
  assert.equal(u.statusOf({ published: true, document_type: "FNF" }).label, "F&F Published");
});

test("search matches name, id, designation and outlet", () => {
  const rows = [
    { employee_id: 101, employee_name: "Kumar", designation_name: "Cashier", store_name: "Anna Nagar" },
    { employee_id: 202, employee_name: "Ravi", designation_name: "Picker", store_name: "Tambaram" },
  ];
  assert.equal(u.filterTeam(rows, "tamb").length, 1);
  assert.equal(u.filterTeam(rows, "101")[0].employee_name, "Kumar");
  assert.equal(u.filterTeam(rows, "").length, 2);
});

test("a refusal is a message, never an empty team", () => {
  assert.equal(u.failureMessage({ code: 200 }), null);
  assert.match(u.failureMessage({ code: 403 }), /access/);
  assert.equal(u.failureMessage({ code: 404, msg: "This payslip has not been published" }), "This payslip has not been published");
  assert.match(u.failureMessage(null), /server/);
});

test("the page is gated, never names a manager, and downloads only through the helper", () => {
  const page = code(read("pages/payroll/team-payslips.jsx"));
  assert.match(page, /permissionKey=\{\["view_team_payslips"\]\}/);
  assert.ok(!/manager_employee_id|managerEmployeeId/.test(page));
  assert.ok(!/API\./.test(page), "the page calls no endpoint directly");
  assert.match(page, /TeamPayslipHelper\.download\(batch, year, month\)/);
  assert.match(page, /batch_size: 25/);
  const helper = code(read("helper/teamPayslip.js"));
  assert.deepEqual(helper.match(/API\.(get|post|put|patch|delete)\("[^"]+"/g), [
    'API.get("/team/payslips"',
    'API.get("/team/payslips/detail"',
    'API.post("/team/payslips/download"',
  ]);
  assert.ok(!/manager/i.test(helper.replace(/teamPayslip/g, "")));
});

test("only published rows can be selected; select-all toggles the visible ones", () => {
  const rows = [
    { employee_id: 101, published: true },
    { employee_id: 102, published: false },
    { employee_id: 103, published: true },
  ];
  assert.deepEqual(u.selectableIds(rows), [101, 103]);
  let sel = u.toggleAll(new Set(), rows);
  assert.deepEqual([...sel].sort(), [101, 103]);
  sel = u.toggleAll(sel, rows);
  assert.equal(sel.size, 0);
  // A hidden selection survives select-all over the rows on screen.
  sel = u.toggleAll(new Set([999]), rows);
  assert.ok(sel.has(999) && sel.has(101));
  sel = u.toggleOne(sel, "101");
  assert.ok(!sel.has(101));
});

test("zip name and base64 bytes", () => {
  assert.equal(u.teamZipName(2026, 10), "Payslips_Team_October_2026.zip");
  assert.equal(u.teamZipName(2026, 10, false), "Payslips_Team_October_2026_INCOMPLETE.zip");
  assert.deepEqual([...u.base64ToBytes(Buffer.from("%PDF").toString("base64"))], [37, 80, 68, 70]);
});

test("the menu entry and the permission label exist", () => {
  const menus = read("constants/menus.js");
  assert.match(menus, /team_payslips:\s*\{[\s\S]*?permission: "view_team_payslips",[\s\S]*?location: "\/payroll\/team-payslips"/);
  assert.match(read("constants/permissions.js"), /view_team_payslips: "/);
});
