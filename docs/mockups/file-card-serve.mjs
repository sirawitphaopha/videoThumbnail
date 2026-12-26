// เปิดหน้ามอคกล่องรายละเอียดไฟล์ที่พอร์ต 1430 มัดหน้าจอเป็นก้อนเดียวก่อนเสิร์ฟ (BUGS ข้อ 1214.2)
// ใช้: node docs/mockups/file-card-serve.mjs แล้วเปิด http://127.0.0.1:1430/docs/mockups/file-card-pick.html
// เซิร์ฟเวอร์ทดสอบปกติส่งไฟล์ย่อยราวพันไฟล์ต่อกรอบ ห้ากรอบในหน้าเดียวรอเป็นนาที และหน้าโหลดใหม่เองเมื่อแชทอื่นแก้โค้ด
// 🔴 แบบ 1 ลงโปรแกรมจริงแล้ว (src/pages/settings/lines/card) ที่นี่เก็บไว้ดูแบบ 2 ถึง 4 · ข้อมูลเก็บด้วย file-card-data.mjs ก่อนเปิดครั้งแรก
// แก้มอคแล้วรันใหม่ · เนื้อโค้ดในช่องอ่านส่งจาก /__raw/<ลำดับ> เฉพาะไฟล์ที่อยู่ในรายชื่อของผัง
// 🔴 ที่อยู่ที่โครมขอห้ามลงท้าย .ts IDM เข้าใจว่าเป็นวิดีโอแล้วเด้งให้ดาวน์โหลดทุกไฟล์
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)),
  OUT = join(ROOT, "node_modules/.cache/file-card"),
  PORT = 1430;
const page = (f) => join(ROOT, "docs/mockups", f);

await build({
  root: ROOT,
  configFile: false,
  logLevel: "warn",
  plugins: [react()],
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    outDir: OUT,
    emptyOutDir: true,
    target: "chrome120",
    chunkSizeWarningLimit: 1e5,
    rollupOptions: { input: [page("theme-live-app.html"), page("file-card-pick.html")] },
  },
});

const cards = await readFile(join(ROOT, "node_modules/.cache/file-card.json"));
const listed = JSON.parse(cards).paths;
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

/** [ไฟล์ในเครื่อง, ชนิด] ของคำขอ · ไม่อนุญาตคืน null */
function fileOf(path) {
  const raw = /^\/__raw\/(\d+)$/.exec(path);
  if (raw) {
    const p = listed[Number(raw[1])];
    return p ? [join(ROOT, p), TYPES[extname(p)]?.startsWith("image/") ? TYPES[extname(p)] : "text/plain"] : null;
  }
  // ข้อมูลตัวอย่างที่โปรแกรมจำลองขอตอนเปิด ไม่ได้อยู่ในก้อนที่มัด
  if (/^\/docs\/mockups\/[^/.]+\/[^/]+\.json$/.test(path)) return [join(ROOT, path), TYPES[".json"]];
  const f = normalize(join(OUT, path));
  return f.startsWith(OUT + sep) ? [f, TYPES[extname(path)] ?? "application/octet-stream"] : null;
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    if (path === "/__cards") {
      res.writeHead(200, { "content-type": "application/json" }).end(cards);
      return;
    }
    const hit = fileOf(path);
    if (!hit) throw new Error("ไม่อยู่ในรายชื่อ");
    const body = await readFile(hit[0]);
    res.writeHead(200, { "content-type": `${hit[1]}; charset=utf-8`, "cache-control": "no-store" }).end(body);
  } catch {
    console.log("ไม่มี", path);
    res.writeHead(404).end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`เปิดแล้ว http://127.0.0.1:${PORT}/docs/mockups/file-card-pick.html`));
