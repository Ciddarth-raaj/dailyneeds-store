import API from "../util/api";

export const getAllPurchases = async (filters) => {
  try {
    const response = await API.get(`/purchase`, { params: filters });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getPurchaseById = async (purchase_id) => {
  try {
    const response = await API.get(`/purchase/${purchase_id}`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getPurchaseByRefNo = async (mmh_mrc_refno, retail_outlet_id) => {
  try {
    const response = await API.get(`/purchase/refno/${mmh_mrc_refno}`, {
      params: { retail_outlet_id },
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updatePurchase = async (purchase_id, data) => {
  try {
    const response = await API.put(`/purchase/${purchase_id}`, data);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updatePurchaseFlags = async (purchaseId, flags) => {
  try {
    const response = await API.put(`/purchase/${purchaseId}/flags`, flags);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getAllPurchasesFromTally = async (filters) => {
  try {
    const response = await API.get(`/purchase-tally`, { params: filters });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

/** Marks what RetailPilot changed after approval as dealt with. */
export const resolveRetailPilotChange = async (purchaseId, fingerprint) => {
  try {
    const response = await API.post(`/purchase/${purchaseId}/retailpilot-change/resolve`, {
      fingerprint,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

/** Removes the Tally response of one purchase, by its id. */
export const deletePurchaseTallyResponseForPurchase = async (purchaseId) => {
  try {
    const response = await API.delete(`/purchase/${purchaseId}/tally-response`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

// RetailPilot purchase sync, run by hand. dry_run true: a preview that writes
// nothing. Needs sync_retailpilot_purchases (admins always have it).
export const runRetailPilotPurchaseSync = async ({ days, dryRun }) => {
  try {
    const response = await API.post(`/purchase/retailpilot-sync`, {
      days,
      dry_run: dryRun,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const deletePurchaseTallyResponse = async (VoucherNo) => {
  try {
    const response = await API.delete(`/purchase/delete-tally/${VoucherNo}`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const createPurchaseOrder = async (data) => {
  try {
    const response = await API.post(`/purchase-order/with-pdf`, {
      ...data,
      should_generate_pdf: true,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getPurchaseOrders = async () => {
  try {
    const response = await API.get(`/purchase-order`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const getPurchaseOrderById = async (id) => {
  try {
    const response = await API.get(`/purchase-order/${id}/with-items`);
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updatePurchaseOrder = async (id, data) => {
  try {
    const response = await API.put(`/purchase-order/${id}/with-pdf`, {
      ...data,
      should_generate_pdf: true,
    });
    return response.data;
  } catch (err) {
    console.log(err);
    throw err;
  }
};
