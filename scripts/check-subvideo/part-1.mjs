// part-1 · ส่วนหนึ่งของ check-subvideo.mjs บรรทัด 1 ถึง 77 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const MOVIE = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv".replaceAll("/", "\\");
const TMP = "D:/dev/tmp/ชั้นแก้ซับวิดีโอ";
const SHOT = "docs/report-2026-11-13/แก้ซับ-ขั้น4";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });
// ซับอย่างเดียวต้องอยู่ในโฟลเดอร์ที่ไม่มีหนังชื่อเดียวกัน ไม่งั้นหน้าซับไตเติลจับคู่หนังให้เอง
const SRT = `${TMP}/ซับอย่างเดียว.th.srt`;
copyFileSync("D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).th.srt", SRT);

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
const S = "window.__subEdit";
/** กดปุ่มพร้อมปุ่มกำกับ · Alt 1 Ctrl 2 Shift 8 */
const KEYS = { ArrowLeft: 37, ArrowRight: 39, Digit1: 49, Digit2: 50, KeyG: 71, Numpad4: 100, Numpad6: 102, Enter: 13 };
const press = async (code, mods = 0, key = code) => {
  const vk = KEYS[code] ?? 0;
  await c.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await c.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, modifiers: mods, windowsVirtualKeyCode: vk });
};
const pos = () => q(`return document.querySelector('[data-vpos]')?.innerText ?? '';`);
const frameNo = async () => {
  const t = await pos();
  const m = / - (\d+)$/.exec(t);
  return m ? +m[1] : null;
};
/** อ่านค่าความสว่างกลางกล่องของภาพบนจอ คืนเลขเฟรมในช่วง 0 ถึง 31 ที่ค่าสีตรงที่สุด */
const boxNow = () =>
  q(`const i = document.querySelector('[data-vframe] img'); if (!i) return null;
    const cv = document.createElement('canvas'); cv.width = i.naturalWidth; cv.height = i.naturalHeight;
    const g = cv.getContext('2d'); g.drawImage(i, 0, 0);
    const p = g.getImageData(Math.round(cv.width / 2), Math.round(cv.height / 2), 1, 1).data;
    const y = 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
    const yTv = y * 219 / 255 + 16;
    let best = 0, bd = 1e9; for (let k = 0; k < 32; k++) { const d = Math.abs(((k * 8) % 256) - yTv); if (d < bd) { bd = d; best = k; } }
    return best;`);
/** รอภาพของเฟรม n ขึ้นจอ ไม่เกิน 8 วินาที คืนเลขที่อ่านได้
 * ป้ายเลขเฟรมเปลี่ยนก่อนภาพ ภาพเก่าค้างระหว่างดึง จึงรอจนสีเป็นของเฟรมนั้น ไม่ใช่รอป้าย (BUGS ข้อ 1296.1)
 * เฟรมที่กล่องมืดสุด สีถูกตัดจนอ่านคลาดได้สองเฟรม เช่นเฟรม 96 */
const imgFrame = async (n) => {
  const want = n % 32,
    near = want < 2 ? 2 : 0;
  let got = null;
  for (const t = Date.now(); Date.now() - t < 8000; await sleep(50)) {
    got = await boxNow();
    if (got != null && Math.abs(got - want) <= near) break;
  }
  return got;
};
/** ฉากของภาพจากสีพื้นมุมล่างซ้าย (หนังทดสอบพื้นสว่าง 40 + 36 × ฉาก) · ใช้กับเฟรมที่กล่องกลางมืดหรือสว่างจนค่าสีถูกตัด เช่นเฟรม 96 */
const imgScene = () =>
  q(`const i = document.querySelector('[data-vframe] img'); if (!i) return null;
  const cv = document.createElement('canvas'); cv.width = i.naturalWidth; cv.height = i.naturalHeight;
  const g = cv.getContext('2d'); g.drawImage(i, 0, 0);
  const p = g.getImageData(Math.round(cv.width * 0.06), Math.round(cv.height * 0.85), 1, 1).data;
  const yTv = (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) * 219 / 255 + 16;
  return Math.max(0, Math.round((yTv - 41) / 36));`);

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
  MOVIE,
  TMP,
  SHOT,
  SRT,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  S,
  KEYS,
  press,
  pos,
  frameNo,
  imgFrame,
  imgScene,
};
