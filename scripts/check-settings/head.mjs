// head · ส่วนหนึ่งของ check-settings.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 5 ถึง 41 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, readFileSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";
import { INSPIRED_CRATES } from "../lib/rust-crate-notes.mjs"; // ห้องสมุดแรงบันดาลใจ 3 ตัว (เพิ่ม 11 ธ.ค. 2569 d8672b2) ไม่มีวันที่เริ่มใช้กับดาว เดิมตัวตรวจจำ 264 ตัวตายตัว (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)
import { linesOf } from "../lib/lines.mjs";

const OUT = "docs/report-2026-11-13/ชุด11";
mkdirSync(OUT, { recursive: true });
const MOVIE = "D:/movie-shelf/test-media/สร้าง/หนัง/ดาวเหนือ (2023).mkv";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, args) =>
  q(`return await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args ?? {})});`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(120);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click();`,
  );
const toasts = () =>
  q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText.replace(/\\s+/g, ' ').trim());");
const closeToasts = () => q("document.querySelectorAll('.toast button').forEach((b) => b.click());");
const reset = () => q("return document.querySelector('[data-img-reset]')?.getAttribute('data-img-reset');");

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const before = (await inv("get_settings")).settings;
const tpBefore = await q("return localStorage.getItem('ms.trackPanel');");

export {
  mkdirSync,
  readFileSync,
  connect,
  sleep,
  INSPIRED_CRATES,
  linesOf,
  OUT,
  MOVIE,
  c,
  q,
  inv,
  results,
  check,
  waitFor,
  nav,
  toasts,
  closeToasts,
  reset,
  before,
  tpBefore,
};
