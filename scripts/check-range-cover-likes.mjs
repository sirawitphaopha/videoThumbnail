// ตัวตรวจถาวรของ BUGS ข้อ 183 ถึง 190 (รุ่น 0.11.3) เดินตามทางจริงทั้งสายในระบบจำลองหน้าโปรแกรม (theme-live-app.html)
// ชั้นวาง → แยกเฟรม (โครงจางตอนอ่านเวลาเฟรม ข้อ 184 184.1) → กดหัวใจที่ภาพ (ข้อ 188 188.1 188.2) → กดเส้นเวลาทั้งเรื่อง (ข้อ 186)
// → ส่งไปเป็นปก (ข้อ 187) → ติ๊กจับคู่ปกแทน (ข้อ 183) → จับคู่แล้วกลับชั้นวาง (ข้อ 185) → กดภาพในการ์ดเฟรมที่ชอบ (ข้อ 190)
// ข้อ 189 หน้าต่างโหมดพัฒนาขาวเพราะอัปเดตโค้ดสดตอนจำนวน hook เปลี่ยน ตรวจอัตโนมัติไม่ได้ ตัวที่ติดตั้งไม่มีการอัปเดตโค้ดสด
// เบราว์เซอร์ไม่มีหน้าต่าง ไม่ขึ้นจอ (BUGS ข้อ 201.2 พี่กันสั่ง 4 ธ.ค. 2569 "2 ทำ")
// ใช้: npx vite --port 1420 (หรือโหมดพัฒนาที่เปิดอยู่) แล้ว node scripts/check-range-cover-likes.mjs · SHOTS=1 ถ่ายภาพลงโฟลเดอร์ในอาร์กิวเมนต์แรก
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-12-04/ตัวตรวจ183-190";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FPS = 24, KEY_EVERY = 96, DUR_MS = 150_000; // ตารางเวลาเฟรมของระบบจำลอง (vid_table ใน theme-live-app.html)
// หัวใจที่กดแล้ววาดด้วย LIKE_PINK #c2304f (src/components/icons.tsx) แล้วตัวแปลงโทน (src/lib/tones.ts) เขียนสีใหม่ตามโทนหลังวาด 60 มิลลิวินาที
// ข้อตรวจจึงรอให้ตัวแปลงทำงานก่อน แล้วเทียบว่าหัวใจทุกจุดออกมาสีเดียวกัน เป็นโทนแดงชมพู ทึบ
const pinkish = (c) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c ?? ""); if (!m) return false; const [r, g, bl] = m.slice(1).map((h) => parseInt(h, 16)); return r > g + 60 && r > bl + 20; };

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL); await p.waitForTimeout(2200);
// ดักทุกคำสั่งที่หน้าเรียก จดชื่อกับค่า · หน่วงคำสั่งที่ตั้งใน __delay · คำสั่งจับคู่ปกที่หน้าจำลองไม่มี ตอบสำเร็จ
await p.evaluate(() => {
  const ti = window.__TAURI_INTERNALS__, orig = ti.invoke.bind(ti);
  window.__log = []; window.__delay = {};
  window.__fxOver = { ...(window.__fxOver ?? {}),
    link_pair: () => ({}), link_set_crop: () => ({}),
    link_confirm: () => ({ done: 1, failed: 0, stopped: false, notes: [], reply: {} }) };
  ti.invoke = async (cmd, args) => {
    window.__log.push({ cmd, args: structuredClone(args ?? {}) });
    const d = window.__delay[cmd]; if (d) await new Promise((r) => setTimeout(r, d));
    return orig(cmd, args);
  };
});
const log = (cmd) => p.evaluate((c) => window.__log.filter((x) => x.cmd === c), cmd);
const clearLog = () => p.evaluate(() => { window.__log = []; });
const navOn = () => p.evaluate(() => document.querySelector("[data-navbar] .nav.on .navtxt")?.textContent.trim() ?? "");
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(120); } return null; };
const box = (h) => h?.evaluate((e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), h: Math.round(r.height), l: Math.round(r.left), w: Math.round(r.width) }; });

// ---------- ชั้นวาง → แยกเฟรม ----------
const lib = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
const mv = lib.movies.find((m) => m.name.includes("ดาวเหนือ"));
check("ระบบจำลองมีหนังดาวเหนือ (2023) บนชั้นวาง", !!mv, mv?.id);
await p.evaluate(() => [...document.querySelectorAll(".book")].find((x) => x.textContent.includes("ดาวเหนือ"))?.click());
await until(() => p.$("[data-detail-grab]"));
await p.evaluate(() => { window.__delay.vid_table = 2500; });
await p.click("[data-detail-grab]");
await sleep(500);
const skel = await p.$("[data-rangeskel]");
const gload = await p.$("[data-gload]");
check("184.1 เปิดแยกเฟรมจากชั้นวางตอนเวลาเฟรมยังอ่านไม่เสร็จ ขึ้นโครงจางของหน้าเลือกช่วงทันที", !!skel);
check("184.1 ไม่มีบรรทัดกำลังอ่านเวลาของทุกเฟรมซ้ำเหนือโครงจาง", !gload);
const skelParts = skel ? {
  band: await box(await p.$("[data-rangeskel] .grd-skelband")),
  row: await box(await p.$("[data-rangeskel] .grd-row")),
  foot: await box(await p.$("[data-rangeskel] .grd-foot")),
  text: await p.$eval("[data-rangeskel] .grd-foot", (e) => e.textContent.trim()).catch(() => ""),
} : null;
check("184 โครงจางมีภาพกลาง เส้นเวลาสองเส้น ช่องเวลาเริ่ม เวลาจบ ความยาว และคำว่ากำลังอ่านเวลาของทุกเฟรมในแถวล่าง",
  !!skelParts && skelParts.band?.h > 100 && (await p.$$("[data-rangeskel] .grd-skeltl")).length === 2
  && (await p.$$eval("[data-rangeskel] .grd-f > span:first-child", (l) => l.map((x) => x.textContent))).join() === "เวลาเริ่ม,เวลาจบ,ความยาว"
  && /กำลังอ่านเวลาของทุกเฟรม/.test(skelParts.text), JSON.stringify(skelParts));
if (SHOTS && skel) await p.screenshot({ path: `${OUT}/1-โครงจาง.png` });
const realDlg = await until(() => p.evaluateHandle(() => [...document.querySelectorAll("[data-rangedlg]")].find((e) => !e.closest("[data-rangeskel]")) ?? null).then((h) => h.asElement()), 10000);
check("184 อ่านเวลาเฟรมเสร็จแล้วโครงจางหายเป็นหน้าเลือกช่วงจริง", !!realDlg && !(await p.$("[data-rangeskel]")));
await p.evaluate(() => { window.__delay.vid_table = 0; });
if (realDlg && skelParts) {
  const real = {
    band: await box(await realDlg.$(".wtl-band")),
    row: await box(await realDlg.$(".grd-row")),
    foot: await box(await realDlg.$(".grd-foot")),
  };
  const near = (a, c) => !!a && !!c && Math.abs(a.h - c.h) <= 2 && Math.abs(a.t - c.t) <= 2;
  check("184 โครงจางสูงและอยู่ตำแหน่งเดียวกับหน้าจริงทุกชิ้น (ห่างไม่เกิน 2 จุด) ข้อมูลมาแล้วหน้าไม่กระโดด",
    near(skelParts.band, real.band) && near(skelParts.row, real.row) && near(skelParts.foot, real.foot), JSON.stringify({ skel: skelParts, real }));
}

// ---------- กดหัวใจที่ภาพของจุดที่เลือก ----------
await until(() => p.$("[data-rangedlg] [data-wtlrest] img"));
const restN = async () => Number((await p.$eval("[data-wtlrest] [data-rest-label]", (e) => e.textContent).catch(() => "")).match(/เฟรม ([\d,]+)/)?.[1].replace(/,/g, "") ?? NaN);
const n0 = await restN();
const openRestMenu = async () => {
  const r = await box(await p.$("[data-rangedlg] [data-wtlrest] img"));
  await p.mouse.click(r.l + r.w / 2, r.t + 20, { button: "right" });
  const m = await until(() => p.$("[data-rangepeekmenu]"));
  await sleep(300); // รอตัวแปลงโทน
  return m;
};
const likeItem = async () => p.$eval('[data-rangepeekmenu] [data-mm="like"]', (e) => {
  const path = e.querySelector("svg path"); return { text: e.textContent.trim(), fill: path?.getAttribute("fill"), stroke: e.querySelector("svg")?.getAttribute("stroke") };
}).catch(() => null);
let menu = await openRestMenu();
let li = await likeItem();
check("188 คลิกขวาที่ภาพของจุดที่เลือกมีข้อกดหัวใจ", !!menu && !!li && /หัวใจ/.test(li.text), JSON.stringify(li));
if (li && /เลิกหัวใจ/.test(li.text)) { await p.click('[data-rangepeekmenu] [data-mm="like"]'); await sleep(400); menu = await openRestMenu(); li = await likeItem(); }
const order = await p.$$eval("[data-rangepeekmenu] [data-mm]", (l) => l.map((x) => x.getAttribute("data-mm")));
check("188 ข้อหัวใจอยู่ก่อนข้อส่งไปเป็นปก", order.indexOf("like") >= 0 && order.indexOf("cover") > order.indexOf("like"), order.join(" "));
if (SHOTS) await p.screenshot({ path: `${OUT}/2-เมนูกดหัวใจ.png` });
await clearLog();
await p.click('[data-rangepeekmenu] [data-mm="like"]');
await sleep(500);
const likes = await log("set_frame_like");
check("188 กดหัวใจแล้วจดเฟรมตรงภาพของจุดที่เลือก กับเรื่องเดียวกับบนชั้นวาง", likes.length === 1 && likes[0].args.id === mv?.id && likes[0].args.n === n0 && likes[0].args.on === true,
  JSON.stringify({ n0, call: likes.map((x) => x.args) }));
menu = await openRestMenu(); li = await likeItem();
check("188.1 กดหัวใจแล้วข้อในเมนูเปลี่ยนเป็นเลิกหัวใจ หัวใจทึบสีชมพูแดง (ก่อนกดเป็นหัวใจโปร่งสีตัวหนังสือ)", !!li && /เลิกหัวใจ/.test(li.text) && li.fill === li.stroke && pinkish(li.fill), JSON.stringify(li));
const menuPink = li?.fill;
if (SHOTS) await p.screenshot({ path: `${OUT}/3-เมนูเลิกหัวใจ.png` });
await p.keyboard.press("Escape"); await sleep(300);
const want = Math.round((n0 * 1000) / FPS);
const lanes = await p.$$eval("[data-rangedlg] [data-wtl]", (ls) => ls.map((l) => [...l.querySelectorAll("[data-wtllike]")].map((x) => ({ ms: Number(x.getAttribute("data-wtllike")), fill: x.querySelector("svg path")?.getAttribute("fill") }))));
check("188.2 เส้นเวลาทั้งสองเส้นมีหัวใจตรงเฟรมที่กดหัวใจ สีชมพูแดงสีเดียวกับหัวใจในเมนู", lanes.length === 2 && lanes.every((l) => l.some((x) => Math.abs(x.ms - want) <= 1 && x.fill === menuPink && pinkish(x.fill))), JSON.stringify({ want, menuPink, lanes }));
if (SHOTS) await p.screenshot({ path: `${OUT}/4-หัวใจบนเส้นเวลา.png` });

// ---------- กดเส้นเวลาทั้งเรื่องแล้วได้เฟรมของภาพที่เห็นตอนชี้ ----------
// ระบบจำลองไม่มีภาพตัวอย่างทั้งเรื่อง ภาพตอนชี้เส้นบนเป็นภาพคีย์เฟรม (ทุก 96 เฟรม) · ชี้ห่างคีย์เฟรม 60 เฟรม กดแล้วต้องได้คีย์เฟรมนั้น ไม่ใช่เฟรมตรงเมาส์
const topBar = await box(await p.$("[data-rangedlg] [data-wtl] [data-wtlbar]"));
const k = 20, mouseFrame = k * KEY_EVERY + 60;
const x = topBar.l + (topBar.w * ((mouseFrame * 1000) / FPS)) / DUR_MS, y = topBar.t + topBar.h / 2;
await p.mouse.move(x - 30, y); await sleep(150);
await p.mouse.move(x, y);
const peek = await until(() => p.$("[data-wtlpeek] img"), 6000);
check("186 ชี้เส้นเวลาทั้งเรื่องแล้วภาพตอนชี้ขึ้น", !!peek);
await p.mouse.down(); await p.mouse.up(); await sleep(400);
await p.mouse.move(640, 60); await sleep(500);
const mark = await p.$eval("[data-rangedlg] [data-wtl] [data-wtlmark]", (e) => Number(e.getAttribute("data-wtlmark"))).catch(() => NaN);
check("186 กดแล้วได้เฟรมของภาพที่เห็นตอนชี้ (คีย์เฟรมก่อนจุดที่ชี้) ไม่ใช่เฟรมตรงเมาส์", mark === k * KEY_EVERY, JSON.stringify({ mouseFrame, keyframe: k * KEY_EVERY, mark }));

// ---------- ส่งไปเป็นปก ----------
await until(() => p.$("[data-rangedlg] [data-wtlrest] img"));
await openRestMenu();
await clearLog();
await p.click('[data-rangepeekmenu] [data-mm="cover"]');
const onPoster = await until(async () => (await navOn()) === "ใส่โปสเตอร์", 8000);
await sleep(1500);
const opens = await log("poster_open");
check("187 ส่งภาพไปเป็นปกแล้วไปหน้าใส่โปสเตอร์ เปิดรูปที่ส่งมาครั้งเดียว (เดิมสองครั้งซ้อน ภาพย่อในหน้าต่างครอปโดนลบ)", !!onPoster && opens.length === 1, JSON.stringify({ page: await navOn(), poster_open: opens.length }));

// ---------- ติ๊กจับคู่ปกแทน ----------
await p.evaluate(() => localStorage.setItem("poster-link-on", "0"));
const linkBox = await until(() => p.$("[data-poster-link]"));
// ปุ่มเลือกที่กดไม่ได้จางด้วยคลาส seg-off (src/styles/app/controls.css สีตัวหนังสือจาง เคอร์เซอร์ห้าม)
const outState = () => p.$$eval('[data-opt="output"] button', (l) => l.filter((x) => /MKV|MP4/.test(x.textContent)).map((x) => ({ t: x.textContent.trim(), dis: x.getAttribute("aria-disabled"), off: !!x.closest(".seg-off"), cur: getComputedStyle(x).cursor, title: x.closest("[title]")?.getAttribute("title") ?? "" })));
const startLabel = () => p.$eval("[data-start]", (e) => ({ t: e.innerText.trim(), dis: e.getAttribute("aria-disabled"), title: e.getAttribute("title") })).catch(() => null);
// รูปที่ส่งมาเปิดหน้าต่างครอป กดใช้ภาพนี้ให้ได้รูปโปสเตอร์ (ทางเดียวกับคนใช้)
const crop = await until(() => p.$("[data-use]"), 5000);
const cropImg = await until(() => p.evaluate(() => { const l = [...document.querySelectorAll("[data-crop] img")]; return l.length > 0 && l.every((i) => i.complete && i.naturalWidth > 0) ? l.length : 0; }), 5000);
if (crop) { await crop.click(); await sleep(600); }
check("187 หน้าต่างครอปขึ้นพร้อมภาพที่ส่งมา ภาพทุกรูปในหน้าต่างโหลดได้ ไม่เป็นไอคอนภาพเสีย", !!crop && !!cropImg, `ภาพ ${cropImg}`);
const start0 = (await startLabel())?.t ?? "";
const out0 = await outState();
check("183 หน้าใส่โปสเตอร์มีติ๊ก จับคู่ปกแทน ไม่แตะไฟล์หนัง ในการ์ดไฟล์ที่ได้", !!linkBox && /จับคู่ปกแทน/.test(await linkBox.textContent()));
check("183 ก่อนติ๊ก ปุ่ม MKV MP4 กดได้ ปุ่มหลักไม่ใช่จับคู่ปก", out0.length === 2 && out0.every((o) => o.dis !== "true" && !o.off) && !!start0 && !/จับคู่ปก/.test(start0), JSON.stringify({ out0, start0 }));
await p.evaluate(() => { const h = document.querySelector("[data-poster-link]"); (h.querySelector('[role="checkbox"], input, button, label') ?? h).click(); });
await sleep(400);
const out1 = await outState();
const start1 = await startLabel();
check("183 ติ๊กแล้วปุ่ม MKV MP4 จางและกดไม่ได้ บอกเหตุผลว่าจับคู่ปกไม่เขียนไฟล์หนัง", out1.length === 2 && out1.every((o) => o.dis === "true" && o.off && o.cur === "not-allowed") && out1.every((o) => /จับคู่ปกไม่เขียนไฟล์หนัง/.test(o.title)), JSON.stringify(out1));
check("183 ติ๊กแล้วปุ่มหลักเปลี่ยนเป็น จับคู่ปกนี้ และกดได้", !!start1 && start1.t === "จับคู่ปกนี้" && start1.dis !== "true", JSON.stringify(start1));
check("183 ค่าติ๊กจำในเครื่อง", (await p.evaluate(() => localStorage.getItem("poster-link-on"))) === "1");
if (SHOTS) await p.screenshot({ path: `${OUT}/5-ติ๊กจับคู่ปก.png` });
await clearLog();
await p.click("[data-start]");
const backShelf = await until(async () => (await navOn()) === "ชั้นวางหนัง", 8000);
const pairs = await log("link_pair"), crops = await log("link_set_crop"), confirms = await log("link_confirm");
check("183 กดจับคู่ปกนี้ เรียกจับคู่ ตั้งครอป ยืนยัน ด้วยเลขเรื่องเดียวกันอย่างละครั้ง ไม่เรียกคำสั่งเขียนไฟล์หนัง",
  pairs.length === 1 && crops.length === 1 && confirms.length === 1 && pairs[0].args.id === mv?.id && pairs[0].args.via === "shelf" && crops[0].args.id === mv?.id && confirms[0].args.which === mv?.id
  && !(await p.evaluate(() => window.__log.some((x) => /^poster_(apply|run|start|write)/.test(x.cmd)))),
  JSON.stringify({ pair: pairs.map((x) => x.args), crop: crops.map((x) => x.args.id), confirm: confirms.map((x) => x.args) }));

// ---------- จับคู่เสร็จแล้วกลับชั้นวาง ----------
await sleep(500);
const toast = await p.evaluate(() => document.body.innerText.includes("จับคู่ปกแล้ว ไฟล์หนังไม่ถูกแตะ"));
const sel = await p.evaluate(() => document.querySelector(".book.sel")?.textContent ?? "");
check("185 จับคู่ปกเสร็จแล้วพาไปชั้นวาง เลือกเรื่องนั้น เปิดแผงรายละเอียด แถบแจ้งผลยังขึ้น", !!backShelf && /ดาวเหนือ/.test(sel) && !!(await p.$("[data-detail]")) && toast, JSON.stringify({ page: await navOn(), sel: sel.slice(0, 30), toast }));
if (SHOTS) await p.screenshot({ path: `${OUT}/6-กลับชั้นวาง.png` });
await p.evaluate(() => localStorage.setItem("poster-link-on", "0"));

// ---------- กดภาพในการ์ดเฟรมที่ชอบ ----------
const card = await until(() => p.$("[data-detail-frames] .gcell"), 6000);
check("190 แผงรายละเอียดมีการ์ดเฟรมที่ชอบพร้อมภาพที่เพิ่งกดหัวใจ", !!card);
const sumTitle = await p.$eval("[data-detail-frames] [data-glikes-sum]", (e) => e.getAttribute("title")).catch(() => null);
check("190 ชี้ตัวนับในการ์ดบอกว่า กดภาพเพื่อดูเต็มจอ คลิกขวาเพื่อแตกเฟรมรอบภาพนั้น", sumTitle === "กดภาพเพื่อดูเต็มจอ คลิกขวาเพื่อแตกเฟรมรอบภาพนั้น", String(sumTitle));
if (card) {
  await card.scrollIntoViewIfNeeded();
  await until(() => p.$("[data-detail-frames] .gcell img"), 6000);
  await clearLog();
  await card.click();
  const viewer = await until(() => p.$('button.ivw-btn[title="ปิด (Esc)"]'), 5000);
  await sleep(600);
  const grabCalls = await p.evaluate(() => window.__log.map((x) => x.cmd).filter((c) => c === "vid_table" || c === "grab_thumbs" || c === "grab_full" || c === "grab_extract"));
  check("190 กดภาพในการ์ดแล้วเปิดตัวดูรูปเต็มจอ อยู่หน้าชั้นวาง ไม่อ่านเวลาเฟรม ไม่แตกเฟรม", !!viewer && (await navOn()) === "ชั้นวางหนัง" && grabCalls.length === 0, JSON.stringify({ viewer: !!viewer, page: await navOn(), grabCalls }));
  if (SHOTS) await p.screenshot({ path: `${OUT}/7-ดูภาพเต็มจอ.png` });
  await p.keyboard.press("Escape"); await sleep(500);
  const c2 = await p.$("[data-detail-frames] .gcell");
  await c2.click({ button: "right" });
  const dm = await until(() => p.$("[data-detailframemenu]"), 3000);
  const items = dm ? await p.$$eval("[data-detailframemenu] [data-mm]", (l) => l.map((x) => `${x.getAttribute("data-mm")}:${x.innerText.replace(/\s+/g, " ").trim()}`)) : [];
  check("190 คลิกขวาที่ภาพในการ์ดมีข้อ ดูภาพเต็มจอ กับ แตกเฟรมรอบภาพนี้", items.some((s) => s.startsWith("open:") && /ดูภาพเต็มจอ/.test(s)) && items.some((s) => s.startsWith("grab:") && /แตกเฟรมรอบภาพนี้/.test(s)), JSON.stringify(items));
  await p.keyboard.press("Escape");
}

check("ไม่มีข้อผิดพลาดของหน้า", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
await b.close();
process.exit(fail ? 1 : 0);
