// head · ส่วนหนึ่งของ check-subedit.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 5 ถึง 45 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ";
const TMP = "D:/dev/tmp/ชั้นแก้ซับ";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync("docs/report-2026-11-13/แก้ซับ-ขั้น2", { recursive: true });
for (const f of ["ฉากตัด (2025).th.ass", "ฉากตัด (2025).tis620.th.srt"]) copyFileSync(`${SRC}/${f}`, `${TMP}/${f}`);
const ASS = `${TMP}/ฉากตัด (2025).th.ass`;
const TIS = `${TMP}/ฉากตัด (2025).tis620.th.srt`;

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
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
const inv = (cmd, args) =>
  q(`return await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)});`);
const S = "window.__subEdit";
/** เรียกคำสั่งแล้วดักข้อผิดพลาดในหน้า · ผิดพลาดได้ข้อความขึ้นต้น ERR: */
const invE = (cmd, args) =>
  q(
    `try { return await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}); } catch (e) { return "ERR:" + e; }`,
  );

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  connect,
  sleep,
  SRC,
  TMP,
  ASS,
  TIS,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  inv,
  S,
  invE,
};
