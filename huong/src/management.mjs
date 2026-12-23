import { api } from "./api.mjs";
import { escapeHtml as e, formatVnd as money } from "./core.mjs";

const stages = { pending_payment:"Chờ xác nhận", payment_failed:"Thanh toán lỗi",
  processing:"Đóng gói", shipping:"Đang giao", completed:"Hoàn tất", cancelled:"Đã hủy" };

function orderRow(o, sample) {
  const bank = o.provider === "payos";
  const payment = o.payment === "paid" ? (bank ? "Đã thanh toán" : "Đã xác nhận")
    : o.payment === "failed" ? "Thất bại" : o.status === "cancelled" ? "Đã hủy"
    : sample && bank ? "Chưa đối soát" : "Chờ xác nhận";
  const next = o.status === "processing" ? "shipping" : "completed";
  const action = o.can_ship ? `<button class="ops-button" data-move="${e(o.id)}" data-stage="${next}">
    ${next==="shipping" ? "Chuyển sang đang giao" : "Hoàn tất giao hàng"}</button>` : "";
  return `<tr><td><b>${e(o.id)}</b><small>${e(new Date(o.date).toLocaleString("vi-VN"))}</small></td>
    <td>${o.items.map(i=>e(i.name)+" × "+i.quantity).join("<br>")}</td>
    <td>${money(o.total)}<small>Phí giao ${money(o.fee)}</small></td>
    <td><b>${bank ? (sample ? "payOS · kiểm thử" : "payOS") : "Đặt thử"}</b><small>${payment}</small></td>
    <td><span class="ops-tag">${e(stages[o.status] || o.status)}</span>${action}</td></tr>`;
}

export function mountManagement(root, csrf, refreshCatalog) {
  let page=1, products=[], requestId=0;
  root.innerHTML=`<header><div><span class="eyebrow">MÙA LÀNH / QUẢN LÝ</span><h1>Tổng quan cửa hàng</h1></div>
    <nav><a href="/khoa/#analytics">Biểu đồ phân tích ↗</a><a href="/nguoi-ban">Duyệt sản phẩm</a>
    <button class="ops-button" data-refresh>Làm mới</button><button data-action="logout">Đăng xuất</button></nav></header>
    <p data-message role="status"></p><div class="ops-metrics"></div>
    <section><h2>Đơn hàng và thanh toán</h2>
      <div class="ops-tools"><input type="search" aria-label="Tìm mã đơn" placeholder="Tìm mã đơn">
      <select aria-label="Lọc đơn hàng"><option value="">Tất cả đơn</option>
      <option value="processing">Đóng gói</option><option value="shipping">Đang giao</option>
      <option value="completed">Hoàn tất</option><option value="cancelled">Đã hủy</option>
      <option value="payos">payOS</option><option value="paid">Đã xác nhận</option>
      <option value="unpaid">Chưa xác nhận</option><option value="failed">Thanh toán lỗi</option></select>
      <button class="ops-button" data-filter>Lọc đơn</button></div>
      <div class="ops-scroll"><table><thead><tr><th>Đơn hàng</th><th>Sản phẩm</th><th>Tổng cộng</th>
        <th>Thanh toán</th><th>Vận chuyển</th></tr></thead><tbody data-orders></tbody></table></div>
      <div class="ops-tools"><button data-prev>← Trước</button><span data-count></span><button data-next>Sau →</button></div>
    </section>
    <section><h2>Sản phẩm và tồn kho</h2>
      <div class="ops-tools"><input type="search" data-sku aria-label="Tìm sản phẩm" placeholder="Tên hoặc mã sản phẩm">
      <label><input type="checkbox" data-low> Còn tối đa 10 đơn vị</label><span data-found></span></div>
      <div class="ops-scroll"><table><thead><tr><th>Mã hàng</th><th>Sản phẩm</th><th>Giá bán</th>
        <th>Tồn kho</th><th>Hiển thị</th></tr></thead><tbody data-stock></tbody></table></div>
    </section>`;
  const find=selector=>root.querySelector(selector);
  const message=find("[data-message]");
  const code=find("input"), stage=find("select");
  function inventory() {
    const text=find("[data-sku]").value.trim().toLowerCase();
    const rows=products.filter(p=>(p.name+" "+p.sku).toLowerCase().includes(text)
      && (!find("[data-low]").checked || p.stock<=10));
    find("[data-found]").textContent=rows.length+" sản phẩm";
    find("[data-stock]").innerHTML=rows.map(p=>`<tr><td>${e(p.sku)}</td><td>${e(p.name)}</td>
      <td>${money(p.price)}</td><td><b>${p.stock}</b> ${e(p.unit||"")}
      <details><summary>Điều chỉnh kho</summary>
        <input type="number" step="1" aria-label="Số lượng thay đổi" placeholder="Nhập +5 hoặc -2">
        <input type="text" maxlength="100" aria-label="Lý do điều chỉnh" placeholder="Lý do">
        <button class="ops-button" data-adjust="${p.id}">Cập nhật kho</button><small role="status"></small>
      </details></td>
      <td>${p.active?"Đang hiển thị":"Đã ẩn"}</td></tr>`).join("");
  }
  async function load() {
    const id=++requestId;
    message.textContent="Đang cập nhật…";
    try {
      const data=await api.request("/api/management/dashboard?"+new URLSearchParams({page,stage:stage.value,code:code.value}));
      if (!root.isConnected || id!==requestId) return;
      products=data.products;
      const m=data.summary;
      message.textContent=data.sample ? "Kho và đơn thử dùng dữ liệu mẫu. Mã payOS kiểm thử chưa đối soát không tính vào tiền đã thu. Cập nhật giao hàng chỉ thay đổi trạng thái nội bộ." : "";
      find(".ops-metrics").innerHTML=[
        ["Sản phẩm",products.length, products.filter(p=>p.stock===0).length+" hết hàng"],
        ["Tổng đơn",m.orders,m.processing+" đóng gói · "+m.shipping+" đang giao"],
        ["Chờ xác nhận",m.pending,m.confirmed+" đã xác nhận"],
        ["Đã thu qua payOS",money(m.received),"Chỉ tính giao dịch đã đối soát"]
      ].map(([label,value,note])=>`<article>${label}<strong>${value}</strong><small>${note}</small></article>`).join("");
      find("[data-orders]").innerHTML=data.orders.map(o=>orderRow(o,data.sample)).join("") || '<tr><td colspan="5">Không có đơn phù hợp.</td></tr>';
      page=data.page;
      find("[data-count]").textContent=`${data.count} đơn · Trang ${page}/${Math.max(1,Math.ceil(data.count/15))}`;
      find("[data-prev]").disabled=page<=1;
      find("[data-next]").disabled=page*15>=data.count;
      inventory();
    } catch(err) {
      if(id!==requestId) return;
      if ([401,403].includes(err.status)) root.textContent="Phiên quản lý đã hết hạn hoặc không đủ quyền.";
      else message.textContent=err.message;
    }
  }
  find("[data-sku]").oninput=inventory;
  find("[data-low]").onchange=inventory;
  find("[data-refresh]").onclick=load;
  find("[data-prev]").onclick=()=>{page--;load();};
  find("[data-next]").onclick=()=>{page++;load();};
  const filter=()=>{page=1;load();};
  find("[data-filter]").onclick=filter;
  stage.onchange=filter;
  code.onkeydown=event=>{if(event.key==="Enter") filter();};
  find("[data-stock]").onclick=async event=>{
    const button=event.target.closest("[data-adjust]");
    if(!button) return;
    const panel=button.closest("details");
    const [delta,reason]=panel.querySelectorAll("input");
    const change=delta.valueAsNumber;
    button.disabled=true;
    try {
      if(!Number.isInteger(change) || !change || !reason.value.trim()) throw new Error("Nhập mức thay đổi và lý do.");
      await api.stock({product_id:Number(button.dataset.adjust),change_quantity:change,reason:reason.value.trim()},csrf);
      await Promise.all([load(),refreshCatalog()]);
    } catch(err) { panel.querySelector("small").textContent=err.message; button.disabled=false; }
  };
  find("[data-orders]").onclick=async event=>{
    const button=event.target.closest("[data-move]");
    if(!button) return;
    button.disabled=true;
    try {
      await api.moveOrder(button.dataset.move, button.dataset.stage, csrf);
      await load();
    } catch(err) { message.textContent=err.message; button.disabled=false; }
  };
  load();
}
