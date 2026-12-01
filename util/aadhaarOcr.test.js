const test = require("node:test");
const assert = require("node:assert");
const { verhoeffValid, isAadhaarNumber, extractAadhaarNumbers, formatAadhaar } = require("./aadhaarOcr");

const GOOD = "234567890124"; // valid check digit

test("the Verhoeff check digit accepts a real number and catches one wrong or two swapped digits", () => {
  assert.ok(verhoeffValid(GOOD));
  // The textbook example: 236 has check digit 3. Pins the tables themselves.
  assert.ok(verhoeffValid("2363"));
  assert.ok(!verhoeffValid("2364"));
  // A number whose check is decided by the 5th permutation row.
  assert.ok(verhoeffValid("987654321012"));
  assert.ok(!verhoeffValid("234567890125"), "one digit wrong");
  assert.ok(!verhoeffValid("324567890124"), "two neighbours swapped");
  assert.ok(isAadhaarNumber(GOOD));
  assert.ok(!isAadhaarNumber("034567890124".slice(0, 12)), "cannot start with 0");
});

test("the number is found as printed, among the other text on the card", () => {
  const card = `Government of India\nBalaji R\nDOB: 05/06/1995\nMALE\n2345 6789 0124\nMera Aadhaar, Meri Pehchaan`;
  assert.deepStrictEqual(extractAadhaarNumbers(card), [GOOD]);
  assert.deepStrictEqual(extractAadhaarNumbers("2345 6789 0124 and again 234567890124"), [GOOD]);
});

test("common OCR confusions inside the number are corrected, then the check digit decides", () => {
  assert.deepStrictEqual(extractAadhaarNumbers("2345 67B9 O124"), [GOOD]);
  assert.deepStrictEqual(extractAadhaarNumbers("2345 6789 0125"), [], "a misread is refused, not filled in");
});

test("a VID, a masked number, a PIN code and dates are not Aadhaar numbers", () => {
  assert.deepStrictEqual(extractAadhaarNumbers("VID : 9134 5678 9012 3456"), []);
  // Even when the VID's last twelve digits happen to pass the check digit.
  assert.deepStrictEqual(extractAadhaarNumbers("VID : 9134 2345 6789 0124"), []);
  assert.deepStrictEqual(extractAadhaarNumbers("XXXX XXXX 0124"), []);
  assert.deepStrictEqual(extractAadhaarNumbers("PIN 600053 DOB 05/06/1995"), []);
});

test("formatted the way the card prints it", () => {
  assert.strictEqual(formatAadhaar(GOOD), "2345 6789 0124");
});
