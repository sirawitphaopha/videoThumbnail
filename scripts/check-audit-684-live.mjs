// ตัวตรวจบั๊กของรุ่น 0.13.22 ที่ต้องใช้โปรแกรมจริง (docs/AUDIT-2026-12-18-ตรวจทาน-DeepSeek-0.13.22.md · BUGS ข้อ 684 685)
// เปิดโปรแกรมก่อน: powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/dev-app.ps1
// รันทั้งหมด     node scripts/check-audit-684-live.mjs
// รันบางข้อ     node scripts/check-audit-684-live.mjs 3,6,9   (เลขข้อในรายงาน AUDIT)
//
// ไม่แตะคลังของพี่กัน · สร้างหนังกับรูปทดสอบเองใน test-media/สร้าง/audit684 (ไม่ขึ้น git) เพิ่มเป็นโฟลเดอร์หนังชั่วคราว
// จบแล้วเอาปกทดสอบออก คืนรายชื่อโฟลเดอร์เดิม ลบไฟล์ทดสอบ · พังกลางทางก็คืน
// วัดด้วยวงกลม: รูปต้นฉบับมีวงกลมขาว ปกที่ได้ต้องยังกลม ถ้าถูกยืดจะเป็นวงรี
//
//   3  ครอปละเอียดแล้วปกไม่ยืด              4  เปลี่ยนรูปแล้วไม่หมุนตามรูปเก่า
//   5  บันทึกไม่สำเร็จ หน้าครอปต้องยังอยู่     6  เปลี่ยนปกตั้ง ปกนอนต้องอยู่เหมือนเดิม
//   7  รูปใหม่ใช้ไม่ได้ ค่าครอปรูปเดิมห้ามเปลี่ยน  8  กดใช้ค่านี้แล้วพัง ต้องมีข้อความบอก
//   9  สลับปกตั้งปกนอน ค่าครอปที่เก็บไว้ต้องขึ้น  10 ปกที่เก็บเป็น PNG เปิดครอปใหม่ต้องยังเป็น PNG
//   16 เปิดดูหนังตรงเฟรมที่สั่ง              24 ครอปละเอียดเปิดรูปจากโฟลเดอร์ไหนก็ได้
//   25 หนังที่อยู่ยาวเกิน 260 ตัวอักษรเปิดดูได้  26 หนังที่อยู่ยาวเปิดในหน้าเสียงและซับได้
//   28 ปกหนังผู้ใหญ่ที่ครอปให้เองคงสัดส่วนจริง เลือกตัดขอบ 2 : 3 ได้ ปกนอนเดิมอยู่ (BUGS ข้อ 694)
import { execFileSync } from "child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { connect, sleep } from "./lib/cdp-client.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "test-media", "สร้าง", "audit684"), MOV = join(DIR, "หนัง"), IMG = join(DIR, "รูป");
const TOOL = (n) => join(ROOT, "src-tauri", "tools", `${n}.exe`);
const only = process.argv[2]?.split(",").map((x) => x.trim());
const want = (n) => !only || only.includes(String(n));
const results = [];
const check = (no, name, ok, got = "") => { results.push({ no, ok }); console.log(`${ok ? "✅" : "❌"} ข้อ ${no} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`); };

/* ---------------------------------------------------------------- ไฟล์ทดสอบ */
const ff = (...a) => execFileSync(TOOL("ffmpeg"), ["-v", "error", "-y", ...a], { stdio: ["ignore", "ignore", "inherit"] });
const circle = (file, color, size, cx = "W/2", cy = "H/2") => ff("-f", "lavfi", "-i", `color=c=${color}:s=${size},format=rgb24,` +
  ["r", "g", "b"].map((k, i) => `${i ? "" : "geq="}${k}='if(lte(hypot(X-${cx},Y-${cy}),200),255,${k}(X,Y))'`).join(":"), "-frames:v", "1", file);
/** ขนาดรูปกับวงกลมขาวในรูป */
function measure(file) {
  const [w, h] = execFileSync(TOOL("ffprobe"), ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]).toString().trim().split(",").map(Number);
  const b = execFileSync(TOOL("ffmpeg"), ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1e9 });
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (b[i] > 200 && b[i + 1] > 200 && b[i + 2] > 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return { w, h, cw: x1 - x0 + 1, ch: y1 - y0 + 1, x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / h };
}
const round = (m) => m.cw > 50 && Math.abs(m.cw / m.ch - 1) < 0.03;
const say = (m) => `รูป ${m.w} × ${m.h} วงกลมกว้าง ${m.cw} สูง ${m.ch}`;

rmSync(DIR, { recursive: true, force: true });
mkdirSync(MOV, { recursive: true }); mkdirSync(IMG, { recursive: true });
const A = join(IMG, "ตั้ง.png"), B = join(IMG, "นอน.png"), C = join(IMG, "กล่อง.png");
circle(A, "0x1050a0", "1000x1500"); circle(B, "0x106030", "1920x1080"); circle(C, "0x802020", "1600x1080");
// วงกลมเยื้องซ้ายบน ใช้ดูว่าหมุนกับพลิกถูกทิศ จุดกลางอยู่ที่ 300, 250 ของ 1200 × 800
const D = join(IMG, "เยื้อง.png"); circle(D, "0x404080", "1200x800", "300", "250");
// ปกดีวีดีกางออก ปกหน้าอยู่ขวา 47.4% สัดส่วน 0.705 วงกลมอยู่กลางปกหน้า
const J = join(IMG, "ปกดีวีดี.png"); circle(J, "0x503060", "1600x1076", "1221", "538");
const CROP = join(MOV, "ตัวตรวจครอป (2024).mkv"), LATE = join(MOV, "เฟรมเริ่มช้า (2024).mp4");
ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", CROP);
// ภาพเริ่มช้ากว่าเสียง 2 เฟรม เหมือนไฟล์ในคลังจริงที่เปิดแล้วคลาด
ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=20", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-map", "0:v", "-map", "1:a", "-t", "20",
  "-c:v", "libx264", "-preset", "veryfast", "-bf", "2", "-g", "250", "-pix_fmt", "yuv420p", "-c:a", "aac", "-use_editlist", "0", LATE);
const pad = 262 - (MOV.length + 1 + "ชื่อยาว  (2024).mp4".length);
const LONG = join(MOV, `ชื่อยาว ${"a".repeat(Math.max(1, pad))} (2024).mp4`);
ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=20", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", join(DIR, "ยาว.mp4"));
copyFileSync(join(DIR, "ยาว.mp4"), LONG);

/* ---------------------------------------------------------------- ตัวช่วยคุมโปรแกรม */
const c = await connect();
const js = (s) => c.evaluate(s);
const inv = (cmd, a = {}) => js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
const tryInv = async (cmd, a) => { // ได้ผลหรือข้อความผิดพลาด · ไม่โยนต่อ
  const r = await js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((v)=>({ok:true,v}),(e)=>({ok:false,e:String(e)}))`); return r; };
const wait = async (e, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await js(`!!(${e})`)) return true; await sleep(100); } return false; };
const esc = async () => { for (let i = 0; i < 4; i++) { await c.key("Escape"); await sleep(130); } };
const nav = (t) => js(`[...document.querySelectorAll('.nav')].find((x)=>x.innerText.includes(${JSON.stringify(t)}))?.click()`);
const btn = (t) => js(`(()=>{const b=[...document.querySelectorAll('.dlg button')].find((x)=>x.textContent.trim().includes(${JSON.stringify(t)}));b?.click();return !!b})()`);
const clearToasts = () => js("document.querySelectorAll('.toast .x').forEach((x)=>x.click())");
const toasts = () => js("[...document.querySelectorAll('.toast')].map((t)=>t.innerText.replace(/\\s+/g,' ').slice(0,80))");
const scanned = async () => { for (let i = 0; i < 200; i++) { await sleep(150); if (!(await inv("get_library")).scanning) return; } };

const { folders: folders0, coverOrient: orient0 } = (await inv("get_settings")).settings; // ชั้นวางตั้งเป็นปกนอนอยู่ แผงรายละเอียดเปิดครอปปกนอน ตัวตรวจจึงสลับเป็นปกตั้งก่อน คืนตอนจบ (BUGS ข้อ 742)
const appDir = dirname((await inv("actlog_info")).dir), INAPP = join(appDir, "grab", "audit684");
let id = null;

const movie = async () => (await inv("get_library")).movies.find((m) => m.id === id);
const linked = async (o) => ((await movie()).linked ?? []).find((l) => l.orient === o);
const row = async () => (await inv("link_state")).rows.find((r) => r.id === id);
const G = (o = {}) => ({ rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#ffffff", ...o });
/** เริ่มข้อใหม่ ปกเดิมออกหมด แล้ววางปกตั้งปกนอนตามที่สั่ง ยืนยันให้เสร็จ */
async function reset(tall, wide) {
  await esc(); await clearToasts(); await tryInv("link_remove", { id }); await tryInv("link_row_update", { id, patch: { skip: true } });
  await inv("link_pair", { id, paths: [tall?.p, wide?.p].filter(Boolean), via: "board" });
  if (tall) await inv("link_set_crop", { id, orient: "tall", geo: G(tall.g), format: tall.f ?? null, quality: tall.q ?? null });
  if (wide) await inv("link_set_crop", { id, orient: "wide", geo: G({ ...wide.g, aspect: "wide" }), format: null, quality: null });
  await inv("link_confirm", { which: id }); await sleep(400);
  await nav("ชั้นวางหนัง"); await sleep(300);
  if (!(await js("!!document.querySelector('[data-pageslot=shelf] [data-link-recrop]')"))) { await js(`document.querySelector('.book[data-movie="${id}"],.book[data-mid="${id}"]')?.click()`); }
  if (!(await wait("document.querySelector('[data-pageslot=shelf] [data-link-recrop]')"))) throw new Error("เปิดแผงรายละเอียดของหนังทดสอบไม่ได้");
}
const recrop = async () => { await js("document.querySelector('[data-pageslot=shelf] [data-link-recrop]').click()"); const ok = await wait("document.querySelector('[data-crop] .cropbox')"); await sleep(700); return ok; };
const change = async (file) => {
  await js(`window.__pickImage=${JSON.stringify(file)}`); await js("document.querySelector('[data-pageslot=shelf] [data-link-rechange]').click()");
  const ok = await wait("document.querySelector('[data-crop] .cropbox')"); await js("window.__pickImage=undefined"); await sleep(700); return ok;
};
const detail = async (ms = 5000) => { await btn("ครอปละเอียด"); const ok = await wait("document.querySelector('[data-pxc]')", ms); await sleep(700); return ok; };
// ปุ่มบันทึกกดได้เมื่อขยับกรอบแล้ว (BUGS ข้อ 882)
const pxSave = async () => { await js("document.querySelector('[data-pxc-save]').click()"); await sleep(2600); };
const nudge = async (edge, step, n) => { await js(`document.querySelector('[data-pxc-edge="${edge}"]').click()`); await sleep(80); for (let i = 0; i < n; i++) await js(`document.querySelector('[data-pxc-nudge="${step}"]').click()`); await sleep(120); };
const item = async (no, fn) => { if (!want(no)) return; try { await fn(); } catch (e) { check(no, "ตัวตรวจทำได้จนจบ", false, String(e).slice(0, 200)); await esc(); } };

/* ---------------------------------------------------------------- ตรวจ */
try {
  await inv("set_settings", { patch: { folders: [...folders0, MOV], coverOrient: "tall" } }); await js("location.reload()").catch(() => {}); await sleep(3000);
  await tryInv("scan_library", {}); await scanned();
  id = (await inv("get_library")).movies.find((m) => m.path === CROP)?.id;
  if (!id) throw new Error("หนังทดสอบไม่ขึ้นชั้น");

  if (!only || only.some((x) => ["3", "4", "5", "6", "7", "8", "9", "10", "24", "28"].includes(x))) {
    // ข้อ 24 ยังไม่แก้ หน้าครอปละเอียดเปิดได้เฉพาะรูปในโฟลเดอร์ของโปรแกรม ข้ออื่นจึงใช้สำเนาในนั้น แก้แล้วใช้รูปข้างนอกตรง ๆ
    mkdirSync(INAPP, { recursive: true });
    let outside = false;
    try { await reset({ p: A }); await recrop(); outside = await detail(); } catch (e) { console.log("เปิดหน้าครอปไม่ได้", String(e).slice(0, 160)); }
    if (want(24)) check(24, "ครอปละเอียดเปิดรูปที่อยู่นอกโฟลเดอร์ของโปรแกรมได้", outside, outside ? "" : "ขึ้นกำลังเปิดรูปค้าง");
    await esc();
    const use = (f) => { if (outside) return f; const t = join(INAPP, f.split(/[\\/]/).pop()); copyFileSync(f, t); return t; };
    const a = use(A), b = use(B), k = use(C), d = use(D);
    const cropBox = () => js("(()=>{const b=document.querySelector('[data-crop] .cropbox').getBoundingClientRect(),i=document.querySelector('[data-crop] .stage img').getBoundingClientRect();return {y:+((b.y-i.y)/i.height).toFixed(3),r:+(b.width/b.height).toFixed(3)}})()");
    const temp = (n) => { const t = join(outside ? IMG : INAPP, n); copyFileSync(C, t); return t; };

    await item(3, async () => {
      await reset({ p: a }); const base = measure((await linked("tall")).file); check(3, "ครอปแบบปกติ วงกลมยังกลม (ตัวคุม)", round(base), say(base));
      await recrop(); await detail(); await nudge("top", "10", 25); await nudge("bottom", "-10", 25); await pxSave();
      const m = measure((await linked("tall")).file); check(3, "ครอปละเอียดเป็นสี่เหลี่ยมจัตุรัส วงกลมยังกลม ปกไม่ถูกยืด", round(m), say(m)); check(3, "ปกได้สัดส่วนตามกรอบที่ลาก", Math.abs(m.w / m.h - 1) < 0.01, say(m));
      // เปิดหน้าครอปปกติอีกครั้ง กรอบต้องอยู่ที่เดิม ตัวอย่างไม่ยืด · เลือกแบบปกแล้วกลับเป็น 2 : 3
      await recrop(); const b1 = await cropBox(), pv = await js("(()=>{const r=document.querySelector('[data-previews] .pv').getBoundingClientRect();return r.width/r.height})()");
      check(3, "เปิดครอปใหม่ กรอบจัตุรัสเดิมยังอยู่ ตัวอย่างเป็นจัตุรัส", Math.abs(b1.r - 1) < 0.03 && Math.abs(b1.y - 0.1667) < 0.02 && Math.abs(pv - 1) < 0.03, { ...b1, ตัวอย่าง: +pv.toFixed(3) });
      await btn("ตัดขอบ 2 : 3"); await sleep(400); const b2 = await cropBox(); check(3, "เลือกตัดให้พอดี กรอบกลับเป็น 2 : 3", Math.abs(b2.r - 2 / 3) < 0.02, b2); await esc();
      await reset(null, { p: k, g: { x: 0, y: 0.0833, w: 1, h: 0.8333 } }); await recrop(); await detail(); await nudge("left", "10", 60); await pxSave(); const w = measure((await linked("wide")).file);
      check(3, "ปกนอนครอปละเอียดไม่ใช่ 16 : 9 วงกลมยังกลม", round(w) && w.w > w.h, say(w));
    });
    await item(4, async () => {
      await reset({ p: b, g: { rotate: 90 } }); await change(a); await detail(); await pxSave();
      const l = await linked("tall"), m = measure(l.file); check(4, "เปลี่ยนรูปแล้วครอปละเอียด ไม่หมุนตามรูปเก่า", l.geo?.rotate === 0 && round(m), `หมุน ${l.geo?.rotate} ${say(m)}`);
      // หมุนขวาแล้วพลิกในหน้าครอปปกติ ต่อด้วยครอปละเอียดเต็มรูป จุดกลางวงกลมต้องอยู่ตรงที่เห็น
      for (const [name, press, x, y] of [["หมุนขวา", ["หมุนขวา"], 0.6875, 0.25], ["หมุนขวาแล้วพลิก", ["หมุนขวา", "พลิกซ้ายขวา"], 0.3125, 0.25]]) {
        await reset({ p: a }); await change(d); for (const t of press) { await btn(t); await sleep(250); } await detail();
        const st = await js("document.querySelector('[data-pxc-stat]').textContent"); await btn("เต็มสูง"); await btn("ชิดขวา"); await nudge("left", "-10", 60); await pxSave();
        const q = measure((await linked("tall")).file); check(4, `${name}แล้วครอปละเอียด ได้ตามที่หมุนไว้`, round(q) && Math.abs(q.x - x) < 0.02 && Math.abs(q.y - y) < 0.02, `${say(q)} กลาง ${q.x.toFixed(3)} ${q.y.toFixed(3)} · ${st.slice(0, 30)}`);
      }
    });
    await item(5, async () => {
      await reset({ p: a }); const t = temp("หาย5.png"); await change(t); await detail(); rmSync(t); await pxSave();
      check(5, "บันทึกครอปละเอียดไม่สำเร็จ หน้าครอปยังอยู่ให้ลองใหม่", await js("!!document.querySelector('[data-pxc]')"), (await toasts()).join(" / "));
      // รูปกลับมาแล้วกดบันทึกอีกครั้ง ต้องสำเร็จโดยไม่ต้องลากใหม่
      copyFileSync(C, t); if (await js("!!document.querySelector('[data-pxc]')")) await pxSave(); const l5 = await linked("tall"); check(5, "กดบันทึกซ้ำหลังรูปกลับมา สำเร็จและหน้าครอปปิด", l5.source === t && !(await js("!!document.querySelector('[data-pxc]')")), l5.source.split("\\").pop()); await esc();
    });
    await item(6, async () => {
      await reset({ p: a }, { p: b }); const w0 = await linked("wide"); await change(k); await detail(); await pxSave(); const w1 = await linked("wide"), t1 = await linked("tall");
      check(6, "เปลี่ยนปกตั้งแล้วปกตั้งเป็นรูปใหม่ (ตัวคุม)", t1.source === k, t1.source.split("\\").pop());
      check(6, "เปลี่ยนปกตั้งด้วยรูปแนวนอน ปกนอนยังเป็นรูปเดิม", w1?.source === w0.source, `${w0.source.split("\\").pop()} → ${w1?.source.split("\\").pop()}`);
    });
    await item(7, async () => {
      await reset({ p: a }); await inv("link_open_row", { id }); await js("location.reload()").catch(() => {}); await sleep(2500);
      const g0 = JSON.stringify((await row()).tall.geo); await nav("จับคู่ปก"); await sleep(900); const sel = `document.querySelector('[data-link-row="${id}"]')`;
      if (!(await wait(sel))) throw new Error("ตารางไม่มีแถวของหนังทดสอบ");
      const t = temp("หาย7.png"); await js(`window.__pickImage=${JSON.stringify(t)}`); await js(`${sel}.querySelector('[data-link-change]').click()`); await wait("document.querySelector('[data-crop] .cropbox')"); await js("window.__pickImage=undefined"); await sleep(1500);
      // หน้าครอปทำรูปเสร็จก่อน แล้วไฟล์หายตอนผูก
      await clearToasts(); rmSync(t, { force: true }); await js("document.querySelector('[data-use]').click()"); await sleep(2500); const t7 = await toasts(); check(7, "ผูกรูปไม่ผ่าน ขึ้นข้อความข้อเดียว ไม่สั่งครอปต่อ", t7.length === 1 && t7[0].includes("ใช้รูปนี้ไม่ได้"), t7.join(" / ") || "เงียบ");
      const r = await row(); check(7, "รูปใหม่ใช้ไม่ได้ ค่าครอปของรูปเดิมไม่เปลี่ยน", r.tall.path !== t && JSON.stringify(r.tall.geo) === g0, `กว้าง ${r.tall.geo?.w}`); await esc();
    });
    await item(8, async () => {
      await reset({ p: a }); await recrop(); await sleep(800); await inv("link_row_update", { id, patch: { skip: true } }); await clearToasts(); // แถวหายระหว่างเปิดหน้าครอป
      await js("document.querySelector('[data-use]').click()"); await sleep(2200);
      const t = await toasts(), e = await js("document.querySelector('[data-use-err]')?.textContent ?? ''"); check(8, "กดใช้ค่านี้แล้วพัง มีข้อความบอก", t.length > 0 || !!e, [...t, e].filter(Boolean).join(" / ") || "เงียบ"); await esc();
    });
    await item(9, async () => {
      await reset({ p: k, g: { x: 0.05, y: 0.1, w: 0.3, h: 0.6667 } }); await inv("link_open_row", { id });
      await inv("link_set_crop", { id, orient: "wide", geo: G({ x: 0.1, y: 0.3, w: 0.6, h: 0.5, aspect: "wide" }), format: null, quality: null });
      const box = () => js("(()=>{const b=document.querySelector('[data-crop] .cropbox').getBoundingClientRect(),i=document.querySelector('[data-crop] .stage img').getBoundingClientRect();return {x:+((b.x-i.x)/i.width).toFixed(3),w:+(b.width/i.width).toFixed(3)}})()");
      const near = (p, x, w) => Math.abs(p.x - x) < 0.02 && Math.abs(p.w - w) < 0.02;
      await recrop(); const t = await box(); check(9, "เปิดมาได้ค่าครอปปกตั้งที่เก็บไว้ (ตัวคุม)", near(t, 0.05, 0.3), t);
      await btn("ปกนอน 16"); await sleep(1500); const w = await box(); check(9, "สลับไปปกนอน ได้ค่าครอปปกนอนที่เก็บไว้ ซ้าย 0.1 กว้าง 0.6", near(w, 0.1, 0.6), w); await esc();
    });
    await item(10, async () => {
      const s = (await inv("get_settings")).settings, f = s.posterFormat === "png" ? "jpg" : "png"; await reset({ p: a, f, q: 55 }); await recrop();
      const on = await js("[...document.querySelectorAll('.dlg .seg button')].filter((x)=>/^(JPG|PNG)$/.test(x.textContent.trim())&&(x.classList.contains('on')||x.getAttribute('aria-pressed')==='true')).map((x)=>x.textContent.trim())");
      check(10, `ปกเก็บเป็น ${f.toUpperCase()} เปิดครอปใหม่ยังเลือก ${f.toUpperCase()}`, on.join() === f.toUpperCase(), on.join() || "ไม่มีปุ่มที่เลือก"); await esc();
    });
    await item(28, async () => {
      // ใส่รายการปกทดสอบในทะเบียนปก จบแล้วเอาออก · เริ่มจากสภาพเดิมก่อนแก้ คือกรอบปกหน้าแบบตัดให้พอดี พร้อมปกนอนอีกรูป
      const j = use(J), CODE = "AUDIT684-028", file = join(appDir, "jav_covers", "covers.json"), had = existsSync(file), edit = (f, fn) => { if (!existsSync(f)) return; const o = JSON.parse(readFileSync(f, "utf8")); fn(o); writeFileSync(f, JSON.stringify(o)); };
      const rec = async () => (await inv("jav_cover_list")).find((x) => x.code === CODE), ratio = (m) => m.w / m.h, pic = (l) => l.file ?? l.thumb;
      try {
        await reset({ p: j, g: { x: 0.526, w: 0.474 } }, { p: b, g: { x: 0.1, y: 0.1, w: 0.6, h: 0.5019 } }); const w0 = await linked("wide");
        mkdirSync(dirname(file), { recursive: true }); if (!had) writeFileSync(file, "{}");
        edit(file, (o) => { o[CODE] = { code: CODE, movieId: id, movieIds: [id], digital: j, dvd: null, chosen: "digital", x: 0.526, w: 0.474, method: "spine", confident: true, confirmed: true, linked: true, note: "", at: 0 }; });
        const l0 = await linked("tall"), m0 = measure(pic(l0)); check(28, "ปกที่ทำไว้ก่อนแก้ ถูกบีบจริงและโปรแกรมรู้ (ตัวคุม)", !round(m0) && (await rec())?.squeezed === true, say(m0));
        await inv("jav_cover_link", { code: CODE }); const l = await linked("tall"), m = measure(pic(l)), w1 = await linked("wide");
        check(28, "กดแก้แล้ว วงกลมกลม ได้สัดส่วนปกดีวีดี 0.705", round(m) && Math.abs(ratio(m) - 0.705) < 0.003 && Math.abs(m.x - 0.5) < 0.02, say(m)); check(28, "ไม่ขึ้นว่าถูกบีบแล้ว", (await rec())?.squeezed === false);
        check(28, "ที่เก็บปกคงแบบเดิมของเรื่อง", l.store === l0.store && !!l.file === !!l0.file, `${l0.store} → ${l.store}`); check(28, "ปกนอนของเรื่องยังเป็นรูปเดิม กรอบที่ครอปไว้เดิม", w1?.source === w0.source && w0.geo?.w === 0.6 && JSON.stringify(w1.geo) === JSON.stringify(w0.geo), `กว้าง ${w0.geo?.w} → ${w1?.geo?.w}`);
        await recrop(); const o1 = await cropBox(); check(28, "เปิดครอปใหม่ได้กรอบสัดส่วนจริง", Math.abs(o1.r - 0.705) < 0.01, o1);
        await btn("ตัดขอบ 2 : 3"); await sleep(400); await js("document.querySelector('[data-use]').click()"); await sleep(2000); await inv("link_confirm", { which: id }); await sleep(400);
        const m2 = measure(pic(await linked("tall"))); check(28, "เลือกตัดขอบ 2 : 3 เอง ได้ 2 : 3 วงกลมยังกลม ไม่ถูกบีบ", round(m2) && Math.abs(ratio(m2) - 2 / 3) < 0.003 && (await rec())?.squeezed === false, say(m2)); await esc();
        // เติมขอบกับตามรูปเดิมที่เลือกจากหน้าตั้งค่า ต้องใช้ตามที่เลือก (BUGS ข้อ 694.2)
        for (const [mode, name, want] of [["pad", "เติมขอบ", 2 / 3], ["original", "ตามรูปเดิม", 1600 / 1076]]) {
          await inv("jav_cover_update", { code: CODE, patch: { chosen: null, x: null, w: null, confirmed: true, geo: G({ mode }) } }); await inv("jav_cover_link", { code: CODE });
          const t = await linked("tall"), q = measure(pic(t)); check(28, `เลือก${name}แล้วจับคู่ ได้ตามที่เลือก ภาพไม่ถูกบีบ`, t.geo?.mode === mode && Math.abs(ratio(q) - want) < 0.005 && (mode === "pad" || round(q)), `${t.geo?.mode} ${say(q)}`);
        }
        // ปกนอนที่โปรแกรมทำให้เอง ต้องเป็นปกกางเต็มใบ ไม่ตัดบนล่างลง 16 : 9 (BUGS ข้อ 694.7)
        await inv("jav_cover_update", { code: CODE, patch: { chosen: null, x: null, w: null, confirmed: true, geo: G({ mode: "free", x: 0.526, w: 0.474 }) } }); await reset({ p: j, g: { mode: "free", x: 0.526, w: 0.474 } });
        const c0 = await linked("wide"), q0 = c0 && measure(pic(c0)); check(28, "ปกนอนที่ทำไว้ก่อนแก้ โดนตัดบนล่างและโปรแกรมรู้ (ตัวคุม)", !!q0 && Math.abs(ratio(q0) - 16 / 9) < 0.01 && (await rec())?.squeezed === true, q0 ? say(q0) : "ไม่มีปกนอน");
        await inv("jav_cover_link", { code: CODE }); const q1 = measure(pic(await linked("wide"))); check(28, "กดแก้แล้ว ปกนอนเห็นปกกางเต็มใบ วงกลมกลม", round(q1) && Math.abs(ratio(q1) - 1600 / 1076) < 0.005 && (await rec())?.squeezed === false, say(q1));
      } finally { for (const f of [file, `${file}.bak`]) edit(f, (o) => { delete o[CODE]; }); }
    });
  }

  const open = (path, t0) => tryInv("mpv_watch_open", { movie: path, t0, subs: [], aid: null, sid: null, x: 0, y: 0, w: 1, h: 1, volume: 0, play: false, prefs: null });
  await item(16, async () => {
    // ตารางเฟรมยังไม่มีตอนเปิด เหมือนเปิดครั้งแรก · เทียบกับการกระโดดแบบตรงเฟรมไปเวลาเดียวกัน
    const ms = 9400; await esc(); await nav("ดูหนัง"); await sleep(400);
    await js(`window.__watchOpen(${JSON.stringify(LATE)}, null, ${ms}, false)`); if (!(await wait("window.__watch().table", 20000))) throw new Error("อ่านตารางเฟรมไม่ได้"); await sleep(1800);
    const at = (await inv("mpv_state")).t, t = await js("(()=>{const t=window.__watch().table;return {base:t.base,start:t.start,fps:t.fps}})()");
    await inv("mpv_watch_seek", { t: ms / 1000 + t.base / 1000 - t.start, exact: true }); await sleep(800); const exact = (await inv("mpv_state")).t;
    const off = Math.round((at - exact) * t.fps); check(16, "ไฟล์ทดสอบภาพเริ่มช้ากว่าเสียง (ตัวคุม)", t.base / 1000 - t.start > 0.03, t); check(16, "เปิดดูหนังตรงเฟรมที่สั่ง", off === 0, `เปิดได้ ${at} ตรงเฟรมคือ ${exact} คลาด ${off} เฟรม`);
    await js("document.querySelector('[data-wclose]')?.click()"); await sleep(600);
  });
  await item(25, async () => {
    const s = await open(CROP, 1); check(25, "หนังชื่อสั้นเปิดได้ (ตัวคุม)", s.ok, s.e ?? ""); await inv("mpv_stop", { unload: true });
    const t = Date.now(), l = await open(LONG, 1); check(25, `หนังที่อยู่ยาว ${LONG.length} ตัวอักษรเปิดดูได้`, l.ok, `${((Date.now() - t) / 1000).toFixed(1)} วินาที ${l.e ?? ""}`); await inv("mpv_stop", { unload: true });
  });
  await item(26, async () => {
    const s = await tryInv("merge_inspect", { path: CROP }); check(26, "หนังชื่อสั้นเปิดในหน้าเสียงและซับได้ (ตัวคุม)", s.ok, s.e ?? "");
    const l = await tryInv("merge_inspect", { path: LONG }); check(26, `หนังที่อยู่ยาว ${LONG.length} ตัวอักษรเปิดในหน้าเสียงและซับได้`, l.ok, l.e ?? "");
  });
} catch (e) {
  check("-", "ตัวตรวจทำได้จนจบ", false, String(e).slice(0, 300));
} finally {
  /* ---------------------------------------------------------------- คืนของ */
  await esc().catch(() => {}); await js("window.__pickImage=undefined").catch(() => {}); await tryInv("mpv_stop", { unload: true }).catch(() => {});
  if (id) { await tryInv("link_remove", { id }).catch(() => {}); await tryInv("link_row_update", { id, patch: { skip: true } }).catch(() => {}); }
  await inv("set_settings", { patch: { folders: folders0, coverOrient: orient0 } }).catch((e) => console.log("🔴 คืนรายชื่อโฟลเดอร์หนังไม่ได้ ต้องเอา", MOV, "ออกเองในหน้าตั้งค่า", String(e)));
  await js("location.reload()").catch(() => {}); await sleep(2500); await tryInv("scan_library", {}).catch(() => {}); await scanned().catch(() => {});
  const left = await inv("get_library").then((l) => l.movies.filter((m) => m.path.startsWith(MOV)).length, () => -1);
  rmSync(INAPP, { recursive: true, force: true }); try { rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* ไฟล์ยังถูกเปิด */ }
  console.log(`คืนของ หนังทดสอบค้างในคลัง ${left} · ไฟล์ทดสอบ${existsSync(DIR) ? "ยังค้าง " + DIR : "ลบแล้ว"}`);
}
const bad = results.filter((r) => !r.ok);
console.log(`\nผ่าน ${results.length - bad.length} ตก ${bad.length}${bad.length ? `  ข้อที่ตก ${[...new Set(bad.map((r) => r.no))].join(" ")}` : ""}`);
process.exit(bad.length ? 1 : 0);
