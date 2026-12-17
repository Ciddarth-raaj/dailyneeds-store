/**
 * Account Sheet - Tender Mix.
 *
 * The till slip splits the non-cash tenders into Card, EDC and UPI.
 * Card Sales is their sum; the backend stores it the same way
 * (utils/account_tender.js).
 *
 *   Card Sales = Card + EDC + UPI
 */
const { toPaise } = require("./accountDifference");

const TENDER_FIELDS = ["card_amount", "edc_amount", "upi_amount"];

/** Card + EDC + UPI in rupees, exact to the paisa; a blank field is 0. */
function getCardSales(values) {
  if (!values) return 0;
  const paise = TENDER_FIELDS.reduce(
    (sum, field) => sum + toPaise(values[field]),
    0
  );
  return paise / 100 + 0;
}

module.exports = { TENDER_FIELDS, getCardSales };
