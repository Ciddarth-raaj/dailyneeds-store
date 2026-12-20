/**
 * Shelf life screens. CommonJS so `node --test util/shelfLife.test.js`
 * runs it directly.
 */

const UNITS = [
  { key: "days", label: "Days", days: 1 },
  { key: "months", label: "Months", days: 30 },
  { key: "years", label: "Years", days: 365 },
];

/** "9 months (270 days)" */
function shelfLifeText(row) {
  if (!row || row.shelf_life_value == null) return "-";
  const v = Number(row.shelf_life_value);
  const unit = row.shelf_life_unit || "days";
  const word = v === 1 ? unit.replace(/s$/, "") : unit;
  return unit === "days" ? `${v} ${word}` : `${v} ${word} (${row.shelf_life_days} days)`;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

/**
 * Shelf life from the MFG and expiry printed on the pack, as the server
 * works it out: days between full dates, months between month-only dates.
 * Returns { value, unit, days } or { error }; empty dates give {}.
 */
function shelfLifeFromDates({ precision, mfg, expiry }) {
  if (!mfg || !expiry) return {};
  if (precision === "day") {
    if (!DAY_RE.test(mfg) || !DAY_RE.test(expiry)) return { error: "Enter both dates" };
    const days = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${mfg}T00:00:00Z`)) / 86400000);
    if (!(days >= 1)) return { error: "Expiry must be after MFG" };
    return { value: days, unit: "days", days };
  }
  if (!MONTH_RE.test(mfg) || !MONTH_RE.test(expiry)) return { error: "Enter both months" };
  const [y1, m1] = mfg.split("-").map(Number);
  const [y2, m2] = expiry.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1);
  if (months < 1) return { error: "Expiry month must be after the MFG month" };
  return { value: months, unit: "months", days: months * 30 };
}

/**
 * The save body from the capture form.
 * form: { item, notInMasterName, barcode, captureMode, source,
 *         value, unit                      (source best_before)
 *         precision, mfg, expiry }         (source dates)
 */
function buildShelfLifeBody(form) {
  const f = form || {};
  let body;
  if (f.source === "dates") {
    if (!f.mfg || !f.expiry) return { error: f.precision === "month" ? "Enter the MFG and expiry months" : "Enter the MFG and expiry dates" };
    const r = shelfLifeFromDates(f);
    if (r.error) return { error: r.error };
    body = { capture_mode: f.captureMode === "barcode" ? "barcode" : "manual", source: "dates", precision: f.precision, mfg: f.mfg, expiry: f.expiry };
  } else {
    const value = Number(f.value);
    if (!Number.isInteger(value) || value < 1) return { error: "Enter the shelf life as a whole number" };
    if (!UNITS.some((u) => u.key === f.unit)) return { error: "Choose days, months or years" };
    body = { capture_mode: f.captureMode === "barcode" ? "barcode" : "manual", source: "best_before", value, unit: f.unit };
  }
  if (f.item && f.item.product_id) body.item_code = Number(f.item.product_id);
  else {
    const name = String(f.notInMasterName || "").trim();
    if (!name) return { error: "Pick the item, or type its name for Not in master" };
    body.item_name = name;
  }
  if (f.barcode) body.scanned_barcode = String(f.barcode);
  // Net weight / volume is optional; when typed it must be a positive number.
  if (String(f.netQty == null ? "" : f.netQty).trim() !== "") {
    const q = Number(f.netQty);
    if (!Number.isFinite(q) || q <= 0) return { error: "Net weight must be a number above 0" };
    body.net_qty = Math.round(q * 100) / 100;
    body.net_qty_unit = f.netUnit === "ml" ? "ml" : "g";
  }
  return { body };
}

/** "52 g", "1000 ml", or "" for the list. */
function netQtyText(row) {
  if (!row || row.net_qty == null || row.net_qty === "") return "";
  const n = Number(row.net_qty);
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "")} ${row.net_qty_unit || "g"}`;
}

/** How it was printed, for the list. */
function printedAs(row) {
  if (!row) return "";
  if (row.source !== "dates") return "Best before";
  const cut = (d) => (row.date_precision === "month" ? String(d || "").slice(0, 7) : d);
  return `MFG ${cut(row.mfg_date)} → EXP ${cut(row.expiry_date)}`;
}

/**
 * The capture form fields for what the photo reading returned (POST
 * /shelf-life/read-photo `form`), or null when nothing was read.
 */
function formFromPhoto(ai) {
  if (!ai) return null;
  if (ai.source === "best_before" && Number(ai.value) >= 1 && UNITS.some((u) => u.key === ai.unit)) {
    return { source: "best_before", value: String(ai.value), unit: ai.unit };
  }
  if (ai.source === "dates" && (ai.precision === "day" || ai.precision === "month") && ai.mfg && ai.expiry) {
    return { source: "dates", precision: ai.precision, mfg: ai.mfg, expiry: ai.expiry };
  }
  return null;
}

const DATE_SOURCES = {
  typed: { label: "Typed", colorScheme: "gray" },
  ai_accepted: { label: "Photo (AI)", colorScheme: "green" },
  ai_corrected: { label: "Photo, corrected", colorScheme: "orange" },
};

/** How the value was entered, for the list's badge column. */
function dateSourceOf(row) {
  return DATE_SOURCES[(row && row.date_source) || "typed"] || DATE_SOURCES.typed;
}

module.exports = { netQtyText, UNITS, shelfLifeText, shelfLifeFromDates, buildShelfLifeBody, printedAs, formFromPhoto, dateSourceOf };
