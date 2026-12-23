/** node --test util/googleReviews.test.js */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { byteLength, connectError, violationText, replyState, stage } = require("./googleReviews");

test("bytes, not letters", () => {
  assert.strictEqual(byteLength("abc"), 3);
  assert.strictEqual(byteLength("அ"), 3);
  assert.strictEqual(byteLength("🙏"), 4);
  assert.strictEqual(byteLength(null), 0);
});

test("a rejected reply says so, with Google's reason", () => {
  assert.deepStrictEqual(replyState({ state: "REJECTED", policy_violation: "PERSONAL_INFO" }), {
    label: "Rejected by Google", colorScheme: "red", detail: "Personal info",
  });
  assert.strictEqual(violationText(null), "Google gave no reason");
  assert.strictEqual(replyState({ state: null }).label, "Replied");
  assert.strictEqual(replyState(null), null);
});

test("what can be done with a review", () => {
  const r = (status, action = "REPLY") => ({ reply: { status, action }, google_reply: null });
  assert.strictEqual(stage(r("DRAFT")), "open");
  assert.strictEqual(stage(r("FAILED")), "open");
  assert.strictEqual(stage(r("STALE")), "stale");
  assert.strictEqual(stage(r("POSTING")), "posting");
  assert.strictEqual(stage(r("SKIPPED")), "none");
  assert.strictEqual(stage(r("POSTED", "DELETE")), "none");
  assert.strictEqual(stage({ google_reply: { text: "x" } }), "replied");
  assert.strictEqual(stage({ google_reply: { text: "x" }, reply: { status: "POSTING", action: "EDIT" } }), "posting");
});

test("an unknown sign-in error still gets plain words", () => {
  assert.match(connectError("WRONG_ACCOUNT"), /5 outlets/);
  assert.match(connectError("<script>"), /did not complete/);
});

test("customer text is never rendered as HTML", () => {
  for (const f of ["pages/google-reviews/index.jsx", "components/googleReviews/ReviewCard.jsx", "components/googleReviews/dialogs.jsx"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), /dangerouslySetInnerHTML|innerHTML/, f);
  }
});
