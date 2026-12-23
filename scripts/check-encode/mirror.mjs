// หน้าจอจำลองรวมเป็นชุดเดียวไว้ในหน่วยความจำ (BUGS ข้อ 1069) · โหมดพัฒนาหนึ่งหน้าขอไฟล์ราวพันไฟล์ แปดหน้าพร้อมกันรอเก้าวินาที
// รวมครั้งเดียวราวสามวินาทีแล้วเปิดได้ทุกฉาก ไม่ต้องเปิด vite · ทุกฉากในรอบเดียวกันเห็นโค้ดชุดเดียวกัน แม้มีคนแก้ไฟล์ระหว่างตรวจ
// NODE_ENV เป็น development ช่องทางทดสอบที่มีเฉพาะรุ่นพัฒนา (import.meta.env.DEV) จึงยังอยู่ครบ
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { build } from "vite";

const PAGE = "docs/mockups/theme-live-app.html";
const TYPE = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  webp: "image/webp",
  woff2: "font/woff2",
  wasm: "application/wasm",
};

/** ข้อมูลตัวอย่างข้างหน้าจำลอง เช่นกราฟบิตเรต หน้าโหลดเองด้วย fetch จึงไม่อยู่ในชุดที่รวม */
const sample = (path) => {
  if (!/^\/docs\/mockups\/[^.][^:]*\.json$/.test(path) || path.includes("..")) return null;
  try {
    return readFileSync(path.slice(1));
  } catch {
    return null;
  }
};

/** ทำโค้ดพังเฉพาะในชุดที่รวม ไฟล์จริงไม่ถูกแตะ · หาจุดไม่เจอหรือเจอหลายจุดหยุดทันที ไม่งั้นพิสูจน์อะไรไม่ได้ */
const breaker = ({ file, from, to, css }) => {
  let hits = 0;
  return {
    name: "break-on-purpose",
    enforce: "pre",
    transform(code, id) {
      const path = id.split("?")[0].replaceAll("\\", "/");
      if (css && path.endsWith("src/styles/encode.css")) {
        hits++;
        return `${code}\n${css}`;
      }
      if (css || !path.endsWith(file)) return null;
      const parts = code.replaceAll("\r\n", "\n").split(from);
      hits = parts.length - 1;
      return parts.join(to);
    },
    buildEnd() {
      if (hits !== 1) this.error(`จุดที่จะทำพังใน ${file ?? "encode.css"} เจอ ${hits} จุด ต้องเจอจุดเดียว`);
    },
  };
};

/** คืนที่อยู่ของหน้าจำลองกับตัวปิด · broken คือจุดที่ตั้งใจทำพัง (red.mjs) */
export async function openMirror(broken) {
  process.env.NODE_ENV = "development";
  const made = await build({
    mode: "development",
    logLevel: "error",
    plugins: broken ? [breaker(broken)] : [],
    build: { write: false, minify: false, sourcemap: false, target: "esnext", rollupOptions: { input: PAGE } },
  });
  const files = new Map(
    [made].flat().flatMap((r) => r.output.map((f) => [`/${f.fileName}`, Buffer.from(f.code ?? f.source)])),
  );
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname),
      body = files.get(path) ?? sample(path);
    if (!body) return res.writeHead(404).end();
    const type = TYPE[path.split(".").pop()] ?? "application/octet-stream";
    res.writeHead(200, { "content-type": type, "content-length": body.length }).end(body);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return {
    url: `http://localhost:${server.address().port}/${PAGE}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
