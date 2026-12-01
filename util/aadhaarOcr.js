/**
 * READING THE AADHAAR NUMBER OFF A PHOTO OF THE CARD.
 *
 * The OCR itself runs on the server (it is handed back with the Aadhaar
 * copy check); this file is the part
 * that decides which of the digits it saw is an Aadhaar number, and it is
 * pure so it can be tested.
 *
 * THE CHECK DIGIT DOES THE HEAVY LIFTING. Every Aadhaar number ends in a
 * Verhoeff check digit, which catches any single wrong digit and any two
 * neighbouring digits swapped - exactly the mistakes OCR makes. So a
 * misread is refused rather than filled in, and HR types it instead.
 *
 * WHAT IS NOT AN AADHAAR NUMBER, even though it is printed on the card:
 *   - the 16-digit VID on an e-Aadhaar,
 *   - a masked number (XXXX XXXX 1234), which has only four digits,
 *   - the enrolment number, dates and PIN codes.
 */

const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

function verhoeffValid(digits) {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  const rev = digits.split("").reverse();
  for (let i = 0; i < rev.length; i += 1) c = D[c][P[i % 8][Number(rev[i])]];
  return c === 0;
}

/** A plausible Aadhaar: 12 digits, not starting 0 or 1, check digit right. */
function isAadhaarNumber(digits) {
  return /^[2-9]\d{11}$/.test(digits) && verhoeffValid(digits);
}

/**
 * Every Aadhaar number in OCR text, de-duplicated, in the order seen.
 *
 * Looks for the printed shape - 4 4 4 digits, with spaces or not - on runs
 * of digits that are not part of something longer (a 16-digit VID).
 * Common OCR confusions inside a digit run (O->0, I/l->1, S->5, B->8) are
 * corrected first; the check digit then decides.
 */
function extractAadhaarNumbers(text) {
  const fixed = String(text || "").replace(/[0-9OoIlSB]{1,4}(?:[ \t]*[0-9OoIlSB]{1,4})*/g, (run) =>
    /\d/.test(run) ? run.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/S/g, "5").replace(/B/g, "8") : run
  );
  const found = [];
  const re = /(^|[^\d])(\d{4})[ \t]?(\d{4})[ \t]?(\d{4})(?![ \t]?\d)/g;
  let m;
  while ((m = re.exec(fixed)) !== null) {
    const digits = m[2] + m[3] + m[4];
    // Not the tail of a longer group (the last 12 digits of a VID).
    const start = m.index + m[1].length;
    const before = fixed.slice(Math.max(0, start - 2), start);
    const tail = /\d[ \t]?$/.test(before);
    if (!tail && isAadhaarNumber(digits) && !found.includes(digits)) found.push(digits);
    re.lastIndex = m.index + m[1].length + 4;
  }
  return found;
}

/** `1234 5678 9012` - how the card prints it, and how HR reads it back. */
const formatAadhaar = (digits) => String(digits || "").replace(/(\d{4})(?=\d)/g, "$1 ");

module.exports = { verhoeffValid, isAadhaarNumber, extractAadhaarNumbers, formatAadhaar };
