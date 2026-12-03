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

test("the page is gated, view only, and never names a manager", () => {
  const page = code(read("pages/payroll/team-payslips.jsx"));
  assert.match(page, /permissionKey=\{\["view_team_payslips"\]\}/);
  assert.ok(!/download|pdf|print|export/i.test(page.replace(/export default/g, "")), "no download / print");
  assert.ok(!/manager_employee_id|managerEmployeeId/.test(page));
  const helper = code(read("helper/teamPayslip.js"));
  assert.ok(!/API\.(post|put|patch|delete)/.test(helper), "read only");
  assert.ok(!/manager/i.test(helper.replace(/teamPayslip/g, "")));
});

test("the menu entry and the permission label exist", () => {
  const menus = read("constants/menus.js");
  assert.match(menus, /team_payslips:\s*\{[\s\S]*?permission: "view_team_payslips",[\s\S]*?location: "\/payroll\/team-payslips"/);
  assert.match(read("constants/permissions.js"), /view_team_payslips: "/);
});
