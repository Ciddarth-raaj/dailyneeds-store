const { extractAadhaarNumbers } = require("./aadhaarOcr");

/**
 * THE DETAILS ON AN AADHAAR, READ FROM ITS OCR TEXT - best effort, for HR to
 * check. Used when the QR cannot be read: the details are PRE-FILLED from
 * this, and the Aadhaar stays Pending until it is verified by its QR or
 * approved by HR. Nothing here is treated as proof.
 *
 * Aadhaar prints its details in English as well as the regional language, so
 * only the English lines are needed. Works on the front of a card, the back
 * (address), and the letter / e-Aadhaar page that holds both.
 */
const LABEL_WORDS =
  /\b(government|india|aadhaa?r|unique|identification|authority|enrol(?:ment)?|dob|birth|male|female|transgender|address|vid|help|www|uidai|signature|issue|issued|download|mera|information|mobile|to|year)\b/i;

const clean = (s) => String(s || "").replace(/\s+/g, " ").replace(/^[\s,:;.-]+|[\s,:;.-]+$/g, "");

function looksLikeName(line) {
  const t = clean(line);
  if (t.length < 3 || t.length > 50) return false;
  if (LABEL_WORDS.test(t)) return false;
  if (/\d/.test(t)) return false;
  if (!/^[A-Za-z][A-Za-z .']+$/.test(t)) return false;
  return t.split(" ").filter((w) => w.length >= 2).length >= 1 && /[A-Za-z]{3,}/.test(t);
}

function isoDob(text) {
  const m = String(text).match(/(?:D\.?O\.?B|Date\s*of\s*Birth)[^0-9]{0,15}(\d{2})[/\-.](\d{2})[/\-.](\d{4})/i);
  if (m) {
    const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1900 && y <= 2100) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  return null;
}

function genderOf(text) {
  if (/\bTRANSGENDER\b/i.test(text)) return "T";
  if (/\bFEMALE\b/i.test(text)) return "F";
  if (/\bMALE\b/i.test(text)) return "M";
  return null;
}

/** `S/O: Name` -> { relation: "S", name }. The parent (or spouse) the card names. */
function careOf(text) {
  const m = String(text).match(/\b([SDWC])\s*\/\s*O\s*[:.]?\s*([A-Za-z][A-Za-z .']{2,60})/);
  return m ? { relation: m[1].toUpperCase(), name: clean(m[2]) } : null;
}

function nameOf(lines) {
  // The name sits just above the DOB line on the card and the letter's cut-out.
  const dobAt = lines.findIndex((l) => /D\.?O\.?B|Date\s*of\s*Birth|Year\s*of\s*Birth/i.test(l));
  if (dobAt > 0) {
    for (let i = dobAt - 1; i >= Math.max(0, dobAt - 3); i -= 1) if (looksLikeName(lines[i])) return clean(lines[i]);
  }
  // The letter's address block: "To", then the name.
  const toAt = lines.findIndex((l) => /^to$/i.test(clean(l)));
  if (toAt >= 0) {
    for (let i = toAt + 1; i <= Math.min(lines.length - 1, toAt + 3); i += 1) if (looksLikeName(lines[i])) return clean(lines[i]);
  }
  return null;
}

function addressOf(lines) {
  const pinAt = lines.findIndex((l) => /\b\d{6}\b/.test(l) && !/\d{4}\s?\d{4}\s?\d{4}/.test(l));
  if (pinAt < 0) return null;
  let start = lines.findIndex((l) => /^\s*address\s*[:.]?/i.test(l));
  if (start < 0 || start > pinAt) start = lines.findIndex((l) => /\b[SDWC]\s*\/\s*O\b/.test(l));
  if (start < 0 || start > pinAt || pinAt - start > 12) return null;
  const parts = lines
    .slice(start, pinAt + 1)
    .map((l) =>
      clean(
        l
          .replace(/^\s*address\s*[:.]?/i, "")
          .replace(/\b(VTC|District|DIST|State|PIN\s*Code|Sub\s*District|Post\s*Office|PO)\s*[:.]/gi, "")
      )
    )
    .filter((l) => l && !/^mobile/i.test(l));
  const joined = clean(parts.join(", ").replace(/,\s*,/g, ","));
  return joined.length >= 10 ? joined : null;
}

function parseAadhaarText(text) {
  const raw = String(text || "");
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return {
    number: extractAadhaarNumbers(raw)[0] || null,
    name: nameOf(lines),
    dob: isoDob(raw),
    gender: genderOf(raw),
    care_of: careOf(raw),
    address: addressOf(lines),
  };
}

/** Two sides (front + back): the first value found wins, field by field. */
function mergeAadhaarFields(...all) {
  const out = {};
  for (const f of all.filter(Boolean)) {
    for (const [k, v] of Object.entries(f)) if (out[k] === undefined || out[k] === null) out[k] = v;
  }
  return out;
}

/**
 * Fill the employee form's BLANK fields from the photo's details - never
 * over something already typed. The father's name comes from "S/O" or "D/O"
 * only (W/O and C/O name a spouse or a guardian).
 */
function applyAadhaarPhotoFields(form = {}, fields = {}) {
  const next = { ...form };
  const blank = (k) => next[k] === undefined || next[k] === null || String(next[k]).trim() === "";
  const fill = (k, v) => {
    if (v && blank(k)) next[k] = v;
  };
  fill("employee_name", fields.name);
  fill("dob", fields.dob);
  fill("gender", fields.gender === "T" ? "O" : fields.gender);
  fill("permanent_address", fields.address);
  if (fields.care_of && ["S", "D"].includes(fields.care_of.relation)) fill("father_name", fields.care_of.name);
  return next;
}

module.exports = { parseAadhaarText, mergeAadhaarFields, applyAadhaarPhotoFields };
