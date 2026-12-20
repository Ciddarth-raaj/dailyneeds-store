/**
 * EXPIRY LOG - days-left buckets and the report rows, as pure functions.
 *
 *   node --test util/expiryLog.test.js
 *
 * Used by the photo scan (pages/products/expiry-checker/scan.jsx) and the
 * Expiry Log Report (pages/products/expiry-checker/report.jsx).
 */

const BUCKETS = [
  { key: "expired", label: "Expired", colorScheme: "red", max: -1 },
  { key: "week", label: "0-7 days", colorScheme: "orange", max: 7 },
  { key: "month", label: "8-30 days", colorScheme: "yellow", max: 30 },
  { key: "quarter", label: "31-90 days", colorScheme: "blue", max: 90 },
  { key: "later", label: "90+ days", colorScheme: "green", max: Infinity },
];

const UNKNOWN = { key: "unknown", label: "No date", colorScheme: "gray" };

const pad = (n) => String(n).padStart(2, "0");

/** Local calendar date YYYY-MM-DD of a Date. */
function localDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The calendar date of an API value. A DATE column comes back as a
 * timestamp at the server's local midnight ("2027-03-30T18:30:00.000Z" for
 * 31 March in India), so a timestamp is read in the browser's local zone; a
 * bare "YYYY-MM-DD" is taken as is.
 */
function toDateOnly(value) {
  if (!value) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : localDate(value);
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : localDate(d);
}

function daysLeft(expiryDate, today) {
  const a = Date.parse(`${toDateOnly(today)}T00:00:00Z`);
  const b = Date.parse(`${toDateOnly(expiryDate)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function expiryStatus(days) {
  if (days == null || Number.isNaN(days)) return UNKNOWN;
  const b = BUCKETS.find((x) => days <= x.max);
  return { key: b.key, label: b.label, colorScheme: b.colorScheme };
}

function daysLeftText(days) {
  if (days == null) return "-";
  if (days < 0) return `Expired ${-days} day${days === -1 ? "" : "s"} ago`;
  if (days === 0) return "Expires today";
  return `${days} day${days === 1 ? "" : "s"} left`;
}

/**
 * One report row per product + expiry + branch. An entry with no branch qty
 * yet still appears once, so nothing logged is hidden from the report.
 */
function flattenExpiryLog(entries, today) {
  const rows = [];
  (entries || []).forEach((e) => {
    const expiry = toDateOnly(e.expiry_date);
    const days = daysLeft(expiry, today);
    const base = {
      products_expiry_checker_id: e.products_expiry_checker_id,
      product_id: e.product_id,
      product_name: e.product?.de_name || e.product?.de_display_name || "",
      image_url: e.product?.image_url || null,
      expiry_date: expiry,
      days_left: days,
      status: expiryStatus(days),
      source: e.source === "photo_scan" ? "Photo scan" : "Manual",
      photos: [e.ref_file, e.ref_file_2].filter(Boolean),
    };
    const items = Array.isArray(e.items) ? e.items : [];
    if (items.length === 0) {
      rows.push({
        ...base,
        row_id: `${e.products_expiry_checker_id}-none`,
        branch_id: null,
        branch_name: "",
        qty: null,
        is_verified: false,
        logged_by: "",
        logged_at: e.created_at || null,
      });
      return;
    }
    items.forEach((it) => {
      rows.push({
        ...base,
        row_id: `${e.products_expiry_checker_id}-${it.branch_id}`,
        branch_id: it.branch_id,
        branch_name: it.branch?.outlet_name || `Branch ${it.branch_id}`,
        qty: it.qty != null ? Number(it.qty) : null,
        is_verified: Boolean(it.is_verified),
        logged_by: it.created_by_employee?.employee_name || "",
        logged_at: it.updated_at || it.created_at || null,
      });
    });
  });
  rows.sort(
    (a, b) =>
      (a.days_left ?? Infinity) - (b.days_left ?? Infinity) ||
      a.product_name.localeCompare(b.product_name)
  );
  return rows;
}

/** Count and qty per bucket for the summary tiles. */
function summarize(rows) {
  const out = {};
  [...BUCKETS, UNKNOWN].forEach((b) => {
    out[b.key] = { label: b.label, colorScheme: b.colorScheme, count: 0, qty: 0 };
  });
  rows.forEach((r) => {
    const s = out[r.status.key];
    s.count += 1;
    s.qty += Number(r.qty) || 0;
  });
  return out;
}

module.exports = {
  BUCKETS,
  toDateOnly,
  localDate,
  daysLeft,
  daysLeftText,
  expiryStatus,
  flattenExpiryLog,
  summarize,
};
