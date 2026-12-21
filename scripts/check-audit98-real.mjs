// ตัวตรวจ AUDIT ข้อ 98 ในโปรแกรมจริง แยกแทร็กจากไฟล์ที่ไม่ใช่ MKV ความคืบหน้าต้องเดินระหว่างทาง ไม่ค้าง 0% จนเสร็จ
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit98-real.mjs · ไฟล์ D:\dev\tmp\ชั้นเทสแยกแทร็ก\หนังยาว.mp4 (หนังสังเคราะห์ 20 นาที ทำด้วย ffmpeg -c copy)
// แยกเสียงลงโฟลเดอร์ทดสอบแล้วลบตอนจบ
import { existsSync, rmSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:\\dev\\tmp\\ชั้นเทสแยกแทร็ก\\หนังยาว.mp4",
  OUT = "D:\\dev\\tmp\\ชั้นเทสแยกแทร็ก\\ผล";
if (!existsSync(SRC)) {
  console.log("ยังไม่มีไฟล์ " + SRC);
  process.exit(2);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const c = await connect();
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
// ฟังเหตุการณ์ extract-progress ผ่านช่องฟังของ Tauri แล้วจดลง window.__xp
await c.evaluate(
  `(async () => { window.__xp = []; const I = window.__TAURI_INTERNALS__; const cb = I.transformCallback((e) => window.__xp.push({ t: Date.now(), p: e.payload?.percent })); window.__xpId = await I.invoke("plugin:event|listen", { event: "extract-progress", target: { kind: "Any" }, handler: cb }); return 1; })()`,
);
const t0 = Date.now();
const res = await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke("extract_start", { req: { path: ${JSON.stringify(SRC)}, folder: ${JSON.stringify(OUT)}, items: [{ kind: "audio", nth: 1, ext: "m4a", lang: null, name: null }], policy: [], pattern: null, batch: false } }).then((r) => r, (e) => ({ error: String(e) }))`,
);
const secs = (Date.now() - t0) / 1000;
await sleep(500);
const xp = await c.evaluate("window.__xp.slice()");
await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke("plugin:event|unlisten", { event: "extract-progress", eventId: window.__xpId }).catch(() => {}); true`,
);
const mids = xp.filter((x) => x.p > 0 && x.p < 100);
const files = readdirSync(OUT).map((f) => `${f} ${statSync(`${OUT}\\${f}`).size}`);
console.log(
  `   ใช้ ${secs.toFixed(1)} วินาที เหตุการณ์ ${xp.length} ครั้ง ค่ากลางทาง ${mids.length} ครั้ง ${JSON.stringify(xp.slice(0, 6).map((x) => x.p))} … ${JSON.stringify(xp.slice(-3).map((x) => x.p))} ผล ${JSON.stringify(res).slice(0, 160)}`,
);
check("AUDIT 98 แยกเสียงจาก MP4 ได้ไฟล์", !res?.error && files.length >= 1, files.join(" | "));
check(
  "AUDIT 98 ความคืบหน้าเดินระหว่างทาง (มีค่าระหว่าง 0 ถึง 100 หลายครั้ง) ไม่ค้าง 0% จนเสร็จ",
  mids.length >= 2 && Math.max(...mids.map((x) => x.p)) <= 99.95,
  `ค่ากลางทาง ${mids.length} ครั้ง สูงสุด ${mids.length ? Math.max(...mids.map((x) => x.p)).toFixed(1) : "-"}`,
);
rmSync(OUT, { recursive: true, force: true });
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
