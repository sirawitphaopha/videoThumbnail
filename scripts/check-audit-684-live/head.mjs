// head · ส่วนหนึ่งของ check-audit-684-live.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 17 ถึง 287 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { execFileSync } from "child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { connect, sleep } from "../lib/cdp-client.mjs";

const ROOT = join(
  dirname(fileURLToPath(new globalThis.URL("../check-audit-684-live.mjs", import.meta.url).href)),
  "..",
);
const DIR = join(ROOT, "test-media", "สร้าง", "audit684"),
  MOV = join(DIR, "หนัง"),
  IMG = join(DIR, "รูป");
const TOOL = (n) => join(ROOT, "src-tauri", "tools", `${n}.exe`);
const only = process.argv[2]?.split(",").map((x) => x.trim());
const want = (n) => !only || only.includes(String(n));
const results = [];
const check = (no, name, ok, got = "") => {
  results.push({ no, ok });
  console.log(
    `${ok ? "✅" : "❌"} ข้อ ${no} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`,
  );
};

/* ---------------------------------------------------------------- ไฟล์ทดสอบ */
const ff = (...a) =>
  execFileSync(TOOL("ffmpeg"), ["-v", "error", "-y", ...a], { stdio: ["ignore", "ignore", "inherit"] });
const circle = (file, color, size, cx = "W/2", cy = "H/2") =>
  ff(
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:s=${size},format=rgb24,` +
      ["r", "g", "b"]
        .map((k, i) => `${i ? "" : "geq="}${k}='if(lte(hypot(X-${cx},Y-${cy}),200),255,${k}(X,Y))'`)
        .join(":"),
    "-frames:v",
    "1",
    file,
  );
/** ขนาดรูปกับวงกลมขาวในรูป */
function measure(file) {
  const [w, h] = execFileSync(TOOL("ffprobe"), [
    "-v",
    "error",
    "-show_entries",
    "stream=width,height",
    "-of",
    "csv=p=0",
    file,
  ])
    .toString()
    .trim()
    .split(",")
    .map(Number);
  const b = execFileSync(TOOL("ffmpeg"), ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
    maxBuffer: 1e9,
  });
  let x0 = w,
    x1 = -1,
    y0 = h,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (b[i] > 200 && b[i + 1] > 200 && b[i + 2] > 200) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  return { w, h, cw: x1 - x0 + 1, ch: y1 - y0 + 1, x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / h };
}
const round = (m) => m.cw > 50 && Math.abs(m.cw / m.ch - 1) < 0.03;
const say = (m) => `รูป ${m.w} × ${m.h} วงกลมกว้าง ${m.cw} สูง ${m.ch}`;

rmSync(DIR, { recursive: true, force: true });
mkdirSync(MOV, { recursive: true });
mkdirSync(IMG, { recursive: true });
const A = join(IMG, "ตั้ง.png"),
  B = join(IMG, "นอน.png"),
  C = join(IMG, "กล่อง.png");
circle(A, "0x1050a0", "1000x1500");
circle(B, "0x106030", "1920x1080");
circle(C, "0x802020", "1600x1080");
// วงกลมเยื้องซ้ายบน ใช้ดูว่าหมุนกับพลิกถูกทิศ จุดกลางอยู่ที่ 300, 250 ของ 1200 × 800
const D = join(IMG, "เยื้อง.png");
circle(D, "0x404080", "1200x800", "300", "250");
// ปกดีวีดีกางออก ปกหน้าอยู่ขวา 47.4% สัดส่วน 0.705 วงกลมอยู่กลางปกหน้า
const J = join(IMG, "ปกดีวีดี.png");
circle(J, "0x503060", "1600x1076", "1221", "538");
const CROP = join(MOV, "ตัวตรวจครอป (2024).mkv"),
  LATE = join(MOV, "เฟรมเริ่มช้า (2024).mp4");
ff(
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=640x360:r=30:d=4",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-pix_fmt",
  "yuv420p",
  CROP,
);
// ภาพเริ่มช้ากว่าเสียง 2 เฟรม เหมือนไฟล์ในคลังจริงที่เปิดแล้วคลาด
ff(
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=640x360:r=30:d=20",
  "-f",
  "lavfi",
  "-i",
  "anullsrc=r=48000:cl=stereo",
  "-map",
  "0:v",
  "-map",
  "1:a",
  "-t",
  "20",
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-bf",
  "2",
  "-g",
  "250",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-use_editlist",
  "0",
  LATE,
);
const pad = 262 - (MOV.length + 1 + "ชื่อยาว  (2024).mp4".length);
const LONG = join(MOV, `ชื่อยาว ${"a".repeat(Math.max(1, pad))} (2024).mp4`);
ff(
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=640x360:r=30:d=20",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-pix_fmt",
  "yuv420p",
  join(DIR, "ยาว.mp4"),
);
copyFileSync(join(DIR, "ยาว.mp4"), LONG);

/* ---------------------------------------------------------------- ตัวช่วยคุมโปรแกรม */
const c = await connect();
const js = (s) => c.evaluate(s);
const inv = (cmd, a = {}) => js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
const tryInv = async (cmd, a) => {
  // ได้ผลหรือข้อความผิดพลาด · ไม่โยนต่อ
  const r = await js(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((v)=>({ok:true,v}),(e)=>({ok:false,e:String(e)}))`,
  );
  return r;
};
const wait = async (e, ms = 8000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await js(`!!(${e})`)) return true;
    await sleep(100);
  }
  return false;
};
const esc = async () => {
  for (let i = 0; i < 4; i++) {
    await c.key("Escape");
    await sleep(130);
  }
};
const nav = (t) =>
  js(`[...document.querySelectorAll('.nav')].find((x)=>x.innerText.includes(${JSON.stringify(t)}))?.click()`);
const btn = (t) =>
  js(
    `(()=>{const b=[...document.querySelectorAll('.dlg button')].find((x)=>x.textContent.trim().includes(${JSON.stringify(t)}));b?.click();return !!b})()`,
  );
const clearToasts = () => js("document.querySelectorAll('.toast .x').forEach((x)=>x.click())");
const toasts = () =>
  js("[...document.querySelectorAll('.toast')].map((t)=>t.innerText.replace(/\\s+/g,' ').slice(0,80))");
const scanned = async () => {
  for (let i = 0; i < 200; i++) {
    await sleep(150);
    if (!(await inv("get_library")).scanning) return;
  }
};

const { folders: folders0, coverOrient: orient0 } = (await inv("get_settings")).settings; // ชั้นวางตั้งเป็นปกนอนอยู่ แผงรายละเอียดเปิดครอปปกนอน ตัวตรวจจึงสลับเป็นปกตั้งก่อน คืนตอนจบ (BUGS ข้อ 742)
const appDir = dirname((await inv("actlog_info")).dir),
  INAPP = join(appDir, "grab", "audit684");
let id = null;
/** ส่วนย่อยหาหนังทดสอบเจอแล้วบอกตัวกลาง ตัวแปรที่ส่งออกแก้จากไฟล์อื่นไม่ได้ (BUGS ข้อ 1298) */
export const setId = (v) => {
  id = v;
};

const movie = async () => (await inv("get_library")).movies.find((m) => m.id === id);
const linked = async (o) => ((await movie()).linked ?? []).find((l) => l.orient === o);
const row = async () => (await inv("link_state")).rows.find((r) => r.id === id);
const G = (o = {}) => ({ rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#ffffff", ...o });
/** เริ่มข้อใหม่ ปกเดิมออกหมด แล้ววางปกตั้งปกนอนตามที่สั่ง ยืนยันให้เสร็จ */
async function reset(tall, wide) {
  await esc();
  await clearToasts();
  await tryInv("link_remove", { id });
  await tryInv("link_row_update", { id, patch: { skip: true } });
  await inv("link_pair", { id, paths: [tall?.p, wide?.p].filter(Boolean), via: "board" });
  if (tall)
    await inv("link_set_crop", { id, orient: "tall", geo: G(tall.g), format: tall.f ?? null, quality: tall.q ?? null });
  if (wide)
    await inv("link_set_crop", {
      id,
      orient: "wide",
      geo: G({ ...wide.g, aspect: "wide" }),
      format: null,
      quality: null,
    });
  await inv("link_confirm", { which: id });
  await sleep(400);
  await nav("ชั้นวางหนัง");
  await sleep(300);
  if (!(await js("!!document.querySelector('[data-pageslot=shelf] [data-link-recrop]')"))) {
    await js(`document.querySelector('.book[data-movie="${id}"],.book[data-mid="${id}"]')?.click()`);
  }
  if (!(await wait("document.querySelector('[data-pageslot=shelf] [data-link-recrop]')")))
    throw new Error("เปิดแผงรายละเอียดของหนังทดสอบไม่ได้");
}
const recrop = async () => {
  await js("document.querySelector('[data-pageslot=shelf] [data-link-recrop]').click()");
  const ok = await wait("document.querySelector('[data-crop] .cropbox')");
  await sleep(700);
  return ok;
};
const change = async (file) => {
  await js(`window.__pickImage=${JSON.stringify(file)}`);
  await js("document.querySelector('[data-pageslot=shelf] [data-link-rechange]').click()");
  const ok = await wait("document.querySelector('[data-crop] .cropbox')");
  await js("window.__pickImage=undefined");
  await sleep(700);
  return ok;
};
const detail = async (ms = 5000) => {
  await btn("ครอปละเอียด");
  const ok = await wait("document.querySelector('[data-pxc]')", ms);
  await sleep(700);
  return ok;
};
// ปุ่มบันทึกกดได้เมื่อขยับกรอบแล้ว (BUGS ข้อ 882)
const pxSave = async () => {
  await js("document.querySelector('[data-pxc-save]').click()");
  await sleep(2600);
};
const nudge = async (edge, step, n) => {
  await js(`document.querySelector('[data-pxc-edge="${edge}"]').click()`);
  await sleep(80);
  for (let i = 0; i < n; i++) await js(`document.querySelector('[data-pxc-nudge="${step}"]').click()`);
  await sleep(120);
};
const item = async (no, fn) => {
  if (!want(no)) return;
  try {
    await fn();
  } catch (e) {
    check(no, "ตัวตรวจทำได้จนจบ", false, String(e).slice(0, 200));
    await esc();
  }
};

/* ---------------------------------------------------------------- ตรวจ */

export {
  execFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  dirname,
  join,
  fileURLToPath,
  connect,
  sleep,
  ROOT,
  DIR,
  MOV,
  IMG,
  TOOL,
  only,
  want,
  results,
  check,
  ff,
  circle,
  measure,
  round,
  say,
  A,
  B,
  C,
  D,
  J,
  CROP,
  LATE,
  pad,
  LONG,
  c,
  js,
  inv,
  tryInv,
  wait,
  esc,
  nav,
  btn,
  clearToasts,
  toasts,
  scanned,
  folders0,
  orient0,
  appDir,
  INAPP,
  id,
  movie,
  linked,
  row,
  G,
  reset,
  recrop,
  change,
  detail,
  pxSave,
  nudge,
  item,
};
