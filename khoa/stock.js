const panel = document.querySelector("#stock");
const link = panel.querySelector("a");
const base = link.href;
const statusLine = panel.querySelector("p");
const money = new Intl.NumberFormat("vi-VN", {style:"currency", currency:"VND"});

async function refresh() {
  const controls = panel.querySelector("div");
  try {
    const response = await fetch(new URL("/api/catalog/stock/" + panel.dataset.sku, base), {cache:"no-store"});
    if (!response.ok) throw Error();
    const {quantity, price, unit, sample} = await response.json();
    if (!sample || !Number.isInteger(quantity)) throw Error();
    statusLine.textContent = `${money.format(price)} / ${unit} · ${quantity ? "Kho còn "+quantity+" "+unit : "Hết hàng"}`;
    controls.hidden = !quantity;
    const input = controls.querySelector("input");
    const [minus, plus] = controls.querySelectorAll("button");
    input.max = quantity;
    function update(step) {
      const n = Math.min(quantity, Math.max(1, Math.trunc(Number(input.value))+step));
      input.value = n;
      minus.disabled = n <= 1;
      plus.disabled = n >= quantity;
      controls.querySelector("output").textContent = money.format(price*n);
      link.href = quantity ? base+"?qty="+n : base;
    }
    minus.onclick = () => update(-1);
    plus.onclick = () => update(1);
    input.onchange = () => update(0);
    input.oninput = () => { if (input.value) update(0); };
    update(0);
  } catch {
    statusLine.textContent = "Chưa tải được tồn kho. Mở cửa hàng để kiểm tra lại.";
    controls.hidden = true;
    link.href = base;
  }
}
window.addEventListener("pageshow", refresh);
