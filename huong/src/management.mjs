import { api } from "./api.mjs";
import { escapeHtml as e, formatVnd as money } from "./core.mjs";

const stages = { pending_payment:"Chờ xác nhận", payment_failed:"Thanh toán lỗi",
  processing:"Đóng gói", shipping:"Đang giao", completed:"Hoàn tất", cancelled:"Đã hủy" };

function serviceActions(o) {
  const request = o.service;
  const btn = (action,label) => `<button class="ops-button" data-case="${action}" data-order="${e(o.id)}">${label}</button>`;
  const states = {pending:"Chờ duyệt", rejected:"Đã từ chối", refund_due:"Đã duyệt · Chờ hoàn tiền thủ công", cancelled:"Đã hủy"};
  const review = request ? `<div class="ops-request"><b>${request.kind==="refund"?"Hoàn tiền":"Hủy đơn"}</b>
    <small>${e(request.reason)}</small><small>${e(states[request.state])}</small>
    ${request.state==="pending" ? btn("approve","Duyệt")+btn("reject","Từ chối") : ""}</div>` : "";
  return review + (o.archived ? btn("restore","Khôi phục") :
    o.status==="shipping" || ["pending","refund_due"].includes(request?.state) ? "" : btn("archive","Xóa đơn"));
}

function orderRow(o) {
  const sample=!o.live;
  const bank = o.provider === "payos";
  const payment = o.status==="cancelled" ? "Đã hủy" : o.payment === "paid" ? (bank ? "Đã thanh toán" : "Đã xác nhận")
    : o.payment === "failed" ? "Thất bại"
    : sample && bank ? "Chưa đối soát" : "Chờ xác nhận";
  const next = o.status === "processing" ? "shipping" : "completed";
  const action = o.can_ship ? `<button class="ops-button" data-move="${e(o.id)}" data-stage="${next}">
    ${next==="shipping" ? "Chuyển sang đang giao" : "Hoàn tất giao hàng"}</button>` : "";
  return `<tr><td><b>${e(o.id)}</b>${o.live?`<button data-contact="${e(o.id)}">Người nhận</button><small></small>`:""}<small>${e(new Date(o.date).toLocaleString("vi-VN"))}</small></td>
    <td>${o.items.map(i=>e(i.name)+" × "+i.quantity).join("<br>")}</td>
    <td>${money(o.total)}<small>Phí giao ${money(o.fee)}</small></td>
    <td><b>${bank ? (sample ? "payOS · kiểm thử" : "payOS") : "Đặt thử"}</b><small>${payment}</small>
      ${o.live && o.payment!=="paid" && o.status!=="cancelled"?`<button data-reconcile="${e(o.id)}">Đối soát payOS</button>`:""}</td>
    <td><span class="ops-tag">${e(stages[o.status] || o.status)}</span>${action}${serviceActions(o)}</td></tr>`;
}

export function mountManagement(root, csrf, refreshCatalog) {
  let bankReady=false, page=1, products=[], requestId=0;
  root.innerHTML=`<header><div><span class="eyebrow">MÙA LÀNH / QUẢN LÝ</span><h1>Tổng quan cửa hàng</h1></div>
    <nav><a href="/khoa/#analytics">Biểu đồ phân tích ↗</a><a href="/nguoi-ban">Đăng và duyệt sản phẩm</a>
    <button class="ops-button" data-refresh>Làm mới</button><button data-action="logout">Đăng xuất</button></nav></header>
    <p data-message role="status"></p><div class="ops-metrics"></div>
    <section><h2>Đơn hàng và thanh toán</h2>
      <details><summary>Kết nối payOS</summary>
        <p>Đăng ký lại địa chỉ nhận kết quả thanh toán của website này và yêu cầu payOS gửi dữ liệu mẫu. Không tạo giao dịch.</p>
        <button class="ops-button" data-verify>Đăng ký và kiểm tra webhook</button>
        <p role="status" data-verification></p>
      </details>
      <div class="ops-tools"><input type="search" aria-label="Tìm mã đơn" placeholder="Tìm mã đơn">
      <select aria-label="Lọc đơn hàng"><option value="">Tất cả đơn</option>
      <option value="requests">Yêu cầu hủy / hoàn tiền</option><option value="archived">Đã xóa</option>
      <option value="processing">Đóng gói</option><option value="shipping">Đang giao</option>
      <option value="completed">Hoàn tất</option><option value="cancelled">Đã hủy</option>
      <option value="payos">payOS</option><option value="live">Đơn thanh toán thật</option><option value="paid">Đã xác nhận</option>
      <option value="unpaid">Chưa xác nhận</option><option value="failed">Thanh toán lỗi</option></select>
      <button class="ops-button" data-filter>Lọc đơn</button></div>
      <div class="ops-scroll"><table><thead><tr><th>Đơn hàng</th><th>Sản phẩm</th><th>Tổng cộng</th>
        <th>Thanh toán</th><th>Vận chuyển</th></tr></thead><tbody data-orders></tbody></table></div>
      <div class="ops-tools"><button data-prev>← Trước</button><span data-count></span><button data-next>Sau →</button></div>
    </section>
    <section><h2>Sản phẩm và tồn kho</h2>
      <p data-ready></p><div class="ops-tools"><input type="search" data-sku aria-label="Tìm sản phẩm" placeholder="Tên hoặc mã sản phẩm">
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
      <td>${money(p.price)}
      ${p.eligible ? `<details><summary>Sửa giá</summary>
        <input type="number" min="1" step="1" aria-label="Giá bán mới" value="${p.price}">
        <small>Lưu giá sẽ tạm dừng thu tiền cho tới khi duyệt lại.</small>
        <button class="ops-button" data-price-id="${p.id}">Lưu giá</button><small role="status"></small>
      </details>` : ""}</td><td><b>${p.stock}</b> ${e(p.unit||"")}
      <details><summary>Điều chỉnh kho</summary>
        <input type="number" step="1" aria-label="Số lượng thay đổi" placeholder="Nhập +5 hoặc -2">
        <input type="text" maxlength="100" aria-label="Lý do điều chỉnh" placeholder="Lý do">
        <button class="ops-button" data-adjust="${p.id}">Cập nhật kho</button><small role="status"></small>
      </details></td>
      <td>${p.active?"Đang hiển thị":"Đã ẩn"}
        <small>${p.sample?"Hàng mẫu · Không thu tiền":p.payos?"Đã duyệt payOS":"Chưa duyệt thu tiền"}</small>
        ${p.eligible ? `<details><summary>${p.payos?"Tạm ngừng bán":"Duyệt bán thật"}</summary>
        ${p.payos?"":`<label><input type="checkbox"> Tôi đã đối chiếu giá ${money(p.price)} và tồn ${p.stock} ${e(p.unit)} với nhà cung cấp.</label>`}
        <button class="ops-button" data-approve="${p.id}" ${!p.payos && (!bankReady || p.stock<=0)?"disabled":""}>${p.payos?"Ngừng bán":"Mở thanh toán thật"}</button><small role="status"></small></details>`:""}
        <details><summary data-history="${p.id}">Lịch sử kho</summary><small></small></details></td></tr>`).join("");
  }
  async function load() {
    const id=++requestId;
    message.textContent="Đang cập nhật…";
    try {
      const data=await api.request("/api/management/dashboard?"+new URLSearchParams({page,stage:stage.value,code:code.value}));
      if (!root.isConnected || id!==requestId) return;
      products=data.products;
      bankReady=data.bank_ready;
      find("[data-ready]").textContent=(bankReady?"Đã cấu hình payOS và GHN. ":"Thiếu cấu hình payOS hoặc GHN. ")+products.filter(p=>p.payos).length+" sản phẩm đã duyệt bán thật. Điều chỉnh tồn kho thủ công cần duyệt lại.";
      const m=data.summary;
      message.textContent=data.sample ? "Tiền thực thu chỉ tính giao dịch payOS đã đối soát. Thao tác giao hàng chỉ cập nhật nội bộ, không tạo vận đơn GHN." : "";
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
  find("[data-verify]").onclick=async event=>{
    const button=event.currentTarget;
    const status=find("[data-verification]");
    button.disabled=true;
    status.textContent="Đang xác minh với payOS…";
    try {
      await api.request("/api/management/payos/confirm-webhook",{method:"POST",body:{},csrfToken:csrf});
      status.textContent="payOS đã xác nhận webhook của website.";
    } catch(err) {status.textContent=err.message;}
    finally {button.disabled=false;}
  };
  find("[data-prev]").onclick=()=>{page--;load();};
  find("[data-next]").onclick=()=>{page++;load();};
  const filter=()=>{page=1;load();};
  find("[data-filter]").onclick=filter;
  stage.onchange=filter;
  code.onkeydown=event=>{if(event.key==="Enter") filter();};
  find("[data-stock]").onclick=async event=>{
    const edit=event.target.closest("[data-price-id]");
    if(edit) {
      const panel=edit.closest("details");
      const price=panel.querySelector("input").valueAsNumber;
      edit.disabled=true;
      try {
        if(!Number.isSafeInteger(price) || price<=0) throw new Error("Giá phải là số nguyên dương.");
        await api.request("/api/products/"+edit.dataset.priceId,{method:"PATCH",csrfToken:csrf,body:{price}});
        await Promise.all([load(),refreshCatalog()]);
      } catch(err) {panel.querySelector("[role=status]").textContent=err.message;edit.disabled=false;}
      return;
    }
    const history=event.target.closest("[data-history]");
    if(history) {
      const out=history.nextElementSibling;
      try {
        const result=await api.request("/api/inventory/"+history.dataset.history+"/movements");
        out.textContent=result.items.slice(0,10).map(m=>new Date(m.created_at).toLocaleString("vi-VN")+" · "+(m.change_quantity>0?"+":"")+m.change_quantity+" · "+({order_reserved:"Giữ hàng cho đơn",order_cancelled_restore:"Hoàn kho đơn hủy",seller_opening_stock:"Tồn đầu kỳ"}[m.reason] || m.reason)).join(" | ") || "Chưa có điều chỉnh.";
      } catch(err) {out.textContent=err.message;}
      return;
    }
    const approve=event.target.closest("[data-approve]");
    if(approve) {
      const p=products.find(row=>row.id===Number(approve.dataset.approve));
      const panel=approve.closest("details");
      approve.disabled=true;
      try {
        if(!p.payos && !panel.querySelector("input").checked) throw new Error("Cần xác nhận giá và tồn kho.");
        await api.request("/api/management/products/"+p.id+"/approval",{method:"POST",csrfToken:csrf,
          body:{sku:p.sku,price:p.price,stock:p.stock,enabled:!p.payos}});
        await Promise.all([load(),refreshCatalog()]);
      } catch(err) {panel.querySelector("small").textContent=err.message;approve.disabled=false;}
      return;
    }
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
    const choice=event.target.closest("[data-case]");
    if(choice) {
      const {order,case:action}=choice.dataset;
      const ask={archive:"Xóa khỏi báo cáo hiện hành? Có thể khôi phục trong mục Đã xóa. Không hủy giao dịch.",
        restore:"Khôi phục đơn và tính lại báo cáo?",approve:"Duyệt yêu cầu? Nếu đơn đã trả tiền, bạn cần hoàn tiền thủ công.",
        reject:"Từ chối yêu cầu của khách?"};
      if(!window.confirm(order+" · "+ask[action])) return;
      choice.disabled=true;
      try {
        await api.request("/api/management/orders/"+encodeURIComponent(order)+"/action", {
          method:"POST",csrfToken:csrf,body:{action}
        });
        await load();
      } catch(err) {message.textContent=err.message;choice.disabled=false;}
      return;
    }
    const contact=event.target.closest("[data-contact]");
    if(contact) {
      const out=contact.nextElementSibling;
      if(out.textContent){out.textContent="";return;}
      try {
        const {order}=await api.order(contact.dataset.contact);
        out.textContent=[order.recipient_name,order.phone,order.address,order.region].join(" · ");
      } catch(err) {out.textContent=err.message;}
      return;
    }
    const check=event.target.closest("[data-reconcile]");
    if(check) {
      check.disabled=true;
      try {
        const result=await api.checkBank(check.dataset.reconcile,csrf);
        await load();
        message.textContent="Kết quả đối soát payOS · "+result.status;
      } catch(err) {message.textContent=err.message;check.disabled=false;}
      return;
    }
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
