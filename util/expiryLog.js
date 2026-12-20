/**
 * Expiry log screens: vocabulary and the small rules the pages share.
 * CommonJS so `node --test util/expiryLog.test.js` runs it directly.
 */

const STATUSES = [
  { key: "open", label: "Open", colorScheme: "blue" },
  { key: "markdown", label: "Markdown", colorScheme: "orange" },
  { key: "transferred", label: "Transferred", colorScheme: "purple" },
  { key: "returned", label: "Returned", colorScheme: "cyan" },
  { key: "sold", label: "Sold", colorScheme: "green" },
  { key: "written_off", label: "Written off", colorScheme: "gray" },
];

const statusOf = (key) => STATUSES.find((s) => s.key === key) || { key, label: key || "-", colorScheme: "gray" };

const DATE_OPTIONS = [
  { key: "day", label: "Date" },
  { key: "month", label: "Month only" },
  { key: "none", label: "No date" },
];

/** "Days left" filter choices for the log. */
const DAY_FILTERS = (nearDays) => [
  { value: "", label: "Any expiry" },
  { value: "0", label: "Expired / today" },
  { value: "7", label: "Within 7 days" },
  { value: "30", label: "Within 30 days" },
  { value: String(nearDays || 45), label: `Within ${nearDays || 45} days (near expiry)` },
];

const pad = (n) => String(n).padStart(2, "0");

/** Today in India as YYYY-MM-DD, wherever the browser's clock is set. */
function istToday(now = Date.now()) {
  const d = new Date(now + 330 * 60 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function daysLeftText(days) {
  if (days == null || days === "") return "No date";
  const n = Number(days);
  if (n < 0) return `Expired ${-n}d ago`;
  if (n === 0) return "Expires today";
  return `${n}d`;
}

/** Open and past expiry (or expiring today) = shown in red. */
function isOverdue(row) {
  return !!row && row.status === "open" && row.days_left != null && Number(row.days_left) <= 0;
}

/** Open and inside the near-expiry window. */
function isNear(row, nearDays) {
  return !!row && row.status === "open" && row.days_left != null && Number(row.days_left) > 0 && Number(row.days_left) <= nearDays;
}

/** How the expiry date was printed, for the log. */
function expiryText(row) {
  if (!row || !row.expiry_date) return "No date";
  if (row.date_precision === "month") return `${row.expiry_date.slice(0, 7)} (month only)`;
  return row.expiry_date;
}

/**
 * The save body from the confirm form.
 * form: { item, notInMasterName, barcode, captureMode, mrp, precision,
 *         expiryDay, expiryMonth, qty }
 * Returns { body } or { error }.
 */
function buildSaveBody(form) {
  const f = form || {};
  const body = {
    capture_mode: f.captureMode || "manual",
    precision: f.precision,
    qty: Number(f.qty),
  };
  if (f.item && f.item.product_id) body.item_code = Number(f.item.product_id);
  else {
    const name = String(f.notInMasterName || "").trim();
    if (!name) return { error: "Pick the item, or type its name for Not in master" };
    body.item_name = name;
  }
  if (f.barcode) body.scanned_barcode = String(f.barcode);
  if (f.mrp !== "" && f.mrp != null) {
    const m = Number(f.mrp);
    if (!(m >= 0)) return { error: "MRP must be a number" };
    body.mrp = m;
  }
  if (f.precision === "day") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.expiryDay || "")) return { error: "Enter the expiry date" };
    body.expiry = f.expiryDay;
  } else if (f.precision === "month") {
    if (!/^\d{4}-\d{2}$/.test(f.expiryMonth || "")) return { error: "Enter the expiry month" };
    body.expiry = f.expiryMonth;
  } else if (f.precision !== "none") {
    return { error: "Choose Date, Month only or No date" };
  }
  if (!Number.isInteger(body.qty) || body.qty < 1) return { error: "Enter the quantity in pieces" };
  return { body };
}

function toQueryString(filters = {}) {
  return Object.keys(filters)
    .filter((k) => filters[k] !== undefined && filters[k] !== null && filters[k] !== "" && filters[k] !== false)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(filters[k])}`)
    .join("&");
}


/**
 * Purchase return (RetailPilot purchase_return_allowed, synced daily):
 * 1 / true = returnable, 0 / false = no return, null = RetailPilot has no value.
 */
function returnAllowed(v) {
  if (v === null || v === undefined || v === "") return null;
  return !(v === 0 || v === false || v === "0" || v === "false");
}
const isNoReturn = (v) => returnAllowed(v) === false;
function returnOf(v) {
  const r = returnAllowed(v);
  if (r === null) return { label: "Not set", colorScheme: "gray" };
  return r ? { label: "Returnable", colorScheme: "green" } : { label: "NO RETURN", colorScheme: "red" };
}

/**
 * RetailPilot total_shelf_life_in_days as text: "365 days (1 year)",
 * "180 days (6 months)", "45 days"; "" when RetailPilot has none.
 */
function shelfDaysText(days) {
  if (days === null || days === undefined || days === "") return "";
  const d = Number(days);
  if (!(d > 0)) return "";
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d % 365 === 0) return `${plural(d, "day")} (${plural(d / 365, "year")})`;
  if (d >= 60 && d % 30 === 0) return `${plural(d, "day")} (${plural(d / 30, "month")})`;
  return plural(d, "day");
}

module.exports = {
  returnAllowed,
  isNoReturn,
  returnOf,
  shelfDaysText,
  STATUSES,
  statusOf,
  DATE_OPTIONS,
  DAY_FILTERS,
  istToday,
  daysLeftText,
  isOverdue,
  isNear,
  expiryText,
  buildSaveBody,
  toQueryString,
};
