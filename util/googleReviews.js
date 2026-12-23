/**
 * Google Reviews: wording and small decisions, kept out of the page so they
 * can be tested with `node --test util/googleReviews.test.js`.
 */

/** Google's limit is in bytes: a Tamil letter is 3. */
const byteLength = (s) => new TextEncoder().encode(String(s || "")).length;

const CONNECT_ERRORS = {
  DENIED: "Google was not connected: the sign-in was cancelled.",
  BAD_STATE: "That sign-in link was already used or is older than 10 minutes. Press Connect Google again.",
  NOT_CONFIGURED: "Google Reviews is not set up on the server yet.",
  NO_REFRESH_TOKEN: "Google did not give lasting access. Press Connect Google again and allow everything it asks for.",
  WRONG_ACCOUNT:
    "That Google login cannot see all 5 outlets (Dn1 to Dn5), so it was not connected. Sign in with the login that manages the listings.",
  GOOGLE_ERROR: "Google did not complete the sign-in. Try again in a few minutes.",
};
const connectError = (code) => CONNECT_ERRORS[code] || CONNECT_ERRORS.GOOGLE_ERROR;

/** "OFFENSIVE_CONTENT" -> "Offensive content" */
function violationText(code) {
  if (!code || code === "POLICY_VIOLATION_UNSPECIFIED") return "Google gave no reason";
  const s = String(code).replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Google's state of a reply that is on Google. */
function replyState(googleReply) {
  if (!googleReply) return null;
  if (googleReply.state === "REJECTED") {
    return { label: "Rejected by Google", colorScheme: "red", detail: violationText(googleReply.policy_violation) };
  }
  if (googleReply.state === "PENDING") return { label: "Google is checking it", colorScheme: "orange", detail: null };
  return { label: "Replied", colorScheme: "green", detail: null };
}

/**
 * What can be done with a review, from the server's answer.
 *   open     a draft that can be approved, edited or skipped
 *   stale    the customer edited the review: redraft first
 *   posting  sent, Google has not confirmed: nothing may be done
 *   none     no reply and no draft
 *   replied  a reply is on Google
 */
function stage(item) {
  const reply = item.reply;
  if (reply && reply.status === "POSTING") return "posting";
  if (item.google_reply) return "replied";
  if (reply && reply.action === "REPLY") {
    if (reply.status === "DRAFT" || reply.status === "FAILED") return "open";
    if (reply.status === "STALE") return "stale";
  }
  return "none";
}

module.exports = { byteLength, connectError, violationText, replyState, stage };
