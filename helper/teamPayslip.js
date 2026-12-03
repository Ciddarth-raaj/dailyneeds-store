import API from "../util/api";

/**
 * TEAM PAYSLIPS - a reporting manager's read of their direct reports'
 * published payslips (`routes/team_payslip.js` on the backend).
 *
 * Both need `view_team_payslips`. Neither takes a manager: the server uses
 * the signed-in employee. What comes back is the manager's copy - no bank,
 * PAN, UAN, PF, ESI, advance or CTC - on screen and in the PDFs alike.
 */
const teamPayslip = {
  /** GET /team/payslips - who reports to me, and whether the month is published for each. */
  list: (year, month) =>
    new Promise((resolve, reject) => {
      API.get("/team/payslips", { params: { year, month } })
        .then((res) => resolve(res.data))
        .catch(reject);
    }),

  /** GET /team/payslips/detail - one direct report's payslip. Logged on the server. */
  detail: (employeeId, year, month) =>
    new Promise((resolve, reject) => {
      API.get("/team/payslips/detail", { params: { employee_id: employeeId, year, month } })
        .then((res) => resolve(res.data))
        .catch(reject);
    }),

  /**
   * POST /team/payslips/download - PDFs (base64) of up to 25 direct reports'
   * payslips for a month: `{ files: [{ employee_id, file_name, pdf_base64 }],
   * skipped: [{ employee_id, reason }] }`. Logged on the server.
   */
  download: (employeeIds, year, month) =>
    new Promise((resolve, reject) => {
      API.post("/team/payslips/download", { year, month, employee_ids: employeeIds })
        .then((res) => resolve(res.data))
        .catch(reject);
    }),
};

export default teamPayslip;
