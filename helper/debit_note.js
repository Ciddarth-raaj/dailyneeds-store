import API from "../util/api";

export const getAllDebitNote = async (filters) => {
  try {
    const response = await API.get(`/debit-note`, { params: filters });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updateDebitNote = async (purchase_id, data) => {
  try {
    const response = await API.put(`/debit-note/${purchase_id}`, data);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updateDebitNoteFlags = async (purchaseId, flags) => {
  try {
    const response = await API.put(`/debit-note/${purchaseId}/flags`, flags);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getAllDebitNoteFromTally = async (filters) => {
  try {
    const response = await API.get(`/debit-note-tally`, { params: filters });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

/** Marks what RetailPilot changed or cancelled as dealt with. */
export const resolveDebitNoteRetailPilotChange = async (debitNoteId, fingerprint) => {
  try {
    const response = await API.post(`/debit-note/${debitNoteId}/retailpilot-change/resolve`, {
      fingerprint,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const deleteDebitNoteTallyResponse = async (VoucherNo) => {
  try {
    const response = await API.delete(`/debit-note/delete-tally/${VoucherNo}`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const runRetailPilotDebitNoteSync = async ({ days, dryRun }) => {
  try {
    const response = await API.post(`/debit-note/retailpilot-sync`, {
      days,
      dry_run: dryRun,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};
