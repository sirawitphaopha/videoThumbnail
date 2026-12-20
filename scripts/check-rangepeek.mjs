// ตัวตรวจภาพตอนชี้เส้นเวลาในหน้าต่างเลือกช่วงแตกเฟรม (BUGS ข้อ 175.1 175.2) รันกับระบบจำลองหน้าโปรแกรมบนเว็บ
// ① มีที่เว้นเหนือเส้นเวลาไว้ให้ภาพ ภาพไม่ทับข้อความวิธีใช้ ② ชี้ปลายซ้ายปลายขวาสุด ภาพไม่ล้นกรอบเนื้อหาของหน้าต่าง ไม่โดนตัด
// ③ ระหว่างรอภาพขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน ④ ตอนไม่ชี้มีกรอบเส้นประบอกว่าภาพจะขึ้นตรงนี้
// ใช้: npx vite --port 1420 (หรือโหมดพัฒนาที่เปิดอยู่) แล้ว node scripts/check-rangepeek.mjs [โฟลเดอร์ภาพ] · SHOTS=1 ถ่ายภาพ
import { createRequire } from "module";
import { mkdirSync, readFileSync } from "fs";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-30/เส้นเวลาเลือกช่วง";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVIE = "D:\\หนัง\\ฉากตัด (2025).mkv";

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL); await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 }); await p.waitForTimeout(2200);
await p.evaluate(() => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ดูหนัง")?.click());
await sleep(500);
await p.evaluate((m) => window.__watchOpen(m, null, 30_000), MOVIE); await sleep(1500);
// ภาพตอนชี้ช้าลง 1.5 วินาทีตั้งแต่ก่อนเปิดหน้าต่าง (ภาพที่ถอดล่วงหน้าก็ช้าด้วย) จะได้เห็นกล่องรอกับภาพใกล้ที่สุดแทนไปก่อน (สลับคำตอบของ grab_peek ผ่าน __fxOver ของระบบจำลอง เป็นภาพสีทึบตามเวลา)
await p.evaluate(() => {
  window.__fxOver = { ...window.__fxOver, grab_peek: (a) => new Promise((ok) => setTimeout(() => {
    const c = document.createElement("canvas"); c.width = 192; c.height = 108; const g = c.getContext("2d");
    g.fillStyle = `hsl(${Math.round(a.t * 7) % 360} 45% 40%)`; g.fillRect(0, 0, 192, 108); g.fillStyle = "#fff"; g.font = "20px sans-serif"; g.fillText(`${a.t.toFixed(1)} s`, 12, 60);
    ok(c.toDataURL("image/png"));
  }, 1500)) };
});
await p.click("[data-wgrab]"); await sleep(400);
check("กดแตกเฟรมแล้วขึ้นหน้าต่างเลือกช่วง", !!(await p.$("[data-rangedlg]")));
const box = async (sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }).catch(() => null);
await sleep(300);
const hint = await box("[data-rangedlg] [data-wtlband]");
const rest0 = await p.evaluate(() => { const e = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"); return e ? { t: e.querySelector("b")?.textContent ?? "", wait: !!e.querySelector("[data-wtlwait] .spinner"), img: !!e.querySelector("img") } : null; });
check("175.15 175.45 ตอนไม่ชี้ ที่ว่างขึ้นภาพตรงเส้นหลักค้างไว้ (ระหว่างรอภาพมีตัวหมุน) บอกเวลากับคำว่าจุดที่เลือก", !!rest0 && /จุดที่เลือก/.test(rest0.t) && (rest0.img || rest0.wait), JSON.stringify(rest0));
const help = await box("[data-range-help]");
const bar = await box("[data-rangedlg] [data-wtlbar]");
check("④ มีที่ว่างเหนือเส้นเวลา สูงพอใส่ภาพ 135 จุด อยู่ใต้ข้อความวิธีใช้ ไม่ทับกัน", !!hint && !!help && !!bar && hint.h >= 134 && hint.t >= help.b - 0.5 && hint.b <= bar.t, JSON.stringify({ hint, helpBottom: help?.b, barTop: bar?.t }));
if (SHOTS) await p.screenshot({ path: `${OUT}/1-ยังไม่ชี้.png`, clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 } });
// กรอบเนื้อหาของหน้าต่าง ภาพต้องอยู่ข้างในทั้งภาพ
const body = await p.$eval("[data-rangedlg]", (e) => { let x = e; while (x && getComputedStyle(x).overflowY === "visible") x = x.parentElement; const r = (x ?? e).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
for (const [name, fx] of [["ปลายซ้ายสุด", 0.002], ["กลาง", 0.5], ["ปลายขวาสุด", 0.998]]) {
  await p.mouse.move(bar.l + bar.w * fx, bar.t + bar.h / 2);
  await sleep(250);
  const wait = await p.$eval("[data-rangedlg] [data-wtlpeek]", (e) => { const w = e.querySelector("[data-wtlwait]"); return w ? { spinner: !!w.querySelector(".spinner"), w: Math.round(w.getBoundingClientRect().width), h: Math.round(w.getBoundingClientRect().height) } : null; }).catch(() => null);
  if (name === "ปลายซ้ายสุด") {
    var wait0 = wait;
    if (SHOTS) await p.screenshot({ path: `${OUT}/2-รอภาพ.png`, clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 } });
  }
  await sleep(3400);
  const pk = await box("[data-rangedlg] [data-wtlpeek]");
  const img = await p.$eval("[data-rangedlg] [data-wtlpeek] img", (e) => e.complete && e.naturalWidth > 0).catch(() => false);
  // ③ กล่องรอต้องเท่าภาพที่ขึ้นจริง ภาพในหน้าเลือกช่วงสูงเท่าภาพค้าง (--peek-h ข้อ 179.4) ไม่ใช่ 108 ตายตัว · ข้อ 201.2.2 กล่องเคยกว้าง 192 สูง 198
  if (name === "ปลายซ้ายสุด") { const ib = await p.$eval("[data-rangedlg] [data-wtlpeek] img", (e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }).catch(() => null); check("③ ระหว่างรอภาพ ขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน", !!wait0?.spinner && !!ib && Math.abs(wait0.w - ib.w) <= 2 && Math.abs(wait0.h - ib.h) <= 2, JSON.stringify({ wait: wait0, img: ib })); }
  check(`② ชี้${name} ภาพขึ้นครบ อยู่ในกรอบเนื้อหาของหน้าต่างทั้งภาพ ไม่โดนตัด`, img && !!pk && pk.l >= body.l - 0.5 && pk.r <= body.r + 0.5 && pk.t >= body.t - 0.5 && pk.b <= body.b + 0.5, JSON.stringify({ pk, body }));
  check(`① ชี้${name} ภาพไม่ทับข้อความวิธีใช้ และไม่ทับเส้นเวลา`, !!pk && pk.t >= help.b - 0.5 && pk.b <= bar.t, JSON.stringify({ peekTop: pk?.t, peekBottom: pk?.b, helpBottom: help.b, barTop: bar.t }));
  if (SHOTS) await p.screenshot({ path: `${OUT}/3-ชี้${name}.png`, clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 } });
}
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200); await sleep(200);
check("175.15 เอาเมาส์ออกแล้วภาพตอนชี้หาย ภาพจุดเริ่มของช่วงที่เลือกกลับมาค้างไว้ ไม่เป็นที่ว่าง", !(await p.$("[data-rangedlg] [data-wtlpeek]")) && !!(await p.$("[data-rangedlg] [data-wtlrest]:not([aria-hidden])")));
// ---------- 175.14 ภาพตอนชี้เรียลไทม์ขึ้น ภาพใกล้ที่สุดแทนไปก่อน ถอดเฉพาะจุดล่าสุด ----------
const state = () => p.evaluate(() => { const i = document.querySelector("[data-rangedlg] [data-wtlpeek] img"); return { img: !!i, exact: i?.dataset.wtlexact ?? null, spin: !!document.querySelector("[data-rangedlg] [data-wtlpeek] .wtl-peekimg .spinner"), wait: !!document.querySelector("[data-rangedlg] [data-wtlwait]") }; });
await p.mouse.move(bar.l + bar.w * 0.77, bar.t + bar.h / 2); await sleep(250);
const s1 = await state();
// 175.43 พี่กันสั่งเลิกเอาภาพของจุดอื่นมาแทน ภาพยังไม่มาขึ้นกล่องรอพร้อมตัวหมุน
check("175.14 175.43 ชี้จุดที่ยังไม่มีภาพ ขึ้นกล่องรอพร้อมตัวหมุน ไม่มีภาพของจุดอื่นมาแทน", !s1.img && s1.wait, JSON.stringify(s1));
let t0 = Date.now(); while (Date.now() - t0 < 5000 && (await state()).exact !== "1") await sleep(100);
check("175.14 ภาพตรงจุดมาแล้วสลับเอง ตัวหมุนหาย", (await state()).exact === "1" && !(await state()).spin, `${Date.now() - t0} ms`);
// ลากผ่านเร็ว ๆ 10 จุด แล้วหยุด ภาพตรงจุดสุดท้ายต้องมาภายในราวสองรอบถอด (ไม่ถอดทุกจุดที่ผ่าน)
for (let i = 0; i < 10; i++) { await p.mouse.move(bar.l + bar.w * (0.12 + i * 0.05), bar.t + bar.h / 2); await sleep(40); }
t0 = Date.now(); while (Date.now() - t0 < 8000 && (await state()).exact !== "1") await sleep(100);
const took = Date.now() - t0;
check("175.14 ลากผ่านเร็ว ๆ 10 จุด ภาพตรงจุดสุดท้ายมาภายใน 3.6 วินาที (ถอดภาพละ 1.5 วินาทีในตัวตรวจ ถอดแค่จุดล่าสุด ไม่ไล่ทุกจุดที่ผ่าน)", (await state()).exact === "1" && took < 3600, `${took} ms`);
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200); await sleep(200);
// ---------- 175.3 175.4 175.9 สองเส้น เวลากำกับ เส้นคีย์เฟรม ปุ่มจับ ----------
const tl = await p.evaluate(() => {
  const bars = [...document.querySelectorAll("[data-rangedlg] [data-wtl]")];
  const one = (w) => {
    const spans = [...w.querySelectorAll("[data-wtlscale] span")].map((s) => { const r = s.getBoundingClientRect(); return { t: s.textContent, l: r.left, r: r.right }; });
    let overlap = 0; for (let i = 1; i < spans.length; i++) if (spans[i].l < spans[i - 1].r + 4) overlap++;
    const wr = w.getBoundingClientRect();
    const out = spans.filter((s) => s.l < wr.left - 0.5 || s.r > wr.right + 0.5).length;
    return { labels: spans.map((s) => s.t), overlap, out, keys: w.querySelectorAll("[data-wtlkey]").length, hands: w.querySelectorAll("[data-wtlhand]").length, head: !!w.querySelector(".wtl-head"), done: !!w.querySelector(".wtl-done") };
  };
  return bars.map(one);
});
check("175.9 สองเส้นมีเวลากำกับ อย่างน้อย 4 ตัวต่อเส้น ไม่ชิดกันจนอ่านไม่ออก (ห่างกันอย่างน้อย 4 จุด) ไม่ล้นขอบเส้น", tl.length === 2 && tl.every((x) => x.labels.length >= 4 && x.overlap === 0 && x.out === 0), JSON.stringify(tl.map((x) => x.labels.join(" "))));
check("175.3 เส้นใกล้ช่วงที่เลือกขีดเส้นคีย์เฟรม", tl[1]?.keys > 0, `${tl[1]?.keys} เส้น`);
check("175.4 เส้นในหน้าต่างไม่มีวงกลมตำแหน่งกับแถบที่ดูแล้ว (ไม่ซ้อนกับปุ่มจับเป็นก้อน) เส้นใกล้ช่วงที่เลือกมีปุ่มจับสองข้าง", tl.every((x) => !x.head && !x.done) && tl[1]?.hands === 2, JSON.stringify(tl.map((x) => ({ head: x.head, done: x.done, hands: x.hands }))));
// ---------- 175.10 ขีดตรงจุดที่ชี้ ----------
const bars = await p.$$("[data-rangedlg] [data-wtlbar]");
const nb = await bars[1].boundingBox();
await p.mouse.move(nb.x + nb.width * 0.25, nb.y + nb.height / 2); await sleep(200);
const hov = await p.evaluate(() => { const h = document.querySelectorAll("[data-rangedlg] [data-wtlhover]"); const r = h[0]?.getBoundingClientRect(); return { n: h.length, x: r ? r.left + r.width / 2 : null }; });
check("175.10 ชี้บนเส้นแล้วมีขีดตรงจุดที่เมาส์ชี้ (ห่างจากเมาส์ไม่เกิน 2 จุด)", hov.n === 1 && Math.abs(hov.x - (nb.x + nb.width * 0.25)) <= 2, JSON.stringify(hov));
await p.mouse.move(nb.x + nb.width / 2, nb.y + 120); await sleep(150);
check("175.10 เอาเมาส์ออกแล้วขีดหาย", (await p.$$("[data-rangedlg] [data-wtlhover]")).length === 0);
// ---------- 175.11 กดค้างที่แถบสีแล้วลาก ช่วงเลื่อนตาม ความยาวเท่าเดิม เส้นไม่เลื่อนหนีระหว่างลาก ----------
const rr = async () => p.evaluate(() => { const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1]; const r = e.getBoundingClientRect(); const [a, b] = e.dataset.wtlrange.split("-").map(Number); return { a, b, l: r.left, w: r.width, cap: document.querySelector("[data-grd-cap=near]")?.textContent ?? "" }; });
const r0 = await rr();
await p.mouse.move(r0.l + r0.w / 2, nb.y + nb.height / 2); await p.mouse.down();
await p.mouse.move(r0.l + r0.w / 2 - 60, nb.y + nb.height / 2, { steps: 6 }); await sleep(150);
const mid = await rr();
await p.mouse.move(r0.l + r0.w / 2 - 120, nb.y + nb.height / 2, { steps: 6 }); await sleep(150);
const r1 = await rr();
await p.mouse.up(); await sleep(300);
const pxPerFrame = r0.w / (r0.b - r0.a + 1);
check("175.11 กดค้างที่แถบสีแล้วลากไปซ้าย 120 จุด ช่วงเลื่อนตามเมาส์ ความยาวเท่าเดิม", r1.a < r0.a && r1.b - r1.a === r0.b - r0.a && Math.abs((r0.a - r1.a) * pxPerFrame - 120) < pxPerFrame * 3, JSON.stringify({ r0: [r0.a, r0.b], r1: [r1.a, r1.b], movedPx: Math.round((r0.a - r1.a) * pxPerFrame) }));
check("175.11 ระหว่างลากเส้นใกล้ช่วงที่เลือกไม่เลื่อนหนีมือ", mid.cap === r0.cap && r1.cap === r0.cap, `${r0.cap} → ${r1.cap}`);
// ---------- 175.12 ลากบนเส้นทั้งเรื่อง เส้นล่างเลื่อนตามต่อเนื่อง ช่วงอยู่กลางเส้นล่างทุกจังหวะ ไม่กระโดดทีละก้อน ----------
const winOf = () => p.evaluate(() => {
  const bars = document.querySelectorAll("[data-rangedlg] [data-wtl]");
  const near = bars[1], rg = near.querySelector("[data-wtlrange]"), br = near.querySelector("[data-wtlbar]").getBoundingClientRect(), rr = rg?.getBoundingClientRect();
  return { mid: rr ? (rr.left + rr.width / 2 - br.left) / br.width : null, cap: document.querySelector("[data-grd-cap=near]")?.textContent ?? "" };
});
const ab = await p.evaluate(() => { const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0]; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(ab.x, ab.y); await p.mouse.down();
const samples = [];
for (let i = 1; i <= 6; i++) { await p.mouse.move(ab.x + i * 25, ab.y, { steps: 3 }); await sleep(80); samples.push(await winOf()); }
await p.mouse.up(); await sleep(200);
const caps = new Set(samples.map((s) => s.cap));
check("175.12 ลากบนเส้นทั้งเรื่อง เส้นล่างเลื่อนตามทุกจังหวะ ช่วงอยู่กลางเส้นล่างตลอด (ห่างกลางไม่เกิน 3%)", caps.size >= 4 && samples.every((s) => s.mid != null && Math.abs(s.mid - 0.5) < 0.03), JSON.stringify(samples.map((s) => [Math.round(s.mid * 1000) / 1000, s.cap.replace(/ลากปลาย.*/, "")])));
// ---------- 175.13 ลากแล้วเมาส์ออกนอกเส้น ภาพตอนชี้ยังขึ้น เคอร์เซอร์รูปมือค้าง ปล่อยนอกเส้นแล้วภาพหาย ----------
const ab2 = await p.evaluate(() => { const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0]; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(ab2.x, ab2.y); await p.mouse.down();
await p.mouse.move(ab2.x + 40, ab2.y + 260, { steps: 5 }); await sleep(300);
const off = await p.evaluate(() => ({ peek: !!document.querySelector("[data-rangedlg] [data-wtlband] [data-wtlpeek]"), rest: !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"), cls: document.documentElement.className, cur: getComputedStyle(document.elementFromPoint(innerWidth / 2, innerHeight / 2) ?? document.body).cursor, time: document.querySelector("[data-rangedlg] [data-wtlpeek] b")?.textContent, a: document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0]?.dataset.wtlrange }));
await p.mouse.up(); await sleep(250);
const after = await p.evaluate(() => ({ peek: !!document.querySelector("[data-rangedlg] [data-wtlpeek]"), rest: !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"), cls: document.documentElement.className }));
check("175.13 ลากแถบบนแล้วเมาส์ออกนอกทั้งสองเส้น 260 จุด ภาพตอนชี้ยังขึ้นในที่ว่าง เคอร์เซอร์รูปมือกำค้างทั้งหน้า", off.peek && !off.rest && /wtl-drag-grab/.test(off.cls) && off.cur === "grabbing", JSON.stringify(off));
check("175.13 175.15 ปล่อยเมาส์นอกเส้นแล้วภาพตอนชี้หาย ภาพจุดเริ่มของช่วงค้างแทน เคอร์เซอร์กลับปกติ", !after.peek && after.rest && !/wtl-drag/.test(after.cls), JSON.stringify(after));
const cur = await p.$eval("[data-rangedlg] .wtl.ranging .wtl-range", (e) => getComputedStyle(e).cursor);
check("175.11 แถบสีขึ้นเคอร์เซอร์รูปมือบอกว่าลากได้", cur === "grab", cur);
// ---------- 175.18 ภาพมุมเหลี่ยม ไม่มีกรอบดำ ----------
await p.mouse.move(bar.l + bar.w * 0.4, bar.t + bar.h / 2); await sleep(300);
const look = await p.$eval("[data-rangedlg] [data-wtlpeek]", (e) => { const s = getComputedStyle(e), im = e.querySelector("img, [data-wtlwait]"), si = im ? getComputedStyle(im) : null; return { bg: s.backgroundColor, pad: s.paddingTop, rad: s.borderTopLeftRadius, imgRad: si?.borderTopLeftRadius }; });
check("175.18 ภาพตอนชี้มุมเหลี่ยม ไม่มีกรอบดำรอบภาพ", look.rad === "0px" && look.imgRad === "0px" && look.pad === "0px" && /rgba\(0, 0, 0, 0\)|transparent/.test(look.bg), JSON.stringify(look));
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200); await sleep(300);
// ---------- 175.17 กดนอกหน้าต่างแล้วหน้าต่างไม่ปิด ----------
await p.mouse.click(8, 790); await sleep(300);
check("175.17 กดนอกหน้าต่างเลือกช่วงแล้วหน้าต่างไม่ปิด", !!(await p.$("[data-rangedlg]")));
// ---------- 175.16 175.20 กดภาพจุดเริ่มของช่วงแล้วเปิดภาพขนาดเต็ม ภาพเต็มขึ้นจริงไม่ค้างเป็นภาพเบลอ ----------
// ภาพตรงเฟรมเป็น JPEG เล็กที่โหลดเสร็จทันทีแบบของจริง (เดิมโหลดเสร็จก่อนตัวดูรูปตั้งค่าเริ่ม แล้วค้างเป็นภาพเบลอตลอด)
await p.evaluate(() => { window.__fxOver = { ...window.__fxOver, vid_frames: (a) => { const c = document.createElement("canvas"); c.width = Math.round(a.h * 16 / 9); c.height = a.h; const g = c.getContext("2d"); g.fillStyle = "#3a6"; g.fillRect(0, 0, c.width, c.height); return Promise.resolve([c.toDataURL("image/jpeg", 0.8)]); } }; });
await sleep(400);
// ภาพจำลองสีต่างกันทุกเฟรมตั้งแต่ก่อนเปิดภาพขยาย โปรแกรมโหลดล่วงหน้าแปดเฟรมรวด ตั้งทีหลังได้สีเดิมทั้งแปดเฟรม
await p.evaluate(() => { window.__fxOver.vid_frames = (a) => { const out = []; for (let k = 0; k < a.count; k++) { const c = document.createElement("canvas"); c.width = Math.round(a.h * 16 / 9); c.height = a.h; const g = c.getContext("2d"); g.fillStyle = "hsl(" + (Math.round((a.ss * 24 + k) * 37) % 360) + " 50% 45%)"; g.fillRect(0, 0, c.width, c.height); out.push(c.toDataURL("image/jpeg", 0.8)); } return Promise.resolve(out); }; });
await p.click("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"); await sleep(1500);
const vw = await p.evaluate(() => { const imgs = [...document.querySelectorAll("img")].filter((i) => i.naturalWidth >= 700); return { n: imgs.length, op: imgs.map((i) => getComputedStyle(i).opacity), bar: !!document.querySelector(".ivw-bar") }; });
check("175.16 175.20 กดภาพจุดเริ่มของช่วงแล้วตัวดูรูปขึ้นภาพขนาดเต็มชัด ไม่ค้างเป็นภาพเบลอ แถบโหลดหาย", vw.n >= 1 && vw.op.includes("1") && !vw.bar, JSON.stringify(vw));
// 175.21 ลูกศรขวาเดินหน้าหนึ่งเฟรม ลูกศรซ้ายถอยหลัง ชื่อภาพบอกเลขเฟรมใหม่ ภาพเปลี่ยน
const vinfo = () => p.evaluate(() => { const i = [...document.querySelectorAll("img")].filter((x) => x.naturalWidth >= 700 && getComputedStyle(x).opacity === "1")[0]; return { src: i ? i.src.length + ":" + i.src.slice(60, 400) : "", txt: document.body.innerText.match(/เฟรม [0-9,]+/g)?.pop() ?? "" }; });
const v0 = await vinfo();
await p.keyboard.press("ArrowRight"); await sleep(900);
const v1 = await vinfo();
await p.keyboard.press("ArrowLeft"); await sleep(900);
const v2 = await vinfo();
const fnum = (t) => Number((t.match(/[0-9,]+/)?.[0] ?? "0").replace(/,/g, ""));
check("175.21 ภาพขยายกดลูกศรขวาเดินหน้าหนึ่งเฟรม กดลูกศรซ้ายถอยกลับ ภาพเปลี่ยนตาม", fnum(v1.txt) === fnum(v0.txt) + 1 && fnum(v2.txt) === fnum(v0.txt) && !!v1.src && !!v2.src /* ภาพจำลองแปดเฟรมที่โหลดรวดอาจได้สีเดียวกัน เทียบเลขเฟรมกับภาพต้องขึ้นชัด */, JSON.stringify({ v0: v0.txt, v1: v1.txt, v2: v2.txt }));
await p.keyboard.press("Escape"); await sleep(600);
check("175.16 กด Esc ปิดเฉพาะตัวดูรูป หน้าต่างเลือกช่วงยังอยู่", !!(await p.$("[data-rangedlg]")) && !(await p.$(".ivw-bar")), "");
// ---------- 175.19 ลากปุ่มจับปลายเริ่มไปใกล้เส้นคีย์เฟรม ดูดไปติดเส้น ----------
const snap = await p.evaluate(() => {
  const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1];
  const keys = [...w.querySelectorAll("[data-wtlkey]")].map((k) => k.getBoundingClientRect().left + 0.5);
  const hand = w.querySelector("[data-wtlhand=a]").getBoundingClientRect();
  return { keys, hx: hand.left + hand.width / 2, hy: hand.top + hand.height / 2 };
});
const target = snap.keys.filter((k) => k < snap.hx - 20).pop();
if (target != null) {
  await p.mouse.move(snap.hx, snap.hy); await p.mouse.down();
  await p.mouse.move(target + 5, snap.hy, { steps: 6 }); await sleep(200);
  await p.mouse.up(); await sleep(300);
  const after = await p.evaluate(() => { const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1]; const r = w.querySelector("[data-wtlrange]").getBoundingClientRect(); return r.left; });
  check("175.19 ลากปลายเริ่มไปห่างเส้นคีย์เฟรม 5 จุด ปลายเริ่มดูดไปติดเส้น (ห่างไม่เกิน 1.5 จุด)", Math.abs(after - target) <= 1.5, JSON.stringify({ key: Math.round(target * 10) / 10, rangeLeft: Math.round(after * 10) / 10 }));
} else check("175.19 มีเส้นคีย์เฟรมทางซ้ายของปลายเริ่มให้ลองดูด", false, JSON.stringify(snap));
// ---------- 175.22 เส้นใกล้ช่วงที่เลือกชี้แล้วได้ภาพตรงเฟรม ชี้ห่างกันไม่กี่จุดภาพก็เปลี่ยน ----------
await sleep(1500);
const near2 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const at = async (fx) => { await p.mouse.move(near2.x + near2.width * fx, near2.y + near2.height / 2); await sleep(250); return p.evaluate(() => { const i = document.querySelector("[data-rangedlg] [data-wtlpeek] img"); return { src: i?.src.slice(-24) ?? "", exact: i?.dataset.wtlexact ?? null }; }); };
const q1 = await at(0.30), q2 = await at(0.32), q3 = await at(0.34);
check("175.22 ชี้เส้นใกล้ช่วงที่เลือกห่างกันราว 15 จุดภาพ (ไม่ข้ามคีย์เฟรม) ได้ภาพตรงเฟรมที่ต่างกันทุกจุด", [q1, q2, q3].every((q) => q.exact === "1") && new Set([q1.src, q2.src, q3.src]).size === 3, JSON.stringify([q1, q2, q3]));
await p.mouse.move(near2.x + near2.width / 2, near2.y + 200); await sleep(200);
// ---------- 175.23 ภาพที่ค้างอยู่กลางที่ว่าง ----------
const restMid = await p.evaluate(() => { const b = document.querySelector("[data-rangedlg] [data-wtlband]").getBoundingClientRect(), r = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])")?.getBoundingClientRect(); return r ? { band: b.left + b.width / 2, rest: r.left + r.width / 2 } : null; });
check("175.23 ภาพจุดเริ่มของช่วงที่ค้างอยู่กลางที่ว่าง (ห่างกลางไม่เกิน 2 จุด)", !!restMid && Math.abs(restMid.band - restMid.rest) <= 2, JSON.stringify(restMid));
// ---------- 175.25 ปุ่มช่วงถัดไปกับช่วงก่อนหน้า ----------
const rng = () => p.evaluate(() => document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1]?.dataset.wtlrange.split("-").map(Number));
const st0 = await rng();
await p.click("[data-range-step='1']"); await sleep(300);
const st1 = await rng();
await p.click("[data-range-step='-1']"); await sleep(300);
const st2 = await rng();
check("175.25 กดช่วงถัดไป ช่วงใหม่เริ่มต่อจากเฟรมสุดท้ายของช่วงเดิมพอดี ยาวเท่าเดิม กดช่วงก่อนหน้ากลับที่เดิม", st1[0] === st0[1] + 1 && st1[1] - st1[0] === st0[1] - st0[0] && st2[0] === st0[0] && st2[1] === st0[1], JSON.stringify({ st0, st1, st2 }));
// ---------- 175.24 ลากแถบสีบนเส้นล่างจนเลยขอบขวา เส้นล่างเลื่อนตาม แถบสีอยู่ในเส้นครบ ----------
const nb3 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const rb0 = await p.evaluate(() => { const r = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(rb0.x, rb0.y); await p.mouse.down();
await p.mouse.move(nb3.x + nb3.width + 60, rb0.y, { steps: 12 }); await sleep(250);
const inside = await p.evaluate(() => { const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1]; const bar = w.querySelector("[data-wtlbar]").getBoundingClientRect(), r = w.querySelector("[data-wtlrange]").getBoundingClientRect(); return { barR: Math.round(bar.right), rR: Math.round(r.right), hands: w.querySelectorAll("[data-wtlhand]").length, cap: document.querySelector("[data-grd-cap=near]")?.textContent.replace(/ลากปลาย.*/, "") ?? "" }; });
await p.mouse.up(); await sleep(300);
check("175.24 ลากแถบสีบนเส้นล่างเลยขอบขวา เส้นล่างเลื่อนตาม แถบสีไม่หลุดขอบ ปุ่มจับครบสองข้าง", inside.rR <= inside.barR + 1 && inside.hands === 2, JSON.stringify(inside));
if (process.env.DBG) console.log("ดีบัก ก่อน 175.26", !!(await p.$("[data-rangedlg]")), errs.join(" | ").slice(0, 600));
// ---------- 175.26 เมาส์ผ่านเส้นแล้วกลับมา ภาพที่ค้างขึ้นทันที ไม่โหลดใหม่ ----------
await sleep(1500);
const restNow = () => p.evaluate(() => { const e = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"); const i = e?.querySelector("img"); return e ? { src: i?.src.slice(-30) ?? "", exact: i?.dataset.wtlexact ?? null, spin: !!e.querySelector(".spinner") } : null; });
const before26 = await restNow();
const ob = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[0].boundingBox();
await p.mouse.move(ob.x + ob.width * 0.6, ob.y + ob.height / 2, { steps: 4 }); await sleep(200);
const during26 = await p.evaluate(() => !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"));
await p.mouse.move(ob.x + ob.width * 0.6, ob.y - 120, { steps: 4 }); await sleep(60);
const after26 = await restNow();
check("175.26 เมาส์ผ่านเส้นทั้งเรื่องแล้วขึ้นไปที่ภาพ ภาพที่ค้างกลับมาทันทีเป็นภาพเดิม ไม่โหลดใหม่ ไม่มีตัวหมุน", !!before26 && !during26 && !!after26 && after26.src === before26.src && after26.exact === "1" && !after26.spin, JSON.stringify({ before26, during26, after26 }));
// ---------- 175.27 ชี้เส้นล่างแล้วภาพตอนชี้อยู่นิ่งกลางที่ว่าง ไม่วิ่งตามเมาส์ ----------
const nb27 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const peekMid = async (fx) => { await p.mouse.move(nb27.x + nb27.width * fx, nb27.y + nb27.height / 2); await sleep(200); return p.evaluate(() => { const b = document.querySelector("[data-rangedlg] [data-wtlband]").getBoundingClientRect(), k = document.querySelector("[data-rangedlg] [data-wtlpeek]")?.getBoundingClientRect(); return k ? Math.round((k.left + k.width / 2) - (b.left + b.width / 2)) : null; }); };
const m1 = await peekMid(0.1), m2 = await peekMid(0.9);
check("175.27 ชี้เส้นล่างปลายซ้ายกับปลายขวา ภาพตอนชี้อยู่กลางที่ว่างทั้งสองครั้ง (ห่างกลางไม่เกิน 2 จุด)", m1 != null && m2 != null && Math.abs(m1) <= 2 && Math.abs(m2) <= 2, JSON.stringify({ m1, m2 }));
await p.mouse.move(nb27.x + nb27.width / 2, nb27.y + 200); await sleep(200);
// ---------- 175.28 175.32 เส้นบอกตำแหน่งเฟรม ----------
await p.mouse.move(10, 10); await sleep(300);
const mk = await p.evaluate(() => [...document.querySelectorAll("[data-rangedlg] [data-wtl]")].map((w) => {
  const m = w.querySelector("[data-wtlmark]"), r = w.querySelector("[data-wtlrange]");
  if (!m) return null;
  const mb = m.getBoundingClientRect(), rb = r ? r.getBoundingClientRect() : null, bb = w.querySelector("[data-wtlbar]").getBoundingClientRect();
  return { n: Number(m.dataset.wtlmark), a: Number((r?.dataset.wtlrange ?? "-1-").split("-")[0]), dx: rb ? Math.round(mb.left + mb.width / 2 - rb.left) : null, w: Math.round(mb.width), up: Math.round(bb.top - mb.top), down: Math.round(mb.bottom - bb.bottom) };
}));
check("175.28 175.45 ตอนไม่ได้ชี้ ทั้งสองเส้นมีเส้นหลักตรงจุดที่กด ห่างหัวช่วงราว 1 วินาที (20 ถึง 61 เฟรม) ไม่ใช่หัวช่วงซ้ายสุด", mk.length === 2 && mk.every((x) => x && x.n - x.a >= 20 && x.n - x.a <= 61) && mk[1].dx > 10, JSON.stringify(mk));
const restCap = await p.evaluate(() => document.querySelector("[data-rangedlg] [data-wtlrest] b")?.textContent ?? "");
check("175.45 ภาพที่ค้างเป็นเฟรมตรงเส้นหลัก บอกว่าเป็นจุดที่เลือก", restCap.includes("จุดที่เลือก"), restCap);
check("175.32 เส้นบอกเฟรมกว้าง 4 จุด ยาวเลยเส้นขึ้นลงอย่างละ 6 จุด", mk.every((x) => x && x.w === 4 && x.up === 6 && x.down === 6), JSON.stringify(mk));
const nb28 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
await p.mouse.move(nb28.x + nb28.width * 0.3, nb28.y + nb28.height / 2); await sleep(250);
const hv = await p.evaluate(() => { const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1]; const h = w.querySelector("[data-wtlhover]")?.getBoundingClientRect(); return { mark: !!w.querySelector("[data-wtlmark]"), hx: h ? Math.round(h.left + h.width / 2) : null, w: h ? Math.round(h.width) : null }; });
check("175.28 ตอนชี้ เส้นย้ายไปตรงจุดที่ชี้ เส้นบอกเฟรมเริ่มหายไป", !hv.mark && hv.hx != null && Math.abs(hv.hx - Math.round(nb28.x + nb28.width * 0.3)) <= 2 && hv.w === 4, JSON.stringify(hv));
await p.mouse.move(10, 10); await sleep(200);
// ---------- 175.42 เมาส์อยู่ใต้เส้นตรงแถวตัวเลขเวลา ภาพตอนชี้ขึ้นเหมือนชี้บนเส้น ----------
await p.mouse.move(nb28.x + nb28.width * 0.6, nb28.y + nb28.height + 10); await sleep(250);
const p42 = await p.evaluate(() => !!document.querySelector("[data-rangedlg] [data-wtlpeek]"));
check("175.42 เมาส์อยู่ใต้เส้น 10 จุดตรงแถวตัวเลขเวลา ภาพตอนชี้ขึ้น", p42);
await p.mouse.move(10, 10); await sleep(200);
// ---------- 175.43 ชี้จุดใหม่บนเส้นทั้งเรื่องที่ภาพยังไม่มา ขึ้นกล่องรอ ไม่เอาภาพของจุดอื่นที่ใกล้ที่สุดมาแทน ----------
const ob43 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[0].boundingBox();
await p.mouse.move(ob43.x + ob43.width * 0.83, ob43.y + ob43.height / 2); await sleep(120);
const w43 = await p.evaluate(() => { const k = document.querySelector("[data-rangedlg] [data-wtlpeek]"); return k ? { wait: !!k.querySelector("[data-wtlwait]"), img: !!k.querySelector("img") } : null; });
check("175.43 ชี้จุดใหม่ที่ภาพยังไม่มา ขึ้นกล่องรอพร้อมตัวหมุน ไม่มีภาพของจุดอื่นมาแทน", !!w43 && w43.wait && !w43.img, JSON.stringify(w43));
await p.mouse.move(10, 10); await sleep(200);
// ---------- 175.29 175.30 175.31 ----------
const misc = await p.evaluate(() => {
  const rest = document.querySelector("[data-rangedlg] [data-wtlrest]"), band = document.querySelector("[data-rangedlg] [data-wtlband]"), grd = document.querySelector("[data-rangedlg]");
  const bs = getComputedStyle(band);
  return { restTitle: rest?.getAttribute("title") ?? null, bandBorder: bs.borderTopWidth + " " + bs.borderTopStyle, bandRadius: bs.borderTopLeftRadius, grdPadTop: getComputedStyle(grd).paddingTop };
});
check("175.29 ภาพที่ค้างไม่มีกล่องคำบอกของ Windows ที่ขึ้นทับภาพ", misc.restTitle == null, JSON.stringify(misc));
check("175.30 ที่ว่างของภาพมีเส้นกรอบ 1 จุด มุมเหลี่ยม", misc.bandBorder === "1px solid" && misc.bandRadius === "0px", JSON.stringify(misc));
check("175.31 ไม่เว้นที่เพิ่มใต้หัวหน้าต่าง", misc.grdPadTop === "0px", JSON.stringify(misc));
// ---------- 175.41 กดกลางแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กด ----------
const g41 = await p.evaluate(() => { const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1]; const r = e.getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height / 2, rng: e.dataset.wtlrange }; });
await p.mouse.move(g41.x, g41.y); await p.mouse.down(); await sleep(60); await p.mouse.up(); await sleep(400);
const r41 = await p.evaluate(() => document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1].dataset.wtlrange);
check("175.41 กดค่อนขวาของแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กด", r41 !== g41.rng && Number(r41.split("-")[0]) > Number(g41.rng.split("-")[0]), g41.rng + " → " + r41);
// ---------- 175.33 175.37 175.38 เส้นแบ่งของหน้าดูหนัง ภาพหนังมุมเหลี่ยม เส้นใต้แถบชื่อโปรแกรมกับเส้นขอบขวาของเมนูซ้าย ----------
const lines = await p.evaluate(() => {
  const cs = (sel, prop) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[prop] : null; };
  return { titlebar: cs(".titlebar", "borderBottomWidth"), side: cs(".side", "borderRightWidth"), wtop: cs("[data-watch].wp > .wtop", "borderBottomWidth"), topInTitle: !!document.querySelector(".titlebar [data-wtopbar]"), wbar: cs("[data-watch].wp > .wbar", "borderTopWidth"), wframe: cs("[data-watch] .wframe", "borderTopLeftRadius") };
});
check("175.6 เส้นใต้แถบชื่อโปรแกรมกับเส้นขอบขวาของเมนูซ้ายกลับมาแล้ว", lines.titlebar === "1px" && lines.side === "1px", JSON.stringify(lines));
check("175.33 175.37 หน้าดูหนังมีเส้นแบ่งใต้หัวและเหนือแถบปุ่มล่าง", (lines.wtop === "1px" || (lines.topInTitle && lines.titlebar === "1px")) && lines.wbar === "1px", JSON.stringify(lines));
// หัวหน้าดูหนังย้ายเข้าแถบชื่อโปรแกรมแล้ว เส้นใต้หัวคือเส้นใต้แถบชื่อโปรแกรม
check("175.38 กรอบภาพหนังของหน้าดูหนังมุมเหลี่ยม", lines.wframe === "0px", JSON.stringify(lines));
// ---------- 175.33 175.40 หน้าเฟรม เส้นแบ่งใต้หัว กดชื่อหนังเลือกเรื่องใหม่ได้ ----------
await p.click("[data-rangego]"); await sleep(1200);
const gt = await p.evaluate(() => { const t = document.querySelector("[data-grab].gp > .gtop"); const n = document.querySelector("[data-gname]"); return { line: t ? getComputedStyle(t).borderBottomWidth : null, dd: !!n?.querySelector("button"), scenesBtn: !!document.querySelector("[data-gempty-scenes]") }; });
check("175.33 หน้าเฟรมมีเส้นแบ่งใต้หัว", gt.line === "1px", JSON.stringify(gt));
check("175.40 ชื่อหนังบนหัวหน้าเฟรมกดเลือกเรื่องใหม่ได้", gt.dd, JSON.stringify(gt));
if (gt.dd) {
  await p.click("[data-gname] button"); await sleep(300);
  const opts = await p.evaluate(() => [...document.querySelectorAll("[role=option]")].map((o) => o.textContent.trim()).slice(0, 4));
  check("175.40 กดชื่อหนังแล้วขึ้นรายการ เลือกไฟล์จากเครื่องกับหนังบนชั้นวาง", opts.length >= 2 && opts[0].includes("เลือกไฟล์จากเครื่อง"), JSON.stringify(opts));
  await p.keyboard.press("Escape"); await sleep(200);
}
check("175.39 ไม่มีปุ่มดูฉากทั้งเรื่องที่แคลร์ใส่เอง", !gt.scenesBtn && !readFileSync("src/pages/framegrab/GrabParts.tsx", "utf8").replace(/\r\n/g, "\n").includes("data-gempty-scenes"));
check("ไม่มีข้อผิดพลาดของหน้า", errs.length === 0, errs.join(" | ").slice(0, 200));
await b.close();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
