import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const DIST = join(__dirname, "../../packages/runtime-browser/dist");
const FIXTURE = join(__dirname, "fixtures");
const WASMSH_WEB = join(__dirname, "../../node_modules/wasmsh-browser"); // points to pkg/nodejs, but we need pkg/web
const WASMSH_WEB_PKG = join(__dirname, "../../../wasmsh/pkg/web");

const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".zip": "application/zip",
  ".data": "application/octet-stream",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  // CORS headers for cross-origin isolation (needed for SharedArrayBuffer in some browsers)
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");

  let filePath;
  if (url.pathname.startsWith("/dist/")) {
    filePath = join(DIST, url.pathname.slice(5));
  } else if (url.pathname.startsWith("/deps/wasmsh/")) {
    filePath = join(WASMSH_WEB_PKG, url.pathname.slice(13));
  } else {
    filePath = join(
      FIXTURE,
      url.pathname === "/" ? "index.html" : url.pathname,
    );
  }
  try {
    const data = await readFile(filePath);
    const ext = extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found: " + url.pathname);
  }
});

server.listen(3456, () => console.log("Fixture server on :3456"));
