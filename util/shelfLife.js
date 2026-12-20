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

/**
 * The save body from the capture form.
 * form: { item, notInMasterName, barcode, captureMode, value, unit }
 */
function buildShelfLifeBody(form) {
  const f = form || {};
  const value = Number(f.value);
  if (!Number.isInteger(value) || value < 1) return { error: "Enter the shelf life as a whole number" };
  if (!UNITS.some((u) => u.key === f.unit)) return { error: "Choose days, months or years" };
  const body = { capture_mode: f.captureMode === "barcode" ? "barcode" : "manual", value, unit: f.unit };
  if (f.item && f.item.product_id) body.item_code = Number(f.item.product_id);
  else {
    const name = String(f.notInMasterName || "").trim();
    if (!name) return { error: "Pick the item, or type its name for Not in master" };
    body.item_name = name;
  }
  if (f.barcode) body.scanned_barcode = String(f.barcode);
  return { body };
}

module.exports = { UNITS, shelfLifeText, buildShelfLifeBody };
