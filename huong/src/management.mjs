import { api } from "./api.mjs";
import { escapeHtml as e, formatVnd as money } from "./core.mjs";

const stages = { pending_payment:"Chờ xác nhận", payment_failed:"Thanh toán lỗi",
  processing:"Đóng gói", shipping:"Đang giao", completed:"Hoàn tất", cancelled:"Đã hủy" };

function imageHref(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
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
    <td><span class="ops-tag">${e(stages[o.status] || o.status)}</span>${action}${!["completed","cancelled"].includes(o.status) ? `<button class="ops-cancel" data-cancel="${e(o.id)}">Hủy đơn</button>` : ""}</td></tr>`;
}

export function mountManagement(root, csrf, refreshCatalog) {
  let bankReady=false, page=1, products=[], requestId=0;
  root.innerHTML=`<header><div><span class="eyebrow">MÙA LÀNH / QUẢN LÝ</span><h1>Tổng quan cửa hàng</h1></div>
    <nav><a href="/khoa/#analytics">Biểu đồ phân tích ↗</a><a href="/nguoi-ban">Đăng và duyệt sản phẩm</a>
    <button class="ops-button" data-refresh>Làm mới</button><button data-action="logout">Đăng xuất</button></nav></header>
    <p data-message role="status"></p><nav class="management-tabs" aria-label="Khu vực quản lý"><button type="button" data-admin-tab="overview" aria-pressed="true">Đơn hàng và kho</button><button type="button" data-admin-tab="promotions" aria-pressed="false">Voucher và Flash Sale</button></nav><div class="ops-metrics"></div>
    <div data-admin-panel="overview">
    <section><h2>Đơn hàng và thanh toán</h2>
      <details><summary>Kết nối payOS</summary>
        <p>Đăng ký lại địa chỉ nhận kết quả thanh toán của website này và yêu cầu payOS gửi dữ liệu mẫu. Không tạo giao dịch.</p>
        <button class="ops-button" data-verify>Đăng ký và kiểm tra webhook</button>
        <p role="status" data-verification></p>
      </details>
      <div class="ops-tools"><input type="search" aria-label="Tìm mã đơn" placeholder="Tìm mã đơn">
      <select aria-label="Lọc đơn hàng"><option value="">Tất cả đơn</option>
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
    </section></div>
    <section data-admin-panel="promotions" hidden><h2>Voucher và Flash Sale</h2><div class="management-columns">
      <article class="management-tool"><span class="eyebrow">FLASH SALE</span><h3>Thiết lập ưu đãi sản phẩm</h3><p>Chọn mặt hàng và thời gian có múi giờ. Lưu thay đổi có thể yêu cầu quản trị viên duyệt lại bán hàng.</p>
        <form data-management-form="sale"><label>Sản phẩm<select name="product_id" data-sale-product required></select></label><div data-sale-preview class="sale-preview" aria-live="polite"></div><label>Giá ưu đãi (₫)<input name="price" type="number" min="1" step="1" required></label><p data-sale-percent>Phần trăm giảm sẽ hiển thị sau khi chọn giá.</p><div class="management-form-grid"><label>Bắt đầu<input name="starts_at" type="datetime-local" required></label><label>Kết thúc<input name="ends_at" type="datetime-local" required></label></div><button class="ops-button" type="submit">Lưu Flash Sale</button><p data-sale-message role="status"></p></form>
        <h3>Chương trình đang hiệu lực</h3><div data-sales-list class="management-list"></div>
      </article>
      <article class="management-tool"><span class="eyebrow">VOUCHER</span><h3>Tạo mã voucher</h3><form data-management-form="voucher"><div class="management-form-grid"><label>Mã voucher<input name="code" autocomplete="off" maxlength="40" required></label><label>Loại giảm<select name="discount_type"><option value="percent">Phần trăm</option><option value="fixed">Số tiền cố định</option></select></label><label>Giá trị giảm<input name="discount_value" type="number" min="1" step="1" required></label><label>Đơn tối thiểu (₫)<input name="minimum_order" type="number" min="0" step="1" value="0"></label><label>Giảm tối đa (₫)<input name="max_discount" type="number" min="1" step="1"></label><label>Giới hạn lượt dùng<input name="usage_limit" type="number" min="1" step="1"></label><label>Bắt đầu<input name="starts_at" type="datetime-local"></label><label>Kết thúc<input name="ends_at" type="datetime-local"></label></div><button class="ops-button" type="submit">Tạo voucher</button><p data-voucher-message role="status"></p></form><h3>Voucher backend đang trả về</h3><p class="management-help">Danh sách chỉ gồm mã còn hiệu lực mà API công khai cung cấp.</p><div data-vouchers-list class="management-list"></div></article>
    </div></section>`;
  const find=selector=>root.querySelector(selector);
  const message=find("[data-message]");
  const code=find("input"), stage=find("select");
  let sales=[], vouchers=[];
  function renderPromotions() {
    const picker=find("[data-sale-product]");
    const selected=picker.value;
    picker.innerHTML=products.map(p=>`<option value="${p.id}" ${String(p.id)===selected?"selected":""}>${e(p.name)} · ${e(p.sku)}</option>`).join("") || '<option value="">Chưa có sản phẩm</option>';
    find("[data-sales-list]").innerHTML=sales.map(p=>`<article class="management-list-item"><strong>${e(p.name)}</strong><span>${money(p.price)} · Giá gốc ${money(p.list_price)}</span><small>Kết thúc ${e(p.sale_ends_at || "Chưa có thời gian")}</small><button type="button" class="ops-cancel" data-disable-sale="${p.id}">Tắt chương trình</button></article>`).join("") || `<p>Chưa có Flash Sale đang hiệu lực từ API.</p>`;
    find("[data-vouchers-list]").innerHTML=vouchers.map(v=>`<article class="management-list-item"><strong>${e(v.code)}</strong><span>${v.discount_type==="percent"?`${v.discount_value}%`:money(v.discount_value)} · Đơn tối thiểu ${money(v.minimum_order)}</span><small>${v.ends_at?`Kết thúc ${e(v.ends_at)}`:"Không có ngày kết thúc trong phản hồi"}</small></article>`).join("") || `<p>API chưa trả voucher khả dụng.</p>`;
    updateSalePreview();
  }
  function updateSalePreview() {
    const product=products.find(p=>String(p.id)===find("[data-sale-product]").value);
    const preview=find("[data-sale-preview]");
    const priceField=find('[data-management-form="sale"] [name="price"]');
    const price=Number(priceField.value);
    if(!product) { preview.textContent="Chọn sản phẩm để xem trước giá."; return; }
    const original=Number(product.list_price || product.price);
    const image=imageHref(product.image_url);
    preview.innerHTML=`${image?`<img src="${e(image)}" alt="">`:""}<div><strong>${e(product.name)}</strong><span>Giá hiện tại ${money(original)}</span>${price>0&&price<original?`<small>Giảm ${Math.round((1-price/original)*100)}% · ${money(price)}</small>`:"<small>Nhập giá thấp hơn giá gốc để xem mức giảm.</small>"}</div>`;
    find("[data-sale-percent]").textContent=price>0&&price<original?`Giảm ${Math.round((1-price/original)*100)}% theo giá gốc API.`:"Phần trăm giảm sẽ hiển thị sau khi chọn giá hợp lệ.";
  }
  function inventory() {
    const text=find("[data-sku]").value.trim().toLowerCase();
    const rows=products.filter(p=>(p.name+" "+p.sku).toLowerCase().includes(text)
      && (!find("[data-low]").checked || p.stock<=10));
    find("[data-found]").textContent=rows.length+" sản phẩm";
    find("[data-stock]").innerHTML=rows.map(p=>`<tr><td>${e(p.sku)}</td><td>${imageHref(p.image_url)?`<img class="management-product-image" src="${e(imageHref(p.image_url))}" alt="">`:""}${e(p.name)}
      <details><summary>Cập nhật hình ảnh</summary><form class="image-form" data-product-image="${p.id}"><label>URL ảnh HTTPS<input name="image_url" type="url" value="${e(p.image_url||"")}" required></label><label>Nguồn ảnh HTTPS<input name="image_source" type="url" value="${e(p.image_source||"")}" required></label><button type="submit" class="ops-button">Lưu hình ảnh</button><small role="status"></small></form></details></td>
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
      const extras=await Promise.allSettled([api.products(),api.sales(),api.vouchers()]);
      if (!root.isConnected || id!==requestId) return;
      const fullProducts=extras[0].status==="fulfilled" ? extras[0].value.items || [] : [];
      const catalogById=new Map(fullProducts.map(p=>[Number(p.id),p]));
      products=data.products.map(p=>({...catalogById.get(Number(p.id)),...p}));
      sales=extras[1].status==="fulfilled" ? extras[1].value.items || [] : [];
      vouchers=extras[2].status==="fulfilled" ? extras[2].value.items || [] : [];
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
      renderPromotions();
    } catch(err) {
      if(id!==requestId) return;
      if ([401,403].includes(err.status)) root.textContent="Phiên quản lý đã hết hạn hoặc không đủ quyền.";
      else message.textContent=err.message;
    }
  }
  root.addEventListener("click",async event=>{
    const tab=event.target.closest("[data-admin-tab]");
    if(tab) {
      const selected=tab.dataset.adminTab;
      root.querySelectorAll("[data-admin-tab]").forEach(button=>button.setAttribute("aria-pressed",String(button===tab)));
      root.querySelectorAll("[data-admin-panel]").forEach(panel=>{panel.hidden=panel.dataset.adminPanel!==selected;});
      return;
    }
    const cancel=event.target.closest("[data-cancel]");
    if(cancel) {
      const id=cancel.dataset.cancel;
      if(!window.confirm(`Hủy đơn ${id}? Backend sẽ kiểm tra thanh toán, liên kết payOS và tồn kho trước khi thay đổi.`)) return;
      cancel.disabled=true;
      try { await api.cancelOrder(id,csrf); await load(); message.textContent=`Backend đã xử lý yêu cầu hủy đơn ${id}.`; }
      catch(err) { message.textContent=err.message; cancel.disabled=false; }
      return;
    }
    const disableSale=event.target.closest("[data-disable-sale]");
    if(disableSale) {
      disableSale.disabled=true;
      try { await api.setFlashSale(disableSale.dataset.disableSale,{active:false},csrf); await Promise.all([load(),refreshCatalog()]); message.textContent="Đã gửi yêu cầu tắt Flash Sale. Backend có thể yêu cầu duyệt lại sản phẩm."; }
      catch(err) { message.textContent=err.message; disableSale.disabled=false; }
    }
  });
  root.addEventListener("change",event=>{if(event.target.matches("[data-sale-product]")) updateSalePreview();});
  root.addEventListener("input",event=>{if(event.target.matches('[data-management-form="sale"] [name="price"]')) updateSalePreview();});
  root.addEventListener("submit",async event=>{
    const form=event.target.closest("[data-management-form], [data-product-image]");
    if(!form) return;
    event.preventDefault();
    const button=form.querySelector('button[type="submit"]');
    const values=Object.fromEntries(new FormData(form));
    const toIso=value=>value ? new Date(value).toISOString() : null;
    button.disabled=true;
    try {
      if(form.matches("[data-product-image]")) {
        if(!imageHref(values.image_url)||!imageHref(values.image_source)) throw new Error("Ảnh và nguồn ảnh cần là URL HTTPS hợp lệ.");
        await api.setProductImage(form.dataset.productImage,{image_url:values.image_url.trim(),image_source:values.image_source.trim()},csrf);
        message.textContent="Đã cập nhật URL ảnh và nguồn ảnh theo API.";
      } else if(form.dataset.managementForm==="voucher") {
        const value=Number(values.discount_value), minimum=Number(values.minimum_order || 0);
        if(!Number.isSafeInteger(value)||value<1||!Number.isSafeInteger(minimum)||minimum<0) throw new Error("Giá trị giảm và đơn tối thiểu cần là số nguyên hợp lệ.");
        if(values.discount_type==="percent"&&value>100) throw new Error("Giảm theo phần trăm không thể vượt quá 100%.");
        const start=toIso(values.starts_at), end=toIso(values.ends_at);
        if(start&&end&&new Date(end)<=new Date(start)) throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu.");
        const body={code:values.code.trim().toUpperCase(),discount_type:values.discount_type,discount_value:value,minimum_order:minimum,
          max_discount:values.max_discount?Number(values.max_discount):null,usage_limit:values.usage_limit?Number(values.usage_limit):null,starts_at:start,ends_at:end};
        await api.createVoucher(body,csrf);
        form.reset();
        find("[data-voucher-message]").textContent="Voucher đã được tạo. Danh sách khả dụng chỉ hiện khi điều kiện thời gian và lượt dùng phù hợp.";
      } else {
        const product=products.find(p=>String(p.id)===values.product_id);
        const price=Number(values.price), start=toIso(values.starts_at), end=toIso(values.ends_at);
        if(!product||!Number.isSafeInteger(price)||price<=0||price>=Number(product.list_price||product.price)) throw new Error("Giá Flash Sale phải là số nguyên dương và thấp hơn giá gốc backend.");
        if(!start||!end||new Date(end)<=new Date(start)) throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu.");
        await api.setFlashSale(product.id,{price,starts_at:start,ends_at:end},csrf);
        find("[data-sale-message]").textContent="Đã lưu Flash Sale. Hãy kiểm tra lại trạng thái duyệt bán của sản phẩm.";
      }
      await Promise.all([load(),refreshCatalog()]);
    } catch(err) {
      const status=form.querySelector("[role=status]");
      if(status) status.textContent=err.message;
      else message.textContent=err.message;
    } finally { if(button?.isConnected) button.disabled=false; }
  });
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
