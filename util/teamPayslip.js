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

/** Only published rows can be selected for download. */
const selectableIds = (rows) => (rows || []).filter((r) => r && r.published).map((r) => Number(r.employee_id));

/**
 * Toggle "select all" over the rows on screen: if every selectable visible row
 * is already selected, clear them; otherwise add them all. Rows selected but
 * hidden by the search are kept.
 */
function toggleAll(selected, visibleRows) {
  const ids = selectableIds(visibleRows);
  const next = new Set(selected);
  const allOn = ids.length > 0 && ids.every((id) => next.has(id));
  ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
  return next;
}

function toggleOne(selected, id) {
  const next = new Set(selected);
  const n = Number(id);
  if (next.has(n)) next.delete(n);
  else next.add(n);
  return next;
}

/** "Payslips_Team_October_2026.zip" (with "_INCOMPLETE" when something was left out). */
function teamZipName(year, month, complete = true) {
  return `Payslips_Team_${MONTHS[Number(month) - 1] || "Month"}_${year}${complete ? "" : "_INCOMPLETE"}.zip`;
}

/** A base64 PDF as raw bytes, for a Blob. */
function base64ToBytes(b64) {
  const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

module.exports = {
  selectableIds,
  toggleAll,
  toggleOne,
  teamZipName,
  base64ToBytes,
  defaultPeriod,
  recentMonths,
  periodKey,
  parsePeriodKey,
  statusOf,
  filterTeam,
  failureMessage,
};
