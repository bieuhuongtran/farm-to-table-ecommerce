async function request(path, { method = "GET", body, csrfToken, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (csrfToken && !["GET", "HEAD"].includes(method)) headers["X-CSRF-Token"] = csrfToken;
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: "include",
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Không kết nối được API. Hãy kiểm tra backend và máy chủ frontend.");
  }
  const contentType = response.headers.get("content-type") || "";
  const result = contentType.includes("application/json") ? await response.json() : {};
  if (!response.ok) {
    const error = new Error(result.error || result.message || `Yêu cầu thất bại (${response.status}).`);
    error.status = response.status;
    error.body = result;
    throw error;
  }
  return result;
}

export const api = {
  guest: () => request("/api/demo/guest",{method:"POST"}),
  seller: () => request("/api/seller"),
  submitItem: (body, csrfToken) => request("/api/seller", {method:"POST",body,csrfToken}),
  publish: (id, is_active, csrfToken) => request(`/api/products/${id}`,{method:"PATCH",body:{is_active},csrfToken}),
  stock: (body, csrfToken) => request("/api/inventory/adjust",{method:"POST",body,csrfToken}),
  review: (body, csrfToken) => request("/api/reviews",{method:"POST",body,csrfToken}),
  moveOrder: (id,status,csrfToken) => request(`/api/orders/${id}/status`,{method:"PATCH",body:{status},csrfToken}),
  cancelOrder: (id, csrfToken) => request(`/api/orders/${encodeURIComponent(id)}/status`, { method: "PATCH", body: { status: "cancelled" }, csrfToken }),
  createVoucher: (body, csrfToken) => request("/api/vouchers", { method: "POST", body, csrfToken }),
  setFlashSale: (id, body, csrfToken) => request(`/api/products/${encodeURIComponent(id)}/flash-sale`, { method: "PUT", body, csrfToken }),
  setProductImage: (id, body, csrfToken) => request(`/api/products/${encodeURIComponent(id)}/image`, { method: "PUT", body, csrfToken }),
  locations: (id="") => request("/api/shipping/locations?province="+encodeURIComponent(id)),
  quote: (body,csrfToken) => request("/api/shipping/quote",{method:"POST",body,csrfToken}),
  request,
  shipping: () => request("/api/shipping"),
  vouchers: () => request("/api/vouchers"),
  sales: () => request("/api/flash-sales"),
  me: () => request("/api/auth/me"),
  login: (body) => request("/api/auth/login", { method: "POST", body }),
  register: (body) => request("/api/auth/register", { method: "POST", body }),
  logout: (csrfToken) => request("/api/auth/logout", { method: "POST", csrfToken }),
  products: ({ query = "", category = "" } = {}) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    return request(`/api/products${params.size ? `?${params}` : ""}`);
  },
  product: (id) => request(`/api/products/${encodeURIComponent(id)}`),
  cart: (csrfToken) => request("/api/cart", { csrfToken }),
  addCartItem: (productId, quantity, csrfToken, attribution) => request("/api/cart/items", { method: "POST", body: { ...attribution, product_id: productId, quantity }, csrfToken }),
  updateCartItem: (productId, quantity, csrfToken) => request(`/api/cart/items/${encodeURIComponent(productId)}`, { method: "PATCH", body: { quantity }, csrfToken }),
  deleteCartItem: (productId, csrfToken) => request(`/api/cart/items/${encodeURIComponent(productId)}`, { method: "DELETE", csrfToken }),
  validateVoucher: (code, csrfToken) => request("/api/vouchers/validate", { method: "POST", body: { code }, csrfToken }),
  createOrder: (body, csrfToken) => request("/api/orders", { method: "POST", body, csrfToken }),
  orders: () => request("/api/orders?mine=1"),
  order: (id) => request(`/api/orders/${encodeURIComponent(id)}`),
  checkBank: (orderId, csrfToken) => request("/api/payments/payos/check", { method: "POST", body: { order_id: orderId }, csrfToken }),
  paymentSession: (orderId, csrfToken, provider) => request(provider === "payos" ? "/api/payments/payos/session" : "/api/payments/sandbox/session", { method: "POST", body: { order_id: orderId }, csrfToken }),
  confirmSandbox: (reference, outcome, csrfToken) => request("/api/payments/sandbox/confirm", { method: "POST", body: { reference, outcome }, csrfToken }),
  track: (payload, csrfToken) => request("/api/events", { method: "POST", body: payload, csrfToken }),
  khoaProducts: () => request("/khoa/api/products"),
  khoaBatches: () => request("/khoa/api/batches"),
};
