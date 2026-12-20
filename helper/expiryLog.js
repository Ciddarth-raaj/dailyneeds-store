import API from "../util/api";
import { toQueryString } from "../util/expiryLog";

/**
 * Expiry log API (backend routes/expiry_log.js). Each returns the response
 * body; an error body carries `code` and `msg`.
 */

export const getExpiryLogConfig = async () => (await API.get(`/expiry-log/config`)).data;

export const lookupBarcode = async (barcode, outletId) =>
  (await API.get(`/expiry-log/lookup?${toQueryString({ barcode, outlet_id: outletId })}`)).data;

export const searchItems = async (q, mrp, outletId) =>
  (await API.get(`/expiry-log/search?${toQueryString({ q, mrp, outlet_id: outletId })}`)).data;

export const saveExpiryEntry = async (body) => (await API.post(`/expiry-log`, body)).data;

export const updateExpiryEntry = async (id, body) => (await API.patch(`/expiry-log/${id}`, body)).data;

export const getExpiryLog = async (filters = {}) => (await API.get(`/expiry-log?${toQueryString(filters)}`)).data;

export const getExpiryLogSuppliers = async () => (await API.get(`/expiry-log/suppliers`)).data;
