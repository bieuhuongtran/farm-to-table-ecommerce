import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const baseUrl = process.env.FRONTEND_URL || "http://127.0.0.1:4173";
const chromePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const evidenceDir = path.resolve(process.env.BROWSER_EVIDENCE_DIR || "evidence/screenshots");
const results = [];
const chromeProfile = await mkdtemp(path.join(os.tmpdir(), "huong-chrome-"));
let chrome;
let cdp;
let chromeStderr = "";

class DevTools {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    socket.addEventListener("message", ({ data }) => {
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result || {});
      }
      if (message.method) {
        const callbacks = this.events.get(message.method) || [];
        callbacks.forEach((callback) => callback(message.params));
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15000);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timeout); resolve(value); },
        reject: (error) => { clearTimeout(timeout); reject(error); },
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const callbacks = this.events.get(method) || [];
        this.events.set(method, callbacks.filter((callback) => callback !== done));
        reject(new Error(`CDP event timeout: ${method}`));
      }, timeoutMs);
      const done = (params) => {
        clearTimeout(timeout);
        const callbacks = this.events.get(method) || [];
        this.events.set(method, callbacks.filter((callback) => callback !== done));
        resolve(params);
      };
      this.events.set(method, [...(this.events.get(method) || []), done]);
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Runtime evaluation failed");
    return result.result?.value;
  }

  async waitFor(expression, label) {
    for (let attempt = 0; attempt < 300; attempt += 1) {
      if (await this.evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`Timed out waiting for ${label}`);
  }

  async navigate(url) {
    await this.send("Page.navigate", { url });
    await this.waitFor("document.readyState === 'complete' && !!document.querySelector('#app .site-header')", `page shell at ${url}`);
    await delay(180);
  }

  async screenshot(filename) {
    const data = await this.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
    await writeFile(path.join(evidenceDir, filename), Buffer.from(data.data, "base64"));
  }
}

async function testCase(name, expected, action) {
  try {
    const actual = await action();
    results.push({ name, expected, actual, status: "PASS" });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, expected, actual: error.message, status: "FAIL" });
    console.error(`FAIL  ${name}: ${error.message}`);
  }
}

async function viewport(width, height, screenshotName) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: width <= 500, screenWidth: width, screenHeight: height,
  });
  await cdp.navigate(`${baseUrl}/`);
  const metrics = await cdp.evaluate(`({inner: innerWidth, document: document.documentElement.scrollWidth, title: document.title, h1: document.querySelector('h1')?.innerText || '', state: document.querySelector('.home-products')?.innerText || '', heroImageLoaded: (document.querySelector('.market-hero > img')?.naturalWidth || 0) > 0})`);
  await cdp.screenshot(screenshotName);
  assert.equal(metrics.inner, width, `viewport width should be ${width}`);
  assert.ok(metrics.document <= width + 1, `horizontal overflow: document is ${metrics.document}px at ${width}px`);
  assert.ok(metrics.h1.includes("Đặc sản Sơn La"), `home heading missing: ${metrics.h1}`);
  assert.ok(metrics.state.includes("Tham khảo OCOP Sơn La"), `expected source-backed OCOP reference state, got: ${metrics.state}`);
  assert.equal(metrics.heroImageLoaded, true, "local hero image should load in Chrome");
  return metrics;
}

try {
  await mkdir(evidenceDir, { recursive: true });
  chrome = spawn(chromePath, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-gpu-sandbox", "--disable-gpu-compositing",
    "--disable-software-rasterizer", "--use-angle=swiftshader", "--disable-features=Vulkan",
    "--disable-extensions",
    "--no-first-run", "--no-default-browser-check", "--remote-allow-origins=*", "--remote-debugging-port=0",
    `--user-data-dir=${chromeProfile}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  chrome.stderr.setEncoding("utf8");
  chrome.stderr.on("data", (chunk) => { chromeStderr = `${chromeStderr}${chunk}`.slice(-6000); });

  const activePortPath = path.join(chromeProfile, "DevToolsActivePort");
  let devToolsPort;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { devToolsPort = Number((await readFile(activePortPath, "utf8")).split(/\r?\n/)[0]); break; }
    catch { await delay(100); }
  }
  if (!devToolsPort) throw new Error("Chrome did not expose its local DevTools port.");
  const targetResponse = await fetch(`http://127.0.0.1:${devToolsPort}/json/new?about:blank`, { method: "PUT" });
  if (!targetResponse.ok) throw new Error(`Chrome target creation failed (${targetResponse.status}).`);
  const target = await targetResponse.json();
  console.log(`Chrome DevTools target: ${target.webSocketDebuggerUrl}`);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", (event) => reject(new Error(`Could not connect to Chrome DevTools: ${event.message || "WebSocket handshake failed"}. Chrome stderr: ${chromeStderr}`)), { once: true });
    socket.addEventListener("close", (event) => reject(new Error(`Chrome DevTools closed WebSocket before connect (code ${event.code} ${event.reason}).`)), { once: true });
  });
  cdp = new DevTools(socket);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");

  const viewports = [
    [1366, 768, "01-home-desktop.png"],
    [390, 844, "02-home-mobile.png"],
    [320, 568, "home-320x568.png"],
    [375, 812, "home-375x812.png"],
    [430, 932, "home-430x932.png"],
    [768, 1024, "home-768x1024.png"],
    [1024, 768, "home-1024x768.png"],
    [1440, 900, "home-1440x900.png"],
    [1920, 1080, "home-1920x1080.png"],
  ];
  for (const [width, height, file] of viewports) {
    await testCase(`responsive home ${width}x${height}`, `renders without horizontal overflow and shows source-backed OCOP references; screenshot ${file}`, () => viewport(width, height, file));
  }

  await testCase("local Vietnamese fonts", "Lora and Be Vietnam Pro load from local WOFF2 assets with Vietnamese glyphs", async () => {
    const result=await cdp.evaluate(`(async()=>{await document.fonts.ready;return {heading:document.fonts.check('600 28px Lora','Mùa Lành'),body:document.fonts.check('400 16px "Be Vietnam Pro"','Truy xuất nguồn gốc'),files:[...document.fonts].filter(face=>face.status==='loaded').map(face=>face.family)}})()`);
    assert.equal(result.heading,true);
    assert.equal(result.body,true);
    return result;
  });

  await testCase("SEO canonical and sitemap", "canonical resolves to local origin and sitemap/robots include the configured host", async () => {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false, screenWidth: 1366, screenHeight: 768 });
    await cdp.navigate(`${baseUrl}/`);
    const result = await cdp.evaluate(`(async () => { const [robotsResponse, sitemapResponse] = await Promise.all([fetch('/robots.txt'), fetch('/sitemap.xml')]); return {canonical: document.querySelector('link[rel="canonical"]')?.href || '', robotsStatus: robotsResponse.status, robotsType: robotsResponse.headers.get('content-type'), robots: await robotsResponse.text(), sitemapStatus: sitemapResponse.status, sitemapType: sitemapResponse.headers.get('content-type'), sitemap: await sitemapResponse.text()}; })()`);
    assert.equal(result.canonical, `${baseUrl}/`);
    assert.equal(result.robotsStatus, 200);
    assert.equal(result.sitemapStatus, 200);
    assert.match(result.robotsType, /^text\/plain/);
    assert.match(result.sitemapType, /^application\/xml/);
    assert.ok(result.robots.includes(`${baseUrl}/sitemap.xml`));
    assert.ok(result.sitemap.includes(`${baseUrl}/blog/chon-nong-san-theo-mua`));
    return { canonical: result.canonical, robotsStatus: result.robotsStatus, sitemapStatus: result.sitemapStatus };
  });

  await testCase("local image content type and cache", "local WebP is served with image/webp and a static cache lifetime", async () => {
    const result = await cdp.evaluate(`(async () => { const response = await fetch('/assets/images/home-hero-480.webp'); return {status: response.status, type: response.headers.get('content-type'), cache: response.headers.get('cache-control')}; })()`);
    assert.equal(result.status, 200);
    assert.match(result.type, /^image\/webp/);
    assert.equal(result.cache, "public, max-age=3600");
    return result;
  });

  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
  await cdp.navigate(`${baseUrl}/`);
  await testCase("mobile menu opens", "mobile navigation becomes visible after menu button click", async () => {
    const value = await cdp.evaluate(`(() => { const button = document.querySelector('[data-action="menu"]'); const menu = document.querySelector('.mobile-nav'); button?.click(); return !!button && !!menu && menu.hidden === false; })()`);
    assert.equal(value, true);
    await cdp.screenshot("29-mobile-menu.png");
    return "visible";
  });

  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false, screenWidth: 1366, screenHeight: 768 });
  await cdp.navigate(`${baseUrl}/san-pham`);
  await testCase("catalog search form", "submits query through SPA URL and retains empty API result", async () => {
    const result = await cdp.evaluate(`(() => { const input = document.querySelector('form[data-form="catalog"] input[name="q"]'); input.value = 'rau xanh'; document.querySelector('form[data-form="catalog"]').requestSubmit(); return location.pathname + location.search; })()`);
    await cdp.waitFor("location.search.includes('q=rau')", "catalog query update");
    assert.match(result, /\/san-pham/);
    const details = await cdp.evaluate(`({search: location.search, empty: !!document.querySelector('.empty-state')})`);
    assert.equal(details.empty, true);
    return details;
  });
  await cdp.screenshot("06-search-filter.png");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
  await cdp.navigate(`${baseUrl}/san-pham`);
  await testCase("mobile catalog filters", "search, category and price controls fit the mobile viewport", async () => {
    const result = await cdp.evaluate(`({inner:innerWidth,document:document.documentElement.scrollWidth,toolbar:document.querySelector('.catalog-toolbar')?.getBoundingClientRect().width,search:!!document.querySelector('.catalog-toolbar input[name="q"]'),min:!!document.querySelector('.catalog-toolbar input[name="min_price"]'),max:!!document.querySelector('.catalog-toolbar input[name="max_price"]')})`);
    assert.ok(result.document <= result.inner + 1);
    assert.equal(result.search && result.min && result.max, true);
    return result;
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false, screenWidth: 1366, screenHeight: 768 });
  await cdp.navigate(`${baseUrl}/san-pham`);
  await cdp.screenshot("03-catalog.png");

  await cdp.navigate(`${baseUrl}/san-pham/OCOP-SL-0035`);
  await cdp.waitFor("!!document.querySelector('.record-detail h1')", "source-backed product detail");
  await testCase("OCOP product detail and QR", "renders a source-backed Khoa product and its public product QR", async () => {
    const result=await cdp.evaluate(`({name:document.querySelector('.record-detail h1')?.innerText||'',qr:document.querySelector('.product-qr img')?.getAttribute('src')||''})`);
    assert.ok(result.name.length>0);
    const response=await fetch(`${baseUrl}${result.qr}`);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-type')||'',/image\/svg\+xml/);
    return result;
  });
  await cdp.screenshot("04-product-detail.png");
  await cdp.evaluate("const qr=document.querySelector('.product-qr'); qr.open=true; qr.scrollIntoView({block:'center'})");
  await delay(120);
  await cdp.screenshot("05-product-qr.png");

  await cdp.navigate(`${baseUrl}/gio-hang`);
  await testCase("guest cart state", "requires sign-in because commerce API stores carts per account", async () => {
    const text = await cdp.evaluate("document.body.innerText");
    assert.ok(text.includes("Cần đăng nhập để mở giỏ hàng"));
    return "sign-in prompt displayed";
  });
  await cdp.screenshot("09-cart.png");

  await cdp.navigate(`${baseUrl}/thanh-toan`);
  await testCase("guest checkout guard", "does not create an order without authenticated cart", async () => {
    const text = await cdp.evaluate("document.body.innerText");
    assert.ok(text.includes("Cần đăng nhập để tiếp tục"));
    return "checkout guarded by auth";
  });
  await cdp.screenshot("10-checkout.png");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
  await cdp.navigate(`${baseUrl}/thanh-toan`);
  await cdp.screenshot("30-responsive-checkout.png");
  await testCase("mobile checkout layout", "checkout guard remains readable without horizontal page overflow", async () => {
    const result = await cdp.evaluate(`({inner:innerWidth,document:document.documentElement.scrollWidth,guard:document.querySelector('.empty-state')?.innerText||''})`);
    assert.ok(result.document <= result.inner + 1);
    assert.ok(result.guard.includes("Cần đăng nhập"));
    return result;
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false, screenWidth: 1366, screenHeight: 768 });

  await cdp.navigate(`${baseUrl}/dang-nhap`);
  await testCase("login form", "email/password fields and browser required validation are present", async () => {
    const result = await cdp.evaluate(`(() => { const form = document.querySelector('form[data-form="login"]'); return {form: !!form, email: !!form?.querySelector('input[type="email"]'), password: !!form?.querySelector('input[type="password"]'), valid: form?.checkValidity()}; })()`);
    assert.deepEqual(result, { form: true, email: true, password: true, valid: false });
    return result;
  });
  await cdp.screenshot("07-login.png");

  await cdp.navigate(`${baseUrl}/dang-ky`);
  await testCase("registration form", "required name/email/password and minimum length are present", async () => {
    const result = await cdp.evaluate(`(() => { const form = document.querySelector('form[data-form="register"]'); return {form: !!form, inputs: form?.querySelectorAll('input').length || 0, minlength: form?.querySelector('input[type="password"]')?.minLength}; })()`);
    assert.deepEqual(result, { form: true, inputs: 3, minlength: 8 });
    return result;
  });
  await cdp.screenshot("08-register.png");

  await cdp.navigate(`${baseUrl}/tai-khoan`);
  await testCase("profile access guard", "does not expose a profile without an authenticated session", async () => {
    const text=await cdp.evaluate("document.body.innerText");
    assert.ok(text.includes("Chưa đăng nhập"));
    return "account route requires the current authenticated session";
  });

  await cdp.navigate(`${baseUrl}/blog`);
  await testCase("SEO blog listing", "renders three editorial articles", async () => {
    const count = await cdp.evaluate("document.querySelectorAll('.article-card').length");
    assert.equal(count, 3);
    return `${count} articles`;
  });
  await testCase("image labels and lazy loading", "local responsive WebP images have alt text, lazy loading and decode", async () => {
    const result = await cdp.evaluate(`(async () => { const images = [...document.querySelectorAll('.article-image img')]; const loading = images.map((img) => img.loading); images.forEach((img) => { img.loading = 'eager'; }); await Promise.all(images.map((img) => img.decode())); return images.map((img, index) => ({alt: img.alt, loading: loading[index], path: new URL(img.src).pathname, naturalWidth: img.naturalWidth})); })()`);
    assert.equal(result.length, 3);
    assert.ok(result.every((image) => image.alt && image.loading === "lazy" && image.path.startsWith("/assets/images/") && image.naturalWidth > 0));
    return result;
  });
  await cdp.screenshot("17-blog.png");
  await cdp.navigate(`${baseUrl}/blog/chon-nong-san-theo-mua`);
  await testCase("SEO blog article", "renders article body, metadata and share control", async () => {
    const result = await cdp.evaluate(`({heading: document.querySelector('.article-header h1')?.innerText || '', paragraphs: document.querySelectorAll('.article-body p').length, share: !!document.querySelector('[data-action="share"]'), description: document.querySelector('meta[name="description"]')?.content || '', canonical: document.querySelector('link[rel="canonical"]')?.href || ''})`);
    assert.match(result.heading, /Chọn nông sản theo mùa/);
    assert.ok(result.paragraphs >= 5);
    assert.equal(result.share, true);
    assert.ok(result.description.length > 40);
    assert.equal(result.canonical, `${baseUrl}/blog/chon-nong-san-theo-mua`);
    return result;
  });
  await cdp.screenshot("18-blog-detail.png");

  await cdp.navigate(`${baseUrl}/uu-dai`);
  await testCase("promotion landing", "does not show unconfigured sale prices or a fake countdown", async () => {
    const text = await cdp.evaluate("document.body.innerText");
    assert.ok(text.includes("Chưa có chương trình đang hoạt động"));
    assert.equal(await cdp.evaluate("document.querySelectorAll('.countdown').length"), 0);
    return "empty campaign state displayed";
  });
  await cdp.screenshot("19-flash-sale.png");

  await cdp.navigate(`${baseUrl}/trace/TEST-NO-SUCH-BATCH`);
  await testCase("QR trace unknown batch", "shows empty/unverified state for an ID absent from Khoa API", async () => {
    await cdp.waitFor("document.body.innerText.includes('Chưa có dữ liệu cho mã này')", "unknown batch empty state");
    const response = await fetch(`${baseUrl}/khoa/api/batches/TEST-NO-SUCH-BATCH/qr.svg`);
    assert.equal(response.status, 404);
    return `frontend empty state; QR endpoint HTTP ${response.status}`;
  });
  await cdp.screenshot("trace-unknown-batch-1366x768.png");

  await cdp.navigate(`${baseUrl}/truy-xuat`);
  await testCase("trace camera permission is opt-in", "camera starts only after a user action and manual lookup remains available", async () => {
    const result = await cdp.evaluate(`({scan:!!document.querySelector('[data-action="scan-qr"]'), manual:!!document.querySelector('form[data-form="trace"]'), scannerHidden:document.querySelector('.qr-scanner')?.hidden, cameraIdle:document.querySelector('[data-qr-video]')?.srcObject===null})`);
    assert.equal(result.scan, true);
    assert.equal(result.manual, true);
    assert.equal(result.scannerHidden, true);
    assert.equal(result.cameraIdle, true);
    return result;
  });
  await cdp.navigate(`${baseUrl}/truy-xuat/OCOP-SL-0035`);
  await cdp.waitFor("!!document.querySelector('.record-detail h1')", "source-backed trace product");
  await cdp.screenshot("15-traceability.png");

  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*api/products*", requestStage: "Request" }] });
  const paused = cdp.once("Fetch.requestPaused");
  await cdp.send("Page.navigate", { url: `${baseUrl}/` });
  const request = await paused;
  await cdp.waitFor("!!document.querySelector('.boot-screen')", "initial loading screen");
  await testCase("catalog loading state", "boot loading UI remains visible while the API response is held", async () => {
    const text = await cdp.evaluate("document.querySelector('.boot-screen')?.innerText || ''");
    assert.ok(text.includes("Đang mở Mùa Lành"));
    await cdp.screenshot("loading-api-1366x768.png");
    return "boot loading state visible";
  });
  await cdp.send("Fetch.continueRequest", { requestId: request.requestId });
  await cdp.send("Fetch.disable");
  await cdp.waitFor("!!document.querySelector('.site-header')", "home after API release");

  await cdp.send("Network.setBlockedURLs", { urls: ["*api/products*"] });
  await cdp.navigate(`${baseUrl}/`);
  await cdp.waitFor("!!document.querySelector('.error-state')", "API error state");
  await testCase("catalog API error state", "shows retryable error state when browser network blocks product API", async () => {
    const text = await cdp.evaluate("document.querySelector('.error-state')?.innerText || ''");
    assert.ok(text.includes("Chưa thể tải dữ liệu"));
    assert.ok(text.includes("Thử lại"));
    await cdp.screenshot("error-api-blocked-1366x768.png");
    return "retryable error state visible after request was intentionally blocked";
  });
  await cdp.send("Network.setBlockedURLs", { urls: [] });

  const reportPath = path.join(evidenceDir, "browser-smoke.json");
  await writeFile(reportPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl, chromePath, results }, null, 2)}\n`, "utf8");
  const failed = results.filter((result) => result.status === "FAIL").length;
  console.log(`Browser smoke: ${results.length - failed} PASS, ${failed} FAIL. Screenshots: ${evidenceDir}`);
  if (failed) process.exitCode = 1;
} catch (error) {
  console.error(`Browser smoke aborted: ${error.stack || error.message}`);
  process.exitCode = 1;
} finally {
  try { cdp?.socket.close(); } catch { /* Browser may have exited. */ }
  try { chrome?.kill(); } catch { /* Browser may have exited. */ }
  await delay(500);
  await rm(chromeProfile, { recursive: true, force: true }).catch(() => {});
}
