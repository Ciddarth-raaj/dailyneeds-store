import API from "../util/api";

/**
 * Products Expiry Checker API - see backend products_expiry_checker_api.md
 * Base path: /products-expiry-checker
 */

export const getProductsExpiryCheckers = () => {
  return API.get("/products-expiry-checker").then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data;
    throw new Error(data?.msg || "Failed to fetch products expiry checkers");
  });
};

export const getProductsExpiryCheckerById = (id) => {
  return API.get(`/products-expiry-checker/${id}`).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data.data;
    if (data?.code === 404) return null;
    throw new Error(data?.msg || "Failed to fetch products expiry checker");
  });
};

export const createProductsExpiryChecker = (body) => {
  return API.post("/products-expiry-checker", body).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data;
    throw new Error(data?.msg || "Failed to create products expiry checker");
  });
};

export const updateProductsExpiryChecker = (id, body) => {
  return API.put(`/products-expiry-checker/${id}`, body).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data;
    throw new Error(data?.msg || "Failed to update products expiry checker");
  });
};

export const deleteProductsExpiryChecker = (id) => {
  return API.delete(`/products-expiry-checker/${id}`).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data;
    throw new Error(data?.msg || "Failed to delete products expiry checker");
  });
};

/**
 * Upsert one item (insert or update by checker id + branch id).
 * POST /products-expiry-checker/items
 * Body: { products_expiry_checker_id, branch_id, qty, is_verified? }
 */
export const createOrUpdateExpiryCheckerItem = (body) => {
  return API.post("/products-expiry-checker/items", body).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data;
    throw new Error(data?.msg || "Failed to save expiry checker item");
  });
};

// 5xx answers reject in axios; show the server's own message (e.g. "Photo
// reading is not set up on the server") rather than "status code 503".
const serverMessage = (err) => {
  throw new Error(err?.response?.data?.msg || err?.message || "Request failed");
};

/**
 * Expiry log from photos.
 * POST /products-expiry-checker/scan  { photos: [{ url }] }  (1-2 uploaded photo URLs)
 * Reads the packs and proposes item-master matches. Writes nothing.
 */
export const scanExpiryPhotos = (photos) => {
  return API.post("/products-expiry-checker/scan", { photos }).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data.data;
    throw new Error(data?.msg || "Could not read the photos");
  }, serverMessage);
};

/**
 * POST /products-expiry-checker/scan/save
 * { branch_id, ref_file, ref_file_2, rows: [{ product_id, expiry_date, qty }] }
 */
export const saveExpiryScan = (body) => {
  return API.post("/products-expiry-checker/scan/save", body).then((res) => {
    const data = res?.data ?? res;
    if (data?.code === 200) return data.data;
    throw new Error(data?.msg || "Failed to save to the expiry log");
  }, serverMessage);
};
