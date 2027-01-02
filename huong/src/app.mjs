import { mountManagement } from "./management.mjs";
import { byId, photos } from "./photos.mjs";
import { groups, displayRecord, readSaved } from "./market.mjs";
const saved = readSaved();
import { api } from "./api.mjs";
import { articleBySlug, articles } from "./content.mjs";
import { deviceType, escapeHtml, eventPayload, filterProducts, formatVnd, normalizePath, readAttribution, traceStatusLabel } from "./core.mjs";

const app = document.querySelector("#app");
const state = {
  user: null,
  csrfToken: "",
  products: [],
  references: [],
  shipping: [], sales: [], vouchers: [], batches: [],
  catalogStatus: "loading",
  cart: null,
  cartStatus: "idle",
  orders: [],
  attribution: {},
  voucherCode: "",
  voucher: null,
  notice: "",
  noticeType: "success",
  busy: false,
  payment: null,
  qrStream: null,
  qrScanToken: 0,
};

const path = () => normalizePath(location.pathname);
const e = escapeHtml;
const safeExternalUrl = (value) => {
  if (/^\/assets\/commons\/\d+\.jpg$/.test(value)) return value;
  try {
    const url = new URL(String(value));
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
};
const icon = (name, size = 20) => {
  const paths = {
    leaf: '<path d="M20 4c-7.4 0-13 3.5-13 9.5A6.5 6.5 0 0 0 13.5 20C19.5 20 20 4 20 4Z"/><path d="M4 21c3-6 6-8 11-11"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    bag: '<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
    box: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v9l9 5 9-5V8M12 13v9"/>',
    heart: '<path d="M20.8 8.8c0 5.5-8.8 10.2-8.8 10.2S3.2 14.3 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    user: '<path d="M20 21v-1.5a4.5 4.5 0 0 0-4.5-4.5h-7A4.5 4.5 0 0 0 4 19.5V21"/><circle cx="12" cy="7" r="4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    fruit: '<circle cx="12" cy="14" r="7"/><path d="M12 7c0-3 2-4 5-4M12 8c-1-3-3-4-5-4"/>',
    jar: '<path d="M8 4h8M9 4v3l-3 3v10h12V10l-3-3V4"/><path d="M7 12h10M10 15h4"/>',
    coffee: '<path d="M5 9h12v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M17 11h2a2 2 0 0 1 0 4h-2M8 5c-1-1 1-2 0-3M12 5c-1-1 1-2 0-3"/>',
    fish: '<path d="M3 12s4-6 11-6c3 0 5 2 7 6-2 4-4 6-7 6-7 0-11-6-11-6Z"/><path d="m3 12-2-4v8l2-4ZM14 9v.01M9 14c1 1 2 1 3 0"/>',
    honey: '<path d="m12 3 7 4v9l-7 5-7-5V7l7-4Z"/><path d="M8 11c0 2 4 2 4 4s4 2 4 0M12 3v5"/>',
    drink: '<path d="M7 3h10l2 18H5L7 3Z"/><path d="M6 8h12M9 5h6"/>',
    grain: '<path d="M12 21V4M12 8c-3 0-5-2-5-4 3 0 5 1 5 4ZM12 12c3 0 5-2 5-4-3 0-5 1-5 4ZM12 16c-3 0-5-2-5-4 3 0 5 1 5 4ZM12 19c3 0 5-2 5-4-3 0-5 1-5 4Z"/>',
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.leaf}</svg>`;
};

function link(href, label, extra = "") {
  return `<a data-link href="${href}" ${extra}>${label}</a>`;
}

function header() {
  const current = path();
  const cartCount = (state.cart?.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const active = (href) => current === href || (href !== "/" && current.startsWith(href)) ? "is-active" : "";
  return `<div class="announcement"><div class="container announcement-inner"><span>${icon("leaf", 15)} ${state.demo ? "OCOP Sơn La · Hàng mẫu chỉ đặt thử" : "Nông sản theo mùa, thông tin rõ ràng"}</span><span class="announcement-note">${state.demo ? "Thanh toán payOS cho hàng đã xác nhận" : "Tra cứu nguồn gốc ngay trên từng sản phẩm"}</span></div></div>
    <header class="site-header"><div class="container header-inner">
      ${link("/", `<span class="brand-icon">${icon("leaf", 24)}</span><span class="brand-name">Mùa<span>Lành</span><small>FARM TO TABLE</small></span>`, 'class="brand"')}
      <nav class="desktop-nav" aria-label="Điều hướng chính">${link("/san-pham", "Sản phẩm", `class="${active("/san-pham")}"`)}${link("/truy-xuat", "Truy xuất", `class="${active("/truy-xuat")}"`)}${link("/blog", "Câu chuyện", `class="${active("/blog")}"`)}${link("/uu-dai", "Ưu đãi", `class="${active("/uu-dai")}"`)}</nav>
      <div class="header-actions">${link("/san-pham?saved=1",icon("heart"),'class="icon-button" aria-label="Đã yêu thích"')}<button class="icon-button search-shortcut" data-action="focus-search" aria-label="Tìm kiếm">${icon("search")}</button>${link("/gio-hang", `${icon("bag")}<span class="bag-count">${cartCount}</span>`, `class="bag-link ${active("/gio-hang")}" aria-label="Giỏ hàng, ${cartCount} sản phẩm"`)}${state.user ? `<button class="account-pill" data-link-href="/tai-khoan" aria-label="Tài khoản ${e(state.user.full_name)}">${icon("user", 16)}<span>${e(state.user.full_name.split(" ").at(-1))}</span></button>` : link("/dang-nhap", "Đăng nhập", 'class="login-link"')}
      <button class="icon-button mobile-menu-button" data-action="menu" aria-label="Mở menu">${icon("menu")}</button></div>
    </div><nav class="mobile-nav" aria-label="Điều hướng di động" hidden>${link("/san-pham", "Sản phẩm")}${link("/truy-xuat", "Truy xuất")}${link("/blog", "Câu chuyện")}${link("/uu-dai", "Ưu đãi")}${state.user ? link("/tai-khoan","Tài khoản") : link("/dang-nhap","Đăng nhập")}${manager()?link("/quan-ly","Quản lý"):""}</nav></header>`;
}

function footer() {
  return `<footer class="site-footer"><div class="container footer-grid"><div class="footer-brand"><a data-link href="/" class="brand"><span class="brand-icon">${icon("leaf", 24)}</span><span class="brand-name">Mùa<span>Lành</span><small>FARM TO TABLE</small></span></a><p>Một trải nghiệm mua sắm nông sản đang được hoàn thiện dựa trên dữ liệu có nguồn.</p><span class="footer-source">Thông tin chưa có nguồn xác nhận sẽ không được trình bày như dữ liệu thật.</span></div>
    <div><h3>Khám phá</h3>${link("/san-pham", "Danh mục sản phẩm")}${link("/truy-xuat", "Tra cứu QR")}${link("/uu-dai", "Chương trình ưu đãi")}</div>
    <div><h3>Đồng hành</h3>${link("/nguoi-ban", "Kênh người bán")}${link("/blog", "Cẩm nang")}${link("/don-hang", "Theo dõi đơn hàng")}${manager()?link("/quan-ly","Quản lý cửa hàng"):""}${state.user?'<button data-action="logout">Đăng xuất</button>':link("/dang-nhap","Tài khoản")}</div>
    <div class="footer-help"><span class="eyebrow">MINH BẠCH TỪ DỮ LIỆU</span><p>Thông tin nguồn, lô hàng và trạng thái giao dịch chỉ xuất hiện khi API tương ứng cung cấp bản ghi.</p></div></div><div class="container footer-bottom"><span>© 2026 Mùa Lành</span><span>Website học phần • Bản MVP</span></div></footer>`;
}

function shell(content) {
  app.innerHTML = `${header()}<main id="main">${content}</main>${footer()}<div class="toast-region" role="status" aria-live="polite">${state.notice ? `<div class="toast ${state.noticeType}">${e(state.notice)}</div>` : ""}</div>`;
}

function setNotice(message, type = "success") {
  state.notice = message;
  state.noticeType = type;
  document.querySelector(".toast-region")?.replaceChildren();
  if (!message) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.querySelector(".toast-region")?.append(toast);
  window.setTimeout(() => { if (state.notice === message) { state.notice = ""; toast.remove(); } }, 3800);
}

function banner({ eyebrow, title, intro, crumbs = [] }) {
  return `<section class="page-banner"><div class="container"><div class="breadcrumbs">${link("/", "Trang chủ")}${crumbs.map((crumb) => `<span>/</span><span>${e(crumb)}</span>`).join("")}</div><div class="page-banner-copy"><span class="eyebrow">${e(eyebrow)}</span><h1>${title}</h1><p>${e(intro)}</p></div><span class="banner-sun" aria-hidden="true">${icon("spark", 48)}</span></div></section>`;
}

function loading(text = "Đang tải dữ liệu từ hệ thống…") {
  return `<div class="state-card loading-state"><span class="loader"></span><p>${e(text)}</p></div>`;
}

function emptyState(title, description, action = "") {
  return `<div class="state-card empty-state"><span class="state-symbol">${icon("box", 28)}</span><h3>${e(title)}</h3><p>${e(description)}</p>${action}</div>`;
}

function errorState(error, retry = "retry-catalog") {
  return `<div class="state-card error-state"><span class="state-symbol">${icon("shield", 28)}</span><h3>Chưa thể tải dữ liệu</h3><p>${e(error.message || "API chưa phản hồi. Hãy thử lại sau.")}</p><button class="button button-secondary" data-action="${retry}">Thử lại</button></div>`;
}

function categoryIcon() {
  return icon("leaf", 54);
}

function productCard(product, index = 0) {
  const dest = "/san-pham/"+encodeURIComponent(product.demo ? product.sku : product.id);
  const name = e(product.name || "Sản phẩm");
  const location = [product.producer_name, product.region].filter(Boolean).join(" · ");
  return `<article class="product-card">${saveButton(product.demo ? product.sku : String(product.id))}<a data-link class="product-art art-tone-${index % 4}" href="${dest}" aria-label="Xem ${name}">${safeExternalUrl(product.image_url)?`<img style="width:100%;height:100%;object-fit:cover" src="${e(product.image_url)}" alt="${e(product.name)}" loading="lazy">`:`<span class="art-kicker">HÌNH MINH HỌA</span><span class="product-emoji" aria-hidden="true">${categoryIcon()}</span><span class="art-ring" aria-hidden="true"></span>`}</a><div class="product-card-copy"><div class="product-meta"><span>${e(product.category || "Danh mục đang cập nhật")}</span><span class="stock-dot ${product.in_stock ? "available" : "unavailable"}">${product.demo ? "Kho mẫu: "+product.stock_quantity+" "+e(product.unit) : !product.in_stock ? "Hết hàng" : product.payos ? "Mua qua payOS" : "Chưa mở bán"}</span></div><h3>${link(dest, name)}</h3>${location ? `<p class="product-origin">${icon("pin", 14)} ${e(location)}</p>` : `<p class="product-origin muted">Thông tin đơn vị cung cấp chưa có</p>`}<div class="product-buy-row"><div><strong>${formatVnd(product.price)}</strong><small>/ ${e(product.unit || "đơn vị")}</small></div><button class="round-add" data-action="add-to-cart" data-product="${e(product.id)}" aria-label="Thêm ${name} vào giỏ" ${product.in_stock && (!state.demo || product.demo || product.payos) ? "" : "disabled"}>+</button></div></div></article>`;
}

function productGrid(products) {
  if (!products.length) return emptyState("Chưa có sản phẩm phù hợp", "Thử từ khóa khác hoặc bỏ bớt bộ lọc.", link("/san-pham", "Xem tất cả sản phẩm", 'class="button button-primary"'));
  return `<div class="product-grid">${products.map(productCard).join("")}</div>`;
}

function plumJournal() {
  return `<details class="preview">
    <summary>Nhật ký sản xuất · Mận sấy gừng HTX 19/5</summary>
    <p>Ngày 10/11/2021, HTX ghi nhận hoàn thành công việc “Vùng nguyên liệu” tại Mộc Châu, Sơn La. Hồ sơ ghi diện tích 20 ha.</p>
    <p>2190 là mã sản phẩm trên eGap. Bản ghi lịch sử này chưa xác định lô hàng hiện tại.</p>
    <a class="text-link" href="https://ninhbinh.egap.vn/cong-viec/2190">Đọc nhật ký eGap ↗</a>
  </details>`;
}

function previewPanel() {
  return `<details class="preview">
    <summary>Thử mua mận sấy gừng 200 g · Sandbox</summary>
    <p>HTX 19/5 Mộc Châu · Mận Tam Hoa nguyên hạt. <a class="text-link" href="https://tripmart.vn/product/man-tam-hoa-moc-chau-say-deo-vi-gung-cay">Tripmart</a> ghi còn hàng ngày 23/12/2026, không công bố số lượng. Đây là kho tham khảo bên ngoài. Chỉ tính thử theo giá tham khảo, không thu tiền, giữ hàng hay tạo đơn thật.</p>
    <label>Số gói <select name="packs">${Array.from({length:10},(_,i)=>`<option>${i+1}</option>`).join("")}</select></label>
    <label>Giao nội tỉnh Sơn La <select name="zone"><option value="urban">Nội thành</option><option value="outer">Ngoại thành</option></select></label>
    <p>Giả định kiện hàng tính cước tối đa 3 kg, chưa gồm phụ phí.</p>
    <button class="button button-primary" data-action="preview">Tính tiền giỏ thử</button>
    <div aria-live="polite" class="quote"></div>
  </details>`;
}

async function previewCheckout(button) {
  const panel = button.closest(".preview");
  const box = panel.querySelector(".quote");
  const params = new URLSearchParams({quantity: panel.querySelector("[name=packs]").value,
    region: panel.querySelector("[name=zone]").value});
  if (button.dataset.result) params.set("outcome", button.dataset.result);
  const inputs = panel.querySelectorAll("button, select");
  inputs.forEach(el => el.disabled = true);
  try {
    const response = await fetch("/api/payments/sandbox/preview?" + params);
    if (!response.ok) throw new Error();
    const data = await response.json();
    box.innerHTML = `<p>${data.quantity} gói · ${formatVnd(data.subtotal)} + phí giao ${formatVnd(data.shipping_fee)}</p>
      <strong>Tổng thử ${formatVnd(data.total)}</strong>
      <p>Nguồn ngày 23/12/2026 · <a class="text-link" href="${e(data.source)}">Tripmart</a> · <a class="text-link" href="${e(data.carrier)}">GHN</a></p>
      ${data.payment_status === "paid" ? "<strong>Thanh toán thử thành công. Không trừ tiền.</strong>" :
      `${data.payment_status === "failed" ? "<p>Xác nhận chưa thành công. Bạn có thể thử lại.</p>" : ""}
      <button class="button button-primary" data-action="preview" data-result="success">Thanh toán thử</button>
      <button class="button button-quiet" data-action="preview" data-result="failed">Thử trường hợp thất bại</button>`}`;
  } catch {
    box.textContent = "Không lấy được báo giá thử. Vui lòng thử lại.";
  } finally {
    inputs.forEach(el => el.disabled = false);
  }
}

document.addEventListener("change", event => {
  event.target.closest(".preview")?.querySelector(".quote").replaceChildren();
});

function browseGroups() {
  const symbols = ["fruit", "jar", "coffee", "fish", "honey", "leaf", "drink", "grain"];
  return `<nav class="departments container" aria-label="Ngành hàng">${groups.map(([label], index) =>
    link("/san-pham?category="+encodeURIComponent(label), `<span class="department-icon">${icon(symbols[index] || "leaf", 28)}</span><span>${label}</span>`)
  ).join("")}</nav>`;
}

function saveButton(id) {
  return `<button class="save-item" data-action="save-item" data-id="${e(id)}" aria-label="Yêu thích" aria-pressed="${saved.has(id)}">${icon("heart",19)}</button>`;
}

function credits(p) {
  const photo = photos[p.demo ? p.image_url?.match(/commons\/(\d+)\.jpg$/)?.[1] : byId[p.id]];
  if (!photo) return "";
  const terms = photo.terms ? `<a href="${e(photo.terms)}">${e(photo.license)}</a>` : e(photo.license);
  return `<p class="credits">Ảnh minh họa loại hàng hoặc nguyên liệu · ${e(photo.author)} · <a href="${e(photo.url)}">Wikimedia Commons</a> · ${terms}</p>`;
}

function recordArt(p) {
  if (photos[byId[p.id]]) return `<div class="record-art real-photo"><img src="/assets/commons/${byId[p.id]}.jpg" loading="lazy" alt=""><small>Ảnh minh họa</small></div>`;
  return `<div class="record-art tone-${p.tone}"><span class="record-art-icon" aria-hidden="true">${icon("leaf", 58)}</span><small>Minh họa</small></div>`;
}

function referenceGrid(rows) {
  if (!rows.length) return "";
  return `<section class="reference-section"><div class="product-grid">${rows.map(p =>
    `<article class="record">${saveButton(p.id)}
      ${link("/san-pham/"+encodeURIComponent(p.id), `${recordArt(p)}
      <div class="record-info"><small>${e(p.category)}</small><h3>${e(p.name)}</h3>
      <p>${e(p.producer_name)}</p><strong>Xem nguồn ${icon("arrow",15)}</strong></div>`)}
    </article>`).join("")}</div></section>`;
}

function inventoryPanel(p) {
  if (!p) return "<p>Chưa cập nhật tồn kho.</p>";
  const inCart = state.cart?.items?.find(i=>i.product.id===p.id)?.quantity || 0;
  const available = Math.max(0,p.stock_quantity-inCart);
  const requested = parseInt(new URLSearchParams(location.search).get("qty"),10) || 1;
  const qty = Math.min(available,Math.max(1,requested));
  return `<section class="stock-panel" data-price="${p.price}">
    <strong>${formatVnd(p.price)} / ${e(p.unit)}</strong>
    <p>Kho còn <b>${p.stock_quantity} ${e(p.unit)}</b>${inCart ? ` · Trong giỏ ${inCart}` : ""}</p>
    <small>${p.demo ? "Giá, đơn vị và tồn kho mẫu do nhóm tạo cho báo cáo." : p.payos ? "Đã xác nhận giá và tồn kho · Thanh toán thật qua payOS" : "Chưa mở thanh toán"}</small>
    ${!p.demo && !p.payos && state.demo ? "" : available ? `<div class="stock-controls">
    <button type="button" data-action="step" data-step="-1" aria-label="Giảm số lượng" ${qty<=1?"disabled":""}>−</button>
    <input type="number" min="1" max="${available}" value="${qty}" step="1" aria-label="Số lượng mua">
    <button type="button" data-action="step" data-step="1" aria-label="Tăng số lượng" ${qty>=available?"disabled":""}>+</button>
    <output>${formatVnd(p.price*qty)}</output></div>
    <button class="button button-primary" data-action="add-to-cart" data-product="${p.id}">${icon("bag")} Thêm vào giỏ</button>` :
    (inCart ? link("/gio-hang","Xem giỏ hàng",'class="text-link"') : "<p>Hết hàng</p>")}
  </section>`;
}

function updateQuantity(panel,step=0) {
  const input=panel.querySelector("input");
  const max=Number(input.max);
  const amount=Math.max(1,Math.min(max,Math.trunc(Number(input.value))+step));
  input.value=amount;
  panel.querySelector("[data-step='-1']").disabled=amount<=1;
  panel.querySelector("[data-step='1']").disabled=amount>=max;
  panel.querySelector("output").textContent=formatVnd(amount*Number(panel.dataset.price));
  return amount;
}

app.addEventListener("input", event=>{
  if (event.target.matches(".stock-controls input") && event.target.value) updateQuantity(event.target.closest(".stock-panel"));
});
app.addEventListener("change", event=>{
  if (event.target.matches(".stock-controls input")) updateQuantity(event.target.closest(".stock-panel"));
});

function recordPage(id,trace=false) {
  const p = state.references.find(row=>row.id===id);
  if (!p) return notFoundPage();
  const stock = state.products.find(item=>item.sku===id);
  const related = state.references.filter(row=>row.category===p.category && row.id!==id).slice(0,4);
  const producerUrl = "/san-pham?q="+encodeURIComponent(p.producer_name);
  return `<section class="container record-page">
    <div class="breadcrumbs">${link("/san-pham","Sản phẩm")} / ${link("/san-pham?category="+encodeURIComponent(p.category),e(p.category))}</div>
    <div class="record-detail"><div>${recordArt(p)}${credits(p)}</div><div>
      <span class="eyebrow">${trace ? "TRUY XUẤT" : "OCOP SƠN LA"} · ${e(id)}</span><h1>${e(p.name)}</h1>
      ${link(producerUrl, e(p.producer_name), 'class="text-link"')}
      <p>${e(p.region || "")}</p>
      ${state.demo ? inventoryPanel(stock) : ""}
      <p>Hồ sơ OCOP ngày 14/02/2025 · <a class="text-link" href="${e(p.source_url)}">Nguồn Sơn La ↗</a></p>
      ${trace ? `<p>Đây là mã sản phẩm. Chưa có hồ sơ lô hàng được xác minh.</p>${link("/san-pham/"+id,"Xem sản phẩm",'class="text-link" data-record-switch')}` :
        link("/truy-xuat/"+id,"Truy xuất sản phẩm",'class="text-link" data-record-switch')}
      <div class="record-actions"><details class="product-qr"><summary class="button button-secondary">Mã QR sản phẩm</summary>
        <img loading="lazy" width="230" height="230" style="display:block;max-width:100%;height:auto;background:white" src="/khoa/api/products/${encodeURIComponent(id)}/qr.svg" alt="QR mở ${e(p.name)} trên Mùa Lành">
        <a class="text-link" href="/khoa/api/products/${encodeURIComponent(id)}/qr.svg" download="${e(id)}.svg">Tải QR để in</a>
      </details>${saveButton(id)}</div>
      ${id==="OCOP-SL-0061" ? plumJournal() : ""}
    </div></div>
    ${related.length ? "<h2>Cùng ngành hàng</h2>"+referenceGrid(related) : ""}
  </section>`;
}

function homePage() {
  const featured = state.catalogStatus === "ready" ? state.products.slice(0, 4) : [];
  const productsView = state.catalogStatus === "loading" ? loading("Đang kiểm tra danh mục sản phẩm…") : state.catalogStatus === "error" ? errorState(state.catalogError) : productGrid(featured);
  return `<section class="container market-hero">
    <div><span class="eyebrow">MÙA LÀNH · CHỢ NÔNG SẢN</span>
    <h1>Đặc sản Sơn La</h1>
    <p>Khám phá nông sản theo vùng trồng và nhà sản xuất.</p>
    <form data-form="catalog" class="market-search"><input name="q" type="search" placeholder="Tìm mận, mật ong, nhà sản xuất…" aria-label="Tìm sản phẩm"><button aria-label="Tìm kiếm">${icon("search")}</button></form>
    </div><img src="/assets/images/home-hero-800.webp" alt="Rau củ minh họa"></section>
    ${browseGroups()}
    <section class="section container home-products"><div class="section-heading"><div><span class="eyebrow">GỢI Ý TỪ DANH MỤC</span><h2>${state.demo ? "Đặc sản nổi bật" : featured.length ? "Đang mở bán" : "Tham khảo OCOP Sơn La"}</h2><p>${state.demo ? "Mã MUALANH10 chỉ áp dụng cho giỏ hàng mẫu." : featured.length ? "Chọn sản phẩm để xem giá và nơi cung cấp." : "Các sản phẩm này chưa mở bán."}</p></div>${link("/san-pham", `Xem toàn bộ ${icon("arrow", 17)}`, 'class="text-link"')}</div>${!featured.length && state.catalogStatus==="ready" && state.references.length ? referenceGrid(state.references.slice(0,8)) : productsView}</section>
    <section class="trace-promo"><div class="container trace-promo-inner"><div class="trace-illustration"><div class="trace-qr">${icon("box", 54)}<span>QR</span></div><span class="trace-leaf leaf-one">${icon("leaf", 28)}</span><span class="trace-leaf leaf-two">${icon("leaf", 28)}</span></div><div class="trace-copy"><span class="eyebrow">MỘT MÃ QR • MỘT BẢN GHI</span><h2>Quét để xem<br><em>thông tin có thật.</em></h2><p>Tìm lô hàng theo mã nhà cung cấp. Nếu chưa có bản ghi, trang sẽ nói rõ thay vì tự tạo hành trình.</p>${link("/truy-xuat", `Tra cứu nguồn gốc ${icon("arrow", 17)}`, 'class="button button-light"')}</div></div></section>
    <section class="section container home-journal"><div class="section-heading"><div><span class="eyebrow">CÂU CHUYỆN MÙA LÀNH</span><h2>Chọn hiểu hơn một chút</h2><p>Cẩm nang về mùa vụ, truy xuất và cách bảo quản thực phẩm.</p></div>${link("/blog", `Đọc cẩm nang ${icon("arrow", 17)}`, 'class="text-link"')}</div><div class="article-grid">${articles.slice(0, 3).map(articleCard).join("")}</div></section>`;
}

function catalogPage() {
  const params = new URLSearchParams(location.search);
  const query = params.get("q") || "";
  const category = params.get("category") || "all";
  const sort = params.get("sort") || "featured";
  const inStock = params.get("stock") === "yes";
  const minPrice = params.get("min_price") || "";
  const maxPrice = params.get("max_price") || "";
  const onlySaved = params.get("saved")==="1";
  const shop = params.get("shop") || "";
  const categories = [...new Set([...state.products,...state.references].map((product) => product.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  const filters = { query, category, inStock, sort, minPrice, maxPrice };
  const results = filterProducts(state.products.filter(p=>(!shop || String(p.shop || "")===shop) && (!onlySaved || saved.has(p.demo ? p.sku : String(p.id)))), filters);
  const references = state.demo ? [] : filterProducts(state.references.filter(p=>!shop && !p.kiet_id && (!onlySaved || saved.has(p.id))), filters);
  const limit = Math.max(12,Math.min(120, parseInt(params.get("limit"),10) || 12));
  const rowCount=state.demo ? results.length : references.length;
  const listing = state.catalogStatus === "loading" ? loading("Đang tải danh mục từ API thương mại…") : state.catalogStatus === "error" ? errorState(state.catalogError) : onlySaved && !saved.size ?
    emptyState("Chưa lưu sản phẩm nào", "Nhấn biểu tượng trái tim để lưu sản phẩm trên thiết bị này.", link("/san-pham", "Khám phá sản phẩm", 'class="button button-primary"')) :
    results.length || !references.length ? productGrid(state.demo ? results.slice(0,limit) : results) : "";
  const more = new URLSearchParams(params);
  more.set("limit",limit+12);
  const activeFilters = [query && `Từ khóa: ${e(query)}`, category !== "all" && `Danh mục: ${e(category)}`, minPrice && `Từ ${formatVnd(minPrice)}`, maxPrice && `Đến ${formatVnd(maxPrice)}`, inStock && "Còn hàng"].filter(Boolean);
  const clearHref = onlySaved ? "/san-pham?saved=1" : shop ? `/san-pham?shop=${encodeURIComponent(shop)}` : "/san-pham";
  return `<section class="container catalog-section">
    <div class="market-title"><h1>${onlySaved ? "Đã yêu thích" : shop ? "Gian hàng số "+e(shop) : "Chợ nông sản"}</h1>
    ${link("/san-pham","Tất cả sản phẩm", 'class="text-link"')}</div>
    <form class="catalog-toolbar" data-form="catalog">${shop ? `<input type="hidden" name="shop" value="${e(shop)}">` : ""}${onlySaved ? `<input type="hidden" name="saved" value="1">` : ""}<label class="search-field">${icon("search")}<input name="q" value="${e(query)}" placeholder="Bạn đang tìm gì?" aria-label="Tìm sản phẩm"><button type="submit" class="search-submit">Tìm kiếm</button></label><label class="select-wrap"><span>Danh mục</span><select name="category"><option value="all">Tất cả danh mục</option>${categories.map((item) => `<option ${item === category ? "selected" : ""} value="${e(item)}">${e(item)}</option>`).join("")}</select></label><label class="price-field"><span>Giá từ (₫)</span><input name="min_price" type="number" min="0" step="1000" inputmode="numeric" value="${e(minPrice)}" aria-label="Giá tối thiểu"></label><label class="price-field"><span>Đến (₫)</span><input name="max_price" type="number" min="0" step="1000" inputmode="numeric" value="${e(maxPrice)}" aria-label="Giá tối đa"></label><label class="select-wrap sort-select"><span>Sắp xếp</span><select name="sort"><option value="featured" ${sort === "featured" ? "selected" : ""}>Gợi ý</option><option value="price-asc" ${sort === "price-asc" ? "selected" : ""}>Giá thấp đến cao</option><option value="price-desc" ${sort === "price-desc" ? "selected" : ""}>Giá cao đến thấp</option><option value="name" ${sort === "name" ? "selected" : ""}>Tên A–Z</option></select></label><label class="stock-filter"><input type="checkbox" name="stock" value="yes" ${inStock ? "checked" : ""}><span>Chỉ xem còn hàng</span></label><button class="button button-secondary catalog-apply" type="submit">Áp dụng lọc</button></form>${activeFilters.length ? `<div class="active-filters" aria-label="Bộ lọc đang áp dụng"><span>Đang lọc</span>${activeFilters.map((filter) => `<span class="filter-chip">${filter}</span>`).join("")}${link(clearHref,"Xóa bộ lọc",'class="clear-filters"')}</div>` : ""}<div class="catalog-results-heading"><span>${state.catalogStatus === "ready" ? `${results.length} ${state.demo ? "sản phẩm" : "đang bán"}${state.demo ? "" : " · "+references.length+" tham khảo"}` : "Danh mục"}</span><span>${state.demo ? "Hàng OCOP mẫu được ghi rõ trên từng sản phẩm" : "Chỉ sản phẩm còn hàng mới có thể đặt mua"}</span></div>${listing}
    ${references.length ? "<h2>Tham khảo OCOP Sơn La</h2>" : ""}
    ${referenceGrid(references.slice(0,limit))}
    ${rowCount>limit ? `<button class="button button-secondary more-records" data-action="more" data-query="${e(more.toString())}">Xem thêm · còn ${rowCount-limit} sản phẩm</button>` : ""}
    ${references.some(p=>p.id==="OCOP-SL-0061") && !state.demo && !state.liveBank ? previewPanel() : ""}</section>`;
}

function productDetailPage(id) {
  if (state.productLoading) return `${banner({ eyebrow: "CHI TIẾT SẢN PHẨM", title: "Thông tin sản phẩm", intro: "Đang tải thông tin từ API.", crumbs: ["Sản phẩm", "Chi tiết"] })}<div class="container">${loading()}</div>`;
  if (state.productError) return `${banner({ eyebrow: "CHI TIẾT SẢN PHẨM", title: "Thông tin sản phẩm", intro: "Không thể xác nhận dữ liệu sản phẩm.", crumbs: ["Sản phẩm", "Chi tiết"] })}<div class="container">${errorState(state.productError, "retry-product")}</div>`;
  const p = state.product;
  if (!p) return `${banner({ eyebrow: "CHI TIẾT SẢN PHẨM", title: "Không tìm thấy sản phẩm", intro: "API không trả về bản ghi cho mã này.", crumbs: ["Sản phẩm", "Chi tiết"] })}<div class="container">${emptyState("Bản ghi không tồn tại", "Không có sản phẩm xác nhận cho đường dẫn này.", link("/san-pham", "Quay lại danh mục", 'class="button button-secondary"'))}</div>`;
  const sourceUrl = safeExternalUrl(p.source_url);
  const source = sourceUrl ? `<a class="text-link" href="${e(sourceUrl)}" target="_blank" rel="noopener noreferrer">Mở nguồn dữ liệu ${icon("arrow", 15)}</a>` : `<span class="muted">Nguồn công khai chưa được khai báo trong API thương mại.</span>`;
  return `<div class="container product-detail"><div class="breadcrumbs">${link("/", "Trang chủ")}<span>/</span>${link("/san-pham", "Sản phẩm")}<span>/</span><span>${e(p.name)}</span></div><div class="detail-grid"><div class="detail-art art-tone-1">${safeExternalUrl(p.image_url)?`<img style="width:100%;height:100%;object-fit:cover" src="${e(p.image_url)}" alt="${e(p.name)}" loading="lazy">`:`<span class="art-kicker">HÌNH MINH HỌA</span><span class="detail-emoji">${categoryIcon()}</span><span class="detail-art-caption">Chưa có ảnh từ nhà cung cấp.</span>`}</div><div class="detail-copy"><span class="eyebrow">${e(p.category || "Danh mục đang cập nhật")}</span><h1>${e(p.name)}</h1><div class="detail-price">${formatVnd(p.price)} <small>/ ${e(p.unit || "đơn vị")}</small></div><p class="detail-description">${e(p.description || "API chưa cung cấp mô tả cho sản phẩm này.")}</p><div class="detail-facts"><div><span>Nhà cung cấp</span><strong>${e(p.producer_name || "Chưa có dữ liệu")}</strong></div><div><span>Khu vực</span><strong>${e(p.region || "Chưa có dữ liệu")}</strong></div><div><span>Tình trạng</span><strong>${p.in_stock ? `Còn hàng · ${e(p.stock_quantity)} ${e(p.unit || "đơn vị")}` : "Hết hàng"}</strong></div><div><span>Nguồn cập nhật</span><strong>${e(p.source_as_of || "Chưa có ngày nguồn")}</strong></div></div><div class="detail-action">${inventoryPanel(p)}<span>${state.batches.filter(b=>b.kiet_id===p.id).map(b=>link("/truy-xuat/"+encodeURIComponent(b.id),e(b.id))).join(" · ") || "Chưa có lô liên kết."}</span></div><div class="detail-source"><span class="source-label">NGUỒN THÔNG TIN</span>${p.demo ? credits(p) : source} ${safeExternalUrl(p.image_source) ? `<a href="${e(p.image_source)}">Nguồn ảnh</a>` : ""}</div>
    ${p.shop ? link("/san-pham?shop="+encodeURIComponent(p.shop),"Xem gian hàng", 'class="text-link"') : ""}
    <p>${p.reviews ? `${p.rating}/5 · ${p.reviews} lượt đánh giá từ đơn đã giao` : "Chưa có đánh giá từ đơn đã giao."}</p></div></div></div>`;
}

function liveCart() {
  return state.cart?.items?.some(i=>i.product.payos) || false;
}

function cartPage() {
  if (!state.user) return `${banner({ eyebrow: "GIỎ HÀNG", title: "Giỏ của bạn", intro: "Đăng nhập để xem giỏ hàng được lưu trong hệ thống.", crumbs: ["Giỏ hàng"] })}<div class="container">${emptyState("Cần đăng nhập để mở giỏ hàng", "API giỏ hàng lưu theo tài khoản, vì vậy giỏ chưa thể đồng bộ khi chưa đăng nhập.", link("/dang-nhap?next=%2Fgio-hang", "Đăng nhập", 'class="button button-primary"'))}</div>`;
  if (state.cartStatus === "loading") return `${banner({ eyebrow: "GIỎ HÀNG", title: "Giỏ của bạn", intro: "Các sản phẩm đang được tải từ API.", crumbs: ["Giỏ hàng"] })}<div class="container">${loading()}</div>`;
  if (state.cartError) return `${banner({ eyebrow: "GIỎ HÀNG", title: "Giỏ của bạn", intro: "Không thể tải giỏ hàng.", crumbs: ["Giỏ hàng"] })}<div class="container">${errorState(state.cartError, "retry-cart")}</div>`;
  const items = state.cart?.items || [];
  if (!items.length) return `${banner({ eyebrow: "GIỎ HÀNG", title: "Giỏ của bạn", intro: "Chọn sản phẩm đang bán để thêm vào giỏ hàng.", crumbs: ["Giỏ hàng"] })}<div class="container">${emptyState("Giỏ hàng đang trống", "Bạn có thể chọn sản phẩm từ danh mục đã được kết nối.", link("/san-pham", "Khám phá sản phẩm", 'class="button button-primary"'))}</div>`;
  return `${banner({ eyebrow: "GIỎ HÀNG", title: "Giỏ của bạn", intro: `${items.length} sản phẩm trong giỏ.`, crumbs: ["Giỏ hàng"] })}<section class="container cart-layout"><div class="cart-lines">${items.map((item) => `<article class="cart-line"><div class="cart-mini-art">${item.product.demo && byId[item.product.sku] ? `<img src="/assets/commons/${byId[item.product.sku]}.jpg" alt="">` : categoryIcon()}</div><div class="cart-item-copy">${link(`/san-pham/${item.product.demo ? item.product.sku : item.product.id}`, e(item.product.name), 'class="cart-item-title"')}<span>${formatVnd(item.product.price)} / ${e(item.product.unit || "đơn vị")}</span><small>${item.product.demo ? "Kho còn "+item.product.stock_quantity+" "+e(item.product.unit) : item.product.in_stock ? "Còn hàng" : "Hết hàng"}</small></div><div class="quantity-control"><button data-action="quantity" data-product="${item.product.id}" data-next="${Math.max(0, item.quantity - 1)}" aria-label="Giảm số lượng">−</button><span>${item.quantity}</span><button data-action="quantity" data-product="${item.product.id}" data-next="${item.quantity + 1}" ${item.quantity>=item.product.stock_quantity?"disabled":""} aria-label="Tăng số lượng">+</button></div><strong class="line-price">${formatVnd(item.line_total)}</strong><button class="remove-button" data-action="remove-cart" data-product="${item.product.id}" aria-label="Xóa ${e(item.product.name)}">${icon("close", 18)}</button></article>`).join("")}<div class="continue-shopping">${link("/san-pham", `← Tiếp tục chọn sản phẩm`)}</div></div><aside class="cart-summary"><span class="eyebrow">TÓM TẮT ĐƠN</span><h2>Giỏ hàng</h2><div class="summary-row"><span>Tạm tính</span><strong>${formatVnd(state.cart.subtotal)}</strong></div><div class="summary-row"><span>Phí giao hàng</span><span>Chưa được tính</span></div><div class="voucher-box" ${liveCart() ? "hidden" : ""}><label for="voucher-code">${state.demo ? "Mã ưu đãi · MUALANH10 giảm 10%" : "Mã ưu đãi"}</label><div class="voucher-input"><input id="voucher-code" name="voucher_code" value="${e(state.voucherCode)}" placeholder="Nhập mã voucher"><button data-action="apply-voucher">Áp dụng</button></div>${state.voucher ? `<p class="voucher-valid">Đã giảm −${formatVnd(state.voucher.discount)}</p>` : `<small>Nhập mã để kiểm tra ưu đãi.</small>`}</div><div class="summary-total"><span>Tổng tạm tính</span><strong>${formatVnd(state.voucher?.total ?? state.cart.subtotal)}</strong></div>${link("/thanh-toan", `Tiếp tục đặt hàng ${icon("arrow", 17)}`, 'class="button button-primary button-wide"')}<p class="summary-footnote">${liveCart() ? "Thanh toán thật qua payOS. Không áp dụng mã mẫu." : state.demo ? "Chỉ đặt thử, không thu tiền và không giao hàng." : "Kiểm tra giỏ hàng trước khi đặt đơn."}</p></aside></section>`;
}

function checkoutPage() {
  if (!state.user) return `${banner({ eyebrow: "THANH TOÁN", title: "Thông tin nhận hàng", intro: "Đăng nhập để tạo đơn trong tài khoản của bạn.", crumbs: ["Giỏ hàng", "Thanh toán"] })}<div class="container">${emptyState("Cần đăng nhập để tiếp tục", "Đơn hàng sẽ được tạo qua API sau khi xác thực tài khoản.", link("/dang-nhap?next=%2Fthanh-toan", "Đăng nhập", 'class="button button-primary"'))}</div>`;
  if (state.payment?.order) return checkoutResult();
  if (state.cartStatus === "loading") return `${banner({ eyebrow: "THANH TOÁN", title: "Thông tin nhận hàng", intro: "Đang tải giỏ hàng.", crumbs: ["Giỏ hàng", "Thanh toán"] })}<div class="container">${loading()}</div>`;
  if (state.cartError) return `${banner({ eyebrow: "THANH TOÁN", title: "Thông tin nhận hàng", intro: "Không thể kiểm tra giỏ hàng.", crumbs: ["Giỏ hàng", "Thanh toán"] })}<div class="container">${errorState(state.cartError, "retry-cart")}</div>`;
  if (!state.cart?.items?.length) return `${banner({ eyebrow: "THANH TOÁN", title: "Thông tin nhận hàng", intro: "Giỏ hàng hiện không có sản phẩm.", crumbs: ["Giỏ hàng", "Thanh toán"] })}<div class="container">${emptyState("Chưa có sản phẩm để thanh toán", "Thêm sản phẩm được API cung cấp trước khi tạo đơn.", link("/san-pham", "Quay lại danh mục", 'class="button button-secondary"'))}</div>`;
  const cart = state.cart;
  const live = liveCart();
  if (state.demo && cart.items.some(i=>!i.product.is_active || (!i.product.demo && !i.product.payos))) {
    return emptyState("Sản phẩm chưa sẵn sàng","Hãy xóa sản phẩm đã ngừng bán hoặc chưa được duyệt khỏi giỏ.",link("/gio-hang","Xem giỏ hàng"));
  }
  const sample = state.demo && !live;
  const useGhn = state.demo ? live : state.ghn;
  return `${banner({ eyebrow: "THANH TOÁN AN TOÀN", title: "Giao hàng đến bạn", intro: "Chọn khu vực để xem phí giao hàng trước khi đặt đơn.", crumbs: ["Giỏ hàng", "Thanh toán"] })}<section class="container checkout-layout"><form class="checkout-form" data-form="checkout"><div class="form-card"><span class="eyebrow">01 / NGƯỜI NHẬN</span><h2>Thông tin giao hàng</h2><div class="form-grid"><label>Họ và tên<input name="recipient_name" value="${sample ? "Khách mua hàng" : e(state.user.email.endsWith("@demo.invalid")?"":state.user.full_name)}" ${sample ? "readonly" : ""} autocomplete="name" required maxlength="160"></label><label>Số điện thoại<input name="phone" ${sample ? 'value="Không yêu cầu" readonly' : ""} pattern="[0-9]{9,12}" autocomplete="tel" inputmode="tel" required></label><label class="form-full">Địa chỉ nhận hàng<input name="address" ${sample ? 'value="Điểm nhận mẫu" readonly' : ""} autocomplete="street-address" required></label>${useGhn ? ghnForm() : `<label>Khu vực<select name="region" required><option value="">Chọn khu vực</option>${state.shipping.map(r=>`<option value="${e(r.region)}">${e(r.region)}</option>`).join("")}</select><input type="hidden" name="expected_total"></label>`}</div></div><div class="form-card"><span class="eyebrow">02 / THANH TOÁN</span><h2>${live ? "Chuyển khoản VietQR" : "Xác nhận đơn hàng"}</h2><div class="sandbox-note">${icon("shield", 20)}<p>${live ? "Đây là giao dịch tiền thật. Kiểm tra người nhận và số tiền trước khi chuyển." : "Đặt thử miễn phí, không thu tiền và không gửi hàng."}</p></div><button class="button button-primary button-wide" type="submit" disabled id="submit-checkout">${state.busy ? "Đang tạo đơn…" : `${sample ? "Đặt thử" : "Đặt hàng và thanh toán qua payOS"} ${icon("arrow", 17)}`}</button></div></form><aside class="cart-summary checkout-summary"><span class="eyebrow">TÓM TẮT</span><h2>Sản phẩm của bạn</h2><div class="checkout-items">${cart.items.map((item) => `<div><span>${e(item.product.name)} <small>× ${item.quantity}</small></span><strong>${formatVnd(item.line_total)}</strong></div>`).join("")}</div><div class="summary-row"><span>Tạm tính</span><strong>${formatVnd(cart.subtotal)}</strong></div>${state.voucher ? `<div class="summary-row discount"><span>Voucher ${e(state.voucher.code)}</span><strong>−${formatVnd(state.voucher.discount)}</strong></div>` : ""}<div class="summary-row"><span>Phí giao hàng</span><strong id="delivery-fee">—</strong></div><div class="summary-total"><span>Tổng thanh toán</span><strong id="order-total">—</strong></div><p class="summary-footnote">${useGhn?"Chọn điểm đến rồi bấm Tính phí GHN.":state.shipping.length?"Chọn khu vực nhận hàng để tính phí.":"Chưa có biểu phí giao hàng. Vui lòng thử lại sau."}</p></aside></section>`;
}

function checkoutResult() {
  const { order, session, confirmation, error } = state.payment;
  if (order.demo && order.payment_provider==="payos") {
    return `<section class="container demo-pay"><h1>VietQR · payOS</h1>
      <p>Đơn ${e(order.id)} · ${formatVnd(order.total)}</p>
      <strong>Mã thanh toán thật. Chỉ kiểm tra hiển thị, không chuyển tiền.</strong>
      ${session?.qr ? `<p>Yêu cầu có hạn 10 phút kể từ khi tạo.</p><img width="280" style="max-width:100%;background:white" alt="VietQR payOS kiểm thử" src="data:image/svg+xml;base64,${e(session.qr)}">` : ""}
      <p role="status">${e(error?.message || "")}</p></section>`;
  }
  if (order.demo) {
    const paid = confirmation?.payment_status === "paid";
    return `<section class="container demo-pay">
      <span class="eyebrow">XÁC NHẬN ĐƠN HÀNG</span>
      <h1>${paid ? "Đặt thử thành công" : confirmation ? "Xác nhận chưa thành công" : "Kiểm tra đơn hàng"}</h1>
      <p>Đơn ${e(order.id)}</p><strong>${formatVnd(order.total)}</strong>
      ${session?.demo_qr && !confirmation ? `<figure><img width="200" style="max-width:100%;background:white" src="data:image/svg+xml;base64,${e(session.demo_qr)}" alt="QR thông tin đơn"><figcaption>QR chỉ hiển thị thông tin đơn mẫu.</figcaption></figure>` : ""}
      <p>Không chuyển tiền. Không gửi đơn sang ngân hàng hoặc GHN.</p>
      ${error ? `<p>${e(error.message)}</p>` : ""}
      ${confirmation || error ? `${paid ? "" : `<button class="button button-primary" data-action="resume-payment" data-order="${e(order.id)}">Xác nhận lại</button>`}
      ${link("/don-hang",paid ? "Theo dõi vận chuyển" : "Xem đơn hàng",'class="button button-secondary"')}` :
      `<button class="button button-primary" data-action="confirm-payment" data-outcome="success">Xác nhận đặt thử</button>
`}
    </section>`;
  }
  if (order.payment_provider === "payos") {
    const paid = confirmation?.payment_status === "paid";
    return `${banner({eyebrow: "VIETQR · PAYOS", title: paid ? "Đã nhận tiền" : "Chuyển khoản ngân hàng", intro: "Đơn " + order.id, crumbs: ["Thanh toán"]})}
      <div class="container payment-result"><h2>${formatVnd(order.total)}</h2>
      ${paid ? "<p>Giao dịch đã được đối soát.</p>" : session ? `
        <p>Mã có hạn 10 phút. Chỉ chuyển một lần. Kiểm tra người nhận, giữ nguyên số tiền và nội dung.</p>
        <img width="280" style="max-width:100%;background:white" alt="VietQR thanh toán đơn hàng" src="data:image/svg+xml;base64,${e(session.qr)}">
        <div class="payment-actions"><a class="button button-secondary" href="${e(session.checkout_url)}" rel="noreferrer">Mở payOS</a>
        <button class="button button-primary" data-action="check-bank">Kiểm tra giao dịch</button></div>` : ""}
      <p role="status">${e(error?.message || "")}</p>${link("/don-hang","Xem đơn hàng")}</div>`;
  }
  if (confirmation) return `${banner({ eyebrow: "KẾT QUẢ SANDBOX", title: confirmation.payment_status === "paid" ? "Đơn đã được xác nhận" : "Thanh toán chưa hoàn tất", intro: "Trạng thái này do backend Sandbox nội bộ trả về; không đại diện cho giao dịch tiền thật.", crumbs: ["Thanh toán", order.id] })}<div class="container"><div class="payment-result ${confirmation.payment_status === "paid" ? "success" : "failed"}"><span class="state-symbol">${icon(confirmation.payment_status === "paid" ? "shield" : "clock", 28)}</span><span class="eyebrow">MÃ ĐƠN ${e(order.id)}</span><h2>${confirmation.payment_status === "paid" ? "Backend đã xác nhận Sandbox thành công" : "Backend ghi nhận Sandbox thất bại"}</h2><p>Trạng thái đơn: <strong>${e(confirmation.status)}</strong> · Thanh toán: <strong>${e(confirmation.payment_status)}</strong></p><p>Event purchase chỉ được backend ghi sau khi kết quả thành công được xác nhận.</p>${link("/don-hang", "Theo dõi đơn hàng", 'class="button button-primary"')}</div></div>`;
  return `${banner({ eyebrow: "ĐƠN ĐÃ TẠO", title: "Tiếp tục với Sandbox", intro: "Đơn hàng đã được backend tạo. Bước tiếp theo minh họa trạng thái thanh toán nội bộ.", crumbs: ["Thanh toán", order.id] })}<div class="container"><div class="payment-result"><span class="eyebrow">MÃ ĐƠN ${e(order.id)}</span><h2>${formatVnd(order.total)} <small>VND</small></h2><p>${error ? `Không khởi tạo được phiên Sandbox: ${e(error.message)}` : "Phiên thanh toán này không kết nối cổng bên ngoài và không thu tiền thật."}</p>${session ? `<div class="payment-reference"><span>Mã phiên mô phỏng</span><strong>${e(session.reference)}</strong></div><div class="payment-actions"><button class="button button-primary" data-action="confirm-payment" data-outcome="success">Xác nhận Sandbox thành công</button><button class="button button-secondary" data-action="confirm-payment" data-outcome="failed">Thử trường hợp thất bại</button></div>` : link("/don-hang", "Xem trạng thái đơn", 'class="button button-secondary"')}</div></div>`;
}

function authPage(register = false) {
  const title = register ? "Tạo tài khoản" : "Chào bạn trở lại";
  const intro = register ? "Đăng ký để lưu giỏ hàng và theo dõi đơn." : "Đăng nhập để tiếp tục mua sắm và theo dõi đơn hàng.";
  return `<section class="auth-section"><div class="auth-art"><img class="auth-art-image" src="/assets/images/home-hero.webp" srcset="/assets/images/home-hero-480.webp 480w, /assets/images/home-hero-800.webp 800w, /assets/images/home-hero-1280.webp 1280w" sizes="(max-width: 680px) 100vw, 50vw" alt="Rau củ và rau thơm trong giỏ, ảnh minh họa" fetchpriority="high" decoding="async"><div class="auth-art-copy"><span class="eyebrow">MÙA LÀNH • MUA SẮM CÓ THÔNG TIN</span><h2>Chọn điều lành,<br><em>mỗi ngày.</em></h2><p>Ảnh minh họa, không đại diện cho nhà cung cấp hoặc sản phẩm cụ thể.</p></div></div><div class="auth-panel"><div class="auth-form-wrap"><span class="eyebrow">${register ? "BẮT ĐẦU CÙNG MÙA LÀNH" : "TÀI KHOẢN CỦA BẠN"}</span><h1>${title}</h1><p>${intro}</p><form data-form="${register ? "register" : "login"}" class="auth-form">${register ? `<label>Họ và tên<input name="full_name" autocomplete="name" required maxlength="160"></label>` : ""}<label>Email<input type="email" name="email" autocomplete="email" required></label><label>Mật khẩu<input type="password" name="password" autocomplete="${register ? "new-password" : "current-password"}" minlength="8" required></label>${register ? `<small class="form-help">Mật khẩu cần ít nhất 8 ký tự.</small>` : ""}<button class="button button-primary button-wide" type="submit" ${state.busy ? "disabled" : ""}>${state.busy ? "Đang xử lý…" : (register ? "Tạo tài khoản" : "Đăng nhập")}</button></form><div class="auth-switch">${register ? `Đã có tài khoản? ${link("/dang-nhap", "Đăng nhập")}` : `Chưa có tài khoản? ${link("/dang-ky", "Đăng ký")}`}</div><div class="auth-secure">${icon("shield", 17)} Quyền truy cập được xác định theo tài khoản.</div></div></div></section>`;
}

function manager() {
  return ["staff","admin"].includes(state.user?.role);
}

function accountPage() {
  if (!state.user) return `${banner({ eyebrow: "TÀI KHOẢN", title: "Đăng nhập để tiếp tục", intro: "Hồ sơ và đơn hàng chỉ hiển thị sau khi xác thực tài khoản.", crumbs: ["Tài khoản"] })}<div class="container">${emptyState("Chưa đăng nhập", "Dùng tài khoản Mùa Lành để xem thông tin hồ sơ và lịch sử đơn.", link("/dang-nhap?next=%2Ftai-khoan", "Đăng nhập", 'class="button button-primary"'))}</div>`;
  const role = { admin: "Quản trị viên", staff: "Nhân viên", seller: "Người bán", customer: "Khách hàng" }[state.user.role] || "Tài khoản";
  return `${banner({ eyebrow: "TÀI KHOẢN MÙA LÀNH", title: "Hồ sơ của bạn", intro: "Thông tin tài khoản đang dùng để quản lý đơn hàng và phiên đăng nhập.", crumbs: ["Tài khoản"] })}<section class="container account-layout"><article class="account-profile"><span class="account-avatar" aria-hidden="true">${icon("user", 30)}</span><div><span class="eyebrow">HỒ SƠ CÁ NHÂN</span><h2>${e(state.user.full_name || "Tài khoản Mùa Lành")}</h2><p>${e(state.user.email || "")}</p></div><dl><div><dt>Vai trò</dt><dd>${role}</dd></div><div><dt>Trạng thái</dt><dd>Đang đăng nhập</dd></div></dl><p class="account-note">Hệ thống hiện chưa cung cấp API chỉnh sửa hồ sơ hoặc đổi mật khẩu.</p></article><nav class="account-actions" aria-label="Tác vụ tài khoản">${link("/don-hang", "Đơn hàng của tôi", 'class="account-action"')}${link("/san-pham?saved=1", "Danh sách yêu thích", 'class="account-action"')}${manager() ? link("/quan-ly", "Quản lý cửa hàng", 'class="account-action"') : ""}<button class="button button-secondary" data-action="logout">Đăng xuất</button></nav></section>`;
}

function sellerPage() {
  if (!state.user) return emptyState("Kênh người bán", "Đăng nhập bằng tài khoản đã được cấp quyền bán hàng.",
    link("/dang-nhap?next=/nguoi-ban","Đăng nhập",'class="button button-primary"'));
  if (!manager() && state.user.role !== "seller") return emptyState("Kênh người bán", "Tài khoản cần được quản trị viên duyệt quyền bán hàng.");
  if (!state.sellerRows) {
    const owner = state.user;
    api.seller().then(data=>{
      if (state.user !== owner) return;
      state.sellerRows = data.items;
      if (path()==="/nguoi-ban") render();
    }).catch(err=>setNotice(err.message,"error"));
    return loading("Đang tải sản phẩm…");
  }
  const labels = {sku:"SKU",name:"Tên sản phẩm",producer_name:"Nhà sản xuất",category:"Danh mục",unit:"Đơn vị bán",
    region:"Nơi sản xuất",price:"Giá bán (đồng)",stock_quantity:"Tồn kho",grams:"Khối lượng cả bao bì (g)",
    length:"Dài (cm)",width:"Rộng (cm)",height:"Cao (cm)",source_as_of:"Ngày xác nhận",source_url:"Hồ sơ nguồn",
    image_url:"Ảnh HTTPS",image_source:"Nguồn ảnh HTTPS"};
  const field = (key) => {
    const label=labels[key];
    const type = key==="source_as_of" ? "date" : ["source_url","image_url","image_source"].includes(key) ? "url" :
      ["grams","length","width","height","stock_quantity","price"].includes(key) ? "number" : "text";
    return `<label>${label}<input required name="${key}" type="${type}" ${type==="number"?'min="1"':""} ${["image_url","image_source"].includes(key)?'pattern="https://.*"':''}></label>`;
  };
  const groups = [["Thông tin cơ bản",["sku","name","producer_name","category","unit"]],["Nguồn gốc",["region","source_as_of","source_url"]],["Giá và tồn kho",["price","stock_quantity"]],["Hình ảnh có nguồn",["image_url","image_source"]],["Thông tin vận chuyển",["grams","length","width","height"]]];
  return `<section class="container record-page"><h1>Kênh người bán</h1>
    <p>Chỉ gửi thông tin đã đối chiếu với nhà cung cấp và ảnh có quyền sử dụng. Sản phẩm chờ quản trị duyệt trước khi mở bán.</p>
    <details class="preview"><summary>Đăng sản phẩm</summary><form class="seller-listing-form" data-form="listing">
    ${groups.map(([title,keys])=>`<fieldset class="listing-group"><legend>${title}</legend><div>${keys.map(field).join("")}</div></fieldset>`).join("")}<button class="button button-primary">Gửi duyệt</button></form></details>
    ${state.sellerRows.map(p=>`<article class="preview seller-product">${safeExternalUrl(p.image_url)?`<img class="seller-product-image" src="${e(p.image_url)}" alt="Ảnh sản phẩm ${e(p.name)}">`:""}<div><h3>${e(p.name)} · ${e(p.sku)}</h3>
    <p>${e(p.producer_name)} · ${formatVnd(p.price)} / ${e(p.unit)} · Tồn ${p.stock_quantity} · ${p.is_active?"Đang bán":"Chưa mở bán"}</p>
    <p>${p.grams} g · ${p.dimensions.join(" × ")} cm · ${e(p.region)} · ${e(p.source_as_of)}</p>
    ${[["Nguồn",p.source_url],["Ảnh",p.image_url],["Nguồn ảnh",p.image_source]].map(([label,url])=>safeExternalUrl(url)?`<a class="text-link" rel="noreferrer" target="_blank" href="${e(url)}">${label} ↗</a>`:"").join(" · ")}
    ${manager()?`<form class="ops" data-form="stock"><input type="hidden" name="product_id" value="${p.id}"><label>Điều chỉnh (+/−)<input name="change_quantity" type="number" required></label><label>Lý do<input name="reason" required></label><button class="button button-secondary">Cập nhật kho</button></form>
    <button class="button button-primary" data-action="publish" data-id="${p.id}" data-active="${!p.is_active}">${p.is_active?"Ngừng bán":"Duyệt mở bán"}</button>`:""}</div></article>`).join("") || "<p>Chưa có sản phẩm gửi duyệt.</p>"}</section>`;
}

function reviewForm(order,item) {
  if (order.status!=="completed" || (!order.demo && order.payment_provider!=="payos") || order.payment_status!=="paid") return "";
  return `<form data-form="rating" class="ops"><input type="hidden" name="order_id" value="${e(order.id)}">
    <input type="hidden" name="product_id" value="${item.product_id}">
    <select required name="rating" aria-label="Số sao"><option value="">Chọn sao</option>${[1,2,3,4,5].map(n=>`<option value="${n}">${n} ★</option>`).join("")}</select>
    <button class="button button-secondary">Đánh giá</button></form>`;
}

function demoShipping(order) {
  if (!order.tracking || order.status==="cancelled") return "";

  const index = ["processing","shipping","completed"].indexOf(order.status);
  return `<section class="demo-ship"><strong>Đơn thử · ${e(order.tracking)}</strong>
    <p>${e(order.region)} · Phí ${formatVnd(order.shipping_fee)}</p>
    <ol>${["Đang đóng gói","Đang giao","Đã nhận hàng"].map((label,i)=>`<li class="${i<=index?"done":""}">${label}</li>`).join("")}</ol>
    ${order.status==="completed" ? "Đơn thử đã hoàn tất. Xem chi tiết để đánh giá." : ""}
  </section>`;
}

async function submitOperations(form, data) {
  const body = Object.fromEntries(data);
  for (const key of ["grams","length","width","height","stock_quantity","price","product_id","change_quantity","rating"]) {
    if (key in body) body[key]=Number(body[key]);
  }
  const send = {listing:api.submitItem,stock:api.stock,rating:api.review}[form.dataset.form];
  form.querySelector("button").disabled = true;
  try {
    await send(body,state.csrfToken);
    if (form.dataset.form==="rating") { form.textContent="Đã nhận đánh giá."; return; }
    state.sellerRows=(await api.seller()).items;
    await loadCatalog();
    await render();
    setNotice("Đã lưu.");
  } catch (err) { setNotice(err.message,"error"); }
  finally { const button=form.querySelector("button"); if(button) button.disabled=false; }
}

function ghnForm() {
  return `<label>Tỉnh/thành phố<select name="province" required></select></label>
    <label>Phường/xã<select name="ward" required></select></label>
    <input type="hidden" name="expected_total">
    <div><p>Gửi địa chỉ nhận hàng cho GHN để tính phí. Chưa tạo vận đơn.</p>
    <button type="button" data-action="quote" class="button button-secondary">Tính phí GHN</button></div>`;
}

async function loadLocations(select, province="") {
  select.innerHTML='<option value="">Đang tải…</option>';
  select.dataset.parent=province;
  try {
    const {items}=await api.locations(province);
    if (select.dataset.parent!==province) return;
    select.replaceChildren(new Option("Chọn địa chỉ",""),...Object.entries(items).map(([id,name])=>new Option(name,id)));
  } catch(err) { setNotice(err.message,"error"); }
}

app.addEventListener("input",event=>{
  const field=event.target;
  if (!(state.ghn || liveCart()) || !field.closest('[data-form="checkout"]') || !["province","ward","address"].includes(field.name)) return;
  const form=field.form;
  form.elements.expected_total.value="";
  form.querySelector("#submit-checkout").disabled=true;
  document.querySelector("#delivery-fee").textContent="—";
  document.querySelector("#order-total").textContent="—";
  if (field.name==="province") {
    const ward=form.elements.ward;
    ward.replaceChildren();
    ward.dataset.parent="";
    if (field.value) loadLocations(ward,field.value);
  }
});

async function operate(button) {
  const {action,id,status,active}=button.dataset;
  button.disabled=true;
  try {
    if (action==="quote") {
      const form=button.form;
      const values=()=>["province","ward","address"].map(k=>form.elements[k].value);
      const [province,ward,address]=values();
      if (!province || !ward || !address.trim()) throw new Error("Hãy điền đủ địa chỉ.");
      const rate=await api.quote({province,ward,address},state.csrfToken);
      if (!form.isConnected || JSON.stringify(values())!==JSON.stringify([province,ward,address])) return;
      const total=(state.voucher?.total ?? state.cart.subtotal)+rate.fee;
      document.querySelector("#delivery-fee").textContent=formatVnd(rate.fee);
      document.querySelector("#order-total").textContent=formatVnd(total);
      form.elements.expected_total.value=total;
      form.querySelector("#submit-checkout").disabled=false;
      return;
    }
    if (action==="publish" && manager()) {
      await api.publish(id,active==="true",state.csrfToken);
      state.sellerRows=(await api.seller()).items;
      await loadCatalog();
    }
    await render();
  } catch (err) { setNotice(err.message,"error"); }
  finally { button.disabled=false; }
}


function ordersPage() {
  if (!state.user) return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Đăng nhập để xem trạng thái các đơn do tài khoản tạo.", crumbs: ["Đơn hàng"] })}<div class="container">${emptyState("Đăng nhập để theo dõi đơn", "Sử dụng tài khoản đã đặt hàng.", link("/dang-nhap?next=%2Fdon-hang", "Đăng nhập", 'class="button button-primary"'))}</div>`;
  if (state.ordersStatus === "loading") return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Đang yêu cầu danh sách từ hệ thống.", crumbs: ["Đơn hàng"] })}<div class="container">${loading()}</div>`;
  if (state.ordersError) return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Không thể tải trạng thái.", crumbs: ["Đơn hàng"] })}<div class="container">${errorState(state.ordersError, "retry-orders")}</div>`;
  if (!state.orders.length) return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Đơn hàng của bạn sẽ xuất hiện tại đây.", crumbs: ["Đơn hàng"] })}<div class="container">${emptyState("Chưa có đơn hàng", "Hệ thống chưa trả về đơn nào cho tài khoản này.", link("/san-pham", "Khám phá sản phẩm", 'class="button button-primary"'))}</div>`;
  const statusLabels = { pending_payment: state.demo ? "Chờ xác nhận" : "Chờ thanh toán", payment_failed: state.demo ? "Cần xác nhận lại" : "Thanh toán thất bại", processing: "Đang xử lý", shipping: "Đang giao", completed: "Hoàn tất", cancelled: "Đã hủy" };
  return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Theo dõi đơn hàng và tiến độ giao hàng.", crumbs: ["Đơn hàng"] })}<section class="container order-list">${state.orders.map((order) => `<article class="order-card"><div class="order-card-head"><div><span class="eyebrow">MÃ ĐƠN</span><h2>${e(order.id)}</h2></div><span class="status-pill status-${e(order.status)}">${e(statusLabels[order.status] || order.status)}</span></div><div class="order-card-meta"><span>${e(new Date(order.ordered_at).toLocaleString("vi-VN"))}</span><span>${order.items?.length ?? ""} ${order.items?.length ? "sản phẩm" : ""}</span><strong>${formatVnd(order.total)}</strong></div><div class="order-card-foot"><span>${order.demo && order.payment_provider==="payos" ? "payOS · Chưa đối soát" : order.demo ? (order.payment_status==="paid" ? "Đã xác nhận" : "Chưa xác nhận")+" · Không thu tiền" : `Thanh toán · ${e(({paid:"Đã thanh toán",failed:"Thất bại",unpaid:"Chưa thanh toán"})[order.payment_status] || "Chưa cập nhật")}`}</span><button class="text-link" data-action="order-detail" data-order="${e(order.id)}">Xem chi tiết ${icon("arrow", 15)}</button></div>${order.demo ? demoShipping(order) : ""}${state.orderDetails?.[order.id] ? `<div class="order-details">${(state.orderDetails[order.id].items || []).map((item) => `<div><span>${e(item.product_name)} × ${item.quantity}</span><strong>${formatVnd(item.line_total)}</strong>${reviewForm(order,item)}</div>`).join("") || `<p>Chưa có thông tin sản phẩm.</p>`}${!order.demo && order.payment_provider==="payos" && order.status==="pending_payment" ? `<button class="button button-secondary" data-action="sync-order" data-order="${e(order.id)}">Kiểm tra giao dịch</button>` : ""}${!(order.demo && order.payment_provider==="payos") && order.payment_status !== "paid" && ["pending_payment","payment_failed"].includes(order.status) ? `<button class="button button-secondary" data-action="resume-payment" data-order="${e(order.id)}">${order.demo && order.payment_provider==="payos" ? "Xem mã payOS" : order.demo ? "Xác nhận đặt thử" : "Mở thanh toán"}</button>` : ""}</div>` : ""}</article>`).join("")}</section>`;
}

function ordersPageV2() {
  if (!state.user) return ordersPage();
  if (state.ordersStatus === "loading" || state.ordersError || !state.orders.length) return ordersPage();
  const labels = { pending_payment: state.demo ? "Chờ xác nhận" : "Chờ thanh toán", payment_failed: state.demo ? "Cần xác nhận lại" : "Thanh toán thất bại", processing: "Đang xử lý", shipping: "Đang giao", completed: "Hoàn tất", cancelled: "Đã hủy" };
  const params = new URLSearchParams(location.search);
  const query = params.get("q") || "";
  const selected = params.get("status") || "all";
  const orders = state.orders.filter((order) => (!query || String(order.id).toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"))) && (selected === "all" || order.status === selected));
  const stages = [["pending_payment", state.demo ? "Chờ xác nhận" : "Chờ thanh toán"], ["processing", "Đang xử lý"], ["shipping", "Đang giao"], ["completed", "Hoàn tất"]];
  const timeline = (status) => status === "cancelled" ? `<p class="order-cancelled-note">Đơn đã hủy theo trạng thái backend.</p>` : `<ol class="order-timeline">${stages.map(([key,label], index) => `<li class="${index <= Math.max(0, stages.findIndex(([stage]) => stage === (status === "payment_failed" ? "pending_payment" : status))) ? "is-current" : ""}"><span></span>${label}</li>`).join("")}</ol>`;
  return `${banner({ eyebrow: "THEO DÕI ĐƠN", title: "Đơn hàng của bạn", intro: "Tìm mã đơn hoặc lọc theo trạng thái backend trả về.", crumbs: ["Đơn hàng"] })}<section class="container order-list"><form class="order-filter" data-form="orders-filter"><label for="order-search">Mã đơn</label><input id="order-search" name="q" type="search" value="${e(query)}" placeholder="Nhập mã đơn"><label for="order-status">Trạng thái</label><select id="order-status" name="status"><option value="all">Tất cả trạng thái</option>${Object.entries(labels).map(([key,label]) => `<option value="${key}" ${selected === key ? "selected" : ""}>${label}</option>`).join("")}</select><button class="button button-secondary" type="submit">Lọc đơn</button>${query || selected !== "all" ? link("/don-hang", "Xóa lọc", 'class="text-link"') : ""}</form><p class="order-count">${orders.length} / ${state.orders.length} đơn trong danh sách tài khoản</p>${orders.length ? orders.map((order) => {
    const detail = state.orderDetails?.[order.id];
    return `<article class="order-card"><div class="order-card-head"><div><span class="eyebrow">MÃ ĐƠN</span><h2>${e(order.id)}</h2></div><span class="status-pill status-${e(order.status)}">${e(labels[order.status] || order.status)}</span></div><div class="order-card-meta"><span>${e(new Date(order.ordered_at).toLocaleString("vi-VN"))}</span><strong>${formatVnd(order.total)}</strong></div>${timeline(order.status)}<div class="order-card-foot"><span>${order.demo && order.payment_provider === "payos" ? "payOS · Chưa đối soát" : order.demo ? (order.payment_status === "paid" ? "Đã xác nhận" : "Chưa xác nhận") + " · Không thu tiền" : `Thanh toán · ${e(({ paid: "Đã thanh toán", failed: "Thất bại", unpaid: "Chưa thanh toán" })[order.payment_status] || "Chưa cập nhật")}`}</span><button class="text-link" data-action="order-detail" data-order="${e(order.id)}">${detail ? "Thu gọn" : "Xem chi tiết"} ${icon("arrow", 15)}</button></div>${order.demo ? demoShipping(order) : ""}${detail ? `<div class="order-details"><dl class="order-detail-facts"><div><dt>Người nhận</dt><dd>${e(detail.recipient_name || "Chưa có")}</dd></div><div><dt>Số điện thoại</dt><dd>${e(detail.phone || "Chưa có")}</dd></div><div><dt>Địa chỉ</dt><dd>${e([detail.address, detail.region].filter(Boolean).join(" · ") || "Chưa có")}</dd></div><div><dt>Tạm tính</dt><dd>${formatVnd(detail.subtotal)}</dd></div><div><dt>Voucher</dt><dd>${e(detail.voucher_code || "Không dùng")}</dd></div><div><dt>Giảm giá</dt><dd>${formatVnd(detail.discount)}</dd></div><div><dt>Phí giao hàng</dt><dd>${formatVnd(detail.shipping_fee)}</dd></div></dl>${detail.items?.length ? detail.items.map((item) => `<article class="order-line-detail"><div><strong>${e(item.product_name)}</strong><span>${e(item.product_sku || "")}${item.product_sku ? " · " : ""}${formatVnd(item.unit_price)} × ${item.quantity}</span></div><strong>${formatVnd(item.line_total)}</strong>${item.batch_id ? link(`/truy-xuat/${encodeURIComponent(item.batch_id)}`, "Truy xuất lô", 'class="text-link"') : `<small>Chưa có thông tin lô hàng được xác minh</small>`}${reviewForm(order, item)}</article>`).join("") : `<p>Chưa có dòng sản phẩm trong phản hồi chi tiết.</p>`}${!order.demo && order.payment_provider === "payos" && order.status === "pending_payment" ? `<button class="button button-secondary" data-action="sync-order" data-order="${e(order.id)}">Kiểm tra giao dịch</button>` : ""}${!(order.demo && order.payment_provider === "payos") && order.payment_status !== "paid" && ["pending_payment", "payment_failed"].includes(order.status) ? `<button class="button button-secondary" data-action="resume-payment" data-order="${e(order.id)}">${order.demo ? "Xác nhận đặt thử" : "Mở thanh toán"}</button>` : ""}</div>` : ""}</article>`;
  }).join("") : emptyState("Không tìm thấy đơn phù hợp", "Thay đổi mã đơn hoặc trạng thái rồi thử lại.", link("/don-hang", "Xóa bộ lọc", 'class="button button-secondary"'))}</section>`;
}

function articleCard(article, index = 0) {
  return `<article class="article-card"><a data-link href="/blog/${article.slug}" class="article-image image-position-${index % 3}"><img src="${e(article.image)}" srcset="${e(article.imageSrcSet)}" sizes="${e(article.imageSizes)}" alt="${e(article.imageAlt)}" loading="lazy" decoding="async"><span class="article-category">${e(article.category)}</span></a><div class="article-card-copy"><div class="article-meta"><span>${new Date(`${article.date}T00:00:00`).toLocaleDateString("vi-VN")}</span><span>•</span><span>${e(article.readTime)}</span></div><h3>${link(`/blog/${article.slug}`, e(article.title))}</h3><p>${e(article.description)}</p><a data-link href="/blog/${article.slug}" class="text-link">Đọc bài viết ${icon("arrow", 15)}</a></div></article>`;
}

function blogPage() {
  return `${banner({ eyebrow: "CẨM NANG MÙA LÀNH", title: "Đọc để chọn<br><em>hiểu hơn.</em>", intro: "Những ghi chú dễ áp dụng về mùa vụ, cách đọc trang truy xuất và bảo quản thực phẩm.", crumbs: ["Câu chuyện"] })}<section class="container blog-section"><div class="article-grid article-grid-large">${articles.map(articleCard).join("")}</div></section>`;
}

function articlePage(article) {
  const articleId = article.slug;
  return `<article class="article-page container" data-article="${e(articleId)}"><div class="breadcrumbs">${link("/", "Trang chủ")}<span>/</span>${link("/blog", "Cẩm nang")}</div><header class="article-header"><span class="eyebrow">${e(article.category)}</span><h1>${e(article.title)}</h1><p>${e(article.description)}</p><div class="article-meta"><span>${new Date(`${article.date}T00:00:00`).toLocaleDateString("vi-VN")}</span><span>•</span><span>${e(article.readTime)}</span></div><button class="share-button" data-action="share" data-article="${e(articleId)}">${icon("arrow", 16)} Chia sẻ bài viết</button></header><div class="article-cover"><img src="${e(article.image)}" srcset="${e(article.imageSrcSet)}" sizes="(max-width: 680px) calc(100vw - 40px), calc(100vw - 56px)" alt="${e(article.imageAlt)}" fetchpriority="high" decoding="async"><span>ẢNH MINH HỌA</span></div><div class="article-body">${article.paragraphs.map(([type, content]) => {
    if (type === "h2") return `<h2>${e(content)}</h2>`;
    if (type === "list") return `<ul>${content.map((item) => `<li>${e(item)}</li>`).join("")}</ul>`;
    return `<p class="${type === "lead" ? "article-lead" : ""}">${e(content)}</p>`;
  }).join("")}</div><div class="article-end"><span class="article-end-icon">${icon("leaf", 24)}</span><p>Đọc thêm những câu chuyện từ Mùa Lành.</p>${link("/blog", "Quay lại cẩm nang", 'class="text-link"')}</div></article>`;
}

function promoPage() {
  const featured = state.sales.length ? state.sales : state.products.slice(0,3);
  const currentProducts = state.catalogStatus === "loading" ? loading("Đang kiểm tra danh mục…") : state.catalogStatus === "error" ? errorState(state.catalogError) : featured.length ? productGrid(featured) : emptyState("Chưa có sản phẩm để giới thiệu", "Danh mục API hiện chưa có bản ghi.");
  return `<section class="promo-hero"><div class="container promo-hero-inner"><div><span class="eyebrow">ƯU ĐÃI • THEO MÙA • CÓ XÁC NHẬN</span><h1>Mỗi mùa mới,<br><em>một điều hay.</em></h1><p>Chương trình chỉ được hiển thị sau khi backend cung cấp chính sách và mã ưu đãi có hiệu lực.</p><div class="promo-actions">${link("/san-pham", "Khám phá danh mục", 'class="button button-light"')}<button class="button button-outline-light" data-action="share-promo">Chia sẻ trang này ${icon("arrow", 16)}</button></div></div><div class="promo-sun-art"><span class="promo-sun">${icon("spark", 58)}</span><span class="promo-leaf promo-leaf-a">${icon("leaf", 28)}</span><span class="promo-leaf promo-leaf-b">${icon("leaf", 28)}</span><small>MINH BẠCH<br>TRONG TỪNG ƯU ĐÃI</small></div></div></section><section class="container promo-status"><div class="promo-status-card"><span class="promo-status-icon">${icon("clock", 24)}</span><div><span class="eyebrow">FLASH SALE</span><h2>${state.salesError?"Không tải được ưu đãi":state.sales.length?"Đang giảm giá":"Chưa có chương trình đang hoạt động"}</h2>${state.sales.map(p=>`<p>${e(p.name)} · ${formatVnd(p.price)} · đến ${new Date(p.sale_ends_at).toLocaleString("vi-VN")}</p>`).join("")}</div></div><div class="promo-voucher-card"><span class="eyebrow">VOUCHER</span><h2>Mã ưu đãi được xác thực khi thanh toán</h2><p>${state.vouchersError?"Không tải được voucher":state.vouchers.map(v=>e(v.code)+" · giảm "+(v.discount_type==="percent"?v.discount_value+"%":formatVnd(v.discount_value))+" · từ "+formatVnd(v.minimum_order)).join("<br>") || "Chưa có mã khả dụng."}</p>${link("/gio-hang", "Đi tới giỏ hàng", 'class="text-link"')}</div></section><section class="section container promo-products"><div class="section-heading"><div><span class="eyebrow">SẢN PHẨM TỪ API</span><h2>Danh mục hiện có</h2><p>Giá được kiểm tra lại khi bạn đặt hàng.</p></div></div>${currentProducts}</section>`;
}

function tracePage(id = "") {
  const code = id.trim().toUpperCase();
  const entry = state.references.find(p=>p.id===code);
  if (entry) return recordPage(entry.id,true);
  if (!id) return `${banner({ eyebrow: "QR TRUY XUẤT", title: "Theo dấu hành trình<br><em>có bản ghi.</em>", intro: "Tra thông tin nguồn gốc và số lượng còn trong kho.", crumbs: ["Truy xuất"] })}<section class="container trace-lookup">${plumJournal()}<p><a class="text-link" href="https://ngdangkhoa0605-web.github.io/farm-trace/">Xem danh mục OCOP Sơn La và tải QR sản phẩm ↗</a></p><form data-form="trace" class="trace-search"><label for="batch-id">Mã sản phẩm hoặc mã lô</label><div><input id="batch-id" name="batch_id" placeholder="Ví dụ OCOP-SL-0035" required><button class="button button-primary" type="submit">Tra cứu ${icon("search", 17)}</button></div><small>Dùng mã OCOP trên trang chi tiết sản phẩm hoặc mã lô đã xác minh.</small><button class="button button-secondary scan-start" type="button" data-action="scan-qr">Quét mã bằng camera</button></form><section class="qr-scanner" data-qr-scanner hidden><video data-qr-video playsinline muted aria-label="Xem trước camera để quét mã QR"></video><p data-qr-status role="status">Đưa mã QR vào khung hình.</p><button class="button button-secondary" type="button" data-action="stop-qr">Tắt camera</button></section><div class="trace-explainer"><span class="state-symbol">${icon("shield", 27)}</span><h2>Trang này kiểm tra bản ghi thật</h2><p>Nếu API chưa có lô hoặc nhật ký, hệ thống sẽ hiển thị trạng thái chưa có dữ liệu. Thông tin sản phẩm OCOP không tự chứng minh chứng nhận hữu cơ.</p></div></section>`;
  const result = state.traceResult;
  const busy = state.traceLoading;
  if (busy) return `${banner({ eyebrow: "ĐANG KIỂM TRA MÃ LÔ", title: "Đang tìm bản ghi…", intro: `Mã tra cứu: ${e(id)}`, crumbs: ["Truy xuất", id] })}<div class="container">${loading("Đang yêu cầu danh sách lô từ API Khoa…")}</div>`;
  if (state.traceError) return `${banner({ eyebrow: "QR TRUY XUẤT", title: "Chưa thể xác minh mã lô", intro: `Mã tra cứu: ${e(id)}`, crumbs: ["Truy xuất", id] })}<div class="container">${errorState(state.traceError, "retry-trace")}</div>`;
  if (!result) return `${banner({ eyebrow: "QR TRUY XUẤT", title: "Không tìm thấy bản ghi lô", intro: `Mã ${e(id)} chưa xuất hiện trong danh sách API Khoa.`, crumbs: ["Truy xuất", id] })}<div class="container">${emptyState("Chưa có dữ liệu cho mã này", "Kiểm tra lại mã trên nhãn hoặc liên hệ đơn vị cung cấp. Không có nhật ký canh tác nào được suy đoán.", `<button class="button button-secondary" data-action="trace-again">Tra cứu mã khác</button>`)}</div>`;
  const sourceProduct = state.traceProduct;
  const sourceUrl = safeExternalUrl(sourceProduct?.source_url);
  return `${banner({ eyebrow: "DỮ LIỆU TỪ API KHOA", title: "Bản ghi truy xuất<br><em>${e(result.id)}</em>", intro: "Các trường dưới đây được trả về từ API truy xuất; trang chi tiết của Khoa có thể cung cấp thêm nhật ký.", crumbs: ["Truy xuất", result.id] })}<section class="container trace-record"><div class="trace-record-head"><div><span class="eyebrow">SẢN PHẨM</span><h2>${e(result.product_name)}</h2><p>${e(result.category || "Danh mục chưa có")}</p></div><span class="trace-status ${e(result.status)}">${e(traceStatusLabel(result.status))}</span></div><div class="trace-facts"><div><span>Mã lô</span><strong>${e(result.id)}</strong></div><div><span>Đơn vị / trang trại</span><strong>${e(result.farm_name || "Chưa có dữ liệu")}</strong></div><div><span>Khu vực lô</span><strong>${e(result.region || "Chưa có dữ liệu")}</strong></div><div><span>Gieo trồng</span><strong>${e(result.planted_at || "Chưa ghi nhận")}</strong></div><div><span>Thu hoạch</span><strong>${e(result.harvested_at || "Chưa ghi nhận")}</strong></div><div><span>Đóng gói</span><strong>${e(result.packed_at || "Chưa ghi nhận")}</strong></div><div><span>Hạn sử dụng</span><strong>${e(result.expires_at || "Chưa ghi nhận")}</strong></div>${sourceProduct ? `<div><span>Đơn vị trong nguồn sản phẩm</span><strong>${e(sourceProduct.producer_name || "Chưa có dữ liệu")}</strong></div><div><span>Khu vực trong nguồn sản phẩm</span><strong>${e(sourceProduct.region || "Chưa có dữ liệu")}</strong></div>` : ""}</div>${sourceProduct ? `<div class="trace-source-note"><span class="eyebrow">NGUỒN SẢN PHẨM KHOA</span><strong>${e(sourceProduct.name)}</strong><span>Ngày nguồn: ${e(sourceProduct.source_as_of || "Chưa ghi nhận")}</span>${sourceUrl ? `<a class="text-link" href="${e(sourceUrl)}" target="_blank" rel="noopener noreferrer">Mở nguồn công khai ${icon("arrow", 15)}</a>` : `<span>Nguồn URL chưa có trong bản ghi sản phẩm.</span>`}</div>` : ""}<div class="trace-record-foot"><div><strong>Nhật ký canh tác</strong><span>API danh sách chưa trả về nhật ký; xem trang hồ sơ gốc của Khoa nếu khả dụng.</span></div><a class="button button-primary" href="/khoa/trace/${encodeURIComponent(result.id)}" target="_blank" rel="noopener">Mở hồ sơ Khoa ${icon("arrow", 17)}</a></div><div class="trace-qr-block"><div><span class="eyebrow">MÃ QR CỦA LÔ</span><p>Mã QR do API Khoa tạo cho lô đã tồn tại.</p></div><img src="/khoa/api/batches/${encodeURIComponent(result.id)}/qr.svg" alt="QR truy xuất lô ${e(result.id)}" loading="lazy"></div></section>`;
}

function qrDestination(rawValue) {
  const value=String(rawValue || "").trim();
  if (!value) return "";
  if (/^OCOP-SL-\d{4}$/i.test(value)) return `/san-pham/${value.toUpperCase()}`;
  if (/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/.test(value)) return `/truy-xuat/${encodeURIComponent(value)}`;
  try {
    const url=new URL(value,location.origin);
    if(url.origin!==location.origin) return "";
    const productPath=url.pathname.match(/^\/san-pham\/(OCOP-SL-\d{4})$/i);
    if(productPath) return `/san-pham/${productPath[1].toUpperCase()}`;
    if(/^\/(?:truy-xuat|trace)\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/.test(url.pathname)) return url.pathname;
  } catch { return ""; }
  return "";
}

function stopQrScanner() {
  state.qrScanToken++;
  state.qrStream?.getTracks().forEach(track=>track.stop());
  state.qrStream=null;
  const video=document.querySelector("[data-qr-video]");
  if(video) { video.pause(); video.srcObject=null; }
  const panel=document.querySelector("[data-qr-scanner]");
  if(panel) panel.hidden=true;
}

async function scanQrFrame(token, detector, video) {
  if(token!==state.qrScanToken || !state.qrStream || !video.isConnected) return;
  try {
    if(video.readyState>=2) {
      const codes=await detector.detect(video);
      const destination=qrDestination(codes[0]?.rawValue);
      if(destination) {
        stopQrScanner();
        navigate(destination);
        setNotice("Đã đọc mã QR sản phẩm hoặc lô.");
        return;
      }
      if(codes.length) document.querySelector("[data-qr-status]").textContent="Mã này không phải QR sản phẩm hoặc lô của Mùa Lành.";
    }
  } catch { /* Keep scanning while the camera is active. */ }
  requestAnimationFrame(()=>scanQrFrame(token,detector,video));
}

async function startQrScanner() {
  const panel=document.querySelector("[data-qr-scanner]");
  const video=document.querySelector("[data-qr-video]");
  const status=document.querySelector("[data-qr-status]");
  if(!panel || !video || !status) return;
  if(!globalThis.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
    status.textContent="Trình duyệt này chưa hỗ trợ đọc QR bằng camera. Hãy nhập mã sản phẩm hoặc lô.";
    panel.hidden=false;
    return;
  }
  try {
    const detector=new BarcodeDetector({formats:["qr_code"]});
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    if(!panel.isConnected) { stream.getTracks().forEach(track=>track.stop()); return; }
    state.qrStream=stream;
    const token=++state.qrScanToken;
    panel.hidden=false;
    status.textContent="Đưa mã QR vào khung hình.";
    video.srcObject=stream;
    await video.play();
    scanQrFrame(token,detector,video);
  } catch(error) {
    stopQrScanner();
    panel.hidden=false;
    status.textContent=error.name==="NotAllowedError" ? "Bạn chưa cấp quyền camera. Có thể nhập mã thủ công." : "Không mở được camera. Hãy nhập mã thủ công.";
  }
}

function notFoundPage() {
  return `${banner({ eyebrow: "404 • KHÔNG TÌM THẤY", title: "Trang này chưa có", intro: "Đường dẫn không khớp trang nào của Mùa Lành.", crumbs: ["404"] })}<div class="container">${emptyState("Quay lại khám phá", "Bạn có thể tìm sản phẩm hoặc đọc cẩm nang.", link("/", "Về trang chủ", 'class="button button-primary"'))}</div>`;
}

function track(eventName, extra = {}) {
  const payload = eventPayload(eventName, {
    ...state.attribution,
    device_type: deviceType(),
    ...extra,
  });
  if (!payload) return;
  api.track(payload, state.csrfToken).catch(() => {});
}

async function loadCatalog() {
  state.catalogStatus = "loading";
  try {
    const data = await api.products();
    state.demo = data.report_demo === true;
    state.liveBank = data.payment_mode === "payos";
    state.products = (data.items || []).map(p=>{
      if (!p.demo || !byId[p.sku]) return p;
      return {...p, image_url:"/assets/commons/"+byId[p.sku]+".jpg",category:displayRecord(p).category};
    });
    state.catalogStatus = "ready";
    state.catalogError = null;
  } catch (error) {
    state.catalogStatus = "error";
    state.catalogError = error;
  }
}

async function loadCart() {
  if (!state.user) return;
  state.cartStatus = "loading";
  state.cartError = null;
  try { state.cart = await api.cart(state.csrfToken); }
  catch (error) { state.cartError = error; }
  state.cartStatus = "ready";
}

async function render() {
  state.notice = "";
  const current = path();
  let content;
  if (current === "/quan-ly") {
    content = manager() ? '<div class="container management"></div>' :
      emptyState("Khu vực quản lý", "Chỉ quản trị viên và nhân viên được cấp quyền mới có thể truy cập.",
        link("/dang-nhap?next=/quan-ly","Đăng nhập quản lý",'class="button button-primary"'));
  }
  else if (current === "/nguoi-ban") content = sellerPage();
  else if (current === "/") content = homePage();
  else if (current === "/san-pham") content = catalogPage();
  else if (state.demo && /^\/san-pham\/\d+$/.test(current) && byId[state.products.find(p=>String(p.id)===current.split("/").at(-1))?.sku]) {
    content = recordPage(state.products.find(p=>String(p.id)===current.split("/").at(-1)).sku);
  }
  else if (current.startsWith("/san-pham/OCOP-")) {
    const record = state.references.find((item) => item.id === current.split("/").at(-1));
    content = record ? recordPage(record.id) : notFoundPage();
    const productId = Number(record?.kiet_id);
    if (record && Number.isSafeInteger(productId) && productId > 0 && state.trackedProductRoute !== current) {
      state.trackedProductRoute = current;
      track("product_view", { product_id: productId });
    }
  }
  else if (/^\/san-pham\/[^/]+$/.test(current)) {
    const id = decodeURIComponent(current.split("/").at(-1));
    if (state.productRouteId !== id) {
      state.productRouteId = id; state.productLoading = true; state.productError = null; state.product = null;
      api.product(id).then((data) => { if (state.productRouteId === id) { state.product = data.product; state.productLoading = false; render(); track("product_view", { product_id: data.product.id }); } }).catch((error) => { if (state.productRouteId === id) { state.productError = error; state.productLoading = false; render(); } });
    }
    content = productDetailPage(id);
  } else if (current === "/gio-hang") {
    if (state.user && state.cartStatus === "idle") { loadCart().then(render); state.cartStatus = "loading"; }
    content = cartPage();
  } else if (current === "/thanh-toan") {
    if (state.user && state.cartStatus === "idle") { loadCart().then(render); state.cartStatus = "loading"; }
    content = checkoutPage();
  } else if (current === "/dang-nhap") content = authPage(false);
  else if (current === "/dang-ky") content = authPage(true);
  else if (current === "/tai-khoan") content = accountPage();
  else if (current === "/don-hang") {
    if (state.user && !state.ordersStatus) { state.ordersStatus = "loading"; api.orders().then((data) => { state.orders = data.items || []; state.ordersStatus = "ready"; render(); }).catch((error) => { state.ordersError = error; state.ordersStatus = "error"; render(); }); }
    content = ordersPageV2();
  } else if (current === "/blog") content = blogPage();
  else if (current.startsWith("/blog/")) {
    const article = articleBySlug(decodeURIComponent(current.slice("/blog/".length)));
    content = article ? articlePage(article) : notFoundPage();
  } else if (current === "/uu-dai") content = promoPage();
  else if (current === "/truy-xuat") content = tracePage();
  else if (current.startsWith("/truy-xuat/")) content = tracePage(decodeURIComponent(current.slice("/truy-xuat/".length)));
  else if (current === "/trace") content = tracePage();
  else if (current.startsWith("/trace/")) content = tracePage(decodeURIComponent(current.slice("/trace/".length)));
  else content = notFoundPage();
  shell(content);
  if (current === "/quan-ly" && manager()) mountManagement(app.querySelector(".management"),state.csrfToken,loadCatalog);
  const province = app.querySelector("select[name=province]");
  if (province) loadLocations(province);
  document.title = current.startsWith("/blog/") ? `${articleBySlug(decodeURIComponent(current.slice(6)))?.title || "Cẩm nang"} — Mùa Lành` : `${current === "/" ? "Nông sản theo mùa" : current === "/san-pham" ? "Sản phẩm" : current === "/truy-xuat" ? "Tra cứu nguồn gốc" : current === "/gio-hang" ? "Giỏ hàng" : current === "/thanh-toan" ? "Thanh toán" : current === "/don-hang" ? "Theo dõi đơn hàng" : current === "/blog" ? "Cẩm nang" : current === "/uu-dai" ? "Ưu đãi" : "Tài khoản"} — Mùa Lành`;
  if (current.startsWith("/san-pham/") || current.startsWith("/truy-xuat/") || current.startsWith("/trace/")) document.title = (document.querySelector("main h1")?.textContent || "Sản phẩm")+" — Mùa Lành";
  if (current === "/quan-ly") document.title="Quản lý cửa hàng — Mùa Lành";
  if (current === "/nguoi-ban") document.title = "Kênh người bán — Mùa Lành";
  const description = document.querySelector('meta[name="description"]');
  const pageDescription = current.startsWith("/blog/") ? articleBySlug(decodeURIComponent(current.slice(6)))?.description || "Cẩm nang Mùa Lành" : "Khám phá nông sản theo mùa, thông tin minh bạch và hành trình truy xuất từ dữ liệu được cung cấp.";
  if (description) description.content = pageDescription;
  const ogTitle = document.querySelector('meta[property="og:title"]');
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (ogTitle) ogTitle.content = document.title;
  if (ogDescription) ogDescription.content = pageDescription;
  if (window.__PUBLIC_SITE_URL) {
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.append(canonical); }
    canonical.href = `${window.__PUBLIC_SITE_URL}${current === "/" ? "/" : current}`;
  }
}

function navigate(href, { preservePayment = false } = {}) {
  stopQrScanner();
  const target = new URL(href, location.href);
  if (target.origin !== location.origin) return;
  history.pushState({}, "", `${target.pathname}${target.search}${target.hash}`);
  state.productRouteId = null;
  state.trackedProductRoute = null;
  if (!preservePayment) state.payment = null;
  state.notice = "";
  render();
  routeSideEffects();
  track("page_view", { article_id: target.pathname.startsWith("/blog/") ? target.pathname.split("/").at(-1) : undefined });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateCartFromResponse(response) {
  state.cart = response;
  state.cartStatus = "ready";
  state.voucher = null;
  state.voucherCode = "";
}

async function refreshSession() {
  const data = await api.me();
  state.voucher = null;
  state.voucherCode = "";
  state.orderDetails = {};
  state.sellerRows = null;
  state.orders = [];
  state.ordersError = null;
  state.payment = null;
  state.user = data.user;
  state.csrfToken = data.csrf_token;
  state.cartStatus = "idle";
  if (state.user) await loadCart(); else state.cart = null;
  state.ordersStatus = "";
}

async function addToCart(productId, quantity=1) {
  if (state.adding) return;
  state.adding = true;
  try { await performAdd(productId, quantity); }
  finally { state.adding = false; }
}

async function performAdd(productId, quantity) {
  if (state.demo && !state.user) {
    try { await api.guest(); await refreshSession(); }
    catch (error) { setNotice(error.message,"error"); return; }
  }
  if (!state.user) { navigate(`/dang-nhap?next=${encodeURIComponent("/san-pham/" + productId)}`); setNotice("Đăng nhập để lưu sản phẩm vào giỏ.", "info"); return; }
  const button = document.querySelector(`[data-action="add-to-cart"][data-product="${CSS.escape(String(productId))}"]`);
  if (button) button.disabled = true;
  try {
    const cart = await api.addCartItem(productId, quantity, state.csrfToken, state.attribution);
    updateCartFromResponse(cart);
    await render();
    if (state.demo) navigate("/gio-hang");
    setNotice("Đã thêm vào giỏ hàng.");
  } catch (error) {
    setNotice(error.message, "error");
  } finally { if (button?.isConnected) button.disabled = false; }
}

async function handleSubmit(form, event) {
  event.preventDefault();
  const data = new FormData(form);
  if (["listing","stock","rating"].includes(form.dataset.form)) return submitOperations(form, data);
  if (form.dataset.form === "catalog") {
    const params = new URLSearchParams();
    const query = String(data.get("q") || "").trim();
    const category = String(data.get("category") || "all");
    const sort = String(data.get("sort") || "featured");
    if (data.get("shop")) params.set("shop", data.get("shop"));
    if (data.get("saved")) params.set("saved","1");
    if (query) params.set("q", query);
    if (category !== "all") params.set("category", category);
    if (sort !== "featured") params.set("sort", sort);
    if (data.get("stock")) params.set("stock", "yes");
    const minimum = String(data.get("min_price") || "").trim();
    const maximum = String(data.get("max_price") || "").trim();
    if (minimum !== "") params.set("min_price", minimum);
    if (maximum !== "") params.set("max_price", maximum);
    navigate(`/san-pham${params.size ? `?${params}` : ""}`);
    return;
  }
  if (form.dataset.form === "orders-filter") {
    const params = new URLSearchParams();
    const query = String(data.get("q") || "").trim();
    const status = String(data.get("status") || "all");
    if (query) params.set("q", query);
    if (status !== "all") params.set("status", status);
    navigate(`/don-hang${params.size ? `?${params}` : ""}`);
    return;
  }
  if (form.dataset.form === "trace") {
    const batchId = String(data.get("batch_id") || "").trim();
    if (batchId) navigate(`/truy-xuat/${encodeURIComponent(batchId)}`);
    return;
  }
  if (state.busy) return;
  state.busy = true;
  let successMessage = "";
  await render();
  try {
    if (form.dataset.form === "login") {
      await api.login({ email: data.get("email"), password: data.get("password") });
      await refreshSession();
      const next = new URLSearchParams(location.search).get("next") || (manager()?"/quan-ly":"/don-hang");
      navigate(next.startsWith("/") && !next.startsWith("//") ? next : "/don-hang");
      successMessage = "Đăng nhập thành công.";
    } else if (form.dataset.form === "register") {
      await api.register({ full_name: data.get("full_name"), email: data.get("email"), password: data.get("password") });
      await refreshSession();
      navigate("/san-pham");
      successMessage = "Tài khoản đã được tạo.";
    } else if (form.dataset.form === "checkout") {
      const orderPayload = {
        accept_payos: liveCart(),
        recipient_name: String(data.get("recipient_name") || "").trim(),
        phone: String(data.get("phone") || "").trim(),
        address: String(data.get("address") || "").trim(),
        province: data.get("province"), ward: data.get("ward"),
        region: String(data.get("region") || "").trim() || null,
        device_type: deviceType(),
        channel: state.attribution.utm_source || "web",
        utm_medium: state.attribution.utm_medium,
        expected_total: Number(data.get("expected_total")),
        utm_source: state.attribution.utm_source,
        utm_campaign: state.attribution.utm_campaign,
      };
      if (state.voucher) orderPayload.voucher_code = state.voucher.code;
      const created = await api.createOrder(orderPayload, state.csrfToken);
      if (state.demo) await loadCatalog();
      state.payment = { order: created.order, session: null, confirmation: null };
      state.voucher = null;
      state.voucherCode = "";
      state.ordersStatus = "";
      state.cart = { items: [], subtotal: 0 };
      state.cartStatus = "ready";
      try { state.payment.session = await api.paymentSession(created.order.id, state.csrfToken, created.order.payment_provider); }
      catch (error) { state.payment.error = error; }
      await render();
    }
  } catch (error) {
    state.busy = false;
    await render();
    setNotice(error.message, "error");
    return;
  }
  state.busy = false;
  await render();
  if (successMessage) setNotice(successMessage);
}

app.addEventListener("change", event=>{
  if(!event.target.matches('select[name="region"]')) return;
  const rate=state.shipping.find(item=>item.region===event.target.value);
  const total=rate ? (state.voucher?.total ?? state.cart.subtotal)+rate.fee : null;
  document.querySelector("#delivery-fee").textContent=rate?formatVnd(rate.fee):"—";
  document.querySelector("#order-total").textContent=rate?formatVnd(total):"—";
  event.target.form.elements.expected_total.value=total ?? "";
  document.querySelector("#submit-checkout").disabled=!rate || state.busy;
});

app.addEventListener("click", async (event) => {
  const routeLink = event.target.closest("a[data-link]");
  if (routeLink) {
    event.preventDefault();
    const target = new URL(routeLink.href);
    const panel = app.querySelector(".stock-panel");
    if (routeLink.hasAttribute("data-record-switch") && panel?.querySelector("input")) {
      target.searchParams.set("qty", updateQuantity(panel));
    }
    navigate(target.href);
    return;
  }
  const accountLink = event.target.closest("[data-link-href]");
  if (accountLink) { navigate(accountLink.dataset.linkHref); return; }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if(action==="scan-qr") return startQrScanner();
  if(action==="stop-qr") { stopQrScanner(); return; }
  if (action==="logout") {
    button.disabled=true;
    try { await api.logout(state.csrfToken); location.replace("/dang-nhap"); }
    catch(err) { button.disabled=false; setNotice(err.message,"error"); }
    return;
  }
  if (["publish","quote"].includes(action)) return operate(button);
  if (action === "more") {
    history.replaceState({}, "", "/san-pham?"+button.dataset.query);
    await render();
    return;
  }
  if (action === "save-item") {
    const id = button.dataset.id;
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    button.setAttribute("aria-pressed", String(saved.has(id)));
    if (new URLSearchParams(location.search).has("saved")) await render();
    try { localStorage.setItem("mualanh.saved", JSON.stringify([...saved])); }
    catch { setNotice("Chỉ lưu được trong phiên này."); }
    return;
  }
  if (action === "preview") return previewCheckout(button);
  if (action==="step") return updateQuantity(button.closest(".stock-panel"),Number(button.dataset.step));
  if (action === "add-to-cart") {
    const panel = button.closest(".stock-panel");
    return addToCart(button.dataset.product,panel ? updateQuantity(panel) : 1);
  }
  if (action === "focus-search") { navigate("/san-pham"); setTimeout(() => document.querySelector('[name="q"]')?.focus(), 50); }
  if (action === "menu") { const menu = document.querySelector(".mobile-nav"); menu.hidden = !menu.hidden; }
  if (action === "retry-catalog") { await loadCatalog(); render(); }
  if (action === "retry-product") { state.productRouteId = null; render(); }
  if (action === "retry-cart") { state.cartStatus = "loading"; render(); await loadCart(); render(); }
  if (action === "retry-orders") { state.ordersStatus = "loading"; render(); try { const data = await api.orders(); state.orders = data.items || []; state.ordersStatus = "ready"; } catch (error) { state.ordersError = error; state.ordersStatus = "error"; } render(); }
  if (action === "quantity") {
    try { const cart = await api.updateCartItem(button.dataset.product, Number(button.dataset.next), state.csrfToken); updateCartFromResponse(cart); render(); }
    catch (error) { setNotice(error.message, "error"); }
  }
  if (action === "remove-cart") {
    try { const cart = await api.deleteCartItem(button.dataset.product, state.csrfToken); updateCartFromResponse(cart); render(); }
    catch (error) { setNotice(error.message, "error"); }
  }
  if (action === "apply-voucher") {
    const input = document.querySelector("#voucher-code");
    state.voucherCode = input?.value.trim() || "";
    if (!state.voucherCode) { setNotice("Nhập mã voucher trước khi áp dụng.", "error"); return; }
    try { state.voucher = await api.validateVoucher(state.voucherCode, state.csrfToken); render(); setNotice("Backend đã xác nhận mã ưu đãi."); }
    catch (error) { state.voucher = null; render(); setNotice(error.message, "error"); }
  }
  if (action==="sync-order") {
    button.disabled=true;
    try {
      const result=await api.checkBank(button.dataset.order,state.csrfToken);
      state.orders=(await api.orders()).items;
      state.orderDetails={};
      await render();
      setNotice("Kết quả payOS · "+result.status);
    } catch(error) { setNotice(error.message,"error"); button.disabled=false; }
    return;
  }
  if (action === "check-bank") {
    const payment = state.payment;
    button.disabled = true;
    try {
      const data = await api.checkBank(payment.order.id, state.csrfToken);
      if (data.status === "paid") {
        payment.confirmation = {payment_status: "paid"};
        payment.error = null;
        state.ordersStatus = "";
      } else if (["CANCELLED","EXPIRED"].includes(data.status)) {
        payment.session=null;
        payment.error=new Error("Liên kết đã hủy hoặc hết hạn. Không chuyển tiền.");
        state.ordersStatus="";
      } else {
        payment.error = new Error("Chưa xác nhận đủ tiền. Nếu đã chuyển, đừng chuyển lại. Hãy kiểm tra sau hoặc liên hệ cửa hàng.");
      }
    } catch (error) { payment.error = error; }
    if (state.payment === payment) render();
    return;
  }
  if (action === "confirm-payment") {
    if (!state.payment?.session?.reference) return;
    button.disabled = true;
    try { const data = await api.confirmSandbox(state.payment.session.reference, button.dataset.outcome, state.csrfToken); state.payment.confirmation = data.order; state.ordersStatus = ""; state.orderDetails = {}; render(); }
    catch (error) { setNotice(error.message, "error"); button.disabled = false; }
  }
  if (action === "order-detail") {
    const id = button.dataset.order;
    state.orderDetails ||= {};
    if (state.orderDetails[id]) { delete state.orderDetails[id]; render(); return; }
    button.disabled = true;
    try { const data = await api.order(id); state.orderDetails[id] = data.order; }
    catch (error) { setNotice(error.message, "error"); }
    render();
  }
  if (action === "resume-payment") {
    const order = await api.order(button.dataset.order).catch((error) => { setNotice(error.message, "error"); return null; });
    if (!order) return;
    button.disabled = true;
    try {
      const session = await api.paymentSession(order.order.id, state.csrfToken, order.order.payment_provider);
      state.payment = { order: order.order, session, confirmation: null };
    } catch (error) {
      button.disabled = false;
      setNotice(error.message, "error");
      return;
    }
    navigate("/thanh-toan", { preservePayment: true });
  }
  if (action === "trace-again") { state.traceResult = null; state.traceError = null; navigate("/truy-xuat"); }
  if (action === "retry-trace") { const current = path(); const prefix = current.startsWith("/trace/") ? "/trace/" : "/truy-xuat/"; const id = decodeURIComponent(current.slice(prefix.length)); state.traceError = null; state.traceLoading = true; render(); await loadTrace(id); }
  if (action === "share" || action === "share-promo") {
    const articleId = button.dataset.article || "";
    const shareUrl = new URL(location.href);
    shareUrl.searchParams.set("utm_source", "social");
    shareUrl.searchParams.set("utm_medium", "share");
    shareUrl.searchParams.set("utm_campaign", articleId || "seasonal-promo");
    track("click_share", { article_id: articleId || undefined });
    const shareData = { title: document.title, text: "Mình gửi bạn một ghi chú hữu ích từ Mùa Lành.", url: shareUrl.href };
    try {
      if (navigator.share) await navigator.share(shareData);
      else { await navigator.clipboard.writeText(shareUrl.href); setNotice("Đã sao chép đường dẫn chia sẻ."); }
    } catch (error) { if (error.name !== "AbortError") setNotice("Không thể chia sẻ trong trình duyệt này.", "error"); }
  }
});

app.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (form) handleSubmit(form, event);
});

app.addEventListener("change", (event) => {
  if (event.target.matches("select, [type=checkbox], [name=min_price], [name=max_price]") && event.target.closest("[data-form='catalog']")) event.target.closest("form").requestSubmit();
});

async function loadTrace(id) {
  try {
    const results = await Promise.allSettled([api.khoaBatches(), api.khoaProducts()]);
    if (results[0].status === "rejected") throw results[0].reason;
    const batchData = results[0].value;
    const productsData = results[1].status === "fulfilled" ? results[1].value : { items: [] };
    state.traceResult = (batchData.items || []).find((batch) => String(batch.id) === String(id)) || null;
    state.traceProduct = (productsData.items || []).find((product) => String(product.id) === String(state.traceResult?.product_id)) || null;
    state.traceError = null;
  } catch (error) { state.traceError = error; }
  state.traceLoading = false;
  render();
}

function routeSideEffects() {
  const current = path();
  if (current.startsWith("/truy-xuat/") || current.startsWith("/trace/")) {
    const prefix = current.startsWith("/trace/") ? "/trace/" : "/truy-xuat/";
    const id = decodeURIComponent(current.slice(prefix.length));
    if (state.references.some(p=>p.id===id.toUpperCase())) return;
    if (state.traceRouteId !== id) { state.traceRouteId = id; state.traceResult = null; state.traceLoading = true; render(); loadTrace(id); }
  }
}

window.addEventListener("popstate", () => { stopQrScanner(); state.productRouteId = null; state.trackedProductRoute = null; render(); routeSideEffects(); track("page_view"); });
window.addEventListener("pagehide", stopQrScanner);

async function start() {
  const persisted = (() => { try { return JSON.parse(sessionStorage.getItem("huong-attribution") || "{}"); } catch { return {}; } })();
  state.attribution = readAttribution(location.search, persisted);
  try { sessionStorage.setItem("huong-attribution", JSON.stringify(state.attribution)); } catch { /* Storage may be disabled. */ }
  try { await refreshSession(); } catch { state.user = null; state.csrfToken = ""; }
  await Promise.all([loadCatalog(), ...[
    ["references",api.khoaProducts], ["sales",api.sales], ["vouchers",api.vouchers], ["shipping",api.shipping], ["batches",api.khoaBatches]
  ].map(async ([key,load])=>{
    try { const result=await load(); state[key]=result.items; if(key==="shipping") { state.ghn=result.provider==="ghn"; } }
    catch { state[key+"Error"]=true; }
  })]);
  state.references = (state.references || []).map(displayRecord);
  await render();
  routeSideEffects();
  track("page_view", { article_id: path().startsWith("/blog/") ? path().split("/").at(-1) : undefined });
}

start();
