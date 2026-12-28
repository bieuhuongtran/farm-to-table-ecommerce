import test from "node:test";
import assert from "node:assert/strict";
import { productCheckoutLabel, BROWSER_EVENTS, deviceType, escapeHtml, eventPayload, filterProducts, formatVnd, normalizePath, readAttribution, traceStatusLabel } from "../src/core.mjs";

test("browser tracking permits only events accepted from a browser", () => {
  assert.deepEqual([...BROWSER_EVENTS].sort(), ["add_to_cart", "click_share", "page_view", "product_view"].sort());
  assert.equal(eventPayload("purchase", { order_id: "FT-123" }), null);
  assert.equal(eventPayload("begin_checkout"), null);
  assert.deepEqual(eventPayload("product_view", { product_id: 7, utm_source: "newsletter", utm_medium: "email", utm_campaign: "spring" }), {
    event_name: "product_view", product_id: 7, utm_source: "newsletter", utm_medium: "email", utm_campaign: "spring",
  });
});

test("UTM context updates only provided values and keeps medium in the frontend context", () => {
  assert.deepEqual(readAttribution("?utm_source=mail&utm_medium=email&utm_campaign=october", { utm_source: "old" }), {
    utm_source: "mail", utm_medium: "email", utm_campaign: "october",
  });
  assert.deepEqual(readAttribution("?utm_campaign=", { utm_source: "existing", utm_medium: "social" }), {
    utm_source: "existing", utm_medium: "social",
  });
});

test("catalog filtering searches case-insensitively and applies stock, category and sort", () => {
  const products = [
    { id: 1, name: "Mật ong hoa nhãn", category: "Mật ong", price: 120000, in_stock: true },
    { id: 2, name: "Mật ong rừng", category: "Mật ong", price: 90000, in_stock: false },
    { id: 3, name: "Trà cà phê", category: "Trà", price: 70000, in_stock: true },
  ];
  assert.deepEqual(filterProducts(products, { query: "ONG", category: "Mật ong", inStock: true, sort: "price-asc" }).map((item) => item.id), [1]);
  assert.deepEqual(filterProducts(products, { sort: "price-desc" }).map((item) => item.id), [1, 2, 3]);
  assert.equal(filterProducts(products, { query: "không có" }).length, 0);
});

test("small display helpers preserve Vietnamese values and escape markup", () => {
  assert.equal(normalizePath("/blog/"), "/blog");
  assert.equal(normalizePath("/"), "/");
  assert.match(formatVnd(125000), /125\.000/);
  assert.equal(formatVnd(null), "Chưa có giá");
  assert.equal(deviceType(390), "mobile");
  assert.equal(deviceType(800), "tablet");
  assert.equal(deviceType(1440), "desktop");
  assert.equal(traceStatusLabel("recalled"), "Đã thu hồi");
  assert.equal(escapeHtml(`<b title='x'>&`), "&lt;b title=&#39;x&#39;&gt;&amp;");
});

import { displayRecord } from "../src/market.mjs";
test("OCOP records support plain Vietnamese, region, producer and category filters", () => {
  const plum = displayRecord({id:"OCOP-SL-0061", name:"Mận sấy gừng", producer_name:"HTX 19/5", region:"Mộc Châu"});
  for (const query of ["man say gung", "moc chau", "19/5", "ocop-sl-0061"]) {
    assert.deepEqual(filterProducts([plum], {query, category:"Đồ sấy & mứt"}), [plum]);
  }
  assert.deepEqual(filterProducts([plum], {inStock:true}), []);
  assert.equal(displayRecord({name:"Mật ong Hồ Sâm"}).category,"Mật ong");
});

import { readFileSync } from "node:fs";
import { photos, byId } from "../src/photos.mjs";
test("each sourced OCOP reference has a local photo and credits", () => {
  const csv = readFileSync(new URL("../../khoa/data/ocop_sonla_public.csv", import.meta.url),"utf8");
  for (const id of csv.match(/^OCOP-SL-\d+/gm)) {
    const photo = photos[byId[id]];
    assert.ok(photo?.author && photo.file && photo.url.startsWith("https://commons.wikimedia.org/"));
    assert.ok(photo.license==="Public domain" || photo.terms.includes("creativecommons.org/"));
    const bytes = readFileSync(new URL("../assets/commons/"+byId[id]+".jpg",import.meta.url));
    assert.equal(bytes.readUInt16BE(0),0xffd8);
  }
});

test("product checkout distinguishes trial QR and approved VietQR without bypassing an existing cart", () => {
  const product = { is_active: true, stock_quantity: 1, payos: true };
  assert.equal(productCheckoutLabel(product), "Mua ngay với VietQR");
  assert.equal(productCheckoutLabel({ ...product, demo: true }), "Đặt thử với QR");
  assert.equal(productCheckoutLabel({ ...product, payos: false }), "");
  assert.equal(productCheckoutLabel({ ...product, is_active: false }), "");
  assert.equal(productCheckoutLabel({ ...product, stock_quantity: 0 }), "");
  assert.equal(productCheckoutLabel(product, [{ product }]), "");
});
