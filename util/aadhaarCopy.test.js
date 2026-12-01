const test = require("node:test");
const assert = require("node:assert");
const { aadhaarCopyFileError, MAX_BYTES } = require("./aadhaarCopy");

test("the Aadhaar copy is a JPG or PNG, at most 10 MB", () => {
  assert.match(aadhaarCopyFileError(null), /compulsory/);
  assert.strictEqual(aadhaarCopyFileError({ type: "image/jpeg", size: 1000 }), null);
  assert.strictEqual(aadhaarCopyFileError({ type: "image/png", size: 1000 }), null);
  assert.match(aadhaarCopyFileError({ type: "application/pdf", size: 1000 }), /JPG or PNG/);
  assert.match(aadhaarCopyFileError({ type: "text/plain", size: 1000 }), /JPG or PNG/);
  assert.match(aadhaarCopyFileError({ type: "image/png", size: 0 }), /empty/);
  assert.match(aadhaarCopyFileError({ type: "image/png", size: MAX_BYTES + 1 }), /10 MB/);
});
