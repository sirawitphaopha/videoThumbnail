// ตัวตรวจถาวรของหน้าคลังภาพ (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html) ในระบบจำลองหน้าโปรแกรม (theme-live-app.html)
// เมนูซ้าย → คลังว่าง → ใส่หัวใจกับภาพที่บันทึก → แบบรายชื่อเรื่อง (ค่าตั้งต้น) → ตัวกรอง → ช่องค้น → แบบแยกตามเรื่อง → แบบตามวันที่เก็บ
// → ภาพย่อถอดเฉพาะที่เห็น → กดภาพดูเต็มจอ → คลิกขวา บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนัง แตกเฟรม → ไฟล์หนังหาย → โครงจาง
// เบราว์เซอร์ไม่มีหน้าต่าง ไม่ขึ้นจอ · ใช้: npx vite --port 1420 แล้ว node scripts/check-gallery.mjs · SHOTS=1 ถ่ายภาพลงโฟลเดอร์ในอาร์กิวเมนต์แรก
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-12-04/คลังภาพ";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL); await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 }); await p.waitForTimeout(2200);
await p.evaluate(() => {
  localStorage.removeItem("ms.galLayout");
  const ti = window.__TAURI_INTERNALS__, orig = ti.invoke.bind(ti);
  window.__log = []; window.__delay = {};
  ti.invoke = async (cmd, args) => {
    window.__log.push({ cmd, args: structuredClone(args ?? {}, { transfer: [] }) });
    const d = window.__delay[cmd]; if (d) await new Promise((r) => setTimeout(r, d));
    return orig(cmd, args);
  };
});
const log = (cmd) => p.evaluate((c) => window.__log.filter((x) => x.cmd === c).map((x) => { const { out: _out, ...rest } = x.args; return { ...rest.req, ...rest }; }), cmd);
const clearLog = () => p.evaluate(() => { window.__log = []; });
const navOn = () => p.evaluate(() => document.querySelector("[data-navbar] .nav.on .navtxt")?.textContent.trim() ?? "");
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(120); } return null; };
const goNav = (label) => p.evaluate((l) => [...document.querySelectorAll("[data-navbar] .nav")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)?.click(), label);
const shot = async (name, sel) => { if (!SHOTS) return; const el = sel ? await p.$(sel) : null; await (el ?? p).screenshot({ path: `${OUT}/${name}.png` }); };
const cells = () => p.$$eval("[data-gallery] [data-gal-cell]", (xs) => xs.map((x) => x.getAttribute("data-gal-cell")));
const txt = (sel) => p.$eval(sel, (e) => e.textContent.trim()).catch(() => null);

// ---------- เมนูซ้าย ----------
const navs = await p.$$eval("[data-navbar] .nav", (xs) => xs.map((x) => ({ t: x.querySelector(".navtxt")?.textContent.trim(), en: x.textContent })));
const iF = navs.findIndex((x) => x.t === "เฟรม"), iG = navs.findIndex((x) => x.t === "คลังภาพ");
check("เมนูซ้ายมีคลังภาพต่อจากเฟรม", iG > 0 && iG === iF + 1, `เฟรมลำดับ ${iF} คลังภาพลำดับ ${iG}`);
check("เมนูคลังภาพมีคำอังกฤษ Gallery ใต้ไอคอน", /Gallery/.test(navs[iG]?.en ?? ""));

// ---------- คลังว่าง ----------
await goNav("คลังภาพ");
await until(() => p.$("[data-gallery]"));
check("เปิดครั้งแรกเป็นแบบรายชื่อเรื่องด้านซ้าย", (await p.getAttribute("[data-gallery]", "data-gallery")) === "side");
const emp = await until(() => txt("[data-gal-empty]"));
check("ยังไม่มีหัวใจหรือภาพที่บันทึก บอกว่าคลังว่างพร้อมวิธีเก็บภาพ", /ยังไม่มีภาพในคลัง.*หน้าเฟรม/.test(emp ?? ""), emp ?? "ไม่ขึ้น");

// ---------- ใส่หัวใจกับภาพที่บันทึก ----------
const lib = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
const [A, B] = lib.movies.filter((m) => !m.missing).slice(0, 2);

const likesA = [120, 480, 960], likesB = [240, 720];
await p.evaluate(async ({ A, B, likesA, likesB }) => {
  const inv = window.__TAURI_INTERNALS__.invoke;
  // ข้อมูลตั้งต้นจำลองของที่เก็บก่อนโปรแกรมจดวันที่ (ไม่มี at) · ข้อ 202.5 ปิดธงแล้วกดหัวใจจริงทีหลัง
  window.__noAt = true;
  for (const n of likesA) await inv("set_frame_like", { id: A.id, n, ms: Math.round(n * 1000 / 24), on: true });
  for (const n of likesB) await inv("set_frame_like", { id: B.id, n, ms: Math.round(n * 1000 / 24), on: true });
  // เรื่อง A บันทึกเฟรม 120 (มีหัวใจ) กับเฟรม 1500 (บันทึกโดยไม่ได้กดหัวใจ รู้แค่เลขเฟรม) · เฟรม 960 เคยบันทึกแต่ไฟล์หายไปแล้ว
  const it = (n) => ({ n, ms: Math.round(n * 1000 / 24), ss: n / 24, tSub: Math.round(n * 1000 / 24), cache: null });
  await inv("grab_save", { req: { movie: A.path, id: A.id, items: [it(120), it(1500)], dest: "save", ow: 1280, oh: 720, format: "png", hdr: false }, doc: null, bg: null });
  window.__savedExtra = { [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true }] };
  window.__noAt = false;
}, { A, B, likesA, likesB });
await sleep(400);
const lib2 = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
const a2 = lib2.movies.find((m) => m.id === A.id);
check("ระบบจำลองจดหัวใจของเรื่อง A ครบ 3 เฟรม และภาพที่บันทึก 2 ภาพ", a2?.likes?.length === 3 && a2?.framesSaved?.length === 2, `หัวใจ ${a2?.likes?.length} บันทึก ${a2?.framesSaved?.length}`);

// ---------- แบบรายชื่อเรื่อง (ค่าตั้งต้น) ----------
await until(() => p.$("[data-gal-list] [data-gal-item]"));
await sleep(600);
const listItems = await p.$$eval("[data-gal-list] [data-gal-item]", (xs) => xs.map((x) => ({ k: x.getAttribute("data-gal-item"), t: x.querySelector(".galit b")?.textContent.trim(), sub: x.querySelector(".galit .small")?.textContent.trim(), on: x.classList.contains("on") })));
check("รายชื่อด้านซ้ายข้อแรกคือทุกเรื่อง ตามด้วยสองเรื่องที่มีภาพ", listItems.length === 3 && listItems[0].t === "ทุกเรื่อง", listItems.map((x) => x.t).join(" | "));
check("ทุกเรื่องบอกจำนวนภาพรวม 6 ภาพ (A 4 ภาพ B 2 ภาพ)", listItems[0]?.sub === "6 ภาพ", listItems[0]?.sub);
const rowA = listItems.find((x) => x.k === A.path);
check("แถวของเรื่อง A บอกหัวใจ 3 บันทึกแล้ว 2", rowA?.sub === "หัวใจ 3 บันทึกแล้ว 2", rowA?.sub);
check("เปิดมาเลือกเรื่องแรกในรายชื่อไว้", listItems[1]?.on === true);
const firstKey = listItems[1]?.k;
let cs = await cells();
check("ทางขวาแสดงเฉพาะภาพของเรื่องที่เลือก", cs.length > 0 && cs.every((k) => k.startsWith(firstKey + "|")), `${cs.length} ภาพ`);
check("หัวทางขวาเป็นชื่อเรื่องที่เลือก", (await txt("[data-gal-title]")) === listItems[1]?.t, await txt("[data-gal-title]"));
await p.click(`[data-gal-list] [data-gal-item="${A.path.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`);
await sleep(300);
cs = await cells();
check("กดเรื่อง A ทางขวาเหลือภาพของ A 4 ภาพ เรียงตามเวลาในหนัง", cs.join(",") === [120, 480, 960, 1500].map((n) => `${A.path}|${n}`).join(","), cs.map((k) => k.split("|")[1]).join(","));
const marks = await p.$$eval("[data-gallery] [data-gal-cell]", (xs) => xs.map((x) => ({ n: x.getAttribute("data-gal-cell").split("|")[1], like: !!x.querySelector("[data-gal-liked]"), saved: !!x.querySelector("[data-gal-saved]"), lost: !!x.querySelector("[data-gal-lost]"), cap: x.querySelector(".gcap")?.textContent })));
const mk = Object.fromEntries(marks.map((m) => [m.n, m]));
check("เฟรม 120 มีทั้งป้ายหัวใจและป้ายบันทึกแล้ว", mk[120]?.like && mk[120]?.saved);
check("เฟรม 480 มีป้ายหัวใจอย่างเดียว", mk[480]?.like && !mk[480]?.saved && !mk[480]?.lost);
check("เฟรม 960 ไฟล์ที่บันทึกหายไปแล้ว ขึ้นป้ายไฟล์หาย", mk[960]?.lost === true);
check("เฟรม 1500 บันทึกโดยไม่ได้กดหัวใจ ใต้ภาพบอกเลขเฟรม", mk[1500]?.saved && !mk[1500]?.like && /เฟรม 1,500/.test(mk[1500]?.cap ?? ""), mk[1500]?.cap);
check("ใต้ภาพที่กดหัวใจบอกเวลาในหนังกับเลขเฟรม", /0:05\.000.*เฟรม 120/.test(mk[120]?.cap ?? ""), mk[120]?.cap);
await shot("1-แบบรายชื่อเรื่อง");
await p.click('[data-gal-list] [data-gal-item=""]');
await sleep(300);
cs = await cells();
check("กดทุกเรื่อง ทางขวาแสดงภาพทุกเรื่อง 6 ภาพ หัวเป็นทุกเรื่อง", cs.length === 6 && (await txt("[data-gal-title]")) === "ทุกเรื่อง", `${cs.length} ภาพ`);

// ---------- ภาพย่อ ----------
const thumbs = await until(async () => { const n = await p.$$eval("[data-gallery] [data-gal-cell] img", (xs) => xs.length); return n === 6 ? n : 0; }, 6000);
check("ภาพย่อขึ้นครบทั้ง 6 ภาพ", thumbs === 6);
const fr = await log("vid_frames");
check("ภาพย่อถอดจากหนังทีละภาพ สูง 216 จุด", fr.length >= 5 && fr.every((x) => x.count === 1 && x.h === 216), `${fr.length} ครั้ง`);
check("ภาพย่อของเฟรม 480 ถอดที่เวลา 20 วินาที", fr.some((x) => Math.abs(x.ss - 20) < 0.01 && x.movie === A.path));
check("เฟรม 1500 ที่รู้แค่เลขเฟรม อ่านตารางเวลาของหนังก่อนถอด", (await log("vid_table")).some((x) => x.movie === A.path) && fr.some((x) => Math.abs(x.ss - 62.5) < 0.01));
const radius = await p.$eval("[data-gallery] .gimg", (e) => getComputedStyle(e).borderTopLeftRadius);
check("ภาพในคลังมุมเหลี่ยม", radius === "0px", radius);

// ---------- ตัวกรอง ----------
const segClick = (group, label) => p.evaluate(({ group, label }) => [...document.querySelectorAll(`[data-gal-head] [aria-label="${group}"] button`)].find((x) => x.textContent.trim() === label)?.click(), { group, label });
await segClick("กรองภาพ", "หัวใจ"); await sleep(200);
cs = await cells();
check("กรองหัวใจ เหลือ 5 ภาพที่กดหัวใจ", cs.length === 5 && !cs.includes(`${A.path}|1500`), `${cs.length} ภาพ`);
await segClick("กรองภาพ", "บันทึกแล้ว"); await sleep(200);
cs = await cells();
check("กรองบันทึกแล้ว เหลือ 2 ภาพที่ไฟล์ยังอยู่ ไม่นับไฟล์หาย", cs.length === 2 && cs.includes(`${A.path}|120`) && cs.includes(`${A.path}|1500`), cs.map((k) => k.split("|")[1]).join(","));
check("กรองบันทึกแล้ว รายชื่อด้านซ้ายเหลือเฉพาะเรื่องที่มีภาพผ่านตัวกรอง", (await p.$$("[data-gal-list] [data-gal-item]")).length === 2);
await segClick("กรองภาพ", "ทั้งหมด"); await sleep(200);

// ---------- ช่องค้น ----------
const nameB = B.name.replace(/\s*\(\d{4}\)$/, "");
await p.fill("[data-gal-bar] .search input", nameB.split(/\s+/)[0]); await sleep(300);
cs = await cells();
check(`ค้นชื่อเรื่อง ${nameB.split(/\s+/)[0]} เหลือภาพของเรื่อง B`, cs.length === 2 && cs.every((k) => k.startsWith(B.path + "|")), `${cs.length} ภาพ`);
await p.fill("[data-gal-bar] .search input", "ไม่มีเรื่องนี้แน่นอน"); await sleep(300);
const noHit = await txt("[data-gal-empty]");
check("ค้นไม่เจอ บอกว่าไม่เจอเรื่องที่ชื่อมีคำนั้น ไม่ใช่คลังว่าง", /ไม่เจอเรื่องที่ชื่อมีคำว่า ไม่มีเรื่องนี้แน่นอน/.test(noHit ?? ""), noHit);
await p.fill("[data-gal-bar] .search input", ""); await sleep(200);

// ---------- เรียงภาพ ----------
const ddOff = await p.$eval('[data-gal-head] [aria-label="เรียงภาพ"], [data-gal-head] .dd', (e) => ({ dis: e.getAttribute("aria-disabled") ?? e.closest("[aria-disabled]")?.getAttribute("aria-disabled"), title: e.getAttribute("title") ?? e.closest("[title]")?.getAttribute("title"), t: e.textContent.trim() })).catch(() => null);
check("ยังไม่มีภาพที่จดวันที่ ปุ่มเรียงกดไม่ได้พร้อมบอกเหตุผล และแสดงตามเวลาในหนัง", !!ddOff && /ตามเวลาในหนัง/.test(ddOff.t) && /จดวันที่/.test(ddOff.title ?? ""), JSON.stringify(ddOff));

// ---------- แบบแยกตามเรื่อง ----------
await segClick("แบบหน้า", "แยกตามเรื่อง"); await sleep(300);
check("สลับเป็นแบบแยกตามเรื่อง", (await p.getAttribute("[data-gallery]", "data-gallery")) === "stack");
const grp = await p.$$eval("[data-gal-group]", (xs) => xs.map((x) => ({ k: x.getAttribute("data-gal-group"), name: x.querySelector(".galgname")?.textContent.trim(), sub: x.querySelector(".galgh .small")?.textContent.trim(), btn: !!x.querySelector("[data-gal-grabpage]"), poster: !!x.querySelector(".galposter"), n: x.querySelectorAll("[data-gal-cell]").length })));
check("แบบแยกตามเรื่อง มีสองกลุ่ม ภาพของทุกเรื่องเรียงต่อกันลงมา", grp.length === 2 && grp.reduce((a, g) => a + g.n, 0) === 6, grp.map((g) => `${g.name} ${g.n}`).join(" | "));
check("หัวกลุ่มมีปก ชื่อเรื่อง ตัวนับ และปุ่มไปหน้าเฟรม", grp.every((g) => g.poster && g.btn && /^หัวใจ \d+ บันทึกแล้ว \d+$/.test(g.sub ?? "")));
check("ไม่มีรายชื่อเรื่องด้านซ้ายในแบบนี้", !(await p.$("[data-gal-list]")));
check("หัวหน้าเป็นคลังภาพ บอกจำนวนเรื่องกับจำนวนภาพ", (await txt("[data-gal-title]")) === "คลังภาพ" && (await txt("[data-gal-sub]")) === "2 เรื่อง 6 ภาพ", await txt("[data-gal-sub]"));
await shot("2-แบบแยกตามเรื่อง");
check("จำแบบที่เลือกไว้ในเครื่อง", (await p.evaluate(() => localStorage.getItem("ms.galLayout"))) === "stack");

// ---------- แบบตามวันที่เก็บ ----------
await segClick("แบบหน้า", "ตามวันที่เก็บ"); await sleep(300);
const dgrp = await p.$$eval("[data-gal-group]", (xs) => xs.map((x) => ({ k: x.getAttribute("data-gal-group"), info: !!x.querySelector(".galgh button:not([data-gal-grabpage])"), n: x.querySelectorAll("[data-gal-cell]").length, names: [...x.querySelectorAll(".gcap .galname")].map((e) => e.textContent.trim()) })));
check("แบบตามวันที่เก็บ ภาพที่ยังไม่มีวันที่รวมกลุ่มเดียว มีปุ่ม ⓘ อธิบาย", dgrp.length === 1 && dgrp[0].k === "ภาพที่เก็บก่อนโปรแกรมจดวันที่" && dgrp[0].info && dgrp[0].n === 6, JSON.stringify(dgrp.map((g) => [g.k, g.n])));
check("ใต้ภาพในแบบตามวันที่บอกชื่อเรื่อง ตัดปีท้ายชื่อ", dgrp[0]?.names.length === 6 && dgrp[0].names.every((s) => s && !/[(]\d{4}[)]$/.test(s)), dgrp[0]?.names.slice(0, 2).join(" | "));
await shot("3-แบบตามวันที่เก็บ");
// BUGS ข้อ 202.5 กดหัวใจตอนนี้ โปรแกรมจดเวลา ภาพขึ้นกลุ่มวันนี้ · ภาพที่บันทึกเมื่อวาน (วันที่จาก grab_saved) อยู่กลุ่มเมื่อวาน · ปุ่มเรียงกดได้
await p.evaluate(async ({ A, B }) => { const now = Date.now(); window.__savedExtra = { [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true, at: now - 86_400_000 }] }; await window.__TAURI_INTERNALS__.invoke("set_frame_like", { id: B.id, n: 1200, ms: 50000, on: true }); }, { A, B });
const likeAt = await p.evaluate(async ({ B }) => (await window.__TAURI_INTERNALS__.invoke("get_library")).movies.find((m) => m.id === B.id)?.likes?.find((l) => l.n === 1200)?.at ?? null, { B });
check("202.5 กดหัวใจแล้วจดเวลาที่กด (ใกล้ตอนนี้)", typeof likeAt === "number" && Math.abs(Date.now() - likeAt) < 60_000, String(likeAt));
// ล้างรายการที่หน้าจำไว้ แล้วสลับตัวกรองให้หน้าอ่านรายการใหม่
await p.evaluate(() => window.__galForget());
await segClick("กรองภาพ", "หัวใจ"); await sleep(100); await segClick("กรองภาพ", "ทั้งหมด");
await until(() => p.$('[data-gal-group="เมื่อวาน"]'), 5000);
await until(() => p.$('[data-gal-group="วันนี้"]'), 5000);
const dg2 = await p.$$eval("[data-gal-group]", (xs) => xs.map((x) => [x.getAttribute("data-gal-group"), x.querySelectorAll("[data-gal-cell]").length]));
check("ภาพที่มีวันที่เก็บ แบ่งกลุ่มตามวัน วันนี้ เมื่อวาน แล้วกลุ่มที่ไม่มีวันที่", dg2.length === 3 && dg2[0][0] === "วันนี้" && dg2[0][1] === 1 && dg2[1][0] === "เมื่อวาน" && dg2[1][1] === 1 && dg2[2][0] === "ภาพที่เก็บก่อนโปรแกรมจดวันที่" && dg2[2][1] === 5, JSON.stringify(dg2));
const ddOn = await p.$eval("[data-gal-head] .dd", (e) => ({ dis: e.getAttribute("aria-disabled"), t: e.textContent.trim() })).catch(() => null);
check("มีภาพที่จดวันที่แล้ว ปุ่มเรียงกดได้ ค่าตั้งต้นล่าสุดก่อน", !!ddOn && ddOn.dis !== "true" && /ล่าสุดก่อน/.test(ddOn.t), JSON.stringify(ddOn));
await p.evaluate(async ({ A, B }) => { window.__savedExtra = { [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true }] }; await window.__TAURI_INTERNALS__.invoke("set_frame_like", { id: B.id, n: 1200, ms: 50000, on: false }); window.__galForget(); }, { A, B });
await segClick("กรองภาพ", "หัวใจ"); await sleep(100); await segClick("กรองภาพ", "ทั้งหมด"); await sleep(600);

// ---------- กลับแบบรายชื่อ เลือกเรื่อง A ไม่มีหัวกลุ่มซ้ำ ----------
const esc = (s) => s.replace(/\\/g, "\\\\");
await segClick("แบบหน้า", "รายชื่อเรื่อง"); await sleep(200);
await p.click(`[data-gal-list] [data-gal-item="${esc(A.path)}"]`); await sleep(300);
check("เลือกเรื่องเดียวในแบบรายชื่อ ทางขวาไม่มีหัวกลุ่มซ้ำชื่อเรื่อง", (await p.$$("[data-gal-scroll] [data-gal-group]")).length === 0 && (await cells()).length === 4);
const cellOf = (n, m = A) => `[data-gal-cell="${esc(m.path)}|${n}"]`;

// ---------- กดภาพดูเต็มจอ ----------
await clearLog();
await p.click(cellOf(480));
const viewer = await until(() => p.$('button.ivw-btn[title="ปิด (Esc)"]'), 5000);
check("กดภาพที่กดหัวใจแต่ยังไม่บันทึก เปิดตัวดูรูปเต็มจอ", !!viewer);
const full = await until(async () => (await log("grab_full")).find((x) => x.n0 === 480), 4000);
check("ภาพเต็มถอดขนาดจริงลงแคชรอบ gallery ที่เวลา 20 วินาที", full?.run === "gallery" && Math.abs(full.ss - 20) < 0.01 && full.count === 1, JSON.stringify(full));
await sleep(300);
const imgSrc = await p.evaluate(() => [...document.querySelectorAll("img")].map((i) => i.getAttribute("src")).find((s) => s && s.includes("__simgrab")) ?? null);
check("ตัวดูรูปสลับไปใช้ภาพเต็มที่ถอดแล้ว", /__simgrab.480\.png$/.test(imgSrc ?? ""), imgSrc ?? "ไม่เจอ");
await shot("4-ดูเต็มจอ");
await p.keyboard.press("Escape"); await sleep(500);
check("กด Esc ปิดตัวดูรูป", !(await p.$('button.ivw-btn[title="ปิด (Esc)"]')));
await clearLog();
await p.click(cellOf(120)); await sleep(500);
const savedSrc = await p.evaluate(() => [...document.querySelectorAll("img")].map((i) => i.getAttribute("src")).find((s) => s && s.endsWith("frame 120.png")) ?? null);
check("ภาพที่บันทึกแล้วเปิดไฟล์ที่บันทึก ไม่ถอดใหม่", !!savedSrc && !(await log("grab_full")).length, savedSrc ?? "ไม่เจอ");
await p.keyboard.press("Escape"); await sleep(500);

// ---------- คลิกขวา ----------
const ITEMS = "[data-gal-menu] [role=menuitem], [data-gal-menu] button, [data-mmfly] [role=menuitem]"; // เมนูย่อยอยู่กล่องลอยแยก (203.36)
const readMenu = () => p.$$eval(ITEMS, (xs) => xs.map((x) => ({ t: x.textContent.trim(), dis: x.getAttribute("aria-disabled") === "true" || x.disabled, why: x.getAttribute("title") })));
const menuOf = async (n, m = A) => { await p.click(cellOf(n, m), { button: "right" }); await until(() => p.$("[data-gal-menu]"), 3000); return readMenu(); };
const pickMenu = (label) => p.evaluate(({ l, sel }) => [...document.querySelectorAll(sel)].find((x) => x.textContent.trim().startsWith(l))?.click(), { l: label, sel: ITEMS });
let mi = await menuOf(480);
const want = ["ดูภาพเต็มจอ", "บันทึกภาพ", "คัดลอกภาพ", "ส่งไปเป็นปก", "ไปดูหนังตรงเฟรมนี้", "แตกเฟรมรอบภาพนี้", "เปิดโฟลเดอร์ที่เก็บภาพ"];
check("คลิกขวามีเจ็ดข้อ ดูเต็มจอ บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนัง แตกเฟรม เปิดโฟลเดอร์", want.every((w) => mi.some((x) => x.t.startsWith(w))), mi.map((x) => x.t).join(" | "));
const rv = mi.find((x) => x.t.startsWith("เปิดโฟลเดอร์"));
check("ภาพที่ยังไม่บันทึก เปิดโฟลเดอร์กดไม่ได้พร้อมเหตุผล", !!rv?.dis && /ยังไม่ได้บันทึก/.test(rv.why ?? ""), JSON.stringify(rv));
await sleep(400); await shot("5-คลิกขวา");
await clearLog();
// ข้อบันทึกภาพกางเมนูย่อยชนิดไฟล์ (203.36) กดแล้วเลือก บันทึกเป็น PNG
await pickMenu("บันทึกภาพ"); await sleep(200);
const subList = await readMenu();
check("203.36 ข้อบันทึกภาพกางเมนูย่อยทุกชนิดไฟล์ PNG JPG WebP HEIC TIFF", ["PNG", "JPG", "WebP", "HEIC", "TIFF"].every((k) => subList.some((x) => x.t.startsWith(`บันทึกเป็น ${k}`))), subList.map((x) => x.t).join(" | "));
await pickMenu("บันทึกเป็น PNG");
const sv = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "save"), 5000);
check("บันทึกจากคลังภาพ ส่งเฟรม 480 ไปบันทึกด้วยตัวบันทึกของหน้าเฟรม", sv?.req.items?.[0]?.n === 480 && sv.req.ow === 1280, JSON.stringify(sv?.req?.items?.[0]));
check("บันทึกใช้ภาพเต็มที่ถอดไว้แล้ว ไม่ถอดซ้ำ", /__simgrab.480\.png$/.test(sv?.req.items?.[0]?.cache ?? ""), sv?.req.items?.[0]?.cache);
const savedMark = await until(() => p.$(`${cellOf(480)} [data-gal-saved]`), 4000);
check("บันทึกเสร็จ ภาพนั้นขึ้นป้ายบันทึกแล้วเอง", !!savedMark);
const toastTxt = await until(() => p.evaluate(() => document.body.innerText.includes("บันทึกเฟรมแล้ว")), 3000);
check("บันทึกเสร็จขึ้นแถบแจ้งผลบันทึกเฟรมแล้ว", !!toastTxt);
mi = await menuOf(480);
await pickMenu("บันทึกภาพ"); await sleep(200);
const sub2 = await readMenu();
const png2 = sub2.find((x) => x.t.startsWith("บันทึกเป็น PNG")), jpg2 = sub2.find((x) => x.t.startsWith("บันทึกเป็น JPG"));
check("203.45 ภาพที่บันทึกเป็น PNG แล้ว ข้อ PNG กดไม่ได้พร้อมเหตุผล ชนิดอื่นยังบันทึกซ้ำได้", !!png2?.dis && png2.why === "บันทึกเป็น PNG ไม่ได้ ภาพนี้มีไฟล์ PNG อยู่แล้ว" /* 203.45.1 เดิม "บันทึกเป็น PNGไม่ได้ บันทึกเป็น PNG ไว้แล้ว" */ && !!jpg2 && !jpg2.dis, JSON.stringify({ png2, jpg2 }));
await clearLog();
await pickMenu("บันทึกเป็น JPG"); await sleep(200);
await pickMenu("คุณภาพ 90%");
const sv3 = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "save"), 5000);
check("203.45 บันทึกซ้ำเป็น JPG คุณภาพ 90 ส่งชนิด jpg ไปตัวบันทึก", sv3?.req.format === "jpg" && sv3.req.items?.[0]?.n === 480, JSON.stringify(sv3?.req && { format: sv3.req.format, n: sv3.req.items?.[0]?.n }));
await sleep(400);
// เลิกหัวใจ กดหัวใจ (203.36)
mi = await menuOf(480);
check("203.36 ภาพที่มีหัวใจ เมนูมีข้อเลิกหัวใจ", mi.some((x) => x.t === "เลิกหัวใจ" && !x.dis), mi.map((x) => x.t).join(" | "));
await clearLog();
await pickMenu("เลิกหัวใจ");
const unl = await until(async () => (await log("set_frame_like")).find((x) => x.n === 480 && x.on === false), 4000);
check("203.36 กดเลิกหัวใจ ส่งเลิกหัวใจเฟรม 480", !!unl, JSON.stringify(unl));
await until(() => p.evaluate((sel) => !document.querySelector(sel + " [data-gal-liked]"), cellOf(480)), 4000);
mi = await menuOf(480);
check("203.36 เลิกหัวใจแล้ว เมนูกลับเป็นกดหัวใจ", mi.some((x) => x.t === "กดหัวใจ"), mi.map((x) => x.t).join(" | "));
await pickMenu("กดหัวใจ"); await until(() => p.$(cellOf(480) + " [data-gal-liked]"), 4000);
await sleep(300); mi = await menuOf(480);
await clearLog();
await pickMenu("คัดลอกภาพ");
const cp = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "copy"), 5000);
check("คัดลอกภาพส่งเฟรม 480 ไปคัดลอก", cp?.req.items?.[0]?.n === 480);
await sleep(300);
await menuOf(1500);
await clearLog();
await pickMenu("ส่งไปเป็นปก");
await until(async () => (await navOn()) === "ใส่โปสเตอร์", 5000);
check("ส่งไปเป็นปก ไปหน้าใส่โปสเตอร์", (await navOn()) === "ใส่โปสเตอร์", await navOn());
const fc = (await log("grab_full")).find((x) => x.n0 === 1500);
check("ภาพที่รู้แค่เลขเฟรม ถอดภาพเต็มที่เวลาจากตาราง 62.5 วินาที", !!fc && Math.abs(fc.ss - 62.5) < 0.01, JSON.stringify(fc));
await goNav("คลังภาพ"); await sleep(400);
await menuOf(480);
await pickMenu("ไปดูหนังตรงเฟรมนี้");
await until(async () => (await navOn()) === "ดูหนัง", 5000);
check("ไปดูหนังตรงเฟรมนี้ ไปหน้าดูหนัง", (await navOn()) === "ดูหนัง");
await goNav("คลังภาพ"); await sleep(400);
await menuOf(480);
await pickMenu("แตกเฟรมรอบภาพนี้");
await until(async () => (await navOn()) === "เฟรม", 5000);
check("แตกเฟรมรอบภาพนี้ ไปหน้าเฟรม", (await navOn()) === "เฟรม");
await goNav("คลังภาพ"); await sleep(400);

// ---------- ไฟล์หนังหาย ----------
await p.evaluate(({ B }) => { window.__galThumbForget(); window.__emit("movie-updated", { ...B, likes: [{ n: 240, ms: 10000 }, { n: 720, ms: 30000 }], missing: true }); }, { B });
await sleep(300);
await p.click(`[data-gal-list] [data-gal-item="${esc(B.path)}"]`);
const failCell = await until(() => p.$("[data-gal-fail]"), 4000);
check("ไฟล์หนังหายและไม่มีภาพที่บันทึก ช่องภาพบอกว่าดึงภาพไม่ได้ ไม่หมุนรอค้าง", !!failCell);
const mm = await menuOf(240, B);
const cpM = mm.find((x) => x.t.startsWith("คัดลอก"));
check("ไฟล์หนังหาย คัดลอกภาพกดไม่ได้พร้อมเหตุผลไดรฟ์อาจถอดออก", !!cpM?.dis && /ไดรฟ์อาจถอดออก/.test(cpM.why ?? ""), JSON.stringify(cpM));
await p.keyboard.press("Escape"); await sleep(200);

// ---------- โครงจาง ----------
await p.evaluate(() => { window.__delay.grab_saved = 1500; window.__galForget(); });
await segClick("กรองภาพ", "หัวใจ"); await sleep(250);
const sk = await p.$("[data-gal-skel]");
const skCells = await p.$$eval("[data-gal-skel] .gcell", (xs) => xs.length).catch(() => 0);
const loadingWord = await p.evaluate(() => /กำลังโหลด/.test(document.querySelector("[data-gallery]")?.textContent ?? ""));
check("ระหว่างอ่านรายการภาพที่บันทึก ขึ้นโครงจางรูปช่องภาพ ไม่ใช่คำว่ากำลังโหลด", !!sk && skCells >= 8 && !loadingWord, `${skCells} ช่อง`);
const headSk = { t: await txt("[data-gal-title]"), sk: !!(await p.$("[data-gal-subskel]")), sub: await txt("[data-gal-sub]") };
check("ระหว่างอ่านรายการ หัวหน้าเป็นคลังภาพกับตัวนับเป็นโครงจาง ไม่ขึ้นเลขที่ยังไม่ครบ", headSk.t === "คลังภาพ" && headSk.sk && headSk.sub === null, JSON.stringify(headSk));
await shot("6-โครงจาง");
await until(() => p.$("[data-gal-cell]"), 6000);
check("อ่านเสร็จ โครงจางหายแล้วภาพขึ้น", !(await p.$("[data-gal-skel]")) && !!(await p.$("[data-gal-cell]")));
await p.evaluate(() => { window.__delay.grab_saved = 0; });
await segClick("กรองภาพ", "ทั้งหมด"); await sleep(200);

// ---------- ระยะและข้อความบนจอ ----------
// หัวหน้าแถวเดียวเตี้ย 30 จุด เส้นใต้แถว ชื่อหน้ากับช่องค้นหาบนแถบชื่อโปรแกรม ตรงแนวตัวเรียง (BUGS ข้อ 203.17 ถึง 203.25 203.28)
const fit = await p.evaluate(() => [...document.querySelectorAll("[data-gal-head] .galrow")].map((r) => ({ sw: r.scrollWidth, cw: r.clientWidth, h: Math.round(r.getBoundingClientRect().height) })));
check("203.18 203.20 หัวหน้าแถวเดียว สูง 30 จุด ไม่ล้นที่จอ 1280 × 800", fit.length === 1 && fit[0].sw <= fit[0].cw && fit[0].h === 30, JSON.stringify(fit));
const line = await p.$eval("[data-gal-head]", (e) => getComputedStyle(e).borderBottomWidth + " " + getComputedStyle(e).borderBottomStyle);
check("203.17 เส้นแบ่งแนวนอนใต้หัวหน้า", line === "1px solid", line);
const dots = await p.evaluate(() => (document.querySelector("[data-gallery]")?.innerText ?? "").includes("·"));
check("ข้อความบนหน้าคลังภาพไม่มีจุดกลาง", !dots);
const hs = await p.evaluate(() => { const h = (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().height ?? 0); return { btn: h('[data-gal-head] [aria-label="กรองภาพ"] button'), dd: h("[data-gal-head] .dd"), lay: h('[data-gal-head] [aria-label="แบบหน้า"] button') }; });
check("203.20 ปุ่มกรอง ตัวเรียง ปุ่มแบบหน้า สูง 24 จุดเท่ากัน", hs.btn === 24 && hs.dd === 24 && hs.lay === 24, JSON.stringify(hs));
const bar = await p.evaluate(() => { const b = document.querySelector("[data-ttl-slot] [data-gal-bar]"); const s = b?.querySelector(".search"); const g = document.querySelector("[data-gal-sortgrp]"); const br = b?.getBoundingClientRect(), sr = s?.getBoundingClientRect(), gr = g?.getBoundingClientRect();
  return b && s && g ? { shelf: b.classList.contains("shelf-ttl"), title: !!b.querySelector("[data-gal-title]"), bg: getComputedStyle(s).backgroundColor, radius: getComputedStyle(s).borderTopLeftRadius, sL: Math.round(sr.left * 10) / 10, gL: Math.round(gr.left * 10) / 10, gapR: Math.round(br.right - sr.right) } : null; });
check("203.21 203.22 ชื่อหน้ากับช่องค้นหาอยู่บนแถบชื่อโปรแกรม ใช้โครงแถบบนของชั้นวาง", !!bar && bar.shelf && bar.title, JSON.stringify(bar));
check("203.22 ช่องค้นหาพื้นชมพู มุมมน แบบชั้นวาง", !!bar && !["rgb(255, 255, 255)", "rgba(0, 0, 0, 0)", "transparent"].includes(bar.bg) && bar.radius !== "0px", bar && bar.bg + " " + bar.radius);
check("203.24 ช่องค้นหาชิดขวาสุดของแถบ (ห่างขอบไม่เกิน 10 จุด)", !!bar && bar.gapR <= 10, bar && String(bar.gapR));
check("203.25 ขอบซ้ายช่องค้นหาตรงกลุ่มตัวเรียง (ต่างไม่เกิน 1 จุด)", !!bar && Math.abs(bar.sL - bar.gL) <= 1, bar && `${bar.sL} กับ ${bar.gL}`);
const sortT = await txt("[data-gal-head] .dd");
check("203.28 ตัวเรียงขึ้นต้นด้วยคำว่า เรียง", (sortT ?? "").startsWith("เรียง"), sortT);
// ป้ายหัวใจ บันทึกแล้ว อยู่ใต้ภาพ ไม่ทับภาพ (203.19) · เส้นแบ่งระหว่างกลุ่ม (203.23)
await segClick("แบบหน้า", "แยกตามเรื่อง"); await sleep(300);
const mk2 = await p.evaluate(() => [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => { const img = c.querySelector(".gimg").getBoundingClientRect(); return { over: !!c.querySelector(".gmark"), below: [...c.querySelectorAll("[data-gal-liked], [data-gal-saved], [data-gal-lost]")].every((m) => m.getBoundingClientRect().top >= img.bottom - 0.5 && !!m.closest(".gcap")), n: c.querySelectorAll("[data-gal-liked], [data-gal-saved], [data-gal-lost]").length }; }));
check("203.19 ป้ายหัวใจ บันทึกแล้ว ไฟล์หาย อยู่ในบรรทัดใต้ภาพ ไม่ลอยทับภาพ", mk2.some((x) => x.n) && mk2.every((x) => !x.over && x.below), JSON.stringify(mk2.slice(0, 4)));
const sep = await p.evaluate(() => [...document.querySelectorAll("[data-gal-group]")].map((g) => getComputedStyle(g).borderTopWidth));
check("203.23 เส้นแบ่งระหว่างหนังแต่ละเรื่อง กลุ่มแรกไม่มีเส้น กลุ่มถัดไปมีเส้น 1 จุด", sep.length >= 2 && sep[0] === "0px" && sep.slice(1).every((w) => w === "1px"), JSON.stringify(sep));

// ไอคอนบนปุ่มหัวหน้า (203.33)
const ic = await p.evaluate(() => ({ btn: [...document.querySelectorAll("[data-gal-head] .seg button")].map((b) => !!b.querySelector("svg")), dd: !!document.querySelector("[data-gal-head] .dd svg:first-child") }));
check("203.33 ทุกปุ่มกรอง ปุ่มแบบหน้า และตัวเรียงมีไอคอน", ic.btn.length === 6 && ic.btn.every(Boolean) && ic.dd, JSON.stringify(ic));
// บรรทัดใต้ภาพช่องคงที่ ไอคอนบันทึกสีเขียว (203.34 203.37)
const capA = await p.evaluate(() => [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => { const cap = c.querySelector(".gcap"); const t = cap.children[2]?.getBoundingClientRect(), img = c.querySelector(".gimg").getBoundingClientRect(); return { cols: getComputedStyle(cap).gridTemplateColumns.split(" ").length, tX: Math.round(t.left - img.left), sv: c.querySelector("[data-gal-saved] svg")?.getAttribute("stroke") ?? null }; }));
check("203.37 บรรทัดใต้ภาพ 4 ช่อง เวลาเริ่มแนวเดียวกันทุกภาพ", capA.length > 0 && capA.every((x) => x.cols === 4) && new Set(capA.map((x) => x.tX)).size === 1, JSON.stringify(capA.slice(0, 4)));
check("203.34 ไอคอนบันทึกแล้วสีเขียว", capA.some((x) => x.sv) && capA.filter((x) => x.sv).every((x) => x.sv === "seagreen"), JSON.stringify(capA.map((x) => x.sv)));
// หัวเมนูชื่อยาววิ่งวนด้วย transform เมนูไม่หด (203.35 203.42)
await p.click(cellOf(480), { button: "right" }); await until(() => p.$("[data-gal-menu]"), 3000);
// หัวเมนูมีบรรทัดที่สองบอกเวลาและเฟรมของภาพ ตรึงไม่วิ่ง เส้นใต้หัวอยู่ใต้บรรทัดนี้ (203.56)
const mhs = await p.evaluate(() => {
  const m = document.querySelector("[data-gal-menu]"), h = m.querySelector(".mm-head"), s = m.querySelector("[data-mmheadsub]");
  return { head: h.textContent, sub: s?.textContent ?? null, anim: s ? getComputedStyle(s).animationName : null, hb: getComputedStyle(h).borderBottomWidth, sb: s ? getComputedStyle(s).borderBottomWidth : null, below: s ? s.getBoundingClientRect().top >= h.getBoundingClientRect().bottom - 0.5 : false };
});
const cellCap = await p.evaluate((sel) => document.querySelector(sel)?.closest("[data-gal-cell]")?.querySelector(".gcap")?.textContent ?? "", cellOf(480));
const hsFrame = /เฟรม ([\d,]+)$/.exec(mhs.sub ?? "")?.[1];
check("203.56 หัวเมนูคลังภาพบรรทัดที่สองบอกเวลาและเฟรมของภาพที่คลิก ตรึงไม่วิ่ง เส้นใต้หัวย้ายมาใต้บรรทัดนี้", !!mhs.sub && /^(เวลา \d+:\d\d(:\d\d)?\.\d{3}\s+)?เฟรม [\d,]+$/.test(mhs.sub) && !!hsFrame && cellCap.includes(hsFrame) && !/เฟรม|\d:\d\d/.test(mhs.head) && mhs.anim === "none" && mhs.hb === "0px" && mhs.sb === "1px" && mhs.below, JSON.stringify({ hs: mhs, cellCap }));
await p.evaluate(() => { const r = document.querySelector("[data-gal-menu] .mm-run"); if (r) r.textContent = "ชื่อเรื่องยาวมากสำหรับทดสอบการวิ่งของหัวเมนู ".repeat(3); });
await sleep(1200);
const run1 = await p.evaluate(() => { const m = document.querySelector("[data-gal-menu]"); const h = m?.querySelector(".mm-head"), r = h?.querySelector(".mm-run"); return m && r ? { w: Math.round(m.getBoundingClientRect().width), x: new DOMMatrix(getComputedStyle(r).transform).m41, anim: getComputedStyle(r).animationName, ov: h.dataset.ov ?? "", indent: getComputedStyle(h).textIndent } : null; });
await sleep(1500);
const run2 = await p.evaluate(() => { const m = document.querySelector("[data-gal-menu]"); const r = m?.querySelector(".mm-run"); return m && r ? { w: Math.round(m.getBoundingClientRect().width), x: new DOMMatrix(getComputedStyle(r).transform).m41 } : null; });
check("203.35 ชื่อยาวบนหัวเมนูวิ่งเองด้วย transform ไม่ใช้ text-indent", !!run1 && run1.anim === "mm-head-run" && !!run1.ov && run1.indent === "0px", JSON.stringify(run1));
check("203.42 ระหว่างชื่อวิ่ง เมนูกว้างเท่าเดิม และชื่อเลื่อนต่อ ไม่หยุด", !!run1 && !!run2 && run1.w === run2.w && Math.abs(run2.x - run1.x) > 1, JSON.stringify({ run1, run2 }));
await p.keyboard.press("Escape"); await sleep(200);

// ปลายขวาช่องค้นหาตรงขอบไฮไลต์ปุ่มแถวล่าง (203.43)
const endR = await p.evaluate(() => { const s = document.querySelector("[data-gal-bar] .search")?.getBoundingClientRect().right ?? 0; const b = [...document.querySelectorAll("[data-gal-head] .seg button")].map((x) => x.getBoundingClientRect().right); return { s: Math.round(s * 10) / 10, near: Math.min(...b.map((r) => Math.abs(r - s))) }; });
check("203.43 ปลายขวาช่องค้นหาตรงขอบปุ่มแถวล่าง (ต่างไม่เกิน 1 จุด)", endR.near <= 1, JSON.stringify(endR));
// กดดูภาพเต็มจอจากเมนูหลังรายการคำนวณใหม่ระหว่างเมนูเปิด (203.44 ภาพที่เมนูจำไว้เป็นชิ้นเก่า หาด้วยรหัสแทน)
await p.click(cellOf(480), { button: "right" }); await until(() => p.$("[data-gal-menu]"), 3000);
await p.evaluate(async ({ A }) => { const lib = await window.__TAURI_INTERNALS__.invoke("get_library"); const m = lib.movies.find((x) => x.id === A.id); window.__emit("movie-updated", structuredClone(m)); }, { A });
await sleep(400);
await pickMenu("ดูภาพเต็มจอ");
const bigOk = await until(() => p.$(".ivw-btn"), 3000);
check("203.44 รายการคำนวณใหม่ระหว่างเมนูเปิด กดดูภาพเต็มจอแล้วตัวดูรูปยังเปิด", !!bigOk);
await p.keyboard.press("Escape"); await sleep(400);

// ภาพเต็มจอคลิกขวาได้ เมนูลอยทับตัวดูรูป ไม่มีข้อดูภาพเต็มจอ (203.39)
await p.click(cellOf(480)); await until(() => p.$(".ivw-btn"), 4000); await sleep(400);
await p.mouse.click(640, 400, { button: "right" }); await sleep(400);
const vm = await p.evaluate(() => { const m = document.querySelector("[data-gal-menu]"); const v = [...document.querySelectorAll("*")].find((e) => e.querySelector?.(".ivw-btn") && getComputedStyle(e).position === "fixed"); return m ? { onv: m.hasAttribute("data-onviewer"), items: [...m.querySelectorAll("[role=menuitem]")].map((x) => x.textContent.trim()), mz: +getComputedStyle(m).zIndex || 0, vz: v ? +getComputedStyle(v).zIndex || 0 : -1, top: document.elementFromPoint(m.getBoundingClientRect().left + 20, m.getBoundingClientRect().top + 40)?.closest("[data-gal-menu]") === m } : null; });
check("203.39 คลิกขวาในภาพเต็มจอขึ้นเมนูของภาพนั้น ลอยทับตัวดูรูป", !!vm && vm.onv && vm.top, JSON.stringify(vm));
check("203.39 เมนูในภาพเต็มจอไม่มีข้อดูภาพเต็มจอ แต่มีบันทึก คัดลอก หัวใจ", !!vm && !vm.items.some((t) => t.startsWith("ดูภาพเต็มจอ")) && vm.items.some((t) => t.startsWith("บันทึกภาพ")) && vm.items.some((t) => t.startsWith("คัดลอก")), vm && vm.items.join(" | "));
await p.keyboard.press("Escape"); await sleep(200); await p.keyboard.press("Escape"); await sleep(300);

// ช่องที่ยังไม่มี ใส่หัวใจเปล่ากับไอคอนบันทึกสีจาง (203.40)
const slots = await p.evaluate(() => [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => { const k = c.querySelectorAll(".gcap .galmk"); return { a: k[0]?.querySelector("svg") ? (k[0].querySelector("[data-gal-liked]") ? "หัวใจ" : k[0].querySelector("[data-gal-noliked]") ? "หัวใจเปล่า" : "?") : "ว่าง", b: k[1]?.querySelector("svg") ? (k[1].querySelector("[data-gal-saved]") ? "บันทึก" : k[1].querySelector("[data-gal-lost]") ? "หาย" : k[1].querySelector("[data-gal-nosaved]") ? "ยังไม่บันทึก" : "?") : "ว่าง", op: +(getComputedStyle(c.querySelector(".galmk-off") ?? c).opacity) }; }));
check("203.40 ทุกภาพช่องหัวใจกับช่องบันทึกไม่ว่าง ที่ยังไม่มีเป็นไอคอนจาง", slots.length > 0 && slots.every((x) => x.a !== "ว่าง" && x.b !== "ว่าง" && x.a !== "?" && x.b !== "?") && slots.some((x) => x.a === "หัวใจเปล่า" || x.b === "ยังไม่บันทึก") && slots.filter((x) => x.a === "หัวใจเปล่า" || x.b === "ยังไม่บันทึก").every((x) => x.op < 0.6), JSON.stringify(slots));

// แผงข้อมูลรูปของภาพที่บันทึกแล้วมีขนาดไฟล์กับฟอร์แมต อ่านผ่าน MediaInfo (203.46)
await p.click(cellOf(120)); await until(() => p.$(".ivw-btn"), 4000); await sleep(500);
await p.evaluate(() => document.querySelector('.ivw-btn[title="ข้อมูลรูป"]')?.click()); await sleep(500);
const ivInfo = await p.evaluate(() => { const t = document.body.innerText; const after = (k) => { const i = t.indexOf(k); return i < 0 ? null : t.slice(i + k.length, i + k.length + 30).trim().split("\n")[0]; }; return { size: after("ขนาดไฟล์"), fmt: after("ฟอร์แมต"), folder: after("โฟลเดอร์") }; });
check("203.46 ภาพที่บันทึกแล้ว แผงข้อมูลรูปขึ้นขนาดไฟล์ ฟอร์แมต และโฟลเดอร์ ไม่เป็นขีด", !!ivInfo.size && ivInfo.size !== "—" && !!ivInfo.fmt && ivInfo.fmt !== "—" && !!ivInfo.folder, JSON.stringify(ivInfo));
// แผงกางแล้วปุ่มถัดไปหลบมาทางซ้าย หุบแล้วกลับที่เดิม (BUGS ข้อ 807.1 818)
const nextSpot = () => p.evaluate(() => { const b = document.querySelector('button[title^="ถัดไป (→"]'), q = b?.getBoundingClientRect(), r = document.querySelector("[data-facts-open]"); return { ปุ่มขวาสุด: q ? Math.round(q.right) : null, จอ: innerWidth, กาง: !!r }; });
const npOpen = await nextSpot(); await p.evaluate(() => document.querySelector('.ivw-btn[title="ข้อมูลรูป"]')?.click()); await sleep(500); const npShut = await nextSpot();
check("807.1 แผงข้อมูลกาง ปุ่มถัดไปไม่โดนแผงทับ หุบแล้วกลับชิดขวา", npOpen.ปุ่มขวาสุด === null || (npOpen.กาง && npOpen.ปุ่มขวาสุด <= npOpen.จอ - 312 && !npShut.กาง && npShut.ปุ่มขวาสุด > npShut.จอ - 100), JSON.stringify([npOpen, npShut]));
await p.keyboard.press("Escape"); await sleep(200); await p.keyboard.press("Escape"); await sleep(300);
// คลิกขวา ดูรายละเอียดภาพ คล้าย MediaInfo (203.47)
mi = await menuOf(120);
check("203.47 เมนูมีข้อดูรายละเอียดภาพ", mi.some((x) => x.t === "ดูรายละเอียดภาพ" && !x.dis), mi.map((x) => x.t).join(" | "));
await pickMenu("ดูรายละเอียดภาพ");
await until(() => p.$("[data-galinfo] .mih"), 4000); await sleep(800);
const gi = await p.evaluate(() => { const d = document.querySelector("[data-galinfo]"); return d ? { heads: [...d.querySelectorAll(".mih")].map((x) => x.textContent.trim()), keys: [...d.querySelectorAll(".mir > span:first-child")].map((x) => x.textContent.trim()) } : null; });
check("203.47 หน้าต่างรายละเอียดมีส่วนภาพในคลัง (เรื่อง เฟรม บันทึกเป็นไฟล์ ที่อยู่ไฟล์) และ MediaInfo ของไฟล์", !!gi && gi.heads[0] === "ภาพในคลัง" && ["เรื่อง", "เฟรม", "บันทึกเป็นไฟล์", "ที่อยู่ไฟล์"].every((k) => gi.keys.includes(k)) && gi.heads.length >= 2, JSON.stringify(gi && { heads: gi.heads, keys: gi.keys.slice(0, 8) }));
// หน้าต่างรายละเอียด หัวตรึง เส้นใต้หัวไม่เลื่อนหาย ปุ่มปิด กดข้างนอกปิด Esc ปิด (203.48 203.48.1 · web-craft 6.24)
const st = await p.evaluate(async () => { const h = document.querySelector(".dlg:has(.galinfo-scroll) > h4"), sc = document.querySelector("[data-galinfo-scroll]"); if (!h || !sc) return null; const t0 = h.getBoundingClientRect().top, b0 = sc.getBoundingClientRect().top; sc.scrollTop = 300; await new Promise((z) => setTimeout(z, 200)); return { moved: sc.scrollTop, headDy: Math.round(h.getBoundingClientRect().top - t0), boxDy: Math.round(sc.getBoundingClientRect().top - b0), line: getComputedStyle(sc).borderTopWidth, close: !!document.querySelector("[data-galinfo-close]") }; });
check("203.48 เลื่อนเนื้อหาแล้วหัวรายละเอียดภาพไม่ขยับ มีปุ่มปิด", !!st && st.moved > 0 && st.headDy === 0 && st.close, JSON.stringify(st));
check("203.48.1 เส้นใต้หัวอยู่ที่กรอบของกล่องที่เลื่อน ไม่เลื่อนหาย", !!st && st.line === "1px" && st.boxDy === 0, JSON.stringify(st));
await p.click("[data-galinfo-close]"); await sleep(300);
check("203.48 กดปุ่มปิดแล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
await menuOf(120); await pickMenu("ดูรายละเอียดภาพ"); await until(() => p.$("[data-galinfo]"), 3000);
await p.mouse.click(30, 400); await sleep(300);
check("203.48 กดพื้นข้างนอกแล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
await menuOf(120); await pickMenu("ดูรายละเอียดภาพ"); await until(() => p.$("[data-galinfo]"), 3000);
await p.keyboard.press("Escape"); await sleep(300);
check("203.48 กด Esc แล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
mi = await menuOf(1500, A).catch(() => []);
await p.keyboard.press("Escape"); await sleep(200);

check("ไม่มีข้อผิดพลาดในหน้า", !errs.length, errs.slice(0, 3).join(" | "));
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
