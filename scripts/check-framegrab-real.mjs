// ตัวตรวจหน้าดูหนังกับหน้าเฟรมในโปรแกรมจริง (BUGS ข้อ 170.2 กับ 170.8 ส่วนที่ทำเองได้ · ตัวตรวจ check-framegrab ใช้ระบบจำลอง ตัวนี้ใช้ mpv ffmpeg libheif ของจริง)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-framegrab-real.mjs
// ทำงานกับสำเนาหนังทดสอบใน D:\dev\tmp\ชั้นเทสเฟรม ภาพที่บันทึกลงโฟลเดอร์ frames ข้างสำเนา ลบทั้งโฟลเดอร์ตอนเริ่ม
// ความดังของหน้าดูหนังตั้งศูนย์ก่อนเปิด ไม่มีเสียงออกลำโพงรบกวนคนที่ใช้คอม · ไม่กดปุ่มเต็มจอ ไม่แตะคลิปบอร์ด
import { mkdirSync, copyFileSync, rmSync, readFileSync, existsSync, statSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ";
const DIR = "D:/dev/tmp/ชั้นเทสเฟรม";
const M = `${DIR}/ฉากตัด (2025).mkv`;
// ที่อยู่แบบ Windows อย่างที่ชั้นวาง ลากไฟล์ และกล่องเลือกไฟล์ส่งจริง (ตัวเปิดของ mpv เทียบที่อยู่ที่ mpv รายงานแบบตรงตัว ส่งแบบทับไปข้างหน้าแล้วค้างจนหมดเวลา)
const MW = M.split("/").join("\\");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync(`${SRC}/ฉากตัด (2025).mkv`, M);
copyFileSync(`${SRC}/ฉากตัด (2025).th.ass`, `${DIR}/ฉากตัด (2025).th.ass`);

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name);
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const magic = (p) => {
  const b = readFileSync(p).subarray(0, 16);
  const s = b.toString("latin1");
  if (b[0] === 0x89 && s.slice(1, 4) === "PNG") return "png";
  if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "webp";
  if (s.slice(4, 8) === "ftyp" && /heic|heix|mif1|msf1/.test(s.slice(8, 12))) return "heic";
  if (s.startsWith("II*\0") || s.startsWith("MM\0*")) return "tiff";
  return "?" + b.toString("hex", 0, 12);
};

// ความดังศูนย์แล้วโหลดหน้าใหม่ ค่านี้อ่านตอนเริ่มโปรแกรม
await c.evaluate(
  `localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`,
);
await sleep(2500);
await waitFor(() => !!document.querySelector("[data-navbar]"));

// ---------- 170.2 ② หน้าดูหนังเล่นจริงด้วย mpv ----------
await nav("ดูหนัง");
await sleep(400);
await ev((m) => window.__watchOpen(m, null, 2000), MW);
await waitFor(() => {
  const b = document.querySelector("[data-wplay]");
  return !!b && b.getAttribute("aria-disabled") !== "true";
}, 30000);
check(
  "170.2 ② เปิดหนังในหน้าดูหนัง อ่านเวลาของเฟรมเสร็จ",
  await waitFor(() => window.__watch().load === "ok", 30000),
  JSON.stringify(await ev(() => ({ l: window.__watch().load, e: window.__watch().err }))),
);
await sleep(800);
check(
  "170.2 ② ความดังเป็นศูนย์ระหว่างเทส",
  await ev(() => window.__watch().volume === 0),
  String(await ev(() => window.__watch().volume)),
);
const p0 = await ev(() => window.__watch().posMs);
await c.click("[data-wplay]");
await sleep(2500);
const w1 = await ev(() => ({
  playing: window.__watch().playing,
  pos: window.__watch().posMs,
  err: window.__watch().mpvErr,
}));
check(
  "170.2 ② กดเล่นแล้ว mpv เล่นจริง เวลาเดิน",
  w1.playing && w1.pos - p0 > 1200 && !w1.err,
  JSON.stringify({ p0, ...w1 }),
);
await c.click("[data-wplay]");
await sleep(600);
const w2 = await ev(() => ({ playing: window.__watch().playing, pos: window.__watch().posMs }));
await sleep(600);
const w2b = await ev(() => window.__watch().posMs);
check("170.2 ② กดหยุดแล้วเวลาไม่เดินต่อ", !w2.playing && Math.abs(w2b - w2.pos) < 60, JSON.stringify({ ...w2, after: w2b }));
await c.click("[data-wstep='1']");
await sleep(700);
const w3 = await ev(() => window.__watch().posMs);
check("170.2 ② เดินหน้าทีละเฟรมได้หนึ่งเฟรม (ราว 41.7 ms ที่ 24 fps)", w3 - w2b > 30 && w3 - w2b < 60, `${w2b} → ${w3}`);

// ---------- 170.2 ③ เมนูคลิกขวาบนภาพ mpv เห็นภาพนิ่งแทนกรอบดำ ----------
const wb = await c.box("[data-wbox]");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: wb.x,
  y: wb.y,
  button: "right",
  buttons: 2,
  clickCount: 1,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: wb.x,
  y: wb.y,
  button: "right",
  buttons: 0,
  clickCount: 1,
});
await sleep(900);
const s3 = await ev(() => ({
  menu: !!document.querySelector("[data-watchmenu]"),
  still: !!document.querySelector("[data-mpvstill='1']"),
  img: (() => {
    const i = document.querySelector("[data-mpvstill='1'] img, img[data-mpvstill='1']");
    return i ? i.naturalWidth : -1;
  })(),
}));
// เมนูลอยบนหนังผ่านช่องที่เจาะในภาพของ mpv หนังเล่นต่อรอบ ๆ ไม่ขึ้นภาพนิ่งแทนแล้ว (useMpvFollow.ts)
check("170.2 ③ คลิกขวาบนภาพ ขึ้นเมนู หนังยังอยู่ ไม่ถูกแทนด้วยภาพนิ่ง", s3.menu && !s3.still, JSON.stringify(s3));
await c.key("Escape");
await sleep(700);
check(
  "170.2 ③ ปิดเมนูแล้วภาพนิ่งหาย ภาพ mpv กลับมา",
  await ev(() => !document.querySelector("[data-watchmenu]") && !document.querySelector("[data-mpvstill='1']")),
);

// ---------- 170.2 ④ สลับไปหน้าแก้ซับแล้วกลับมา เปิดที่ตำแหน่งเดิม ----------
const before = await ev(() => window.__watch().posMs);
await nav("ซับไตเติล");
await sleep(1200);
await nav("ดูหนัง");
await sleep(2500);
const after = await ev(() => ({
  pos: window.__watch().posMs,
  movie: window.__watch().movie,
  load: window.__watch().load,
}));
check(
  "170.2 ④ กลับมาหน้าดูหนัง หนังเรื่องเดิมที่ตำแหน่งเดิม",
  after.movie === MW && Math.abs(after.pos - before) < 100,
  JSON.stringify({ before, ...after }),
);

// ---------- 170.2 ⑤ หน้าเฟรม แตกภาพเล็ก 120 ภาพ ภาพขยายเป็น PNG ขนาดเต็ม ----------
await c.click("[data-wgrab]");
await sleep(1500);
const dlg = await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 8000);
check("170.2 ⑤ กดแยกเฟรมขึ้นหน้าต่างเลือกช่วง", dlg);
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
await setIn("[data-range-a]", "0:05");
await setIn("[data-range-b]", "0:10");
await sleep(300);
const t0 = Date.now();
await c.click("[data-rangego]");
await sleep(500);
await waitFor(() => !window.__grab().thumbBusy && Object.keys(window.__grab().thumbs).length > 0, 60000);
const g1 = await ev(() => ({
  n: Object.keys(window.__grab().thumbs).length,
  err: window.__grab().thumbErr,
  range: window.__grab().range,
  div: window.__grab().div,
}));
check("170.2 ⑤ แตกภาพเล็กช่วง 5 วินาทีได้ 120 ภาพ (24 fps หาร 1)", g1.n === 120 && !g1.err, JSON.stringify(g1));
console.log(`   เวลาแตกภาพเล็ก 120 ภาพ ${((Date.now() - t0) / 1000).toFixed(1)} วินาที`);
const keys = await ev(() =>
  Object.keys(window.__grab().thumbs)
    .map(Number)
    .sort((a, b) => a - b),
);
await ev((n) => window.__setGrab({ view: n }), keys[48]);
const big = await waitFor(() => {
  const i = document.querySelector("[data-gvimg]");
  return !!i && i.complete && i.naturalWidth === 640;
}, 30000);
const vi = await ev(() => {
  const i = document.querySelector("[data-gvimg]");
  return i ? { w: i.naturalWidth, h: i.naturalHeight, src: i.src.slice(0, 40) } : null;
});
check("170.2 ⑤ ภาพขยายขึ้นขนาดเต็ม 640 × 360", big && vi && vi.w === 640 && vi.h === 360, JSON.stringify(vi));

// ---------- 170.2 ⑥ กับ 170.8 ⑥ ⑦ บันทึกห้าชนิด ชนิดไฟล์จริง ไม่บันทึกซ้ำ ----------
const pick = async (label) => {
  await c.click("[data-gview] [data-gfmt] .dd");
  await sleep(300);
  await ev(
    (l) =>
      [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith(l))?.click(),
    label,
  );
  await sleep(500);
};
const saveNow = async () => {
  await ev(() => {
    window.__lastGrabSave = null;
  });
  await c.click("[data-gvsave]");
  await waitFor(() => !!window.__lastGrabSave, 30000);
  return ev(() => window.__lastGrabSave?.[0]);
};
const fmts = [
  ["PNG", "png"],
  ["JPG", "jpg"],
  ["WebP", "webp"],
  ["HEIC", "heic"],
  ["TIFF", "tiff"],
];
for (let i = 0; i < fmts.length; i++) {
  const [label, kind] = fmts[i];
  await ev((n) => window.__setGrab({ view: n }), keys[10 + i * 8]);
  await waitFor(() => {
    const im = document.querySelector("[data-gvimg]");
    return !!im && im.complete && im.naturalWidth > 0;
  }, 30000);
  await pick(label);
  const o = await saveNow();
  const ok = o && o.status === "saved" && o.path && existsSync(o.path);
  check(
    `170.2 ⑥ บันทึก ${label} ได้ไฟล์จริง ชนิดตรง (${kind})`,
    ok && magic(o.path) === kind,
    JSON.stringify(o) + (ok ? " ชนิด " + magic(o.path) : ""),
  );
  if (i === 0) {
    const again = await saveNow();
    check("170.2 ⑥ เฟรมเดิมกดบันทึกซ้ำ บอกว่าบันทึกไว้แล้ว ไม่เขียนซ้ำ", again && again.status === "exists", JSON.stringify(again));
    check(
      "170.2 ⑥ ภาพลงโฟลเดอร์ <ชื่อหนัง> frames ข้างหนัง",
      ok && o.path.replace(/\\/g, "/").includes(`${DIR}/ฉากตัด (2025) frames/`),
      o?.path,
    );
  }
}
// JPG คุณภาพ 50 กับ 100
await pick("JPG");
const setQ = async (q) => {
  await c.click("[data-gview] [data-gqual] [role=slider]");
  await c.key(q === 100 ? "End" : "Home");
  await sleep(200);
  const cur = await ev(() =>
    Number(document.querySelector("[data-gview] [data-gqual] [role=slider]")?.getAttribute("aria-valuenow")),
  );
  return cur;
};
const qs = {};
for (const [q, idx] of [
  [100, 60],
  [1, 62],
]) {
  const cur = await setQ(q);
  await sleep(600);
  await ev((n) => window.__setGrab({ view: n }), keys[idx]);
  await waitFor(() => {
    const im = document.querySelector("[data-gvimg]");
    return !!im && im.complete && im.naturalWidth > 0;
  }, 30000);
  const o = await saveNow();
  qs[cur] = o?.path && existsSync(o.path) ? statSync(o.path).size : -1;
}
const qk = Object.keys(qs)
  .map(Number)
  .sort((a, b) => a - b);
check(
  "170.8 ⑦ แถบเลื่อนคุณภาพ JPG ค่าต่ำได้ไฟล์เล็กกว่าค่าสูงจริง",
  qk.length === 2 && qs[qk[0]] > 0 && qs[qk[0]] < qs[qk[1]],
  JSON.stringify(qs),
);
await pick("PNG");

console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
