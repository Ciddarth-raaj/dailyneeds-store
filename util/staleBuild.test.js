/**
 * The stale-build check that makes long-open tabs pick up a new deploy.
 *
 *   node --test util/staleBuild.test.js
 */
const test = require("node:test");
const assert = require("node:assert");
const { createStaleBuildCheck, manifestUrl } = require("./staleBuild");

const respond = (status) => {
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push({ url, opts });
    if (status instanceof Error) throw status;
    return { status };
  };
  return { fetchFn, calls };
};

test("a 404 for this build's manifest means a newer build is deployed", async () => {
  const { fetchFn, calls } = respond(404);
  const b = createStaleBuildCheck({ buildId: "abc", fetchFn });
  assert.strictEqual(b.knownStale(), false);
  assert.strictEqual(await b.check(), true);
  assert.strictEqual(b.knownStale(), true);
  assert.strictEqual(calls[0].url, manifestUrl("abc"));
  assert.strictEqual(calls[0].opts.method, "HEAD");
});

test("200, a 5xx or a network failure is never treated as stale", async () => {
  for (const s of [200, 502, 503, new Error("offline")]) {
    const b = createStaleBuildCheck({ buildId: "abc", fetchFn: respond(s).fetchFn });
    assert.strictEqual(await b.check(), false, String(s));
    assert.strictEqual(b.knownStale(), false);
  }
});

test("asks the server at most once per interval", async () => {
  let t = 0;
  const { fetchFn, calls } = respond(200);
  const b = createStaleBuildCheck({ buildId: "abc", fetchFn, now: () => t, everyMs: 1000 });
  await b.check();
  await b.check();
  t = 999;
  await b.check();
  assert.strictEqual(calls.length, 1);
  t = 1000;
  await b.check();
  assert.strictEqual(calls.length, 2);
});

test("no build id (dev or unknown) does nothing", async () => {
  const { fetchFn, calls } = respond(404);
  const b = createStaleBuildCheck({ buildId: "", fetchFn });
  assert.strictEqual(await b.check(), false);
  assert.strictEqual(calls.length, 0);
});
