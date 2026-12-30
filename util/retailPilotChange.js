/**
 * What RetailPilot changed on a purchase bill or debit note after it was
 * approved or pushed to Tally (retailpilot_change, from the sync). The bill
 * itself is left as it was, so Accounts correct the voucher by hand.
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

/** RetailPilot's status when it is why the debit note is flagged, or null. */
function inactiveStatus(item) {
  const change = ((item && item.retailpilot_change && item.retailpilot_change.changes) || []).find(
    (c) => c.field === "Status" && c.to !== "Active"
  );
  return change ? change.to : null;
}

/** The badge of a flagged debit note, or null. */
function debitNoteChangeLabel(item) {
  if (!item || !item.retailpilot_change) return null;
  return inactiveStatus(item) === "CANCELLED" ? "Cancelled in RetailPilot" : "Changed in RetailPilot";
}

/** changeGuidance for a debit note, which the sync leaves to Accounts once saved. */
function debitNoteChangeGuidance(item) {
  const recorded = "The alert is removed and recorded against your name.";
  if (inactiveStatus(item)) {
    return isPushed(item)
      ? {
          text: "This debit note is no longer active in RetailPilot but is already in Tally. Cancel the voucher in Tally, then mark it here.",
          button: "Cancelled in Tally",
          confirm: `Have you cancelled this voucher in Tally? ${recorded}`,
        }
      : {
          text: "This debit note is no longer active in RetailPilot. Do not approve it: approved debit notes go to Tally. If it is approved, unlock it.",
          button: "Mark as checked",
          confirm: `Have you made sure this debit note is not approved? ${recorded}`,
        };
  }
  return isPushed(item)
    ? {
        text: "This debit note is already in Tally with the old values. Correct the voucher in Tally, then mark it here. Unlocking it does not correct Tally.",
        button: "Corrected in Tally",
        confirm: `Have you corrected this voucher in Tally? ${recorded}`,
      }
    : {
        text: "This debit note was saved with the old values and is not in Tally yet. The sync does not change it any more: unlock it if needed, enter the new values and approve it. The alert goes on the next sync. If the saved values are right, mark it as checked.",
        button: "Mark as checked",
        confirm: `Keep the saved values? They go to Tally as they are once approved. ${recorded}`,
      };
}

/** Whether the sync brings this bill from RetailPilot (not an old GoFrugal one). */
const isRetailPilotBill = (item) =>
  !!(item && (item.retailpilot || String(item.mprh_pr_no || "").startsWith("REC-")));

/**
 * The line saying whether a bill agrees with RetailPilot, from
 * retailpilot_check (the last sync's values against the bill as it is now).
 * Null for a bill not from RetailPilot, and while an open change is shown.
 * @returns {{ status: "matches"|"differs"|"unchecked", checkedAt, lines }}
 */
function checkState(item) {
  if (!isRetailPilotBill(item) || item.retailpilot_change) return null;
  const check = item.retailpilot_check;
  if (!check) return { status: "unchecked", checkedAt: null, lines: [] };
  const lines = changeLines(check.differences);
  return { status: lines.length ? "differs" : "matches", checkedAt: check.checked_at, lines };
}

/**
 * For a bill in Tally whose total there is not the total here (by more than
 * a rupee, as on the Difference pages): { tally, dnds }, otherwise null.
 */
function tallyMismatch(item) {
  if (!isPushed(item)) return null;
  const tally = Number(item.InvoiceValue);
  const dnds = Number(item.total_amount);
  if (!item.InvoiceValue || !Number.isFinite(tally) || !Number.isFinite(dnds)) return null;
  if (Math.abs(Math.abs(tally) - Math.abs(dnds)) <= 1) return null;
  return { tally: formatAmount(tally), dnds: formatAmount(dnds) };
}

module.exports = { isPushed, checkState, tallyMismatch, formatChangeValue, changeLines, changeGuidance, debitNoteChangeLabel, debitNoteChangeGuidance };
