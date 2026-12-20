// ตัวตรวจหน้าดูหนัง หน้าเฟรม และส่วนที่ต่อกับชั้นวางกับหน้าตั้งค่า (BUGS ข้อ 170 · ROADMAP ข้อ 28 · docs/PLAN-2026-11-29-เฟรม.md)
// รันกับระบบจำลองหน้าโปรแกรมบนเว็บ (theme-live-app.html) ไม่ต้องมีคอม Windows · เปิด vite พอร์ต 1420 ก่อน (npx vite --port 1420)
// ส่วนที่ต้องลองบนคอม (เล่นหนังด้วย mpv จริง ภาพตรงเฟรม คลิปบอร์ดจริง ไฟล์ที่บันทึกจริง) อยู่ท้าย BUGS ข้อ 170
// node scripts/check-framegrab.mjs [โฟลเดอร์ภาพ]  · SHOTS=1 ถ่ายภาพทุกจุดลงโฟลเดอร์นั้น
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-29/เฟรม";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${name}${ok || !info ? "" : `  · ${info}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVIE = "D:\\หนัง\\ฉากตัด (2025).mkv";

const b = await chromium.launch();
async function page(w = 1280, h = 800) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e)));
  await p.goto(URL); await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 }); await p.waitForTimeout(2200);
  return p;
}
const nav = (p, t) => p.evaluate((t) => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)?.click(), t);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${OUT}/${name}.png` }); };
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent));
/** กรอบของชิ้นในกลุ่มไม่ทับกัน (วัดเป็นจุด ห่างกันได้ 0) */
const overlaps = (p, sel) => p.evaluate((sel) => {
  const els = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent);
  const rs = els.map((e) => ({ r: e.getBoundingClientRect(), n: (e.getAttribute("aria-label") || e.textContent || e.className).slice(0, 24) }));
  const bad = [];
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i].r, c = rs[j].r;
    if (a.width && c.width && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) bad.push(`${rs[i].n} ทับ ${rs[j].n}`);
  }
  return bad;
}, sel);
const noHScroll = (p) => p.evaluate(() => { const m = document.querySelector(".main"); return document.documentElement.scrollWidth <= innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1); });

// ---------------------------------------------------------------- ตัวคิด (grabCalc.ts)
{
  const p = await page();
  const r = await p.evaluate(() => {
    const C = window.__grabCalc, fr = C.Framerate.fps(24, 3600), fr60 = C.Framerate.fps(60, 9000);
    const around = C.rangeAround(fr, 3600, 61_000);
    const capped = C.rangeOf(fr, 3600, 10_000, 30_000);
    const have = new Set(); for (let n = 96; n <= 144; n++) have.add(n);
    const first = C.planLoad(new Set(), 120, 24, 3600);
    const next = C.planLoad(have, 140, 24, 3600);
    const back = C.planLoad(have, 100, 24, 3600);
    const none = C.planLoad(have, 120, 24, 3600);
    const h2 = new Set(); for (let n = 96; n <= 144; n++) h2.add(n);
    const step = C.planLoad(h2, 125, 24, 3600);
    const step2 = C.planLoad(h2, 134, 24, 3600);
    return {
      n120: around.b - around.a + 1, a: around.a, aWant: fr.frameAt(60_000),
      cap: C.spanMs(fr, capped), cap60: C.spanMs(fr60, C.rangeOf(fr60, 9000, 0, 30_000)),
      step: step.length, step2: step2.map((x) => `${x.a}-${x.b}`).join(","), first: first.map((x) => `${x.a}-${x.b}`).join(","), next: next.map((x) => `${x.a}-${x.b}`).join(","), back: back.map((x) => `${x.a}-${x.b}`).join(","), none: none.length,
      keep: (({ a, b }) => `${a}-${b}`)(C.keepWindow(140, 24, 3600)), keep60: (({ a, b }) => `${a}-${b}`)(C.keepWindow(600, 60, 9000)),
      label: C.timeLabel(4_990_417), label0: C.timeLabel(5_042), name: C.frameName("ดาวเหนือ (2023)", 4_990_417, 119583, "png"),
      shown2: C.shownFrames({ a: 0, b: 119 }, 2).length, shown8: C.shownFrames({ a: 0, b: 119 }, 8).length,
      parse: [C.parseClock("1:23:10.5"), C.parseClock("83:10"), C.parseClock("4990.5"), C.parseClock("1:99"), C.parseClock("abc")],
      eta: C.etaMs([0, 96, 192], 100, 120, 10),
      scene: (({ r, cut }) => `${r.a}-${r.b}-${cut}`)(C.sceneRange(fr, 3600, [0, 96, 600, 900], 700)),
    };
  });
  check("28.11 กดเส้นเวลาได้ช่วง 5 วินาที หนัง 24 เฟรมได้ 120 เฟรมพอดี", r.n120 === 120, String(r.n120));
  check("28.24.3 ช่วงเริ่มก่อนจุดที่กด 1 วินาที", r.a === r.aWant, `${r.a} ควรเป็น ${r.aWant}`);
  check("28.11 พิมพ์ช่วง 20 วินาที ตัดเหลือไม่เกิน 10 วินาที ทั้งหนัง 24 และ 60 เฟรม", r.cap <= 10_000 && r.cap > 9_900 && r.cap60 <= 10_000 && r.cap60 > 9_950, `${r.cap} ${r.cap60}`);
  check("28.21.1 เปิดเฟรม 120 ครั้งแรก โหลดเฟรม 96 ถึง 144", r.first === "96-144", r.first);
  check("28.21.1 มี 96 ถึง 144 แล้วกดเฟรม 140 โหลดเพิ่ม 145 ถึง 164 ตามตัวอย่างของพี่กัน", r.next === "145-164", r.next);
  check("28.21.1 ถอยไปเฟรม 100 โหลดข้างหลังที่ขาด 76 ถึง 95", r.back === "76-95", r.back);
  check("28.21.1 กลับมาเฟรม 120 ที่โหลดไว้แล้ว ไม่โหลดใหม่", r.none === 0, String(r.none));
  check("28.22.4 เดินทีละเฟรมไปเฟรม 125 ขาดไม่ถึงครึ่งวินาที ยังไม่เปิด ffmpeg", r.step === 0, String(r.step));
  check("28.22.4 เดินถึงเฟรม 134 ข้างหน้าเหลือไม่ถึงครึ่งวินาที โหลดส่วนที่ขาดทีเดียว 145 ถึง 158", r.step2 === "145-158", r.step2);
  check("28.21.2 เก็บแค่ ±1 วินาทีรอบเฟรมที่ดู 116 ถึง 164", r.keep === "116-164", r.keep);
  check("28.24.5 หนัง 60 เฟรม หน้าต่างเป็น ±60 เฟรม", r.keep60 === "540-660", r.keep60);
  check("28.24.2 เวลาในชื่อไฟล์เติมศูนย์ครบทุกช่อง", r.label === "01-23-10.417" && r.label0 === "00-00-05.042", `${r.label} ${r.label0}`);
  check("28.18 ชื่อไฟล์ ชื่อหนัง เวลา และ frame เลขเฟรม", r.name === "ดาวเหนือ (2023) 01-23-10.417 frame 119583.png", r.name);
  check("28.12 หาร 2 ได้ 60 ภาพ หาร 8 ได้ 15 ภาพ จาก 120", r.shown2 === 60 && r.shown8 === 15, `${r.shown2} ${r.shown8}`);
  check("28.10 อ่านเวลาที่พิมพ์ได้สามแบบ แบบผิดได้ null", JSON.stringify(r.parse) === JSON.stringify([4990500, 4990000, 4990500, null, null]), JSON.stringify(r.parse));
  check("28.27.7 เวลาที่คาดคิดจาก keyframe ก่อนก้อน (96) ถึงเฟรมที่ดู (120) คูณเวลาต่อเฟรม", r.eta === 250, String(r.eta));
  check("28.25.3 ฉากยาว 300 เฟรม (12.5 วินาที) ตัดเหลือ 10 วินาทีแรกแล้วบอกว่าโดนตัด", r.scene === "600-839-true", r.scene);
  // ผู้ช่วยตรวจทาน ข้อ 1 เวลาของซับภาพเป็นวินาทีแบบตัวถอดซับภาพ (-copyts) ไม่ใช่มิลลิวินาที
  await nav(p, "เฟรม"); await sleep(300);
  const sub = await p.evaluate(() => { const t = { times: [0, 41, 5000, 5042], base: 0, start: 0.5 }; const S = window.__grabSubs; return { inMovie: S.subImgSec(t, 2, true), pair: S.subImgSec(t, 2, false, 1000), text: S.subTime(t, 2) }; });
  check("ตรวจทาน 1 ซับภาพในหนังได้เวลาเป็นวินาทีของไฟล์ 5.0 ซับภาพที่จับคู่ลบ start_time กับดีเลย์ได้ 3.5", sub.inMovie === 5 && Math.abs(sub.pair - 3.5) < 1e-9 && sub.text === 4500, JSON.stringify(sub));
  await p.close();
}

// ---------------------------------------------------------------- หน้าดูหนัง
{
  const p = await page();
  const items = await p.evaluate(() => [...document.querySelectorAll("[data-navbar] .nav .navtxt")].map((x) => x.textContent.trim()));
  check("28.9 เมนูซ้ายมี ดูหนัง กับ เฟรม ติดกันหลังกลุ่มชั้นวาง", items[0] === "ชั้นวางหนัง" && items.indexOf("ดูหนัง") > 0 && items.indexOf("เฟรม") === items.indexOf("ดูหนัง") + 1, items.slice(0, 4).join(" "));
  await nav(p, "ดูหนัง"); await sleep(400);
  check("หน้าดูหนังตอนยังไม่เปิดหนัง มีจุดลากไฟล์", !!(await p.$("[data-watchstart] [data-wdrop]")));
  await shot(p, "01-ดูหนัง-เริ่ม");
  await p.evaluate(() => { window.__mpvStops = []; window.__fxOver = { ...window.__fxOver, mpv_stop: (a) => { window.__mpvStops.push(a.unload); return window.__fxOverBase?.mpv_stop?.(a) ?? null; } }; });
  await p.evaluate((m) => window.__watchOpen(m, null, 12_000), MOVIE); await sleep(1500);
  check("เปิดหนังแล้วมีเส้นเวลา ปุ่มเล่น และภาพ", !!(await p.$("[data-wtlbar]")) && !!(await p.$("[data-wplay]")) && !!(await p.$("[data-wbox] img")));
  const f0 = await p.$eval("[data-wframe]", (e) => e.textContent);
  check("เปิดที่เวลาที่สั่ง 12 วินาทีคือเฟรม 288", /288/.test(f0), f0);
  await p.click("[data-wstep='1']"); await sleep(400);
  const f1 = await p.$eval("[data-wframe]", (e) => e.textContent);
  check("ปุ่มเดินหน้าหนึ่งเฟรม", /289/.test(f1), f1);
  await p.click("[data-wplay]"); await sleep(700);
  const playing = await p.$eval("[data-wplay]", (e) => e.dataset.wplay);
  const t1 = await p.evaluate(() => window.__watch().posMs);
  await p.click("[data-wplay]"); await sleep(300);
  check("กดเล่นแล้วเวลาเดิน ปุ่มเปลี่ยนเป็นหยุดชั่วคราว", playing === "pause" && t1 > 12_100, `${playing} ${t1}`);
  // โหมดเลือกช่วง
  await p.click("[data-wrangemode]"); await sleep(200);
  const bar = await (await p.$("[data-wtlbar]")).boundingBox();
  await p.mouse.move(bar.x + bar.width * 0.4, bar.y + 10); await sleep(500);
  check("28.10 ชี้เส้นเวลาแล้วมีภาพเล็กของจุดนั้น", !!(await p.$("[data-wtlpeek] img")));
  await shot(p, "02-ดูหนัง-ภาพตอนชี้");
  await p.mouse.down(); await p.mouse.up(); await sleep(300);
  const r1 = await p.evaluate(() => window.__watch().range);
  check("28.24.3 เปิดโหมดเลือกช่วงแล้วกดเส้นเวลา ได้ช่วง 120 เฟรม", r1 && r1.b - r1.a + 1 === 120, JSON.stringify(r1));
  const hb = await (await p.$("[data-wtlhand='b']")).boundingBox();
  await p.mouse.move(hb.x + 3, hb.y + 5); await p.mouse.down(); await p.mouse.move(bar.x + bar.width * 0.95, hb.y + 5, { steps: 6 }); await p.mouse.up(); await sleep(200);
  const r2 = await p.evaluate(() => window.__watch().range);
  check("28.11 ลากปลายช่วงไกลแค่ไหน ช่วงก็ยาวไม่เกิน 10 วินาที (240 เฟรม) และปลายอีกข้างตามมา", r2 && r2.b - r2.a + 1 <= 240 && r2.b - r2.a + 1 >= 236 && r2.a > r1.a, JSON.stringify(r2));
  check("ข้อความช่วงที่เลือกอยู่บรรทัดเดียว", await p.$eval("[data-wrangeinfo]", (e) => e.getClientRects().length === 1 && /^ช่วง .* ถึง .* วินาที$/.test(e.textContent)));
  const wb = await (await p.$("[data-wbox]")).boundingBox();
  await p.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2, { button: "right" }); await sleep(500);
  const menu = await p.evaluate(() => [...document.querySelectorAll("[data-watchmenu] [role=menuitem], [data-watchmenu] button")].map((x) => x.textContent.trim()).filter(Boolean));
  check("คลิกขวาบนภาพมีตั้งจุด แตกเฟรม แตกทั้งฉาก บันทึก คัดลอก หัวใจ ดูในโปรแกรมข้างนอก", ["ตั้งจุดเริ่มตรงนี้", "ตั้งจุดจบตรงนี้", "แตกเฟรมช่วงนี้", "แตกเฟรมทั้งฉากนี้", "บันทึกเฟรมนี้", "คัดลอกภาพ", "ดูในโปรแกรมข้างนอก"].every((x) => menu.some((m) => m.includes(x))), menu.join("|"));
  check("BUGS ข้อ 175.67 เมนูทับภาพ หนังเล่นต่อรอบเมนู ไม่ขึ้นภาพนิ่งแทน", !(await p.$("[data-wbox] img[data-mpvstill='1']")));
  await shot(p, "03-ดูหนัง-คลิกขวา");
  check("ไฟล์ที่ไม่อยู่บนชั้นวาง ข้อกดหัวใจจางพร้อมเหตุผล", await p.evaluate(() => [...document.querySelectorAll("[data-watchmenu] *")].some((x) => /หัวใจ/.test(x.textContent) && (x.getAttribute("aria-disabled") === "true" || x.title?.includes("ชั้นวาง")))));
  await p.keyboard.press("Escape"); await sleep(400);
  // ผู้ช่วยตรวจทาน ข้อ 6 คลิกขวาตอนเล่นอยู่ หนังหยุด งานในเมนูใช้เฟรมที่เห็น
  await p.click("[data-wplay]"); await sleep(500);
  await p.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2, { button: "right" }); await sleep(400);
  check("BUGS ข้อ 175.47 คลิกขวาตอนเล่นอยู่ หนังเล่นต่อ", (await p.evaluate(() => window.__watch().playing)) === true);
  await p.keyboard.press("Escape"); await sleep(300);
  check("ปิดเมนูแล้วภาพนิ่งออก", !(await p.$("[data-wbox] img[data-mpvstill='1']")));
  check("แถวปุ่มใต้ภาพไม่มีชิ้นทับกันที่ 1280 × 800", (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).length === 0, (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).join(", "));
  check("หน้าดูหนังไม่ล้นแนวนอน", await noHScroll(p));
  await shot(p, "04-ดูหนัง-ช่วงที่เลือก");
  // ผู้ช่วยตรวจทาน ข้อ 7 ตั้งจุดจบตอนยังไม่มีช่วง ได้ช่วงที่จบที่เฟรมนั้น
  const keepR = await p.evaluate(() => window.__watch().range);
  await p.evaluate(() => window.__watchRange(null)); await sleep(100);
  const fNow = await p.evaluate(() => { const t = document.querySelector("[data-wframe]").textContent.replace(/[^0-9]/g, ""); return Number(t); });
  await p.keyboard.press("KeyO"); await sleep(200);
  const ro = await p.evaluate(() => window.__watch().range);
  check("ตรวจทาน 7 ตั้งจุดจบตอนยังไม่มีช่วง ช่วงจบที่เฟรมนั้นยาว 5 วินาที", ro && ro.b === fNow && ro.b - ro.a + 1 === 120, `${JSON.stringify(ro)} เฟรม ${fNow}`);
  await p.evaluate((r) => window.__watchRange(r), keepR);
  // แตกเฟรมช่วงที่เลือก ไปหน้าเฟรมเลย
  await p.click("[data-wgrab]"); await sleep(2500);
  const cells = await p.$$eval("[data-gcell]", (e) => e.length);
  check("ตรวจทาน 2 ออกจากหน้าดูหนังแล้วสั่ง mpv ปิดไฟล์ ไฟล์หนังไม่ค้างเปิด", (await p.evaluate(() => (window.__mpvStops ?? []).includes(true))));
  check("28.28.5 เปิดโหมดเลือกช่วงไว้แล้วกดแตกเฟรม ไปหน้าเฟรมแล้วแตกเลยไม่ถาม", cells === r2.b - r2.a + 1 && !(await p.$("[data-rangedlg]")), `${cells}`);
  await p.close();
}

// ---------------------------------------------------------------- หน้าเฟรม ถามช่วง ตาราง ภาพขยาย
{
  const p = await page();
  await nav(p, "ดูหนัง"); await sleep(300);
  await p.evaluate((m) => window.__watchOpen(m, null, 30_000), MOVIE); await sleep(1300);
  await p.click("[data-wgrab]"); await sleep(1500);
  check("28.28.5 ไม่ได้เปิดโหมดเลือกช่วงแล้วกดแตกเฟรม ขึ้นหน้าต่างเลือกเวลา", !!(await p.$("[data-rangedlg]")));
  const go = await p.$eval("[data-rangego]", (e) => e.textContent);
  check("หน้าต่างตั้งช่วงรอบเวลาที่ดูอยู่ให้ก่อน 120 ภาพ", /120/.test(go), go);
  await shot(p, "05-เฟรม-หน้าต่างเลือกเวลา");
  await p.fill("[data-range-a]", "0:10"); await p.fill("[data-range-b]", "0:25"); await p.press("[data-range-b]", "Enter"); await sleep(300);
  await p.fill("[data-range-a]", "0:40"); await p.fill("[data-range-b]", "0:58"); await p.click("[data-rangego]"); await sleep(300);
  check("ตรวจทาน 14 พิมพ์เกิน 10 วินาทีแล้วกดแตกเฟรมเลย หน้าต่างยังไม่ปิด บอกว่าตัดก่อน", !!(await p.$("[data-rangedlg]")) && !!(await p.$("[data-range-bad]")));
  await p.fill("[data-range-a]", "0:10"); await p.fill("[data-range-b]", "0:25"); await p.press("[data-range-b]", "Enter"); await sleep(300);
  check("28.11 พิมพ์ช่วง 15 วินาที บอกว่าตัดเหลือ 10 วินาที", !!(await p.$("[data-range-bad]")) && /240/.test(await p.$eval("[data-rangego]", (e) => e.textContent)), await p.$eval("[data-rangego]", (e) => e.textContent));
  await p.fill("[data-range-a]", "0:30"); await p.fill("[data-range-b]", "0:35"); await p.press("[data-range-b]", "Enter"); await sleep(200);
  await p.click("[data-rangego]"); await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {}); await sleep(300);
  check("28.13 แตกแล้วได้ตารางภาพเล็ก 120 ภาพ", (await p.$$eval("[data-gcell] img", (e) => e.length)) === 120);
  check("28.16 ภาพเล็กไม่มีซับ (ไม่มีชั้นซับในตาราง)", !(await p.$("[data-ggrid] [data-gvsub]")));
  await shot(p, "06-เฟรม-ตาราง");
  await p.evaluate(() => window.__setGrab({ div: 4 })); await sleep(200);
  check("28.12 หาร 4 เหลือ 30 ภาพ", (await p.$$eval("[data-gcell]", (e) => e.length)) === 30);
  await p.evaluate(() => window.__setGrab({ div: 1, size: "s" })); await sleep(200);
  const wS = await p.$eval("[data-gcell]", (e) => e.getBoundingClientRect().width);
  await p.evaluate(() => window.__setGrab({ size: "l" })); await sleep(200);
  const wL = await p.$eval("[data-gcell]", (e) => e.getBoundingClientRect().width);
  check("28.13 เลือกขนาดภาพเล็กได้ เล็กแคบกว่าใหญ่", wS < wL, `${wS} ${wL}`);
  await p.evaluate(() => window.__setGrab({ size: "m" })); await sleep(200);
  // เลือกหลายภาพ
  const c = await p.$$("[data-gcell]");
  await c[2].click({ modifiers: ["Control"] }); await c[5].click({ modifiers: ["Control"] }); await sleep(100);
  check("28.14 Ctrl คลิกเลือกสองภาพ ไม่เปิดภาพขยาย", (await p.evaluate(() => window.__grab().sel.length)) === 2 && !(await p.$("[data-gview]")));
  await c[9].click({ modifiers: ["Shift"] }); await sleep(100);
  check("28.14 Shift คลิกเลือกต่อเนื่องจากภาพล่าสุด", (await p.evaluate(() => window.__grab().sel.length)) === 6, String(await p.evaluate(() => window.__grab().sel)));
  await c[5].click({ button: "right" }); await sleep(300);
  const copyWhy = await p.evaluate(() => [...document.querySelectorAll("[data-gmenu='grabMulti'] *")].find((x) => x.textContent.trim() === "คัดลอกภาพ" && x.getAttribute("aria-disabled") === "true")?.title ?? "");
  check("28.24.6 เลือกหลายภาพแล้วคัดลอกไม่ได้ บอกเหตุผล บันทึกได้", /ทีละภาพ/.test(copyWhy) || (await p.evaluate(() => !!document.querySelector("[data-gmenu='grabMulti']") && /คัดลอกได้ทีละภาพ/.test(document.querySelector("[data-gmenu='grabMulti']").innerHTML))), copyWhy);
  await shot(p, "07-เฟรม-เลือกหลายภาพ");
  await p.keyboard.press("Escape"); await sleep(200);
  await p.evaluate(() => window.__setGrab({ sel: [] }));
  // เริ่มลากจากช่องว่างระหว่างภาพแรกกับภาพที่สอง
  const [c1, c2] = await p.$$eval("[data-gcell]", (e) => e.slice(0, 2).map((x) => x.getBoundingClientRect().toJSON()));
  await p.mouse.move((c1.right + c2.left) / 2, c1.top + 20); await p.mouse.down(); await p.mouse.move(c2.right + 40, c1.bottom + 200, { steps: 6 }); await p.mouse.up(); await sleep(100);
  check("28.14 ลากคลุมเลือกหลายภาพ", (await p.evaluate(() => window.__grab().sel.length)) >= 4, String(await p.evaluate(() => window.__grab().sel.length)));
  await p.evaluate(() => window.__setGrab({ sel: [] }));
  // ภาพขยาย
  await p.evaluate(() => { window.__grabFullMs = 900; });
  const n0 = await p.$eval("[data-gcell]:nth-child(5)", (e) => Number(e.dataset.gcell));
  await p.click("[data-gcell]:nth-child(5)"); await sleep(250);
  check("28.27.7 ระหว่างรอภาพเต็มขยายภาพเล็กขึ้นก่อนพร้อมวงบอกเวลา", (await p.$eval("[data-gvimg]", (e) => e.dataset.gvimg)) === "thumb" && !!(await p.$("[data-gvring]")));
  await shot(p, "08-เฟรม-รอภาพเต็ม");
  await sleep(1200);
  check("28.27.6 ภาพเต็มมาแล้วเปลี่ยนเป็นภาพเต็ม วงหายไป", (await p.$eval("[data-gvimg]", (e) => e.dataset.gvimg)) === "full" && !(await p.$("[data-gvring]")));
  await p.evaluate(() => { window.__grabFullMs = 60; window.__setGrab({ div: 2 }); });
  await p.keyboard.press("ArrowRight"); await sleep(200);
  check("28.24.4 ตารางหาร 2 อยู่ ลูกศรขวาในภาพขยายยังเดินทีละเฟรมจริง", (await p.$eval("[data-gview]", (e) => Number(e.dataset.gview))) === n0 + 1);
  await p.keyboard.press("ArrowLeft"); await sleep(200);
  check("ลูกศรซ้ายถอยหนึ่งเฟรม", (await p.$eval("[data-gview]", (e) => Number(e.dataset.gview))) === n0);
  check("28.15 ปุ่มบันทึกบอกชนิดไฟล์ PNG", /PNG/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  check("แถบบนของภาพขยายไม่มีชิ้นทับกัน", (await overlaps(p, "[data-gview] .gvtop > *")).length === 0, (await overlaps(p, "[data-gview] .gvtop > *")).join(", "));
  await shot(p, "09-เฟรม-ภาพขยาย");
  await p.evaluate(() => { window.__grabDry = true; });
  await p.click("[data-gvsave]"); await sleep(400);
  const t1 = (await toasts(p)).join("|");
  await p.click("[data-gvsave]"); await sleep(400);
  const t2 = (await toasts(p)).join("|");
  check("28.28.3 บันทึกครั้งแรกบอกบันทึกแล้ว ครั้งที่สองบอกว่าบันทึกไว้แล้ว ไม่บันทึกซ้ำ", /บันทึกเฟรมแล้ว/.test(t1) && /บันทึกไว้แล้ว/.test(t2), `${t1} ‖ ${t2}`);
  await p.click("[data-gvcopy]"); await sleep(300);
  check("28.19 คัดลอกภาพบอกขนาด", /คัดลอกภาพแล้ว/.test((await toasts(p)).join("|")) && (await p.evaluate(() => window.__lastGrabCopy?.status)) === "copied");
  check("28.19 ปุ่มส่งไปเป็นปกอยู่ในแถบภาพขยาย", !!(await p.$("[data-gvcover]")));
  await p.keyboard.press("Escape"); await sleep(200);
  check("Esc กลับตาราง", !(await p.$("[data-gview]")));
  check("หน้าเฟรมไม่ล้นแนวนอน และแถบบนไม่ทับกัน", (await noHScroll(p)) && (await overlaps(p, "[data-gtop] .gtop-row > *")).length === 0, (await overlaps(p, "[data-gtop] .gtop-row > *")).join(", "));
  // แท็บฉาก
  await p.evaluate(() => window.__setGrab({ tab: "scenes" })); await sleep(600);
  const keys = await p.$$eval("[data-gscene]", (e) => e.length);
  check("28.25.4 แท็บฉากทั้งเรื่องใช้ keyframe ในหนังก่อน (หนังจำลอง 150 วินาที keyframe ทุก 96 เฟรม 38 ฉาก)", keys === 38, String(keys));
  await shot(p, "10-เฟรม-ฉาก");
  await p.click("[data-gscenes-find]"); await sleep(900);
  check("28.27.1 กดหาแบบละเอียดแล้วรันตรงนั้น ได้จุดเปลี่ยนฉากใหม่", (await p.$$eval("[data-gscene]", (e) => e.length)) === 21 && /ละเอียด/.test(await p.$eval("[data-gscenes-sum]", (e) => e.textContent)));
  await p.click("[data-gscene='370']"); await sleep(500);
  check("28.25.3 กดฉากแล้วขึ้นหน้าต่างเลือกเวลาของทั้งฉาก", !!(await p.$("[data-rangedlg]")) && /170/.test(await p.$eval("[data-rangego]", (e) => e.textContent)), await p.$eval("[data-rangego]", (e) => e.textContent).catch(() => ""));
  await p.keyboard.press("Escape"); await sleep(200);
  await p.close();
}

// ---------------------------------------------------------------- หัวใจ ชั้นวาง หน้าตั้งค่า
{
  const p = await page();
  const m = await p.evaluate(() => { const b = document.querySelector("[data-mid]"); return b?.dataset.mid; });
  check("ชั้นวางมีหนังให้ลอง", !!m);
  await p.click(`[data-mid='${m}']`); await sleep(500);
  check("28.27.3 แผงขวามีปุ่มดูหนัง เล่นด้วย และแยกเฟรม", !!(await p.$("[data-detail-watch]")) && !!(await p.$("[data-detail-playwith]")) && !!(await p.$("[data-detail-grab]")));
  await p.click("[data-detail-playwith]"); await sleep(400);
  const pw = await p.evaluate(() => document.querySelector("[data-playwith-menu]")?.textContent ?? "");
  check("28.27.3 ปุ่มเล่นด้วยเลือกได้ว่าเล่นด้วยโปรแกรมไหน", /ดูใน Medikammer/.test(pw) && /โปรแกรมที่ตั้งไว้/.test(pw), pw);
  await p.keyboard.press("Escape"); await sleep(200);
  await p.click(`[data-mid='${m}']`, { button: "right" }); await sleep(400);
  const sm = await p.evaluate(() => document.querySelector("[data-moviemenu]")?.textContent ?? "");
  check("28.25.1 เมนูคลิกขวาของชั้นวางมี ดูใน Medikammer กับ แยกเฟรม", /ดูใน Medikammer/.test(sm) && /แยกเฟรม/.test(sm), sm.slice(0, 80));
  await p.evaluate(() => [...document.querySelectorAll("[data-moviemenu] *")].find((x) => x.textContent.trim() === "แยกเฟรม" && x.closest("button,[role=menuitem]"))?.closest("button,[role=menuitem]")?.click()); await sleep(1500);
  check("28.25.1 แยกเฟรมจากชั้นวาง พาเข้าหน้าเฟรมพร้อมหน้าต่างเลือกเวลา", !!(await p.$("[data-rangedlg]")));
  await p.click("[data-rangego]"); await sleep(2500);
  await p.click("[data-gcell]:nth-child(3)"); await sleep(400);
  await p.click("[data-gvlike]"); await sleep(400);
  const rec = await p.evaluate((m) => window.__grab().id === m, m);
  check("เรื่องบนชั้นวาง กดหัวใจได้", rec && (await p.$eval("[data-gvlike]", (e) => e.getAttribute("aria-pressed"))) === "true");
  await p.keyboard.press("Escape"); await sleep(200);
  check("28.20 ตารางมีป้ายหัวใจบนภาพที่กด", (await p.$$eval("[data-grab] [data-gcell] [data-gliked]", (e) => e.length)) === 1);
  await p.evaluate(() => window.__setGrab({ tab: "likes" })); await sleep(500);
  check("28.20.1 แท็บเฟรมที่ชอบมีภาพที่กดหัวใจ", (await p.$$eval("[data-grab] [data-glike]", (e) => e.length)) === 1);
  await shot(p, "11-เฟรม-เฟรมที่ชอบ");
  await nav(p, "ชั้นวางหนัง"); await sleep(500);
  check("28.24.10 ชั้นวางขึ้นหัวใจพร้อมจำนวน", (await p.$$eval(`[data-mid='${m}'] [data-likeb]`, (e) => e.map((x) => x.dataset.likeb))).join() === "1");
  check("28.24.7 แผงขวาของชั้นวางมีการ์ดเฟรมที่ชอบ", !!(await p.$("[data-detail-frames] [data-glike]")));
  await shot(p, "12-ชั้นวาง-หัวใจ");
  await p.click("[data-shelfsort]"); await sleep(300); await p.evaluate(() => [...document.querySelectorAll("[data-shelfsortmenu] button, [data-shelfsortmenu] [role=menuitem]")].find((x) => /ดาว|คะแนน/.test(x.textContent))?.click()); await sleep(300);
  await p.evaluate(() => [...document.querySelectorAll("[role=menuitem], [role=menuitemradio], .mm button")].find((x) => x.textContent.trim().startsWith("มีเฟรมที่ชอบ"))?.click()); await sleep(400);
  const shown = await p.$$eval("[data-mid]", (e) => e.length);
  check("28.20 กรองชั้นวางเฉพาะเรื่องที่มีเฟรมที่ชอบ", shown === 1, String(shown));
  // หน้าตั้งค่า
  await nav(p, "ตั้งค่า"); await sleep(400);
  await p.click("[data-setnav=frames]"); await sleep(300);
  check("หน้าตั้งค่ามีหัวข้อเฟรม ชนิดไฟล์ คุณภาพ ที่เก็บ", !!(await p.$("[data-setcard=frames] [data-frames-row=format]")) && !!(await p.$("[data-frames-row=quality]")) && !!(await p.$("[data-frames-row=dir]")));
  await shot(p, "13-ตั้งค่า-เฟรม");
  // สวิตช์บีบไฟล์ PNG (BUGS ข้อ 309) ตั้งต้นปิด กดแล้วค่าตั้งจำ คำอธิบายบอกว่าภาพเหมือนเดิม
  const sw = () => p.$eval("[data-frames-row=pngopt] [role=switch]", (e) => e.getAttribute("aria-checked")).catch(() => null);
  const swTxt = () => p.$eval("[data-frames-row=pngopt] .small", (e) => e.textContent).catch(() => "");
  check("309 แถวบีบไฟล์ PNG อยู่ใต้คุณภาพ สวิตช์ตั้งต้นปิด", (await sw()) === "false" && (await p.evaluate(() => { const r = [...document.querySelectorAll("[data-setcard=frames] .setrow")].map((x) => x.dataset.framesRow); return r.indexOf("pngopt") === r.indexOf("quality") + 1; })), String(await sw()));
  check("309 คำอธิบายตอนเลือก PNG บอกว่าภาพเหมือนเดิมทุกพิกเซล", /ทุกพิกเซล/.test(await swTxt()), await swTxt());
  check("309.1 311.1 คำอธิบายบอกว่าบีบด้วย crate oxipng (ห้องสมุด Rust) ให้เครดิต", (await swTxt()).replace(/[​⁠]/g, "").replace(/\s+/g, " ").includes("บีบด้วย crate oxipng (ห้องสมุด Rust)"), await swTxt());
  await p.click("[data-frames-row=pngopt] [role=switch]"); await sleep(400);
  check("309 กดสวิตช์แล้วเปิด ค่าตั้งจำไว้", (await sw()) === "true", String(await sw()));
  const swBox = await p.$eval("[data-frames-row=pngopt]", (r) => { const a = r.getBoundingClientRect(), b = r.querySelector("[role=switch]").getBoundingClientRect(); return b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5; });
  check("309 สวิตช์อยู่ในกรอบแถว ไม่ล้น", swBox);
  const swEdge = await p.evaluate(() => { const s = document.querySelector("[data-frames-row=pngopt] [role=switch]").getBoundingClientRect(), f = document.querySelector("[data-frames-row=format] [role=radiogroup], [data-frames-row=format] .seg")?.getBoundingClientRect(); return { s: Math.round(s.right), f: f ? Math.round(f.right) : null, tip: !!document.querySelector("[data-frames-row=pngopt] [data-info]") }; });
  check("309 สวิตช์ขอบขวาตรงแนวแถบชนิดไฟล์ และมีปุ่ม ⓘ", swEdge.f !== null && Math.abs(swEdge.s - swEdge.f) <= 2 && swEdge.tip, JSON.stringify(swEdge));
  await shot(p, "13b-ตั้งค่า-เฟรม-บีบPNG");
  await p.evaluate(() => [...document.querySelectorAll("[data-frames-row=format] button")].find((x) => x.textContent.trim() === "JPG")?.click()); await sleep(400);
  check("309 เปลี่ยนเป็น JPG คำอธิบายบอกว่าใช้กับ PNG เท่านั้น", /ใช้กับ PNG เท่านั้น/.test(await swTxt()), await swTxt());
  await nav(p, "เฟรม"); await sleep(300);
  await p.evaluate(() => window.__setGrab({ tab: "grid" })); await sleep(200);
  await p.click("[data-gcell]:nth-child(2)"); await sleep(300);
  check("28.15 เปลี่ยนชนิดในหน้าตั้งค่าเป็น JPG ปุ่มบันทึกบอก JPG", /JPG/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  await p.close();
}

// ---------------------------------------------------------------- จอใหญ่
{
  const p = await page(1920, 1032);
  await nav(p, "ดูหนัง"); await sleep(300);
  await p.evaluate((m) => window.__watchOpen(m, null, 12_000), MOVIE); await sleep(1300);
  check("1920 × 1032 หน้าดูหนังไม่ล้นแนวนอนและแถวปุ่มไม่ทับกัน", (await noHScroll(p)) && (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).length === 0);
  await shot(p, "14-ดูหนัง-1920");
  const errs = p.errs;
  check("ไม่มีข้อผิดพลาดของหน้าเว็บ", errs.length === 0, errs.slice(0, 3).join(" | "));
  await p.close();
}

await b.close();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
