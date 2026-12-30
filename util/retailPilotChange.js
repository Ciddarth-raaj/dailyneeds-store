/**
 * What RetailPilot changed on a bill after it was approved or pushed to
 * Tally (purchase.retailpilot_change, from the sync). The bill itself is
 * left as it was, so Accounts correct the voucher by hand.
 *
 * Plain CommonJS with no dependencies, so `node --test` loads it as is.
 */

const isPushed = (item) =>
  !!(item && (item.VoucherNo || (item.tally_response && item.tally_response.voucher_no)));

const formatAmount = (v) =>
  Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** One side of a change ({ type, from, to }) as shown. */
function formatChangeValue(type, value) {
  if (type === "amount") return formatAmount(value);
  if (value == null || value === "") return "-";
  if (type === "date") return String(value).slice(0, 10).split("-").reverse().join("-");
  return String(value);
}

const changeLines = (changes) =>
  (changes || []).map(
    (c) => `${c.field}: ${formatChangeValue(c.type, c.from)} → ${formatChangeValue(c.type, c.to)}`
  );

/** What Accounts should do, and the button that says it is done. */
function changeGuidance(item) {
  return isPushed(item)
    ? {
        text: "This bill is already in Tally with the old values. Correct the voucher in Tally, then mark it here. Unlocking the bill does not correct Tally.",
        button: "Corrected in Tally",
        confirm: "Have you corrected this voucher in Tally? The alert is removed and recorded against your name.",
      }
    : {
        text: "This bill was approved with the old values and is not in Tally yet. Unlock it and run RetailPilot Sync to bring in the new values, then approve it again. If the approved values are right, mark it as checked.",
        button: "Mark as checked",
        confirm: "Keep the approved values? They will go to Tally as they are. The alert is removed and recorded against your name.",
      };
}

module.exports = { isPushed, formatChangeValue, changeLines, changeGuidance };
