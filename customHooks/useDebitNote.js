import { useEffect, useState } from "react";
import {
  deleteDebitNoteTallyResponse,
  getAllDebitNote,
  resolveDebitNoteRetailPilotChange,
  updateDebitNote,
  updateDebitNoteFlags,
} from "../helper/debit_note";

export function useDebitNote(filters) {
  const [purchase, setPurchase] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPurchase = async (noRefresh = false) => {
    try {
      if (!noRefresh) {
        setLoading(true);
        setPurchase([]);
      }

      const data = await getAllDebitNote(filters);
      if (data.code === 200) {
        setPurchase(data.data);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const updatePurchaseHandler = async (purchase_id, data) => {
    try {
      const response = await updateDebitNote(purchase_id, data);
      await approvePurchase(purchase_id);
      if (response.code === 200) {
        await fetchPurchase(true);
      }

      return response;
    } catch (err) {
      setError(err);
    }
  };

  const updatePurchaseFlagsHandler = async (purchaseId, flags) => {
    try {
      const response = await updateDebitNoteFlags(purchaseId, flags);
      if (response.code === 200) {
        await fetchPurchase(true);
      }

      return response;
    } catch (err) {
      setError(err);
    }
  };

  const approvePurchase = async (purchase_id) => {
    await updateDebitNoteFlags(purchase_id, {
      is_approved: true,
      has_updated: false,
    });
  };

  const unapprovePurchase = async (purchase_id) => {
    await updateDebitNoteFlags(purchase_id, {
      is_approved: false,
      has_updated: false,
    });
    await fetchPurchase(true);
  };

  // The server's answer is returned as it is (409: changed again
  // meanwhile), and the list is reloaded either way.
  const resolveRetailPilotChange = async (debitNoteId, fingerprint) => {
    const response = await resolveDebitNoteRetailPilotChange(debitNoteId, fingerprint);
    await fetchPurchase(true);
    return response;
  };

  const deleteDebitNoteTallyResponseHandler = async (VoucherNo) => {
    try {
      const response = await deleteDebitNoteTallyResponse(VoucherNo);

      if (response.code === 200) {
        await fetchPurchase(true);
      }

      return response;
    } catch (err) {
      setError(err);
    }
  };

  useEffect(() => {
    fetchPurchase();
  }, [filters]);

  return {
    purchase,
    setPurchase,
    loading,
    error,
    refetch: fetchPurchase,
    updatePurchase: updatePurchaseHandler,
    updatePurchaseFlags: updatePurchaseFlagsHandler,
    unapprovePurchase: unapprovePurchase,
    resolveRetailPilotChange,
    deleteDebitNoteTallyResponse: deleteDebitNoteTallyResponseHandler,
  };
}
