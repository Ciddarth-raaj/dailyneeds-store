import API from "../util/api";

/**
 * Send the missing punch PDFs to the store Telegram groups now - the same job
 * as the 9:30 am one. Administrators only; the server refuses anyone else.
 */
const missingPunchStoreReport = {
  sendNow: () => API.post("/attendance/missing-punch-store-report/send").then((res) => res.data),
};

export default missingPunchStoreReport;
