// part-1 · ส่วนหนึ่งของ check-subaudio.mjs บรรทัด 1 ถึง 85 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const MOVIE = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv".replaceAll("/", "\\");
const SONG = "D:/movie-shelf/test-media/สร้าง/เสียงซับ/เพลงทดสอบ.wav";
const TMP = "D:/dev/tmp/ชั้นแก้ซับเสียง";
const SHOT = "docs/report-2026-11-13/แก้ซับ-ขั้น5";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 10000) => {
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
const S = "window.__subEdit",
  T = "window.__subTiming";
const KEYS = {
  Enter: 13,
  Space: 32,
  KeyS: 83,
  KeyR: 82,
  KeyQ: 81,
  KeyH: 72,
  KeyZ: 90,
  KeyX: 88,
  KeyC: 67,
  KeyV: 86,
  KeyG: 71,
  KeyA: 65,
  KeyF: 70,
  NumpadAdd: 107,
  Numpad5: 101,
  Numpad6: 102,
  Numpad8: 104,
};
const press = async (code, mods = 0, key = code, text) => {
  const vk = KEYS[code] ?? 0;
  await c.send("Input.dispatchKeyEvent", {
    type: text ? "keyDown" : "rawKeyDown",
    key,
    code,
    modifiers: mods,
    windowsVirtualKeyCode: vk,
    ...(text ? { text, unmodifiedText: text } : {}),
  });
  await c.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, modifiers: mods, windowsVirtualKeyCode: vk });
};
/** ขอบเวลาของบรรทัดที่กำลังแก้ ทั้งที่ลากไว้ (pend) และที่ลงบรรทัดแล้ว */
const state = () =>
  q(
    `const s = ${S}.get(), t = ${T}.get(); const e = s.doc.events.find((x) => x.id === s.active); return { id: e.id, i: s.doc.events.indexOf(e), start: e.start, end: e.end, pend: t.pend, left: t.left, hz: t.opts.hzoom, undo: s.undo.length };`,
  );
/** พิกัดบนจอของเวลา (เวลาซับ ms) บนภาพคลื่นเสียง */
const xy = async (ms) =>
  q(`const b = document.querySelector('[data-aud]').getBoundingClientRect(); const t = ${T}.get(); const f = (lv) => { let x = 100; if (lv > 0) x += 25 * lv; else if (lv < 0) { if (lv >= -5) x += 10 * lv; else if (lv >= -11) x = 50 + (lv + 5) * 5; else x = 20 + lv + 11; if (x <= 0) x = 1; } return x; };
  const mpp = 2000 / f(t.opts.hzoom); return { x: b.left + (${ms} - t.left) / mpp, y: b.top + b.height / 2, mpp, top: b.top, h: b.height };`);
const dragT = async (fromMs, toMs, opt = {}) => {
  const a = await xy(fromMs),
    b = await xy(toMs);
  await c.drag(a.x, a.y, b.x, b.y, opt);
  await sleep(150);
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  connect,
  sleep,
  MOVIE,
  SONG,
  TMP,
  SHOT,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  S,
  T,
  KEYS,
  press,
  state,
  xy,
  dragT,
  near,
};
