import API from "../util/api";

/**
 * Google Reviews API calls. Each returns the response body, or throws an Error
 * with the server's own explanation.
 */

const qs = (params = {}) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

const call = async (method, url, data) => {
  const { data: body } = await API.request({ method, url: `/google-reviews${url}`, data });
  if (!body || body.code !== 200) {
    throw new Error((body && (body.detail || body.msg)) || "Something went wrong");
  }
  return body;
};

const review = (id) => encodeURIComponent(id);

export const getStatus = () => call("GET", "/status");
export const getSummary = () => call("GET", "/summary");
export const getReviews = (filters) => call("GET", `?${qs(filters)}`);

/** AI draft, or `text` typed by a person. Posts nothing. */
export const draftReply = (reviewId, text) =>
  call("POST", `/${review(reviewId)}/draft`, text === undefined ? {} : { text });
export const editReply = (replyId, text) => call("PUT", `/replies/${replyId}`, { text });
export const skipReply = (replyId) => call("POST", `/replies/${replyId}/skip`, {});
/** Posts to Google. `text` is exactly what the person was shown. */
export const approveReply = (replyId, text) => call("POST", `/replies/${replyId}/approve`, { text });
export const editPostedReply = (reviewId, text) =>
  call("PUT", `/${review(reviewId)}/posted-reply`, { text, confirm: true });
export const deletePostedReply = (reviewId) => call("DELETE", `/${review(reviewId)}/posted-reply?confirm=true`);

export const syncNow = () => call("POST", "/sync", {});
export const startGoogleSignIn = () => call("GET", "/oauth/start");
export const setLocationOutlet = (locationId, outletId) =>
  call("PUT", `/locations/${locationId}`, { outlet_id: outletId });
