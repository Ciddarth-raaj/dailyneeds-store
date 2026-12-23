/**
 * Add E-Payment import: turns the rows of a Paytm transaction report into one
 * entry per Paytm TID.
 */

// "Bank/Gateway" code in the report -> field on the e-book entry.
const GATEWAY_FIELDS = {
  HDUR: "hdur", // UPI
  HFPP: "hfpp", // Card
  RBDC: "hfpp", // Card
  SEDC: "sedc", // Sodexo
  PPBL: "ppbl", // Paytm
};

const REQUIRED_COLUMNS = [
  "Transaction_Date",
  "POS_ID",
  "Bank/Gateway",
  "Amount",
];

// The report wraps text values in single quotes.
const clean = (value) => String(value ?? "").replace(/'/g, "").trim();

const parseReportDate = (value) => {
  // Only the report's own format. A re-saved file can hold 11/12/2026, which
  // may be either month, and saving replaces whatever is stored for the date.
  const match = clean(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|$)/);
  const date = match && new Date(+match[1], +match[2] - 1, +match[3]);

  if (!date || date.getMonth() !== +match[2] - 1) {
    throw new Error(
      `Unable to read the transaction date "${clean(
        value
      )}". Please import the original Paytm file without re-saving it.`
    );
  }
  return date;
};

/**
 * @returns {{ date: Date, posList: object[], unknownGateways: { code: string, count: number, amount: number }[] }}
 */
const parseEpaymentRows = ({ headers, rows }) => {
  const missing = REQUIRED_COLUMNS.filter((name) => !headers.includes(name));
  if (missing.length > 0) {
    throw new Error(`Wrong file. Missing columns: ${missing.join(", ")}`);
  }
  if (rows.length === 0) {
    throw new Error("The file has no transactions");
  }

  const date = parseReportDate(rows[0].Transaction_Date);
  const entries = {};
  const unknown = {};

  rows.forEach((row) => {
    const paytm_tid = clean(row.POS_ID);
    if (!paytm_tid) return;

    const amount = Number(clean(row.Amount).replace(/,/g, "") || NaN);
    if (Number.isNaN(amount)) {
      throw new Error(`Invalid amount "${row.Amount}" for TID ${paytm_tid}`);
    }

    if (!entries[paytm_tid]) {
      entries[paytm_tid] = {
        paytm_tid,
        hdur: 0,
        hfpp: 0,
        sedc: 0,
        ppbl: 0,
        is_imported: true,
      };
    }

    const code = clean(row["Bank/Gateway"]) || "(blank)";
    const field = GATEWAY_FIELDS[code];
    if (field) {
      entries[paytm_tid][field] += amount;
      return;
    }

    if (!unknown[code]) unknown[code] = { code, count: 0, amount: 0 };
    unknown[code].count += 1;
    unknown[code].amount += amount;
  });

  return {
    date,
    posList: Object.values(entries),
    unknownGateways: Object.values(unknown),
  };
};

module.exports = { parseEpaymentRows };
