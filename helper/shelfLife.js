import API from "../util/api";
import { toQueryString } from "../util/expiryLog";

/** Shelf life API (backend routes/shelf_life.js). Each returns the response body. */

export const getShelfLifeConfig = async () => (await API.get(`/shelf-life/config`)).data;

export const lookupShelfLifeBarcode = async (barcode) =>
  (await API.get(`/shelf-life/lookup?${toQueryString({ barcode })}`)).data;

export const searchShelfLifeItems = async (q, mrp) => (await API.get(`/shelf-life/search?${toQueryString({ q, mrp })}`)).data;

export const saveShelfLife = async (body) => (await API.post(`/shelf-life`, body)).data;

export const updateShelfLife = async (id, body) => (await API.patch(`/shelf-life/${id}`, body)).data;

export const getShelfLifeList = async (filters = {}) => (await API.get(`/shelf-life?${toQueryString(filters)}`)).data;

export const getShelfLifeSuppliers = async () => (await API.get(`/shelf-life/suppliers`)).data;

/** Read the dates from a photo of the pack. body: { image (base64), media_type }. Saves nothing. */
export const readShelfLifePhoto = async (body) => {
  try {
    return (await API.post(`/shelf-life/read-photo`, body, { timeout: 60000 })).data;
  } catch (e) {
    const data = e && e.response && e.response.data;
    return data && typeof data === "object" ? data : { code: 500, msg: "Could not reach the server" };
  }
};
