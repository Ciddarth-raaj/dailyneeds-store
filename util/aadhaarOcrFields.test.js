const test = require("node:test");
const assert = require("node:assert");
const { parseAadhaarText, mergeAadhaarFields, applyAadhaarPhotoFields } = require("./aadhaarOcrFields");

// MADE-UP DATA ONLY - never a real person's Aadhaar in a test.
const LETTER = `Government of India
Unique Identification Authority of India
Enrolment No.: 1234/56789/01234
To
Kavitha Raman
D/O Raman Kumar,
12,
Gandhi Street,
Anna Nagar,
VTC: Ambattur,
District: Chennai,
State: Tamil Nadu,
PIN Code: 600053
Mobile: 9876543210
Your Aadhaar No. :
2345 6789 0124
VID : 9134 5678 9012 3456
Government of India
Kavitha Raman
DOB: 11/02/1990
FEMALE
2345 6789 0124`;

test("the letter / e-Aadhaar page: number, name, DOB, gender, parent and address", () => {
  const f = parseAadhaarText(LETTER);
  assert.strictEqual(f.number, "234567890124");
  assert.strictEqual(f.name, "Kavitha Raman");
  assert.strictEqual(f.dob, "1990-02-11");
  assert.strictEqual(f.gender, "F");
  assert.deepStrictEqual(f.care_of, { relation: "D", name: "Raman Kumar" });
  assert.match(f.address, /^D\/O Raman Kumar, 12, Gandhi Street, Anna Nagar, Ambattur, Chennai, Tamil Nadu, 600053$/);
  assert.ok(!/9876543210/.test(f.address), "the mobile line is not address");
});

test("a card front and back, merged", () => {
  const front = parseAadhaarText("Government of India\nArun Prakash\nDOB: 05/06/1995\nMALE\n2345 6789 0124");
  const back = parseAadhaarText(
    "Unique Identification Authority of India\nAddress: S/O Prakash Raj, 7, Lake View Road,\nVelachery, Chennai,\nTamil Nadu - 600042\n2345 6789 0124"
  );
  const f = mergeAadhaarFields(front, back);
  assert.strictEqual(f.name, "Arun Prakash");
  assert.strictEqual(f.dob, "1995-06-05");
  assert.strictEqual(f.gender, "M");
  assert.deepStrictEqual(f.care_of, { relation: "S", name: "Prakash Raj" });
  assert.match(f.address, /S\/O Prakash Raj, 7, Lake View Road, Velachery, Chennai, Tamil Nadu - 600042/);
});

test("what it cannot read stays empty rather than guessed", () => {
  const f = parseAadhaarText("blurred text\n12 ab\nnothing useful");
  assert.deepStrictEqual(f, { number: null, name: null, dob: null, gender: null, care_of: null, address: null });
});

test("the photo's details fill only BLANK form fields; the father's name only from S/O or D/O", () => {
  const fields = parseAadhaarText(LETTER);
  const filled = applyAadhaarPhotoFields({ employee_name: "", dob: "", gender: "", permanent_address: "", father_name: "" }, fields);
  assert.strictEqual(filled.employee_name, "Kavitha Raman");
  assert.strictEqual(filled.dob, "1990-02-11");
  assert.strictEqual(filled.gender, "F");
  assert.strictEqual(filled.father_name, "Raman Kumar");
  assert.match(filled.permanent_address, /Gandhi Street/);
  const kept = applyAadhaarPhotoFields({ employee_name: "Typed By HR", father_name: "Typed Too" }, fields);
  assert.strictEqual(kept.employee_name, "Typed By HR");
  assert.strictEqual(kept.father_name, "Typed Too");
  assert.strictEqual(applyAadhaarPhotoFields({}, { care_of: { relation: "W", name: "Spouse Name" } }).father_name, undefined);
  assert.strictEqual(applyAadhaarPhotoFields({}, { gender: "T" }).gender, "O");
});
