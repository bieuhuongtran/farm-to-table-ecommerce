import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const builtRoot = path.join(root, "dist");
let staticRoot = root;
try { if ((await stat(builtRoot)).isDirectory()) staticRoot = builtRoot; } catch { /* Use source files in development. */ }
const port = Number(process.env.FRONTEND_PORT || 4173);
const kietOrigin = (process.env.KIET_API_ORIGIN || "http://127.0.0.1:5001").replace(/\/$/, "");
const khoaOrigin = (process.env.KHOA_API_ORIGIN || "http://127.0.0.1:5000").replace(/\/$/, "");
const contentTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };

async function collectBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error("Request body exceeds the 1 MB development limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function proxy(request, response, origin, prefix = "") {
  try {
    const targetPath = request.url.startsWith(prefix) ? request.url.slice(prefix.length) || "/" : request.url;
    const headers = new Headers();
    for (const name of ["accept", "content-type", "cookie", "x-csrf-token", "user-agent", "accept-language"]) {
      const value = request.headers[name];
      if (value) headers.set(name, value);
    }
    const body = ["GET", "HEAD"].includes(request.method) ? undefined : await collectBody(request);
    const upstream = await fetch(`${origin}${targetPath}`, { method: request.method, headers, body, redirect: "manual" });
    response.statusCode = upstream.status;
    for (const name of ["content-type", "cache-control", "location", "www-authenticate"]) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    const cookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : upstream.headers.get("set-cookie");
    if (cookies) response.setHeader("set-cookie", cookies);
    if (request.method === "HEAD") { response.end(); return; }
    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    response.statusCode = 502;
    response.setHeader("content-type", "application/json; charset=utf-8");
    response.end(JSON.stringify({ error: "API backend chưa phản hồi. Kiểm tra trạng thái dịch vụ và cấu hình database." }));
  }
}

function insideRoot(filePath) {
  const relative = path.relative(staticRoot, filePath);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative);
}

async function serveStatic(request, response) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname); }
  catch { response.writeHead(400).end("Bad request"); return; }
  const clean = pathname.replace(/^\/+/, "");
  let filePath = path.resolve(staticRoot, clean || "index.html");
  if (!insideRoot(filePath) && clean) { response.writeHead(403).end("Forbidden"); return; }
  try {
    const details = await stat(filePath);
    if (details.isDirectory()) filePath = path.join(filePath, "index.html");
    const data = await readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const headers = { "content-type": contentTypes[extension] || "application/octet-stream", "x-content-type-options": "nosniff" };
    if (extension !== ".html") headers["cache-control"] = "public, max-age=3600";
    response.writeHead(200, headers);
    response.end(request.method === "HEAD" ? undefined : data);
    return;
  } catch { /* Pretty application routes use the SPA entry point. */ }
  try {
    const data = await readFile(path.join(staticRoot, "index.html"));
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Frontend entry point not found. Run npm run build first.");
  }
}

const server = createServer(async (request, response) => {
  if (["/api", "/api/"].includes(request.url.split("?")[0]) || request.url.startsWith("/api/")) {
    await proxy(request, response, kietOrigin);
    return;
  }
  if (["/khoa", "/khoa/"].includes(request.url.split("?")[0]) || request.url.startsWith("/khoa/")) {
    await proxy(request, response, khoaOrigin, "/khoa");
    return;
  }
  if (!["GET", "HEAD"].includes(request.method)) { response.writeHead(405).end("Method not allowed"); return; }
  await serveStatic(request, response);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Mùa Lành frontend: http://127.0.0.1:${port}`);
  console.log(`Commerce API proxy: ${kietOrigin} • Trace API proxy: ${khoaOrigin}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
