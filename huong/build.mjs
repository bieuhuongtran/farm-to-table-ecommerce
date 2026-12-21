import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { articles } from "./src/content.mjs";
import { escapeHtml } from "./src/core.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");

function articleMarkup(article) {
  const blocks = article.paragraphs.map(([type, text]) => {
    if (type === "h2") return `<h2>${escapeHtml(text)}</h2>`;
    if (type === "list") return `<ul>${text.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
    return `<p${type === "lead" ? ' class="article-lead"' : ""}>${escapeHtml(text)}</p>`;
  }).join("");
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${escapeHtml(article.description)}"><meta name="theme-color" content="#173f2a"><title>${escapeHtml(article.title)} — Mùa Lành</title><link rel="stylesheet" href="/styles.css"><script type="module" src="/src/app.mjs"></script></head>
<body><a class="skip-link" href="#main">Bỏ qua điều hướng</a><div id="app"><main id="main" class="article-page container"><nav class="breadcrumbs"><a href="/">Mùa Lành</a><span>/</span><a href="/blog">Cẩm nang</a></nav><article><header class="article-header"><span class="eyebrow">${escapeHtml(article.category)}</span><h1>${escapeHtml(article.title)}</h1><p>${escapeHtml(article.description)}</p><div class="article-meta"><time datetime="${escapeHtml(article.date)}">${new Date(`${article.date}T00:00:00`).toLocaleDateString("vi-VN")}</time><span>•</span><span>${escapeHtml(article.readTime)}</span></div></header><div class="article-cover" style="--article-image:url('${article.image}')" role="img" aria-label="${escapeHtml(article.imageAlt)}"><span>ẢNH MINH HỌA</span></div><div class="article-body">${blocks}</div></article></main></div></body></html>`;
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(path.join(root, "index.html"), path.join(output, "index.html"));
await cp(path.join(root, "src"), path.join(output, "src"), { recursive: true });
await cp(path.join(root, "src", "styles.css"), path.join(output, "styles.css"));
for (const article of articles) {
  const directory = path.join(output, "blog", article.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "index.html"), articleMarkup(article), "utf8");
}
const html = await readFile(path.join(output, "index.html"), "utf8");
if (!html.includes("/src/app.mjs") || !html.includes("/styles.css")) throw new Error("Build output is missing frontend entry assets.");
console.log(`Built Mùa Lành frontend and ${articles.length} SEO article pages in huong/dist.`);
