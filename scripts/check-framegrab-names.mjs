// ตัวตรวจคำเคาะ BUGS ข้อ 170.5 กับ 170.6 ของหน้าเฟรมและหน้าดูหนัง (ROADMAP 28.31 · docs/PLAN-2026-11-30-เฟรม-เคาะ.md)
// ① ชื่อหนังซ้ำ บันทึกไม่ได้ หน้าต่างเปลี่ยนชื่อ คลิกขวาเปลี่ยนชื่อ · ② ชื่อไฟล์ภาพพร้อมซับ sub tha
// รันกับระบบจำลองหน้าโปรแกรมบนเว็บ เปิด vite พอร์ต 1420 ก่อน · ส่วนที่เปลี่ยนชื่อไฟล์จริง ย้ายโฟลเดอร์ frames จริง อยู่ cargo test grab::names กับรายการเทสบนคอมใน BUGS ข้อ 170.5
// node scripts/check-framegrab-names.mjs [โฟลเดอร์ภาพ] · SHOTS=1 ถ่ายภาพลงโฟลเดอร์นั้น
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-30/เฟรม-เคาะ";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${name}${ok || !info ? "" : `  · ${info}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await chromium.launch();
/** ส่วนหนึ่งของตัวตรวจ ส่วนที่พังกลางทาง (หาปุ่มไม่เจอกับโค้ดเก่า) นับเป็นไม่ผ่านแล้วไปส่วนถัดไป ตอนพิสูจน์ว่าแดงจึงเห็นทุกส่วน */
async function section(fn) {
  try { await fn(); } catch (e) { check("ส่วนนี้ทำต่อไม่จบ", false, String(e).split("\n")[0]); }
  for (const pg of b.contexts().flatMap((c) => c.pages())) await pg.close().catch(() => {});
}
async function page(w = 1280, h = 800) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e)));
  await p.goto(URL); await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 }); await p.waitForTimeout(2200);
  return p;
}
const nav = (p, t) => p.evaluate((t) => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)?.click(), t);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${OUT}/${name}.png` }); };
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent));
const clickText = (p, root, text) => p.evaluate(([root, text]) => { const el = [...document.querySelectorAll(`${root} *`)].find((x) => x.textContent.trim() === text && x.closest("button,[role=menuitem]")); el?.closest("button,[role=menuitem]")?.click(); return !!el; }, [root, text]);
const menuItem = (p, root, text) => p.evaluate(([root, text]) => { const el = [...document.querySelectorAll(`${root} *`)].find((x) => x.textContent.trim() === text)?.closest("button,[role=menuitem]"); return el ? { off: el.getAttribute("aria-disabled") === "true", why: el.title || el.getAttribute("data-why") || "" } : null; }, [root, text]);
/** ชิ้นในกล่องไม่ล้นขอบขวาของกล่อง และกล่องไม่ทำหน้าล้นแนวนอน */
const fits = (p, sel) => p.evaluate((sel) => { const box = document.querySelector(sel); if (!box) return "ไม่มีกล่อง"; const r = box.getBoundingClientRect(); const bad = [...box.querySelectorAll("*")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > r.right + 1).map((e) => e.className || e.tagName); return bad.length ? bad.slice(0, 3).join(", ") : document.documentElement.scrollWidth > innerWidth + 1 ? "หน้าล้นแนวนอน" : ""; }, sel);

// ---------------------------------------------------------------- ① ชื่อหนังซ้ำ
await section(async () => {
  const p = await page();
  const m = await p.evaluate(() => document.querySelector("[data-mid]")?.dataset.mid);
  await p.click(`[data-mid='${m}']`, { button: "right" }); await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม"); await sleep(1500);
  await p.click("[data-rangego]"); await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {}); await sleep(300);
  const before = await p.evaluate(() => window.__grab().movie);
  await p.click("[data-gcell]:nth-child(3)"); await sleep(500);
  await p.evaluate(() => { window.__grabDry = true; window.__grabClash = ["D:\\หนังเก่า\\เรื่องที่ชื่อชน.mkv"]; });
  await p.click("[data-gvsave]"); await sleep(500);
  const ask = await p.$("[data-clash-ask]");
  check("170.5 ① ชื่อชนกับเรื่องอื่น กดบันทึกแล้วขึ้นหน้าต่างชื่อซ้ำ ไม่บันทึก", !!ask && !(await p.evaluate(() => window.__lastGrabSave?.length)));
  check("170.5 ① ไม่ขึ้นข้อความบันทึกไม่สำเร็จแทนหน้าต่าง", !(await toasts(p)).some((t) => /บันทึกเฟรมไม่สำเร็จ/.test(t)), (await toasts(p)).join("|"));
  const rows = await p.$$eval("[data-clash-row]", (e) => e.map((x) => x.dataset.clashRow + ":" + (x.querySelector("[data-clash-rename]")?.getAttribute("aria-disabled") ?? "on")));
  check("170.5 ① หน้าต่างบอกเรื่องนี้กับเรื่องที่ชน เรื่องบนชั้นวางกดเปลี่ยนชื่อได้ เรื่องนอกชั้นวางกดไม่ได้", rows.join() === "self:on,other:true", rows.join());
  check("170.5 ① หน้าต่างชื่อซ้ำไม่ล้นขอบที่ 1280 × 800", (await fits(p, "[data-clash-ask]")) === "", await fits(p, "[data-clash-ask]"));
  await shot(p, "01-ชื่อซ้ำ-หน้าต่าง");
  await p.click("[data-clash-row=self] [data-clash-rename]"); await sleep(400);
  check("170.5 ① กดเปลี่ยนชื่อแล้วขึ้นช่องเปลี่ยนชื่อในหน้าต่าง", !!(await p.$("[data-rename-ask=clash] [data-rename] input")));
  await shot(p, "02-ชื่อซ้ำ-เปลี่ยนชื่อ");
  await p.fill("[data-rename-ask] [data-rename] input", "ชื่อชน"); await sleep(400);
  check("170.5 ① ชื่อใหม่ที่ใช้ไม่ได้ ปุ่มบันทึกชื่อกดไม่ได้พร้อมเหตุผล", (await p.$eval("[data-rename-ask] .minirow .btn", (e) => e.getAttribute("aria-disabled"))) === "true");
  await p.fill("[data-rename-ask] [data-rename] input", "ชื่อใหม่ทดสอบ"); await sleep(400);
  await p.press("[data-rename-ask] [data-rename] input", "Enter"); await sleep(800);
  const after = await p.evaluate(() => window.__grab().movie);
  check("170.5 ① เปลี่ยนชื่อแล้วหน้าต่างปิด หน้าเฟรมตามชื่อไฟล์ใหม่", !(await p.$("[data-clash-ask]")) && !(await p.$("[data-rename-ask]")) && after.endsWith('ชื่อใหม่ทดสอบ.mkv') && after !== before, `${before} → ${after}`);
  await p.evaluate(() => { window.__grabClash = []; });
  await p.click("[data-gvsave]"); await sleep(500);
  const out = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check("170.5 ① เปลี่ยนชื่อแล้วบันทึกได้ ภาพไม่มีซับไม่มีคำว่า sub ในชื่อ", out?.status === "saved" && !/ sub/.test(out.path), JSON.stringify(out));
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
});

// ---------------------------------------------------------------- ② ชื่อไฟล์ภาพพร้อมซับ · คลิกขวาเปลี่ยนชื่อในตาราง
await section(async () => {
  const p = await page();
  await p.evaluate(() => { window.__grabDry = true; });
  await openViewer(p, 0);
  await p.keyboard.press("KeyS"); await sleep(500);
  const subId = await p.evaluate(() => window.__grab().subTrack);
  await p.click("[data-gvsave]"); await sleep(700);
  const s1 = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check("170.5 ② เปิดซับแล้วบันทึก ชื่อไฟล์ต่อท้าย sub กับภาษาของแทร็ก (sub tha)", s1?.status === "saved" && s1.path.endsWith(' sub tha.png'), `${subId} ${JSON.stringify(s1)}`);
  await p.click("[data-gvsave]"); await sleep(700);
  check("170.5 ② แทร็กเดิมบันทึกซ้ำ บอกว่าบันทึกไว้แล้ว", (await p.evaluate(() => window.__lastGrabSave?.[0]?.status)) === "exists");
  const other = await p.evaluate(() => { const g = window.__grab(); return g.subTrack; });
  await p.evaluate((cur) => { const ids = ["f:4"]; window.__setGrab({ subTrack: ids.find((x) => x !== cur) ?? cur }); }, other); await sleep(400);
  await p.click("[data-gvsave]"); await sleep(700);
  const s2 = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check("170.5 ② แทร็กภาษาอื่นได้ชื่อของภาษานั้น (sub eng) ไม่ทับภาพเดิม", s2?.status === "saved" && s2.path.endsWith(' sub eng.png'), JSON.stringify(s2));
  check("170.5 ② ปุ่มบันทึกตอนเปิดซับนับภาพพร้อมซับ ขึ้นว่าบันทึกแล้ว", /บันทึกแล้ว/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  await p.evaluate(() => window.__setGrab({ subTrack: null })); await sleep(300);
  await p.keyboard.press("Escape"); await sleep(300);
  // คลิกขวาเปลี่ยนชื่อในตาราง
  await p.click("[data-gcell]:nth-child(4)", { button: "right" }); await sleep(400);
  const ren = await menuItem(p, "[data-gmenu='grabFrame']", "เปลี่ยนชื่อหนัง");
  check("170.5 ① คลิกขวาภาพในตารางมีข้อเปลี่ยนชื่อหนัง กดได้", !!ren && !ren.off, JSON.stringify(ren));
  // ข้อบันทึกภาพตัวกลาง (BUGS ข้อ 203.49) ตารางเฟรมกางชนิดไฟล์ได้เหมือนทุกจุด
  await p.hover("[data-gmenu='grabFrame'] [data-mm='save']"); await sleep(300);
  const gsv = await p.$$eval("[data-mmfly] [data-mm]", (es) => es.map((e) => e.dataset.mm));
  check("203.49 คลิกขวาภาพในตาราง ข้อบันทึกภาพกาง PNG JPG WebP HEIC TIFF", ["save:png", "save:jpg", "save:webp", "save:heic", "save:tiff"].every((x) => gsv.includes(x)), JSON.stringify(gsv));
  await clickText(p, "[data-gmenu='grabFrame']", "เปลี่ยนชื่อหนัง"); await sleep(400);
  check("170.5 ① กดแล้วขึ้นหน้าต่างเปลี่ยนชื่อ ช่องพิมพ์มีชื่อเดิม", /\S/.test(await p.$eval("[data-rename-ask=rename] [data-rename] input", (e) => e.value).catch(() => "")));
  check("170.5 ① หน้าต่างเปลี่ยนชื่อไม่ล้นขอบ", (await fits(p, "[data-rename-ask]")) === "", await fits(p, "[data-rename-ask]"));
  await shot(p, "03-คลิกขวา-เปลี่ยนชื่อ");
  await p.keyboard.press("Escape"); await sleep(300);
  check("170.5 ① Esc ปิดหน้าต่างเปลี่ยนชื่อ", !(await p.$("[data-rename-ask]")));
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
  await p.close();
});

// ---------------------------------------------------------------- ① หน้าดูหนัง ไฟล์นอกชั้นวางเปลี่ยนชื่อไม่ได้ · เรื่องบนชั้นวางเปลี่ยนแล้วเปิดใหม่ที่เวลาเดิม
await section(async () => {
  const p = await page();
  await nav(p, "ดูหนัง"); await sleep(300);
  await p.evaluate(() => window.__watchOpen("D:\\หนัง\\ฉากตัด (2025).mkv", null, 20_000)); await sleep(1300);
  const box = await p.$("[data-wbox]");
  const r = await box.boundingBox();
  await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2, { button: "right" }); await sleep(400);
  const it = await menuItem(p, "[data-watchmenu]", "เปลี่ยนชื่อหนัง");
  check("170.5 ① หน้าดูหนัง คลิกขวามีข้อเปลี่ยนชื่อหนัง ไฟล์นอกชั้นวางกดไม่ได้พร้อมเหตุผล", !!it && it.off && /ไม่อยู่บนชั้นวาง/.test(it.why), JSON.stringify(it));
  await p.keyboard.press("Escape"); await sleep(200);
  await p.close();
});

// ---------------------------------------------------------------- ③ ที่ว่างไม่พอ แตกเฟรมไม่ได้ ย้ายโฟลเดอร์แคช
await section(async () => {
  const p = await page();
  await p.evaluate(() => { window.__grabFree = 1e9; });
  const m = await p.evaluate(() => document.querySelector("[data-mid]")?.dataset.mid);
  await p.click(`[data-mid='${m}']`, { button: "right" }); await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม"); await sleep(1800);
  const go = await p.$eval("[data-rangego]", (e) => ({ off: e.getAttribute("aria-disabled"), why: e.title }));
  check("170.5 ③ ที่ว่างไม่พอ ปุ่มแตกเฟรมกดไม่ได้ บอกเหตุผลติดปุ่ม", go.off === "true" && /ไดรฟ์ C เหลือ 0\.9 GB แต่ต้องใช้/.test(go.why), JSON.stringify(go));
  check("170.5 ③ หน้าต่างเลือกเวลาบอกเหตุผลกับทางแก้", /ย้ายโฟลเดอร์แคช/.test(await p.$eval("[data-range-space]", (e) => e.textContent).catch(() => "")));
  await shot(p, "04-ที่ว่างไม่พอ-หน้าต่าง");
  await p.$eval("[data-rangego]", (e) => e.click()); await sleep(600);
  check("170.5 ③ กดแตกเฟรมแล้วไม่แตก หน้าต่างยังเปิดอยู่", !!(await p.$("[data-rangedlg]")) && (await p.$$eval("[data-gcell]", (e) => e.length)) === 0);
  await p.keyboard.press("Escape"); await sleep(300);
  const note = await p.$eval("[data-gspace]", (e) => { const s = e.querySelector("span"), lh = parseFloat(getComputedStyle(s).lineHeight) || 20; return { t: e.textContent, lines: Math.round(s.getBoundingClientRect().height / lh), sw: e.scrollWidth, cw: e.clientWidth }; }).catch(() => null);
  check("170.5 ③ หน้าเฟรมขึ้นแถบเตือนทันที ข้อความบรรทัดเดียว ไม่ล้น", !!note && /แตกเฟรมไม่ได้/.test(note.t) && note.lines === 1 && note.sw <= note.cw + 1, JSON.stringify(note));
  await shot(p, "05-ที่ว่างไม่พอ-แถบเตือน");
  await p.click("[data-gspace-move]"); await sleep(700);
  check("170.5 ③ ปุ่มย้ายโฟลเดอร์แคชพาไปหน้าตั้งค่าหัวข้อเฟรม", await p.evaluate(() => { const c = document.querySelector("[data-setcard=frames]"); return !!c && !c.hidden && !!c.querySelector("[data-frames-row=cache]"); }));
  check("170.5 ③ หน้าตั้งค่าบอกที่เก็บแคชกับที่ว่างของไดรฟ์ C", /ไดรฟ์ C ซึ่งเหลือที่ว่าง 0\.9 GB/.test(await p.$eval("[data-frames-cache-at]", (e) => e.textContent)), await p.$eval("[data-frames-cache-at]", (e) => e.textContent));
  await shot(p, "06-ตั้งค่า-แคช");
  await p.evaluate(() => { window.__pickNext = "D:\\แคชเฟรม"; });
  await p.click("[data-frames-cache-pick]"); await sleep(700);
  const at = await p.$eval("[data-frames-cache-at]", (e) => e.textContent);
  check("170.5 ③ เลือกโฟลเดอร์แคชใหม่ หน้าตั้งค่าบอกโฟลเดอร์กับที่ว่างของไดรฟ์ D", /D:\\แคชเฟรม บนไดรฟ์ D ซึ่งเหลือที่ว่าง/.test(at), at);
  await nav(p, "เฟรม"); await sleep(800);
  check("170.5 ③ ย้ายแล้วกลับมาหน้าเฟรม แถบเตือนหายเอง", !(await p.$("[data-gspace]")));
  await p.click("[data-gask]"); await sleep(500);
  await p.click("[data-rangego]"); await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {}); await sleep(300);
  check("170.5 ③ ย้ายแล้วแตกเฟรมได้", (await p.$$eval("[data-gcell]", (e) => e.length)) > 0);
  await nav(p, "ตั้งค่า"); await sleep(400);
  await p.$eval("[data-frames-cache-reset]", (e) => e.click()).catch(() => {}); await sleep(300);
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
  await p.close();
});

// ---------------------------------------------------------------- ④ หนัง HDR ถามก่อนเปลี่ยนเป็น HEIC · 4.5 ดรอปดาวน์ชนิดไฟล์ข้างปุ่มบันทึก
/** เปิดหน้าเฟรมของหนังลำดับ i บนชั้นวาง แล้วขยายภาพที่ 3 */
async function openViewer(p, i) {
  await nav(p, "ชั้นวางหนัง"); await sleep(400);
  const m = await p.evaluate((i) => document.querySelectorAll("[data-mid]")[i]?.dataset.mid, i);
  await p.click(`[data-mid='${m}']`, { button: "right" }); await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม"); await sleep(1500);
  await p.click("[data-rangego]"); await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {}); await sleep(300);
  await p.click("[data-gcell]:nth-child(3)"); await sleep(500);
}
await section(async () => {
  const p = await page();
  // HDR logic ล้วน
  const d = await p.evaluate(() => { const R = window.__hdrLib?.richDecide, H = { hdr: true, deep: true, bits: 10 }, S = { hdr: false, deep: false, bits: 8 }, T = { hdr: false, deep: true, bits: 10 };
    if (!R) return "ไม่มีตัวตัดสิน";
    // PNG 16 บิตเปิดอยู่ (ตั้งต้นตั้งแต่ BUGS ข้อ 482.9) หนัง HDR บันทึก PNG 16 บิตเลยไม่ต้องถาม ข้อถามจึงลองแบบปิด PNG 16 บิต (BUGS ข้อ 493.2)
    return [R(S, "png", undefined, false), R(H, "heic", undefined, false), R(H, "png", "heic", false), R(H, "png", "sdr", false), R(H, "png", undefined, false), R(T, "jpg", undefined, false), R(null, "png", undefined, false)].map((x) => JSON.stringify(x)).join(" ") + " | " + JSON.stringify(R(H, "png", undefined, true)); });
  check("170.5 ④ ตัดสินใจถามเฉพาะหนัง HDR หรือ 10 บิตที่ยังไม่ตอบและยังไม่ได้ตั้ง HEIC", d === '{"hdr":false} {"hdr":true} {"format":"heic","hdr":true} {"hdr":false} "ask" "ask" {"hdr":false} | {"hdr":true}', d);
  // หน้าต่างถามขึ้นเฉพาะตอนปิด PNG 16 บิต ปิดสวิตช์ในหน้าตั้งค่า เฟรม ก่อนลอง (BUGS ข้อ 493.2)
  await p.evaluate(() => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")?.click()); await sleep(400);
  await p.click("[data-setnav=frames]"); await sleep(300);
  await p.click("[data-frames-row=png16] button[aria-checked]"); await sleep(300);
  check("170.5 ④ ปิดสวิตช์ PNG 16 บิตในหน้าตั้งค่าแล้ว", (await p.getAttribute("[data-frames-row=png16] button[aria-checked]", "aria-checked")) === "false");
  await p.evaluate(() => { window.__grabDry = true; window.__grabColor = { transfer: "smpte2084", primaries: "bt2020", matrix: "bt2020nc", range: "tv", bits: 10, hdr: true, deep: true }; });
  await openViewer(p, 0);
  await p.click("[data-gvsave]"); await sleep(600);
  const title = await p.evaluate(() => document.querySelector("[data-hdr-ask]")?.closest(".dlg")?.querySelector("h4")?.textContent ?? "");
  check("170.5 ④ หนัง HDR กดบันทึก ขึ้นหน้าต่างถามว่าเปลี่ยนเป็น HEIC ไหม ยังไม่บันทึก", /HDR/.test(title) && /HEIC/.test(title) && !(await p.evaluate(() => window.__lastGrabSave?.length)), title);
  check("170.5 ④ ปุ่มไม่เปลี่ยนบอกชนิดที่ตั้งไว้ PNG", /ไม่เปลี่ยน บันทึกเป็น PNG/.test(await p.$eval("[data-hdr-keep]", (e) => e.textContent)));
  await shot(p, "07-HDR-ถาม");
  await p.keyboard.press("Escape"); await sleep(400);
  check("170.5 ④ ปิดหน้าต่างด้วย Esc ไม่บันทึก", !(await p.$("[data-hdr-ask]")) && !(await p.evaluate(() => window.__lastGrabSave?.length)));
  await p.click("[data-gvsave]"); await sleep(600);
  await p.click("[data-hdr-keep]"); await sleep(700);
  const r1 = await p.evaluate(() => ({ req: window.__lastSaveReq, out: window.__lastGrabSave?.[0] }));
  check("170.5 ④ ไม่เปลี่ยน บันทึกเป็นภาพธรรมดาตามชนิดที่ตั้ง (PNG) ไม่ส่งแบบ HDR", r1.req?.hdr === false && !r1.req?.format && (r1.out?.path ?? "").endsWith(".png"), JSON.stringify(r1));
  await p.keyboard.press("ArrowRight"); await sleep(300);
  await p.click("[data-gvsave]"); await sleep(700);
  check("170.5 ④ ตอบแล้วจำไว้ เฟรมถัดไปไม่ถามซ้ำ", !(await p.$("[data-hdr-ask]")) && (await p.evaluate(() => window.__lastGrabSave?.[0]?.status)) === "saved");
  // หนังเรื่องที่สอง ตอบเปลี่ยนเป็น HEIC
  await openViewer(p, 1);
  check("170.5 ④ หนังอีกเรื่องยังไม่เคยตอบ ปุ่มบอกชนิดที่ตั้งไว้", /บันทึก PNG/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  await p.click("[data-gvsave]"); await sleep(600);
  check("170.5 ④ หนังอีกเรื่องถามใหม่ (จำแยกตามเรื่อง)", !!(await p.$("[data-hdr-ask]")));
  await p.click("[data-hdr-heic]"); await sleep(700);
  const r2 = await p.evaluate(() => ({ req: window.__lastSaveReq, out: window.__lastGrabSave?.[0] }));
  check("170.5 ④ เปลี่ยนเป็น HEIC ส่งแบบ HDR ได้ไฟล์ .heic", r2.req?.hdr === true && r2.req?.format === "heic" && (r2.out?.path ?? "").endsWith(".heic"), JSON.stringify(r2));
  check("170.5 ④ ตอบเปลี่ยนแล้วปุ่มบันทึกบอก HEIC เฉพาะเรื่องนี้", /บันทึก(แล้ว| HEIC)/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  // 4.5 ดรอปดาวน์ชนิดไฟล์
  await p.evaluate(() => { window.__grabColor = undefined; });
  check("170.6 ข้างปุ่มบันทึกมีดรอปดาวน์ชนิดไฟล์ ชนิด PNG ไม่มีแถบเลื่อนคุณภาพ", !!(await p.$("[data-gview] [data-gfmt] .dd")) && !(await p.$("[data-gview] [data-gqual]")));
  const pick = async (label) => { await p.click("[data-gview] [data-gfmt] .dd"); await sleep(250); await p.evaluate((l) => [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith(l))?.click(), label); await sleep(400); };
  await pick("JPG");
  check("170.6 เลือก JPG แล้วขึ้นแถบเลื่อนคุณภาพ", !!(await p.$("[data-gview] [data-gqual] [role=slider]")));
  await shot(p, "08-ดรอปดาวน์-JPG");
  const q0 = Number(await p.$eval("[data-gview] [data-gqual] [role=slider]", (e) => e.getAttribute("aria-valuenow")));
  await p.focus("[data-gview] [data-gqual] [role=slider]"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await sleep(700);
  await pick("WebP");
  check("170.6 เลือก WebP แถบเลื่อนหายไป", !(await p.$("[data-gview] [data-gqual]")));
  await pick("HEIC");
  check("170.6 เลือก HEIC แถบเลื่อนกลับมา", !!(await p.$("[data-gview] [data-gqual]")));
  check("แถบบนของภาพขยายมีดรอปดาวน์แล้วยังไม่ทับกันที่ 1280 × 800", (await p.evaluate(() => { const els = [...document.querySelectorAll("[data-gview] .gvtop > *")].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()); for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], c = els[j]; if (a.width && c.width && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) return false; } return document.documentElement.scrollWidth <= innerWidth + 1; })));
  await p.keyboard.press("Escape"); await sleep(300);
  await nav(p, "ตั้งค่า"); await sleep(400);
  await p.click("[data-setnav=frames]"); await sleep(300);
  const set = await p.evaluate(() => ({ on: [...document.querySelectorAll("[data-frames-row=format] button")].find((x) => x.getAttribute("aria-pressed") === "true" || x.classList.contains("on"))?.textContent.trim(), q: Number(document.querySelector("[data-frames-row=quality] [role=slider]")?.getAttribute("aria-valuenow")) }));
  check("170.6 ที่เลือกในหน้าเฟรมจำเป็นค่าตั้ง หน้าตั้งค่าเป็น HEIC และคุณภาพเพิ่มตามที่เลื่อน", set.on === "HEIC" && set.q === q0 + 2, `${JSON.stringify(set)} เดิม ${q0}`);
  check("170.5 ④ หน้าตั้งค่าบอกว่าจำคำตอบหนัง HDR ไว้ 2 เรื่อง", /จำคำตอบไว้ 2 เรื่อง/.test(await p.$eval("[data-frames-hdr-count]", (e) => e.textContent).catch(() => "")));
  await p.click("[data-frames-hdr-clear]"); await sleep(400);
  check("170.5 ④ กดลืมคำตอบแล้วไม่เหลือคำตอบ ปุ่มกดไม่ได้พร้อมเหตุผล", /ยังไม่มีคำตอบ/.test(await p.$eval("[data-frames-hdr-count]", (e) => e.textContent)) && (await p.$eval("[data-frames-hdr-clear]", (e) => e.getAttribute("aria-disabled"))) === "true");
  await shot(p, "09-ตั้งค่า-HDR");
  // ปุ่มที่ตั้งต้นกับปุ่มลืมคำตอบกว้างเท่ากัน ขอบซ้ายตรงกัน (BUGS ข้อ 203.75)
  const bw = await p.evaluate(() => ["[data-frames-cache-reset]", "[data-frames-hdr-clear]"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.left * 10) / 10]; }));
  check("203.75 ปุ่มที่ตั้งต้นกับปุ่มลืมคำตอบกว้างเท่ากัน ขอบซ้ายตรงกัน", bw[0][0] === bw[1][0] && bw[0][1] === bw[1][1] && bw[0][0] > 0, JSON.stringify(bw));
  // แถบคุณภาพภาพเฟรม ขั้นบันไดคู่ช่องพิมพ์ · PNG จางกดไม่ได้พร้อมเหตุผล · JPG กดได้ พิมพ์ 70 แล้วแถบไป 70 (BUGS ข้อ 203.74)
  const fqOf = () => p.evaluate(() => { const q = document.querySelector("[data-frames-q]"), r = q.querySelector(".range"), i = q.querySelector("input"); return { off: q.getAttribute("aria-disabled"), op: getComputedStyle(r).opacity, dis: i.disabled, v: r.getAttribute("aria-valuenow"), ticks: q.querySelectorAll("[data-rtick]").length, why: q.title }; });
  await p.evaluate(() => [...document.querySelectorAll("[data-frames-row=format] button")].find((x) => x.textContent.trim() === "PNG")?.click()); await sleep(300);
  const fqPng = await fqOf();
  await p.evaluate(() => [...document.querySelectorAll("[data-frames-row=format] button")].find((x) => x.textContent.trim() === "JPG")?.click()); await sleep(300);
  const fqJpg = await fqOf();
  await p.click("[data-frames-q] input"); await p.keyboard.type("70"); await sleep(400);
  const fq70 = await fqOf();
  check("203.74 ภาพเฟรม PNG แถบคุณภาพกับช่องพิมพ์จางกดไม่ได้ ชี้แล้วบอกเหตุผล", fqPng.off === "true" && Number(fqPng.op) < 0.6 && fqPng.dis && /PNG ไม่เสียคุณภาพ/.test(fqPng.why) && fqPng.ticks === 6, JSON.stringify(fqPng));
  check("203.74 ภาพเฟรม JPG แถบกดได้ พิมพ์ 70 แล้วแถบไป 70", fqJpg.off === null && !fqJpg.dis && fq70.v === "70", JSON.stringify({ fqJpg, fq70 }));
  await p.evaluate(() => [...document.querySelectorAll("[data-frames-row=format] button")].find((x) => x.textContent.trim() === "PNG")?.click()); await sleep(300);
  // ปุ่มทุกแถวขอบขวาตรงกัน แถวที่ไม่มี ⓘ เว้นที่เท่า ⓘ · ⓘ ทุกตัวอยู่แนวเดียวกัน (BUGS ข้อ 255) · แถบคุณภาพยาว 320 เท่าหัวข้อกราฟเสียง (BUGS ข้อ 254)
  const fa = await p.evaluate(() => [...document.querySelectorAll("[data-setcard=frames] [data-frames-row]")].map((r) => { const kids = [...r.children[1].querySelectorAll(":scope > *")], ib = kids.find((k) => k.classList.contains("infob")), ctl = kids.filter((k) => k !== ib);
    return { row: r.dataset.framesRow, ctlR: Math.round(Math.max(...ctl.map((k) => k.getBoundingClientRect().right))), ibL: ib ? Math.round(ib.getBoundingClientRect().left) : null }; }));
  const sliderW = await p.evaluate(() => Math.round(document.querySelector("[data-frames-row=quality] .qrange > :first-child").getBoundingClientRect().width));
  check("255 หัวข้อเฟรม ปุ่มทุกแถวขอบขวาตรงกัน ⓘ ทุกตัวอยู่แนวเดียวกัน", new Set(fa.map((x) => x.ctlR)).size === 1 && new Set(fa.filter((x) => x.ibL != null).map((x) => x.ibL)).size === 1, JSON.stringify(fa));
  check("254 หัวข้อเฟรม แถบคุณภาพยาว 320 เท่าแถบของหัวข้อกราฟเสียง", sliderW === 320, `${sliderW}`);
  const pk = await p.evaluate(() => ["[data-frames-pick]", "[data-frames-cache-reset]", "[data-frames-hdr-clear]"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }));
  check("255.1 ปุ่มที่ตั้งต้นกับลืมคำตอบกว้างเท่าปุ่มเลือกโฟลเดอร์ ขอบซ้ายตรงกัน", pk.every((x) => x[0] === pk[0][0] && x[1] === pk[0][1]), JSON.stringify(pk));
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
  await p.close();
});

console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
await b.close();
process.exit(fail ? 1 : 0);
