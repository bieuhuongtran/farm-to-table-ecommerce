import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { articles } from "./src/content.mjs";
import { escapeHtml } from "./src/core.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const siteUrlValue = process.env.PUBLIC_SITE_URL?.trim() || "";
let siteOrigin = "";
if (siteUrlValue) {
  const configuredUrl = new URL(siteUrlValue);
  if (!["https:", "http:"].includes(configuredUrl.protocol) || configuredUrl.username || configuredUrl.password || configuredUrl.pathname !== "/" || configuredUrl.search || configuredUrl.hash) {
    throw new Error("PUBLIC_SITE_URL must be a public origin such as https://shop.example; HTTP is allowed only for localhost.");
  }
  if (configuredUrl.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(configuredUrl.hostname)) {
    throw new Error("PUBLIC_SITE_URL must use HTTPS outside localhost.");
  }
  siteOrigin = configuredUrl.origin;
}

const canonicalTag = (url) => url ? `<link rel="canonical" href="${escapeHtml(url)}">` : "";
const metadataTags = (title, description, url) => `${canonicalTag(url)}<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">`;

function articleMarkup(article) {
  const blocks = article.paragraphs.map(([type, text]) => {
    if (type === "h2") return `<h2>${escapeHtml(text)}</h2>`;
    if (type === "list") return `<ul>${text.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
    return `<p${type === "lead" ? ' class="article-lead"' : ""}>${escapeHtml(text)}</p>`;
  }).join("");
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${escapeHtml(article.description)}">${metadataTags(`${article.title} — Mùa Lành`, article.description, siteOrigin ? `${siteOrigin}/blog/${article.slug}` : "")}<meta name="theme-color" content="#173f2a"><title>${escapeHtml(article.title)} — Mùa Lành</title><link rel="stylesheet" href="/styles.css"><script>window.__PUBLIC_SITE_URL=${JSON.stringify(siteOrigin)};</script><script type="module" src="/src/app.mjs"></script></head>
<body><a class="skip-link" href="#main">Bỏ qua điều hướng</a><div id="app"><main id="main" class="article-page container"><nav class="breadcrumbs"><a href="/">Mùa Lành</a><span>/</span><a href="/blog">Cẩm nang</a></nav><article><header class="article-header"><span class="eyebrow">${escapeHtml(article.category)}</span><h1>${escapeHtml(article.title)}</h1><p>${escapeHtml(article.description)}</p><div class="article-meta"><time datetime="${escapeHtml(article.date)}">${new Date(`${article.date}T00:00:00`).toLocaleDateString("vi-VN")}</time><span>•</span><span>${escapeHtml(article.readTime)}</span></div></header><div class="article-cover"><img src="${escapeHtml(article.image)}" srcset="${escapeHtml(article.imageSrcSet)}" sizes="(max-width: 680px) calc(100vw - 40px), calc(100vw - 56px)" alt="${escapeHtml(article.imageAlt)}" fetchpriority="high" decoding="async"><span>ẢNH MINH HỌA</span></div><div class="article-body">${blocks}</div></article></main></div></body></html>`;
}

function blogIndexMarkup() {
  const listing = articles.map((article) => `<li><a href="/blog/${article.slug}/">${escapeHtml(article.title)}</a><p>${escapeHtml(article.description)}</p></li>`).join("");
  const description = "Cẩm nang Mùa Lành về mùa vụ, QR truy xuất và bảo quản nông sản.";
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${escapeHtml(description)}">${metadataTags("Cẩm nang Mùa Lành", description, siteOrigin ? `${siteOrigin}/blog` : "")}<title>Cẩm nang Mùa Lành — Chọn hiểu hơn</title><link rel="stylesheet" href="/styles.css"><script>window.__PUBLIC_SITE_URL=${JSON.stringify(siteOrigin)};</script><script type="module" src="/src/app.mjs"></script></head><body><a class="skip-link" href="#main">Bỏ qua điều hướng</a><div id="app"><main id="main" class="container article-page"><header class="article-header"><span class="eyebrow">CẨM NANG MÙA LÀNH</span><h1>Đọc để chọn hiểu hơn.</h1><p>${escapeHtml(description)}</p></header><ul class="seo-article-list">${listing}</ul></main></div></body></html>`;
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
let html = await readFile(path.join(root, "index.html"), "utf8");
const homeTitle = "Mùa Lành — Nông sản theo mùa, chọn điều an tâm";
const homeDescription = "Khám phá nông sản theo mùa, thông tin minh bạch và hành trình truy xuất từ dữ liệu được cung cấp.";
html = html.replace("</head>", `${metadataTags(homeTitle, homeDescription, siteOrigin ? `${siteOrigin}/` : "")}<script>window.__PUBLIC_SITE_URL=${JSON.stringify(siteOrigin)};</script>\n</head>`);
await writeFile(path.join(output, "index.html"), html, "utf8");
await cp(path.join(root, "src"), path.join(output, "src"), { recursive: true });
await cp(path.join(root, "src", "styles.css"), path.join(output, "styles.css"));
await cp(path.join(root, "assets"), path.join(output, "assets"), { recursive: true });
await mkdir(path.join(output, "blog"), { recursive: true });
await writeFile(path.join(output, "blog", "index.html"), blogIndexMarkup(), "utf8");
for (const article of articles) {
  const directory = path.join(output, "blog", article.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "index.html"), articleMarkup(article), "utf8");
}
if (!html.includes("/src/app.mjs") || !html.includes("/styles.css")) throw new Error("Build output is missing frontend entry assets.");
const robotsLines = ["User-agent: *", "Allow: /"];
if (siteOrigin) {
  const routes = ["/", "/san-pham", "/truy-xuat", "/blog", "/uu-dai", ...articles.map((article) => `/blog/${article.slug}`)];
  const urls = routes.map((route) => `<url><loc>${escapeHtml(`${siteOrigin}${route}`)}</loc></url>`).join("");
  await writeFile(path.join(output, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`, "utf8");
  robotsLines.push(`Sitemap: ${siteOrigin}/sitemap.xml`);
}
await writeFile(path.join(output, "robots.txt"), `${robotsLines.join("\n")}\n`, "utf8");
console.log(`Built Mùa Lành frontend, blog index and ${articles.length} SEO article pages in huong/dist.`);
console.log(siteOrigin ? `Generated sitemap and canonical URLs for ${siteOrigin}.` : "Sitemap/canonical URLs skipped; set PUBLIC_SITE_URL to a public HTTPS origin before deployment.");
