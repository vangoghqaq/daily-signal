// Tiny static server for local testing of the assembled site.
// Usage: node scripts/collect.mjs && node scripts/serve.mjs
// Serves public/ at / and data/ at /data/, like the GitHub Pages layout.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, extname, join, normalize, relative, resolve } from "node:path";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const ROOT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.PORT || 8080);

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://localhost");
    const pathname = decodeURIComponent(url.pathname);
    const base = pathname.startsWith("/data/")
      ? join(ROOT_DIR, "data")
      : join(ROOT_DIR, "public");
    const requested = pathname === "/" ? "/index.html" : pathname.replace(/^\/data/, "");
    const filePath = resolve(base, `.${normalize(requested)}`);
    if (relative(base, filePath).startsWith("..")) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    const fileStat = await stat(filePath).catch(() => null);
    if (!fileStat?.isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    createReadStream(filePath).pipe(response);
  } catch (error) {
    response.writeHead(500).end(String(error));
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Daily Signal static preview: http://127.0.0.1:${PORT}/`);
});
