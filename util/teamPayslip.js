/**
 * TEAM PAYSLIPS - the screen's pure decisions, kept here so they can be
 * tested without rendering anything.
 */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * The month the screen opens on: LAST month, because payslips are published
 * after a month closes, so the current month is almost always empty.
 */
function defaultPeriod(today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  return m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 };
}

/** The last `count` months, newest first, as { year, month, label }. */
function recentMonths(count = 12, today = new Date()) {
  const out = [];
  let y = today.getFullYear();
  let m = today.getMonth() + 1;
  for (let i = 0; i < count; i += 1) {
    out.push({ year: y, month: m, label: `${MONTHS[m - 1]} ${y}` });
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

const periodKey = (p) => `${p.year}-${String(p.month).padStart(2, "0")}`;

function parsePeriodKey(key) {
  const [y, m] = String(key || "").split("-").map(Number);
  return Number.isInteger(y) && Number.isInteger(m) && m >= 1 && m <= 12 ? { year: y, month: m } : null;
}

/** "Published" / "F&F Published" / "Not published yet" - and whether it can be opened. */
function statusOf(row) {
  if (!row || !row.published) return { label: "Not published yet", color: "gray", canOpen: false };
  return {
    label: row.document_type === "FNF" ? "F&F Published" : "Published",
    color: "green",
    canOpen: true,
  };
}

/** Case-insensitive search over name, id, designation and outlet. */
function filterTeam(rows, search) {
  const q = String(search || "").trim().toLowerCase();
  if (!q) return rows || [];
  return (rows || []).filter((r) =>
    [r.employee_name, r.employee_id, r.designation_name, r.store_name]
      .filter((v) => v !== null && v !== undefined)
      .some((v) => String(v).toLowerCase().includes(q))
  );
}

/** A server answer that is not a success, as the message to show. Null when it is fine. */
function failureMessage(res) {
  if (!res) return "Could not reach the server";
  if (res.code === 200) return null;
  if (res.code === 403) return "You do not have access to Team Payslips.";
  if (res.code === 404) return res.msg || "This payslip is not available.";
  return res.msg || "Something went wrong";
}

module.exports = {
  defaultPeriod,
  recentMonths,
  periodKey,
  parsePeriodKey,
  statusOf,
  filterTeam,
  failureMessage,
};
