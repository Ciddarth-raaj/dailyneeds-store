/**
 * IS THIS TAB RUNNING A BUILD THAT IS NO LONGER DEPLOYED?
 *
 * Next.js loads a page's code once and keeps it. Moving between pages that
 * were already opened never asks the server again, so a tab - or an
 * installed-app window on a store PC - left open for weeks keeps running
 * the code it first loaded, whatever has been deployed since. That is how a
 * manager was still shown the Aadhaar OTP screen (removed on 28 Oct, when
 * UIDAI discontinued OTP e-KYC) and its "The verification provider is
 * unavailable" error long after the QR flow had replaced it.
 *
 * Each deploy rsyncs `.next/static` with `--delete`, so the build this tab
 * came from has its `/_next/static/<buildId>/_buildManifest.js` removed. A
 * 404 there is the signal; anything else (network down, server restarting,
 * 5xx) is NOT treated as stale, so a flaky connection never reloads a page.
 *
 * The check runs at most once every CHECK_EVERY_MS. When it says stale, the
 * next page change is done as a full browser load, which fetches the new
 * build. Nobody's half-filled form is thrown away: the reload only happens
 * when the user was leaving the page anyway.
 */
const CHECK_EVERY_MS = 5 * 60 * 1000;

function manifestUrl(buildId) {
  return `/_next/static/${encodeURIComponent(buildId)}/_buildManifest.js`;
}

/**
 * `fetchFn` and `now` are injectable for tests. Returns:
 *   check()      asks the server (throttled); a promise of true only when it
 *                has said 404 for this build's manifest
 *   knownStale() what the last answer was, without asking - for the
 *                synchronous route-change handler
 */
function createStaleBuildCheck({ buildId, fetchFn, now = () => Date.now(), everyMs = CHECK_EVERY_MS } = {}) {
  let stale = false;
  let lastChecked = -Infinity;
  let inFlight = null;

  const check = async () => {
    if (!buildId || !fetchFn) return false;
    if (stale) return true;
    if (inFlight) return inFlight;
    if (now() - lastChecked < everyMs) return false;
    lastChecked = now();
    inFlight = (async () => {
      try {
        const res = await fetchFn(manifestUrl(buildId), { method: "HEAD", cache: "no-store" });
        if (res && res.status === 404) stale = true;
      } catch (err) {
        // Offline or the server is restarting: not evidence of a new build.
      }
      inFlight = null;
      return stale;
    })();
    return inFlight;
  };

  return { check, knownStale: () => stale };
}

module.exports = { createStaleBuildCheck, manifestUrl, CHECK_EVERY_MS };
