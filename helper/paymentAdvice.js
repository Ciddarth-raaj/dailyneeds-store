import API from "../util/api";

/**
 * Supplier Payment Advice (WhatsApp) API calls. Each returns the response
 * body; an error body carries `code` and `msg`.
 */

const qs = (params = {}) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

export const getPaymentAdviceSummary = async (filters = {}) =>
  (await API.get(`/payment-advice/summary?${qs(filters)}`)).data;

export const getPaymentAdvices = async (filters = {}) => (await API.get(`/payment-advice?${qs(filters)}`)).data;

export const resendPaymentAdvice = async (id, force = false) =>
  (await API.post(`/payment-advice/${id}/resend`, { force })).data;

export const skipPaymentAdvice = async (id) => (await API.post(`/payment-advice/${id}/skip`, {})).data;

export const setSupplierWhatsapp = async (payload) => (await API.put(`/payment-advice/contact`, payload)).data;

/**
 * Open the advice PDF in a new tab. `responseType: "blob"` with
 * `transformResponse` disabled, because the shared axios instance parses
 * every response as JSON and would destroy a binary body.
 */
export const openPaymentAdvicePdf = async (id) => {
  const res = await API.request({
    method: "GET",
    url: `/payment-advice/${id}/pdf`,
    responseType: "blob",
    transformResponse: [(data) => data],
  });
  const blob = res.data;
  if (!blob || (blob.type && String(blob.type).includes("json"))) {
    let msg = "Could not open the PDF";
    try {
      msg = JSON.parse(await blob.text()).msg || msg;
    } catch (_) {
      /* keep the default */
    }
    throw new Error(msg);
  }
  const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
