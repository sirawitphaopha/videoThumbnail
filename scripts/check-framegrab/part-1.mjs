// part-1 · ส่วนหนึ่งของ check-framegrab.mjs บรรทัด 1 ถึง 322 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ตัวคิด (grabCalc.ts) · หน้าดูหนัง
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(new globalThis.URL("../check-framegrab.mjs", import.meta.url).href);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-29/เฟรม";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !info ? "" : `  · ${info}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVIE = "D:\\หนัง\\ฉากตัด (2025).mkv";

const b = await chromium.launch();
async function page(w = 1280, h = 800) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(String(e)));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  return p;
}
const nav = (p, t) =>
  p.evaluate(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const shot = async (p, name) => {
  if (SHOTS) await p.screenshot({ path: `${OUT}/${name}.png` });
};
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent));
/** กรอบของชิ้นในกลุ่มไม่ทับกัน (วัดเป็นจุด ห่างกันได้ 0) */
const overlaps = (p, sel) =>
  p.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent);
    const rs = els.map((e) => ({
      r: e.getBoundingClientRect(),
      n: (e.getAttribute("aria-label") || e.textContent || e.className).slice(0, 24),
    }));
    const bad = [];
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i].r,
          c = rs[j].r;
        if (
          a.width &&
          c.width &&
          a.left < c.right - 1 &&
          c.left < a.right - 1 &&
          a.top < c.bottom - 1 &&
          c.top < a.bottom - 1
        )
          bad.push(`${rs[i].n} ทับ ${rs[j].n}`);
      }
    return bad;
  }, sel);
const noHScroll = (p) =>
  p.evaluate(() => {
    const m = document.querySelector(".main");
    return document.documentElement.scrollWidth <= innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1);
  });

// ---------------------------------------------------------------- ตัวคิด (grabCalc.ts)
{
  const p = await page();
  const r = await p.evaluate(() => {
    const C = window.__grabCalc,
      fr = C.Framerate.fps(24, 3600),
      fr60 = C.Framerate.fps(60, 9000);
    const around = C.rangeAround(fr, 3600, 61_000);
    const capped = C.rangeOf(fr, 3600, 10_000, 30_000);
    const have = new Set();
    for (let n = 96; n <= 144; n++) have.add(n);
    const first = C.planLoad(new Set(), 120, 24, 3600);
    const next = C.planLoad(have, 140, 24, 3600);
    const back = C.planLoad(have, 100, 24, 3600);
    const none = C.planLoad(have, 120, 24, 3600);
    const h2 = new Set();
    for (let n = 96; n <= 144; n++) h2.add(n);
    const step = C.planLoad(h2, 125, 24, 3600);
    const step2 = C.planLoad(h2, 134, 24, 3600);
    return {
      n120: around.b - around.a + 1,
      a: around.a,
      aWant: fr.frameAt(60_000),
      cap: C.spanMs(fr, capped),
      cap60: C.spanMs(fr60, C.rangeOf(fr60, 9000, 0, 30_000)),
      step: step.length,
      step2: step2.map((x) => `${x.a}-${x.b}`).join(","),
      first: first.map((x) => `${x.a}-${x.b}`).join(","),
      next: next.map((x) => `${x.a}-${x.b}`).join(","),
      back: back.map((x) => `${x.a}-${x.b}`).join(","),
      none: none.length,
      keep: (({ a, b }) => `${a}-${b}`)(C.keepWindow(140, 24, 3600)),
      keep60: (({ a, b }) => `${a}-${b}`)(C.keepWindow(600, 60, 9000)),
      label: C.timeLabel(4_990_417),
      label0: C.timeLabel(5_042),
      name: C.frameName("ดาวเหนือ (2023)", 4_990_417, 119583, "png"),
      shown2: C.shownFrames({ a: 0, b: 119 }, 2).length,
      shown8: C.shownFrames({ a: 0, b: 119 }, 8).length,
      parse: [
        C.parseClock("1:23:10.5"),
        C.parseClock("83:10"),
        C.parseClock("4990.5"),
        C.parseClock("1:99"),
        C.parseClock("abc"),
      ],
      eta: C.etaMs([0, 96, 192], 100, 120, 10),
      scene: (({ r, cut }) => `${r.a}-${r.b}-${cut}`)(C.sceneRange(fr, 3600, [0, 96, 600, 900], 700)),
    };
  });
  check("28.11 กดเส้นเวลาได้ช่วง 5 วินาที หนัง 24 เฟรมได้ 120 เฟรมพอดี", r.n120 === 120, String(r.n120));
  check("28.24.3 ช่วงเริ่มก่อนจุดที่กด 1 วินาที", r.a === r.aWant, `${r.a} ควรเป็น ${r.aWant}`);
  check(
    "28.11 พิมพ์ช่วง 20 วินาที ตัดเหลือไม่เกิน 10 วินาที ทั้งหนัง 24 และ 60 เฟรม",
    r.cap <= 10_000 && r.cap > 9_900 && r.cap60 <= 10_000 && r.cap60 > 9_950,
    `${r.cap} ${r.cap60}`,
  );
  check("28.21.1 เปิดเฟรม 120 ครั้งแรก โหลดเฟรม 96 ถึง 144", r.first === "96-144", r.first);
  check("28.21.1 มี 96 ถึง 144 แล้วกดเฟรม 140 โหลดเพิ่ม 145 ถึง 164 ตามตัวอย่างของพี่กัน", r.next === "145-164", r.next);
  check("28.21.1 ถอยไปเฟรม 100 โหลดข้างหลังที่ขาด 76 ถึง 95", r.back === "76-95", r.back);
  check("28.21.1 กลับมาเฟรม 120 ที่โหลดไว้แล้ว ไม่โหลดใหม่", r.none === 0, String(r.none));
  check("28.22.4 เดินทีละเฟรมไปเฟรม 125 ขาดไม่ถึงครึ่งวินาที ยังไม่เปิด ffmpeg", r.step === 0, String(r.step));
  check("28.22.4 เดินถึงเฟรม 134 ข้างหน้าเหลือไม่ถึงครึ่งวินาที โหลดส่วนที่ขาดทีเดียว 145 ถึง 158", r.step2 === "145-158", r.step2);
  check("28.21.2 เก็บแค่ ±1 วินาทีรอบเฟรมที่ดู 116 ถึง 164", r.keep === "116-164", r.keep);
  check("28.24.5 หนัง 60 เฟรม หน้าต่างเป็น ±60 เฟรม", r.keep60 === "540-660", r.keep60);
  check(
    "28.24.2 เวลาในชื่อไฟล์เติมศูนย์ครบทุกช่อง",
    r.label === "01-23-10.417" && r.label0 === "00-00-05.042",
    `${r.label} ${r.label0}`,
  );
  check("28.18 ชื่อไฟล์ ชื่อหนัง เวลา และ frame เลขเฟรม", r.name === "ดาวเหนือ (2023) 01-23-10.417 frame 119583.png", r.name);
  check("28.12 หาร 2 ได้ 60 ภาพ หาร 8 ได้ 15 ภาพ จาก 120", r.shown2 === 60 && r.shown8 === 15, `${r.shown2} ${r.shown8}`);
  check(
    "28.10 อ่านเวลาที่พิมพ์ได้สามแบบ แบบผิดได้ null",
    JSON.stringify(r.parse) === JSON.stringify([4990500, 4990000, 4990500, null, null]),
    JSON.stringify(r.parse),
  );
  check("28.27.7 เวลาที่คาดคิดจาก keyframe ก่อนก้อน (96) ถึงเฟรมที่ดู (120) คูณเวลาต่อเฟรม", r.eta === 250, String(r.eta));
  check("28.25.3 ฉากยาว 300 เฟรม (12.5 วินาที) ตัดเหลือ 10 วินาทีแรกแล้วบอกว่าโดนตัด", r.scene === "600-839-true", r.scene);
  // ผู้ช่วยตรวจทาน ข้อ 1 เวลาของซับภาพเป็นวินาทีแบบตัวถอดซับภาพ (-copyts) ไม่ใช่มิลลิวินาที
  await nav(p, "เฟรม");
  await sleep(300);
  const sub = await p.evaluate(() => {
    const t = { times: [0, 41, 5000, 5042], base: 0, start: 0.5 };
    const S = window.__grabSubs;
    return { inMovie: S.subImgSec(t, 2, true), pair: S.subImgSec(t, 2, false, 1000), text: S.subTime(t, 2) };
  });
  check(
    "ตรวจทาน 1 ซับภาพในหนังได้เวลาเป็นวินาทีของไฟล์ 5.0 ซับภาพที่จับคู่ลบ start_time กับดีเลย์ได้ 3.5",
    sub.inMovie === 5 && Math.abs(sub.pair - 3.5) < 1e-9 && sub.text === 4500,
    JSON.stringify(sub),
  );
  await p.close();
}

// ---------------------------------------------------------------- หน้าดูหนัง
{
  const p = await page();
  const items = await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] .nav .navtxt")].map((x) => x.textContent.trim()),
  );
  check(
    "28.9 เมนูซ้ายมี ดูหนัง กับ เฟรม ติดกันหลังกลุ่มชั้นวาง",
    items[0] === "ชั้นวางหนัง" && items.indexOf("ดูหนัง") > 0 && items.indexOf("เฟรม") === items.indexOf("ดูหนัง") + 1,
    items.slice(0, 4).join(" "),
  );
  await nav(p, "ดูหนัง");
  await sleep(400);
  check("หน้าดูหนังตอนยังไม่เปิดหนัง มีจุดลากไฟล์", !!(await p.$("[data-watchstart] [data-wdrop]")));
  await shot(p, "01-ดูหนัง-เริ่ม");
  await p.evaluate(() => {
    window.__mpvStops = [];
    window.__fxOver = {
      ...window.__fxOver,
      mpv_stop: (a) => {
        window.__mpvStops.push(a.unload);
        return window.__fxOverBase?.mpv_stop?.(a) ?? null;
      },
    };
  });
  await p.evaluate((m) => window.__watchOpen(m, null, 12_000), MOVIE);
  await sleep(1500);
  check(
    "เปิดหนังแล้วมีเส้นเวลา ปุ่มเล่น และภาพ",
    !!(await p.$("[data-wtlbar]")) && !!(await p.$("[data-wplay]")) && !!(await p.$("[data-wbox] img")),
  );
  const f0 = await p.$eval("[data-wframe]", (e) => e.textContent);
  check("เปิดที่เวลาที่สั่ง 12 วินาทีคือเฟรม 288", /288/.test(f0), f0);
  await p.click("[data-wstep='1']");
  await sleep(400);
  const f1 = await p.$eval("[data-wframe]", (e) => e.textContent);
  check("ปุ่มเดินหน้าหนึ่งเฟรม", /289/.test(f1), f1);
  await p.click("[data-wplay]");
  await sleep(700);
  const playing = await p.$eval("[data-wplay]", (e) => e.dataset.wplay);
  const t1 = await p.evaluate(() => window.__watch().posMs);
  await p.click("[data-wplay]");
  await sleep(300);
  check("กดเล่นแล้วเวลาเดิน ปุ่มเปลี่ยนเป็นหยุดชั่วคราว", playing === "pause" && t1 > 12_100, `${playing} ${t1}`);
  // โหมดเลือกช่วง
  await p.click("[data-wrangemode]");
  await sleep(200);
  const bar = await (await p.$("[data-wtlbar]")).boundingBox();
  await p.mouse.move(bar.x + bar.width * 0.4, bar.y + 10);
  await sleep(500);
  check("28.10 ชี้เส้นเวลาแล้วมีภาพเล็กของจุดนั้น", !!(await p.$("[data-wtlpeek] img")));
  await shot(p, "02-ดูหนัง-ภาพตอนชี้");
  await p.mouse.down();
  await p.mouse.up();
  await sleep(300);
  const r1 = await p.evaluate(() => window.__watch().range);
  check("28.24.3 เปิดโหมดเลือกช่วงแล้วกดเส้นเวลา ได้ช่วง 120 เฟรม", r1 && r1.b - r1.a + 1 === 120, JSON.stringify(r1));
  const hb = await (await p.$("[data-wtlhand='b']")).boundingBox();
  await p.mouse.move(hb.x + 3, hb.y + 5);
  await p.mouse.down();
  await p.mouse.move(bar.x + bar.width * 0.95, hb.y + 5, { steps: 6 });
  await p.mouse.up();
  await sleep(200);
  const r2 = await p.evaluate(() => window.__watch().range);
  check(
    "28.11 ลากปลายช่วงไกลแค่ไหน ช่วงก็ยาวไม่เกิน 10 วินาที (240 เฟรม) และปลายอีกข้างตามมา",
    r2 && r2.b - r2.a + 1 <= 240 && r2.b - r2.a + 1 >= 236 && r2.a > r1.a,
    JSON.stringify(r2),
  );
  check(
    "ข้อความช่วงที่เลือกอยู่บรรทัดเดียว",
    await p.$eval(
      "[data-wrangeinfo]",
      (e) => e.getClientRects().length === 1 && /^ช่วง .* ถึง .* วินาที$/.test(e.textContent),
    ),
  );
  const wb = await (await p.$("[data-wbox]")).boundingBox();
  await p.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2, { button: "right" });
  await sleep(500);
  const menu = await p.evaluate(() =>
    [...document.querySelectorAll("[data-watchmenu] [role=menuitem], [data-watchmenu] button")]
      .map((x) => x.textContent.trim())
      .filter(Boolean),
  );
  check(
    "คลิกขวาบนภาพมีตั้งจุด แตกเฟรม แตกทั้งฉาก บันทึก คัดลอก หัวใจ ดูในโปรแกรมข้างนอก",
    ["เริ่มฉากตรงนี้", "จบฉากตรงนี้", "แตกเฟรมช่วงนี้", "แตกเฟรมทั้งฉากนี้", "บันทึกเฟรมนี้", "คัดลอกภาพ", "ดูในโปรแกรมข้างนอก"].every(
      (x) => menu.some((m) => m.includes(x)),
    ),
    menu.join("|"),
  );
  check("BUGS ข้อ 175.67 เมนูทับภาพ หนังเล่นต่อรอบเมนู ไม่ขึ้นภาพนิ่งแทน", !(await p.$("[data-wbox] img[data-mpvstill='1']")));
  await shot(p, "03-ดูหนัง-คลิกขวา");
  check(
    "ไฟล์ที่ไม่อยู่บนชั้นวาง ข้อกดหัวใจจางพร้อมเหตุผล",
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-watchmenu] *")].some(
        (x) => /หัวใจ/.test(x.textContent) && (x.getAttribute("aria-disabled") === "true" || x.title?.includes("ชั้นวาง")),
      ),
    ),
  );
  await p.keyboard.press("Escape");
  await sleep(400);
  // ผู้ช่วยตรวจทาน ข้อ 6 คลิกขวาตอนเล่นอยู่ หนังหยุด งานในเมนูใช้เฟรมที่เห็น
  await p.click("[data-wplay]");
  await sleep(500);
  await p.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2, { button: "right" });
  await sleep(400);
  check("BUGS ข้อ 175.47 คลิกขวาตอนเล่นอยู่ หนังเล่นต่อ", (await p.evaluate(() => window.__watch().playing)) === true);
  await p.keyboard.press("Escape");
  await sleep(300);
  check("ปิดเมนูแล้วภาพนิ่งออก", !(await p.$("[data-wbox] img[data-mpvstill='1']")));
  check(
    "แถวปุ่มใต้ภาพไม่มีชิ้นทับกันที่ 1280 × 800",
    (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).length === 0,
    (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).join(", "),
  );
  check("หน้าดูหนังไม่ล้นแนวนอน", await noHScroll(p));
  await shot(p, "04-ดูหนัง-ช่วงที่เลือก");
  // ผู้ช่วยตรวจทาน ข้อ 7 ตั้งจุดจบตอนยังไม่มีช่วง ได้ช่วงที่จบที่เฟรมนั้น
  const keepR = await p.evaluate(() => window.__watch().range);
  await p.evaluate(() => window.__watchRange(null));
  await sleep(100);
  const fNow = await p.evaluate(() => {
    const t = document.querySelector("[data-wframe]").textContent.replace(/[^0-9]/g, "");
    return Number(t);
  });
  await p.keyboard.press("KeyO");
  await sleep(200);
  // เดิมได้ช่วงย้อนหลัง 5 วินาทีทันที ตอนนี้จำจุดเดียวไว้รอจุดเริ่ม (BUGS ข้อ 1112)
  const ro = await p.evaluate(() => (({ range, edge }) => ({ range, edge }))(window.__watch()));
  check(
    "ตรวจทาน 7 ตั้งจุดจบตอนยังไม่มีช่วง จำจุดจบที่เฟรมนั้นไว้รอจุดเริ่ม",
    ro.range === null && ro.edge?.side === "b" && ro.edge.n === fNow,
    `${JSON.stringify(ro)} เฟรม ${fNow}`,
  );
  await p.evaluate((r) => window.__watchRange(r), keepR);
  // แตกเฟรมช่วงที่เลือก ไปหน้าเฟรมเลย
  await p.click("[data-wgrab]");
  await sleep(2500);
  const cells = await p.$$eval("[data-gcell]", (e) => e.length);
  check(
    "ตรวจทาน 2 ออกจากหน้าดูหนังแล้วสั่ง mpv ปิดไฟล์ ไฟล์หนังไม่ค้างเปิด",
    await p.evaluate(() => (window.__mpvStops ?? []).includes(true)),
  );
  check(
    "28.28.5 เปิดโหมดเลือกช่วงไว้แล้วกดแตกเฟรม ไปหน้าเฟรมแล้วแตกเลยไม่ถาม",
    cells === r2.b - r2.a + 1 && !(await p.$("[data-rangedlg]")),
    `${cells}`,
  );
  await p.close();
}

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
  MOVIE,
  b,
  page,
  nav,
  shot,
  toasts,
  overlaps,
  noHScroll,
};
