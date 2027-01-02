export const BROWSER_EVENTS = new Set(["page_view", "product_view", "add_to_cart", "click_share"]);

export function normalizePath(pathname) {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
}

export function readAttribution(search, existing = {}) {
  const params = new URLSearchParams(search);
  const keys = ["utm_source", "utm_medium", "utm_campaign"];
  const attribution = { ...existing };
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) attribution[key] = value.slice(0, 120);
  }
  return attribution;
}

export function eventPayload(eventName, context = {}) {
  if (!BROWSER_EVENTS.has(eventName)) return null;
  const payload = { event_name: eventName };
  for (const key of ["product_id", "article_id", "utm_source", "utm_medium", "utm_campaign", "device_type", "region"]) {
    if (context[key] !== undefined && context[key] !== null && context[key] !== "") payload[key] = context[key];
  }
  return payload;
}

export function filterProducts(products, { query = "", category = "all", inStock = false, sort = "featured", minPrice = "", maxPrice = "" } = {}) {
  const fold = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ","d");
  const needle = fold(query.trim());
  const minimum = minPrice === "" || minPrice === null ? null : Number(minPrice);
  const maximum = maxPrice === "" || maxPrice === null ? null : Number(maxPrice);
  const filtered = products.filter((product) => {
    const text = fold(`${product.id || ""} ${product.name || ""} ${product.description || ""} ${product.category || ""} ${product.producer_name || ""} ${product.region || ""}`);
    const price = Number(product.price);
    return (!needle || text.includes(needle))
      && (category === "all" || product.category === category)
      && (!inStock || Boolean(product.in_stock))
      && (minimum === null || (Number.isFinite(price) && price >= minimum))
      && (maximum === null || (Number.isFinite(price) && price <= maximum));
  });
  if (sort === "price-asc") filtered.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === "price-desc") filtered.sort((a, b) => Number(b.price) - Number(a.price));
  if (sort === "name") filtered.sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
  return filtered;
}

export function formatVnd(amount) {
  if (amount === null || amount === undefined || amount === "" || !Number.isFinite(Number(amount))) return "Chưa có giá";
  return `${new Intl.NumberFormat("vi-VN").format(Number(amount))}₫`;
}

export function deviceType(width = globalThis.innerWidth || 1280) {
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

export function traceStatusLabel(status) {
  return ({ active: "Đang hiệu lực", recalled: "Đã thu hồi", expired: "Đã hết hạn" })[status] || "Trạng thái chưa được xác nhận";
}

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
