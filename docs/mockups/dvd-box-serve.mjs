// เปิดหน้าลองกล่องดีวีดีสามมิติที่พอร์ต 1431 มัดเป็นก้อนเดียวก่อนเสิร์ฟ (BUGS ข้อ 1382)
// ใช้: node docs/mockups/dvd-box-serve.mjs แล้วเปิด http://127.0.0.1:1431/docs/mockups/dvd-box.html · แก้โค้ดแล้วรันใหม่
// 🔴 ที่อยู่ที่โครมขอห้ามลงท้าย .ts IDM เข้าใจว่าเป็นวิดีโอแล้วเด้งให้ดาวน์โหลด
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)),
  OUT = join(ROOT, "node_modules/.cache/dvd-box"),
  PORT = 1431;
await build({
  root: ROOT,
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  build: {
    outDir: OUT,
    emptyOutDir: true,
    target: "chrome120",
    chunkSizeWarningLimit: 1e5,
    rollupOptions: { input: join(ROOT, "docs/mockups/dvd-box.html") },
  },
});
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  // โมเดลอ่านจาก public ตรง ๆ ที่เหลืออยู่ในก้อนที่มัด
  const base = path.startsWith("/models/dvd/") ? join(ROOT, "public") : OUT,
    file = normalize(join(base, path));
  try {
    if (!file.startsWith(base + sep)) throw new Error("นอกโฟลเดอร์");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`เปิดแล้ว http://127.0.0.1:${PORT}/docs/mockups/dvd-box.html`));
