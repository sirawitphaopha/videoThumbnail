// part-1 · ส่วนหนึ่งของ check-range-cover-likes.mjs บรรทัด 1 ถึง 269 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อ 189 หน้าต่างโหมดพัฒนาขาวเพราะอัปเดตโค้ดสดตอนจำนวน hook เปลี่ยน ตรวจอัตโนมัติไม่ได้ ตัวที่ติดตั้งไม่มีการอัปเดตโค้ดสด · ข้อตรวจจึงรอให้ตัวแปลงทำงานก่อน แล้วเทียบว่าหัวใจทุกจุดออกมาสีเดียวกัน เป็นโทนแดงชมพู ทึบ · ชั้นวาง → แยกเฟรม · กดหัวใจที่ภาพของจุดที่เลือก · แถบสีอ่านภาพตัวอย่างทั้งเรื่อง (BUGS ข้อ 203.64)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(new globalThis.URL("../check-range-cover-likes.mjs", import.meta.url).href);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-12-04/ตัวตรวจ183-190";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FPS = 24,
  KEY_EVERY = 96,
  DUR_MS = 150_000; // ตารางเวลาเฟรมของระบบจำลอง (vid_table ใน theme-live-app.html)
// หัวใจที่กดแล้ววาดด้วย LIKE_PINK #c2304f (src/components/icons.tsx) แล้วตัวแปลงโทน (src/lib/tones.ts) เขียนสีใหม่ตามโทนหลังวาด 60 มิลลิวินาที
// ข้อตรวจจึงรอให้ตัวแปลงทำงานก่อน แล้วเทียบว่าหัวใจทุกจุดออกมาสีเดียวกัน เป็นโทนแดงชมพู ทึบ
const pinkish = (c) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c ?? "");
  if (!m) return false;
  const [r, g, bl] = m.slice(1).map((h) => parseInt(h, 16));
  return r > g + 60 && r > bl + 20;
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL);
await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
await p.waitForTimeout(2200);
// ดักทุกคำสั่งที่หน้าเรียก จดชื่อกับค่า · หน่วงคำสั่งที่ตั้งใน __delay · คำสั่งจับคู่ปกที่หน้าจำลองไม่มี ตอบสำเร็จ
await p.evaluate(() => {
  const ti = window.__TAURI_INTERNALS__,
    orig = ti.invoke.bind(ti);
  window.__log = [];
  window.__delay = {};
  window.__fxOver = {
    ...window.__fxOver,
    link_pair: () => ({}),
    link_set_crop: () => ({}),
    link_confirm: () => ({ done: 1, failed: 0, stopped: false, notes: [], reply: {} }),
  };
  ti.invoke = async (cmd, args) => {
    window.__log.push({ cmd, args: structuredClone(args ?? {}) });
    const d = window.__delay[cmd];
    if (d) await new Promise((r) => setTimeout(r, d));
    return orig(cmd, args);
  };
});
const log = (cmd) => p.evaluate((c) => window.__log.filter((x) => x.cmd === c), cmd);
const clearLog = () =>
  p.evaluate(() => {
    window.__log = [];
  });
const navOn = () => p.evaluate(() => document.querySelector("[data-navbar] .nav.on .navtxt")?.textContent.trim() ?? "");
const until = async (fn, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(120);
  }
  return null;
};
const box = (h) =>
  h?.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { t: Math.round(r.top), h: Math.round(r.height), l: Math.round(r.left), w: Math.round(r.width) };
  });

// ---------- ชั้นวาง → แยกเฟรม ----------
const lib = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
const mv = lib.movies.find((m) => m.name.includes("ดาวเหนือ"));
check("ระบบจำลองมีหนังดาวเหนือ (2023) บนชั้นวาง", !!mv, mv?.id);
await p.evaluate(() => [...document.querySelectorAll(".book")].find((x) => x.textContent.includes("ดาวเหนือ"))?.click());
await until(() => p.$("[data-detail-grab]"));
await p.evaluate(() => {
  window.__delay.vid_table = 2500;
});
await p.click("[data-detail-grab]");
await sleep(500);
const skel = await p.$("[data-rangeskel]");
const gload = await p.$("[data-gload]");
check("184.1 เปิดแยกเฟรมจากชั้นวางตอนเวลาเฟรมยังอ่านไม่เสร็จ ขึ้นโครงจางของหน้าเลือกช่วงทันที", !!skel);
check("184.1 ไม่มีบรรทัดกำลังอ่านเวลาของทุกเฟรมซ้ำเหนือโครงจาง", !gload);
const skelParts = skel
  ? {
      band: await box(await p.$("[data-rangeskel] .grd-skelband")),
      row: await box(await p.$("[data-rangeskel] .grd-row")),
      foot: await box(await p.$("[data-rangeskel] .grd-foot")),
      text: await p.$eval("[data-rangeskel] .grd-foot", (e) => e.textContent.trim()).catch(() => ""),
    }
  : null;
check(
  "184 โครงจางมีภาพกลาง เส้นเวลาสองเส้น ช่องเวลาเริ่ม เวลาจบ ความยาว และคำว่ากำลังอ่านเวลาของทุกเฟรมในแถวล่าง",
  !!skelParts &&
    skelParts.band?.h > 100 &&
    (await p.$$("[data-rangeskel] .grd-skeltl")).length === 2 &&
    (await p.$$eval("[data-rangeskel] .grd-f > span:first-child", (l) => l.map((x) => x.textContent))).join() ===
      "เวลาเริ่ม,เวลาจบ,ความยาว" &&
    /กำลังอ่านเวลาของทุกเฟรม/.test(skelParts.text),
  JSON.stringify(skelParts),
);
if (SHOTS && skel) await p.screenshot({ path: `${OUT}/1-โครงจาง.png` });
const realDlg = await until(
  () =>
    p
      .evaluateHandle(
        () => [...document.querySelectorAll("[data-rangedlg]")].find((e) => !e.closest("[data-rangeskel]")) ?? null,
      )
      .then((h) => h.asElement()),
  10000,
);
check("184 อ่านเวลาเฟรมเสร็จแล้วโครงจางหายเป็นหน้าเลือกช่วงจริง", !!realDlg && !(await p.$("[data-rangeskel]")));
await p.evaluate(() => {
  window.__delay.vid_table = 0;
});
if (realDlg && skelParts) {
  const real = {
    band: await box(await realDlg.$(".wtl-band")),
    row: await box(await realDlg.$(".grd-row")),
    foot: await box(await realDlg.$(".grd-foot")),
  };
  const near = (a, c) => !!a && !!c && Math.abs(a.h - c.h) <= 2 && Math.abs(a.t - c.t) <= 2;
  check(
    "184 โครงจางสูงและอยู่ตำแหน่งเดียวกับหน้าจริงทุกชิ้น (ห่างไม่เกิน 2 จุด) ข้อมูลมาแล้วหน้าไม่กระโดด",
    near(skelParts.band, real.band) && near(skelParts.row, real.row) && near(skelParts.foot, real.foot),
    JSON.stringify({ skel: skelParts, real }),
  );
}

// ---------- กดหัวใจที่ภาพของจุดที่เลือก ----------
await until(() => p.$("[data-rangedlg] [data-wtlrest] img"));
const restN = async () =>
  Number(
    (await p.$eval("[data-wtlrest] [data-rest-label]", (e) => e.textContent).catch(() => ""))
      .match(/เฟรม ([\d,]+)/)?.[1]
      .replace(/,/g, "") ?? NaN,
  );
const n0 = await restN();
const openRestMenu = async () => {
  const r = await box(await p.$("[data-rangedlg] [data-wtlrest] img"));
  await p.mouse.click(r.l + r.w / 2, r.t + 20, { button: "right" });
  const m = await until(() => p.$("[data-rangepeekmenu]"));
  await sleep(300); // รอตัวแปลงโทน
  return m;
};
const likeItem = async () =>
  p
    .$eval('[data-rangepeekmenu] [data-mm="like"]', (e) => {
      const path = e.querySelector("svg path");
      return {
        text: e.textContent.trim(),
        fill: path?.getAttribute("fill") ?? e.querySelector("svg")?.getAttribute("fill"),
        stroke: e.querySelector("svg")?.getAttribute("stroke"),
      };
    })
    .catch(() => null);
let menu = await openRestMenu();
let li = await likeItem();
check("188 คลิกขวาที่ภาพของจุดที่เลือกมีข้อกดหัวใจ", !!menu && !!li && /หัวใจ/.test(li.text), JSON.stringify(li));
if (li && /เลิกหัวใจ/.test(li.text)) {
  await p.click('[data-rangepeekmenu] [data-mm="like"]');
  await sleep(400);
  menu = await openRestMenu();
  li = await likeItem();
}
const order = await p.$$eval("[data-rangepeekmenu] [data-mm]", (l) => l.map((x) => x.getAttribute("data-mm")));
check(
  "188 ข้อหัวใจอยู่ก่อนข้อส่งไปเป็นปก",
  order.indexOf("like") >= 0 && order.indexOf("cover") > order.indexOf("like"),
  order.join(" "),
);
if (SHOTS) await p.screenshot({ path: `${OUT}/2-เมนูกดหัวใจ.png` });
await clearLog();
await p.click('[data-rangepeekmenu] [data-mm="like"]');
await sleep(500);
const likes = await log("set_frame_like");
check(
  "188 กดหัวใจแล้วจดเฟรมตรงภาพของจุดที่เลือก กับเรื่องเดียวกับบนชั้นวาง",
  likes.length === 1 && likes[0].args.id === mv?.id && likes[0].args.n === n0 && likes[0].args.on === true,
  JSON.stringify({ n0, call: likes.map((x) => x.args) }),
);
menu = await openRestMenu();
li = await likeItem();
check(
  "188.1 กดหัวใจแล้วข้อในเมนูเปลี่ยนเป็นเลิกหัวใจ หัวใจทึบสีชมพูแดง (ก่อนกดเป็นหัวใจโปร่งสีตัวหนังสือ)",
  !!li && /เลิกหัวใจ/.test(li.text) && li.fill === li.stroke && pinkish(li.fill),
  JSON.stringify(li),
);
const menuPink = li?.fill;
if (SHOTS) await p.screenshot({ path: `${OUT}/3-เมนูเลิกหัวใจ.png` });
await p.keyboard.press("Escape");
await sleep(300);
const want = Math.round((n0 * 1000) / FPS);
const lanes = await p.$$eval("[data-rangedlg] [data-wtl]", (ls) =>
  ls.map((l) =>
    [...l.querySelectorAll("[data-wtllike]")].map((x) => ({
      ms: Number(x.getAttribute("data-wtllike")),
      fill: x.querySelector("svg path")?.getAttribute("fill") ?? x.querySelector("svg")?.getAttribute("fill"),
    })),
  ),
);
check(
  "188.2 เส้นเวลาทั้งสองเส้นมีหัวใจตรงเฟรมที่กดหัวใจ สีชมพูแดงสีเดียวกับหัวใจในเมนู",
  lanes.length === 2 &&
    lanes.every((l) => l.some((x) => Math.abs(x.ms - want) <= 1 && x.fill === menuPink && pinkish(x.fill))),
  JSON.stringify({ want, menuPink, lanes }),
);
if (SHOTS) await p.screenshot({ path: `${OUT}/4-หัวใจบนเส้นเวลา.png` });

// ---------- แถบสีอ่านภาพตัวอย่างทั้งเรื่อง (BUGS ข้อ 203.64) ----------
// ป้อนความคืบหน้าเองผ่านช่องทางทดสอบ __trickSet · ถึง 30% ของเรื่อง แถบกว้าง 30% ของเส้น · ครบแล้วจางหายในไม่ถึง 1.5 วินาที · เส้นใกล้ช่วงที่เลือกไม่มีแถบนี้
const lmv = await p.evaluate(() => (document.querySelector("[data-rangedlg]") && window.__trickSet ? true : false));
const movPath = mv?.path;
await p.evaluate(
  ([m, d]) =>
    window.__trickSet(
      m,
      Array.from({ length: 30 }, (_, i) => Math.round((d * 0.3 * (i + 1)) / 30)),
      false,
    ),
  [movPath, DUR_MS],
);
await sleep(700);
const lb = await p.evaluate(() => {
  const ls = [...document.querySelectorAll("[data-rangedlg] [data-wtl]")];
  const l = ls[0].querySelector("[data-wtlload]"),
    t = ls[0].querySelector("[data-wtlbar]").getBoundingClientRect();
  return {
    n0: !!l,
    n1: !!ls[1]?.querySelector("[data-wtlload]"),
    frac: l ? Math.round((l.getBoundingClientRect().width / t.width) * 100) : null,
    op: l ? getComputedStyle(l).opacity : null,
  };
});
check(
  "203.64 อ่านภาพตัวอย่างถึง 30% ของเรื่อง แถบสีบนเส้นทั้งเรื่องกว้าง 30% เส้นใกล้ช่วงไม่มีแถบ",
  lmv && lb.n0 && !lb.n1 && Math.abs(lb.frac - 30) <= 2 && lb.op === "1",
  JSON.stringify(lb),
);
await p.evaluate(
  ([m, d]) =>
    window.__trickSet(
      m,
      Array.from({ length: 60 }, (_, i) => Math.round((d * (i + 1)) / 60)),
      true,
    ),
  [movPath, DUR_MS],
);
await sleep(1600);
const lb2 = await p.evaluate(() => {
  const l = document.querySelector("[data-rangedlg] [data-wtl] [data-wtlload]");
  return l ? { s: l.dataset.wtlload, op: getComputedStyle(l).opacity } : null;
});
check("203.64 อ่านครบแล้วแถบเต็มเส้นแล้วจางหาย", !!lb2 && lb2.s === "done" && lb2.op === "0", JSON.stringify(lb2));

export {
  createRequire,
  mkdirSync,
  require,
  chromium,
  URL,
  OUT,
  SHOTS,
  pass,
  fail,
  check,
  sleep,
  FPS,
  KEY_EVERY,
  DUR_MS,
  pinkish,
  b,
  p,
  errs,
  log,
  clearLog,
  navOn,
  until,
  box,
  lib,
  mv,
  skel,
  gload,
  skelParts,
  realDlg,
  restN,
  n0,
  openRestMenu,
  likeItem,
  menu,
  li,
  order,
  likes,
  menuPink,
  want,
  lanes,
  lmv,
  movPath,
  lb,
  lb2,
};
