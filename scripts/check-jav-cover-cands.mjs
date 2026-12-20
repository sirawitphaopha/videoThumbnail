// ปกจากทุกเว็บให้กดเลือก ดูเต็ม เทียบทั้งหมด และหน้าตั้งค่าเลือกเว็บที่เอาปก (BUGS ข้อ 476 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// รูปตัวอย่างใช้ไอคอนในหน้าขอบคุณ (src/assets/thanks) ไม่ใช้ปกหนังจริง (BUGS ข้อ 426 ห้ามเก็บปกหนังผู้ใหญ่ในเครื่องห้องยา)
// node scripts/check-jav-cover-cands.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { createRequire } from "module";
import { spawn } from "child_process";

const BASE = "http://127.0.0.1:1420", URL = `${BASE}/docs/mockups/theme-live-app.html`;
let vite = null;
if (!(await fetch(BASE).then((r) => r.ok).catch(() => false))) {
  vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !(await fetch(BASE).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const { blurred, serveCovers } = await import("./lib/real-covers.mjs");
const A = "/src/assets/thanks/";
// ปกจริงในเครื่อง ชื่อเดียวกับที่ใช้ในข้อมูลจำลอง
const COVERS = { "cover-1.png": { w: 1600, h: 1080 }, "cover-2.png": { n: 1, w: 800, h: 538 }, "cover-3.png": { kind: "flat", w: 800, h: 538 }, "cover-4.png": { n: 2, w: 1000, h: 673 } };
const cand = (id, sites, file, w, h, bytes, ext, watermark = "") => ({ id, sites, urls: sites.map((s) => `https://${s.toLowerCase()}/x.${ext}`), path: A + file, bytes, w, h, ext, watermark });
const REC = {
  code: "ABC-001", movieId: "av1", movieIds: ["av1"], digital: A + "cover-2.png", dvd: A + "cover-4.png", chosen: "cand:c1", x: 0.53, w: 0.47, method: "spine", confident: true,
  confirmed: false, linked: false, nowPrinting: false, retryAfter: 0, between: null, existing: null, existingPath: null, watermark: "", geo: null, note: "", at: 1, picked: false,
  cands: [
    cand("c1", ["XCITY"], "cover-1.png", 1600, 1080, 300000, "jpg"),
    cand("c2", ["JavDB", "JavBus"], "cover-2.png", 800, 538, 131072, "jpg", "javdb.com"),
    cand("c3", ["AVEntertainment"], "cover-3.png", 800, 538, 200000, "webp"),
  ].map((c, i) => ({ ...c, look: { kind: ["spine", "spine", "noSpine"][i], level: "high", sure: 99, spineX: 0.475, frontX: 0.526, frontW: 0.474, score: 9, noSpine: -8, density: 0.1 } })),
};

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await serveCovers(p, COVERS);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((rec) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__fxOverBase = new Proxy({}, { get: (_, c) => (x) => { const o = window.__fxOver; window.__fxOver = undefined; const r = window.__TAURI_INTERNALS__.invoke(c, x); window.__fxOver = o; return r; } });
  window.__rec = rec; window.__updates = []; window.__setCalls = [];
  window.__fxOver.jav_cover_list = new AF("a", "return [structuredClone(window.__rec)];");
  window.__fxOver.jav_local_covers = new AF("a", "return {};");
  window.__fxOver.jav_cover_update = new AF("a", "a = { code: a.code, ...a.patch }; window.__updates.push(a); const r = window.__rec; if (a.chosen) { if (a.chosen !== r.chosen) { r.linked = false; r.confirmed = false; } r.chosen = a.chosen; r.picked = true; } if (a.confirmed) r.confirmed = true; return structuredClone(r);");
  // ดึงปกใหม่ ได้ตัวเลือกใหญ่ขึ้นหนึ่งใบ ต้องจับคู่ใหม่
  window.__fetched = []; window.__saved = 0;
  window.__fxOver.jav_fetch_one = new AF("a", "window.__fetched.push(a); await new Promise((r) => setTimeout(r, window.__fetchMs ?? 400)); return { movieId: a.movieId, code: a.code, coverUrl: 'https://f/x.jpg', covers: [], actresses: [], tags: [] };");
  window.__fxOver.jav_cover_prepare = new AF("a", "const r = window.__rec; r.cands = [...r.cands.filter((c) => c.id !== 'big'), { ...r.cands[0], id: 'big', sites: ['FANZA รูปใหญ่'], w: 2184, h: 1468 }]; r.chosen = 'cand:big'; r.linked = false; window.__web = a.webMs; r.webMs = a.webMs; r.tookMs = a.webMs + 1500; return structuredClone(r);");
  window.__fxOver.jav_meta_save = new AF("a", "window.__saved++;");
  window.__fxOver.jav_cover_link = new AF("a", "window.__rec.linked = true; return structuredClone(window.__rec);");
  window.__fxOver.get_settings = new AF("a", "const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ['D:\\\\AV'], javOnlineEnabled: true }); window.__S = r.settings; return r;");
  window.__fxOver.set_settings = new AF("a", "window.__setCalls.push(a.patch); Object.assign(window.__S, a.patch); return window.__S;");
}, REC);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1000);
await p.evaluate(() => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")?.click());
await p.waitForSelector("[data-setnav=adultCovers]");
await p.click("[data-setnav=adultCovers]");
await p.waitForSelector("[data-jcov-cands]", { timeout: 8000 }).catch(() => {});
await p.waitForTimeout(600);

const info = await p.evaluate(() => {
  const box = document.querySelector("[data-jcov-cands]");
  if (!box) return null;
  return {
    head: box.querySelector(".jcov-two-t")?.textContent ?? "",
    cards: [...box.querySelectorAll("[data-jcov-cand]")].map((c) => ({
      id: c.getAttribute("data-jcov-cand"), on: c.classList.contains("on"),
      sites: c.querySelector("[data-jcov-cand-sites]")?.textContent ?? "", dim: c.querySelector("[data-jcov-cand-dim]")?.textContent ?? "",
      file: c.querySelector("[data-jcov-cand-file]")?.textContent ?? "", wm: c.querySelector("[data-jcov-cand-wm]")?.textContent ?? "",
      btn: c.querySelector("[data-jcov-cand-use]")?.textContent ?? "", dis: c.querySelector("[data-jcov-cand-use]")?.getAttribute("aria-disabled") ?? "",
    })),
  };
});
check("การ์ดตรวจทานปกขึ้นแถว ปกจากทุกเว็บ 3 แบบ", info?.head === "ปกจากทุกเว็บ 3 แบบ", info?.head);
check("ตัวเลือกสามตัวเรียงตามที่ได้ บอกเว็บ ไฟล์เดียวกันเป๊ะบอกทุกเว็บ JavDB + JavBus", JSON.stringify(info?.cards.map((c) => c.sites)) === JSON.stringify(["XCITY", "JavDB + JavBus", "AVEntertainment"]), info?.cards);
check("บอกขนาดภาพจริง ตัวใหญ่สุดมีป้าย ใหญ่สุด", info?.cards[0].dim === "1600 × 1080 ใหญ่สุด" && info?.cards[1].dim === "800 × 538", info?.cards.map((c) => c.dim));
check("บอกขนาดไฟล์กับนามสกุล รูปเดียวกันต่างไฟล์แยกให้เห็น 128 KB JPG กับ 195 KB WEBP", info?.cards[1].file === "128 KB JPG" && info?.cards[2].file === "195 KB WEBP" && info?.cards[0].file === "293 KB JPG", info?.cards.map((c) => c.file));
check("ตัวที่มีลายน้ำมีป้ายบอก", info?.cards[1].wm === "ลายน้ำ javdb.com" && info?.cards[0].wm === "", info?.cards.map((c) => c.wm));
check("ตัวที่ใช้อยู่มีกรอบเน้น ปุ่มบอก ใช้อยู่ กดไม่ได้", info?.cards[0].on && info?.cards[0].btn === "ใช้อยู่" && info?.cards[0].dis === "true" && !info?.cards[2].on && info?.cards[2].btn === "ใช้ปกนี้", info?.cards);
// รูปตัวเลือกอยู่ในกรอบการ์ดทุกใบ ทั้งการ์ดในหน้าตั้งค่ากับหน้าต่างตั้งค่าปกที่รูปใหญ่กว่า ใช้รูปสัดส่วนปกจริง 800 × 538 (BUGS ข้อ 740.1)
const fit = (big) => p.evaluate(async (on) => {
  const card = document.querySelector("[data-jcov]"), had = card.classList.contains("jcov-big"), imgs = [...card.querySelectorAll(".jcov-cand-img img")], old = imgs.map((i) => i.src);
  card.classList.toggle("jcov-big", on);
  const cover = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="538"/>');
  await Promise.all(imgs.map((i) => new Promise((ok) => { i.onload = ok; i.src = cover; })));
  const out = [...card.querySelectorAll("[data-jcov-cand]")].map((c) => { const a = c.getBoundingClientRect(), r = c.querySelector("img").getBoundingClientRect(); return { กว้าง: Math.round(a.width), ขอบขวา: Math.round(a.right - r.right) }; });
  imgs.forEach((i, k) => { i.src = old[k]; }); card.classList.toggle("jcov-big", had);
  return out;
}, big);
for (const [big, name] of [[false, "หน้าตั้งค่า"], [true, "หน้าต่างตั้งค่าปก"]]) {
  const f = await fit(big);
  check(`รูปตัวเลือกไม่ล้นกรอบการ์ดทุกใบ ${name}`, f.length === 3 && f.every((x) => x.ขอบขวา >= 6), f);
  if (big) check("การ์ดตัวเลือกในหน้าต่างตั้งค่าปกกว้างเท่ากันทุกใบ", new Set(f.map((x) => x.กว้าง)).size === 1, f);
}
// สี่ปุ่ม 2 × 2 กว้างเท่ากันเต็มการ์ด ไม่มีปุ่มขยับ รูปอยู่กลางการ์ด (BUGS ข้อ 745 746)
for (const w of [1280, 1600, 2544]) {
  await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(250);
  const g = await p.evaluate(() => { const r = (e) => { const q = e.getBoundingClientRect(); return { l: Math.round(q.left), r: Math.round(q.right), t: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height) }; }, card = document.querySelector("[data-jcov]"), line = card.querySelector(".jcov-result"), figs = [line.querySelector(".jcov-fig"), line.lastElementChild].map(r), c = r(card);
    return { btns: [...card.querySelectorAll("[data-jcov-acts] button")].map((b) => ({ ...r(b), t: (b.querySelector(".tfix > span") ?? b).textContent.trim() })), c, mid: (figs[0].l + figs.at(-1).r) / 2 - (c.l + c.r) / 2 }; });
  const [a, b, d, e] = g.btns;
  check(`จอ ${w} สี่ปุ่ม ครอปละเอียด ครอป/แปลงรูป ยืนยันและจับคู่ บันทึกปกตั้งเป็น PNG`, g.btns.map((x) => x.t).join("|") === "ครอปละเอียด|ครอป/แปลงรูป|ยืนยันและจับคู่|บันทึกปกตั้งเป็น PNG", g.btns.map((x) => x.t));
  check(`จอ ${w} ปุ่มเป็น 2 × 2 เท่ากันทุกปุ่ม เต็มความกว้างการ์ด`, g.btns.length === 4 && a.t === "ครอปละเอียด" && Math.max(a.w, b.w, d.w, e.w) - Math.min(a.w, b.w, d.w, e.w) <= 1 && a.l === d.l && b.r === e.r && a.l - g.c.l <= 12 && g.c.r - b.r <= 12, g);
  check(`จอ ${w} รูปอยู่กึ่งกลางการ์ด`, Math.abs(g.mid) <= 1.5, g.mid);
}
// มีรายการปกจากทุกเว็บแล้ว ไม่ขึ้นแถวเลือกปกสองแบบซ้ำ การ์ดทุกใบจึงเริ่มแถวรูประดับเดียวกัน (BUGS ข้อ 746.1 749.1)
await p.setViewportSize({ width: 2544, height: 1300 }); await p.waitForTimeout(250);
check("ไม่มีแถวเลือกปกฉบับดาวน์โหลดกับปกกล่องดีวีดี", (await p.evaluate(() => document.querySelectorAll("[data-jcov-types]").length)) === 0, null);
const listTops = await p.evaluate(() => { const by = {}; for (const c of document.querySelectorAll("[data-jcov]")) { const e = c.querySelector(".jcov-cand-list"); if (e) (by[Math.round(c.getBoundingClientRect().top)] ??= new Set()).add(Math.round(e.getBoundingClientRect().top)); } return Object.values(by).map((x) => [...x]); });
check("การ์ดแถวเดียวกัน รูปจากทุกเว็บเริ่มระดับเดียวกัน", listTops.length > 0 && listTops.every((x) => x.length === 1), listTops);
// ขนาดภาพ ขนาดไฟล์ ปุ่ม อยู่ระดับเดียวกันทุกใบ ทั้งใบชื่อยาวหลายบรรทัดและใบมีลายน้ำ (BUGS ข้อ 755)
const level = await p.evaluate(() => { const s = document.querySelector("[data-jcov-cand] [data-jcov-cand-sites]"), old = s.textContent; s.textContent = "r18.dev + Jav321 + libredmm + FANZA รูปเล็ก + JavLibrary + JavDB + JavBus"; const top = (q) => [...document.querySelectorAll(`[data-jcov-cand] ${q}`)].map((e) => Math.round(e.getBoundingClientRect().top)); const out = { ขนาดภาพ: top("[data-jcov-cand-dim]"), ขนาดไฟล์: top("[data-jcov-cand-file]"), ปุ่ม: top("[data-jcov-cand-use]") }; s.textContent = old; return out; });
check("ขนาดภาพ ขนาดไฟล์ ปุ่ม อยู่ระดับเดียวกันทุกใบ", Object.values(level).every((v) => v.length === 3 && new Set(v).size === 1), level);
// รูปที่ครอปสูง 188 สองรูปกับลูกศรอยู่แถวเดียวกันแม้การ์ดแคบสุด (BUGS ข้อ 756)
const tall = await p.evaluate(() => { const c = document.querySelector("[data-jcov]"), old = c.style.width; c.style.width = "520px"; const r = [...c.querySelectorAll(".jcov-result .jcov-frame")].map((e) => e.getBoundingClientRect()); c.style.width = old; return r.map((x) => [Math.round(x.top), Math.round(x.height)]); });
check("รูปที่ครอปสูง 188 อยู่แถวเดียวกันในการ์ดกว้าง 520", tall.length === 2 && tall[0][0] === tall[1][0] && tall.every((x) => x[1] >= 180 && x[1] <= 192), tall);
// สันกล่องขึ้นคู่ปกตั้ง คำใต้รูปตรงกับรูปของตัวเอง ไม่มีสันบอกแค่ปก (BUGS ข้อ 761 764 764.1)
const cap = async (spine) => { await p.evaluate((v) => Object.assign(window.__rec, { spine: v, spineDone: true }), spine); await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(600); return p.evaluate(() => ({ t: document.querySelector("[data-jcov-res=crop]").textContent, s: document.querySelectorAll("[data-jcov-spine]").length, caps: [...document.querySelectorAll("[data-jcov] .jcov-cap")].map((e) => { const i = e.querySelector(".jcov-tall").getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(e.querySelector(".jcov-res")); const r = t.getBoundingClientRect(); return { t: e.querySelector(".jcov-res").textContent, off: Math.abs((i.left + i.right) / 2 - (r.left + r.right) / 2), l: r.left, r: r.right }; }), line: document.querySelectorAll(".jcov-spine").length })); };
const withSpine = await cap({ x: 0.479, w: 0.051, sure: true }), noSpine = await cap(null);
check("มีสัน คำว่าสันอยู่กึ่งกลางใต้สัน ปกกับขนาดอยู่กึ่งกลางใต้ปก ไม่ทับกัน (BUGS ข้อ 764.1)", withSpine.s === 1 && withSpine.line === 1 && withSpine.caps.length === 2 && withSpine.caps[0].t === "สัน" && /^ปก \d+ × \d+$/.test(withSpine.caps[1].t) && withSpine.caps.every((c) => c.off <= 1) && withSpine.caps[1].l - withSpine.caps[0].r >= 2, withSpine);
check("ไม่มีสัน ใต้รูปเขียนแค่ ปก ตามด้วยขนาด", /^ปก \d+ × \d+$/.test(noSpine.t) && noSpine.s === 0, noSpine);
// กดสันดูเต็มจอ แท็บเรียง ปก สัน แล้วต้นฉบับทุกใบ เปิดมาที่ภาพที่กด (BUGS ข้อ 773)
await cap({ x: 0.479, w: 0.051, sure: true });
check("ใต้ปกกางเขียนว่า ต้นฉบับ ตามด้วยขนาด (BUGS ข้อ 772)", /^ต้นฉบับ \d+ × \d+$/.test(await p.evaluate(() => document.querySelector("[data-jcov-res=full]").textContent)), null);
for (const [at, want] of [["spine", "สัน"], ["crop", "ปก"]]) {
  await p.click(`[data-jcov] [data-jcov-tall-open=${at}]`); await p.waitForTimeout(1100);
  const tabs = await p.evaluate(() => ({ all: [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()), on: document.querySelector("[data-ivw-switch] .on")?.textContent.trim() }));
  check(`กด${want}แล้วเปิดเต็มจอที่${want} มีแท็บ ปก สัน ต้นฉบับ`, tabs.on === want && tabs.all[0] === "ปก" && tabs.all[1] === "สัน" && tabs.all.length === 5, tabs);
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
}
// รูปจากที่เก็บของ FANZA ขึ้นชื่อ FANZA ก่อนเว็บที่ส่งลิงก์ · รายชื่อเว็บที่ถามครบ ที่ไม่ได้ปกบอกเหตุผล (BUGS ข้อ 771)
await p.evaluate(() => { const c = window.__rec.cands[2]; window.__keep = { sites: c.sites, urls: c.urls }; Object.assign(c, { sites: ["r18.dev + libredmm"], urls: ["https://pics.dmm.co.jp/digital/video/a/apl.jpg"] }); window.__rec.asked = [{ site: "JavBus", cover: false, err: "ไม่พบเรื่องนี้" }, { site: "r18.dev", cover: true, err: "" }, { site: "XCITY", cover: false, err: "" }, { site: "JavLibrary", cover: false, err: "curl: (22) The requested URL returned error: 403" }]; });
await cap(null);
const ask = await p.evaluate(() => ({ name: document.querySelector('[data-jcov-cand="c3"] [data-jcov-cand-sites]').textContent, head: document.querySelector("[data-jcov-asked] > span").textContent, list: [...document.querySelectorAll("[data-jcov-asked] > span")].slice(1).map((e) => [e.textContent, e.className, e.title]) }));
check("ปกจากที่เก็บของ FANZA ขึ้นชื่อ FANZA ก่อน แล้วตามด้วยเว็บที่ส่งลิงก์", ask.name === "FANZA รูปเล็ก + r18.dev + libredmm", ask.name);
check("รายชื่อเว็บที่ถามครบ แยกได้ปก ไม่มี กับเว็บที่ไม่ตอบ", ask.head === "ถาม 4 ที่ ได้ปก 1 ไม่ตอบ 1" && JSON.stringify(ask.list) === JSON.stringify([["r18.dev", "ok", "ได้ปกจากที่นี่"], ["JavBus", "", "ไม่มีเรื่องนี้"], ["XCITY", "", "ไม่มีปกเรื่องนี้"], ["JavLibrary", "warn", "เว็บกันโปรแกรมไว้ ยังไม่รู้ว่ามีปกไหม"]]), ask);
await p.evaluate(() => { Object.assign(window.__rec.cands[2], window.__keep); delete window.__rec.asked; }); await cap(null);
// ปุ่มเทียบทั้งหมดชิดขวาเท่ารายการรูป ไม่ขยับตามความยาวข้อความ (BUGS ข้อ 766)
const cmpBtn = await p.evaluate(() => { const b = document.querySelector("[data-jcov-cands-compare]").getBoundingClientRect(), l = document.querySelector(".jcov-cand-list").getBoundingClientRect(); return Math.round(l.right - b.right); });
check("ปุ่มเทียบทั้งหมดชิดขวาตรงกับขอบรายการรูป", Math.abs(cmpBtn) <= 1, cmpBtn);
// ปุ่มดึงใหม่กับเทียบทั้งหมดกว้างเท่ากัน ขอบขวาตรงกัน (BUGS ข้อ 770)
const pair = await p.evaluate(() => ["[data-jcov-refetch]", "[data-jcov-cands-compare]"].map((q) => { const r = document.querySelector(`[data-jcov] ${q}`).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.right)]; }));
check("ปุ่มดึงใหม่กับเทียบทั้งหมดกว้างเท่ากัน ขอบขวาตรงกัน", pair[0][0] === pair[1][0] && pair[0][1] === pair[1][1], pair);
// รูปจากที่เก็บรูปใหญ่ของ FANZA ที่กว้างไม่ถึง 1000 ไม่ขึ้นชื่อว่ารูปใหญ่ (BUGS ข้อ 769)
const named = async (w, h) => { await p.evaluate(([w, h]) => { const c = window.__rec.cands[2]; window.__old ??= { sites: c.sites, w: c.w, h: c.h }; Object.assign(c, { sites: ["FANZA รูปใหญ่"], w, h }); }, [w, h]); await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(600); return p.evaluate(() => document.querySelector('[data-jcov-cand="c3"] [data-jcov-cand-sites]').textContent); };
const nameSmall = await named(800, 536), nameBig = await named(2184, 1468);
check("กว้าง 800 ขึ้นว่า FANZA รูปเล็ก กว้าง 2184 ขึ้นว่า FANZA รูปใหญ่", nameSmall === "FANZA รูปเล็ก" && nameBig === "FANZA รูปใหญ่", [nameSmall, nameBig]);
await p.evaluate(() => Object.assign(window.__rec.cands[2], window.__old)); await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(600);
// ปุ่มหมายเหตุบอกความหมายเครื่องหมายหน้าชื่อเว็บ (BUGS ข้อ 780)
await p.click("[data-jcov-top] [data-jcov-legend] button"); await p.waitForTimeout(300);
const leg = await p.evaluate(() => [...document.querySelectorAll(".infotip .tmark")].map((b) => [b.textContent.trim(), !!b.querySelector("svg"), getComputedStyle(b).color]));
check("แถบบนมีปุ่มหมายเหตุ ครบสามเครื่องหมาย มีรูปจริงกับสีของตัวเอง (BUGS ข้อ 792)", leg.map((x) => x[0]).join() === "ได้ปก,ไม่มีปก,ไม่ตอบ" && leg.every((x) => x[1]) && new Set(leg.map((x) => x[2])).size === 3, leg);
await p.keyboard.press("Escape"); await p.waitForTimeout(200);
// หัวหน้า แท็บ ปุ่มกรอง ช่องค้นหา ตรึงบนสุดตอนเลื่อน ทึบเต็มความกว้าง (BUGS ข้อ 751)
await p.setViewportSize({ width: 1280, height: 420 }); await p.waitForTimeout(250);
const pin = await p.evaluate(async () => { const t = document.querySelector("[data-jcov-top]"), b = t.closest(".pagewrap"); b.scrollTop = 250; await new Promise((r) => setTimeout(r, 200)); const r = t.getBoundingClientRect(), o = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + 4, r.bottom - 4); const out = { เลื่อน: b.scrollTop, ห่างบน: Math.round(r.top - o.top), ทึบ: getComputedStyle(t).backgroundColor, อยู่หน้าสุด: t.contains(hit), ค้นหา: !!t.querySelector("input"), กรอง: !!t.querySelector("[data-jcov-filter]") }; b.scrollTop = 0; return out; });
check("เลื่อนลงแล้วหัวหน้าตรวจทานปกยังอยู่บนสุด ไม่มีปกทับ", pin.เลื่อน > 100 && pin.ห่างบน === 0 && pin.ทึบ === "rgb(255, 255, 255)" && pin.อยู่หน้าสุด && pin.ค้นหา && pin.กรอง, pin);
await p.setViewportSize({ width: 2544, height: 1300 }); await p.waitForTimeout(250);
// เส้นแบ่งคั่นรูปที่ครอปกับปกจากทุกเว็บ ไม่ชนขอบการ์ดสองข้าง (BUGS ข้อ 752 752.1)
const line = await p.evaluate(() => { const e = document.querySelector("[data-jcov] .jcov-result"), c = e.closest("[data-jcov]"); const r = e.getBoundingClientRect(), o = c.getBoundingClientRect(); return { หนา: getComputedStyle(e).borderBottomWidth, ซ้าย: Math.round(r.left - o.left), ขวา: Math.round(o.right - r.right) }; });
check("มีเส้นแบ่งใต้รูปที่ครอป เว้นจากขอบการ์ดเท่ากันสองข้าง", parseFloat(line.หนา) > 0 && line.ซ้าย >= 10 && line.ซ้าย === line.ขวา, line);
// การ์ดตัวเลือกเท่ากันทุกใบ สามใบเต็มความกว้าง ปุ่มอยู่ล่างสุดระดับเดียวกัน (BUGS ข้อ 746.2)
const eq = await p.evaluate(() => { const l = document.querySelector(".jcov-cand-list").getBoundingClientRect(), c = [...document.querySelectorAll("[data-jcov] [data-jcov-cand]")].map((x) => { const r = x.getBoundingClientRect(), b = x.querySelector("[data-jcov-cand-use]").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), r: r.right, b: Math.round(b.bottom) }; }); return { c, gap: Math.round(l.right - c.at(-1).r) }; });
check("การ์ดตัวเลือกสามใบกว้างสูงเท่ากัน เต็มแถว ปุ่มล่างสุดระดับเดียวกัน", eq.c.length === 3 && ["w", "h", "b"].every((k) => new Set(eq.c.map((x) => x[k])).size === 1) && eq.gap <= 1, eq);
await p.setViewportSize({ width: 1280, height: 800 });
const mainSrc = await p.evaluate(() => document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src"));
check("ภาพใหญ่ของการ์ดเป็นไฟล์ของตัวเลือกที่ใช้อยู่", mainSrc === "/src/assets/thanks/cover-1.png", mainSrc);

await p.click('[data-jcov-cand="c3"] [data-jcov-cand-use]');
await p.waitForTimeout(400);
const after = await p.evaluate(() => ({ upd: window.__updates.at(-1), on: document.querySelector('[data-jcov-cand="c3"]')?.classList.contains("on"), head: document.querySelector("[data-jcov-cands] .jcov-two-t")?.textContent, src: document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src") }));
check("กด ใช้ปกนี้ ส่ง chosen cand:c3 การ์ดเปลี่ยนเป็นตัวนั้น ภาพใหญ่เปลี่ยนตาม บอกว่าเลือกเองไว้แล้ว", after.upd?.chosen === "cand:c3" && after.on && after.src === "/src/assets/thanks/cover-3.png" && after.head === "ปกจากทุกเว็บ 3 แบบ เลือกเองไว้แล้ว", after);

await p.click("[data-jcov-cands-compare]");
await p.waitForSelector("[data-icmp]", { timeout: 4000 }).catch(() => {});
const cmp = await p.evaluate(() => ({ count: document.querySelector("[data-icmp] .icmp-side")?.getAttribute("data-icmp-count"), panes: document.querySelectorAll("[data-icmp] [data-icmp-pane]").length, all: document.querySelector('[data-icmp-mode="all"]')?.getAttribute("aria-pressed"), caps: [...document.querySelectorAll("[data-icmp] .icmp-cap b")].map((x) => x.textContent) }));
check("กด เทียบทั้งหมด เปิดหน้าต่างเทียบแบบทั้งหมด วางสามรูปข้างกัน", cmp.count === "3" && cmp.panes === 3 && cmp.all === "true", cmp);
check("ป้ายแต่ละช่องบอกเว็บ ขนาดภาพ ขนาดไฟล์ นามสกุล", cmp.caps[1]?.startsWith("JavDB + JavBus") && cmp.caps[1]?.includes("800 × 538") && cmp.caps[1]?.includes("128 KB JPG"), cmp.caps);
const capFull = await p.evaluate(() => [...document.querySelectorAll("[data-icmp] .icmp-cap")].map((x) => x.textContent));
check("ป้ายในหน้าต่างเทียบไม่ต่อขนาดภาพซ้ำ", capFull.length === 3 && capFull.every((t) => (t.match(/×/g) ?? []).length === 1), capFull);
await p.click('[data-icmp-mode="side"]');
await p.waitForTimeout(200);
const side = await p.evaluate(() => document.querySelectorAll("[data-icmp] [data-icmp-pane]").length);
check("สลับเป็นวางข้างกัน เหลือสองรูปแบบเดิม", side === 2, side);
await p.keyboard.press("Escape");
await p.waitForTimeout(300);

// เก็บทุกเฟรมตั้งแต่กด ปุ่มสลับภาพต้องยังไม่ขึ้นตอนภาพยังไม่เต็มจอ (BUGS ข้อ 747.1)
const early = await p.evaluate(async () => {
  document.querySelector('[data-jcov-cand="c2"] .jcov-cand-img').click(); const t0 = performance.now(), out = [];
  while (performance.now() - t0 < 350) { await new Promise((r) => requestAnimationFrame(r)); const e = document.querySelector("[data-ivw-switch]"); if (e) out.push(Number(getComputedStyle(e).opacity)); }
  return { เฟรม: out.length, มากสุด: Math.max(0, ...out) };
});
check("เปิดรูปใหญ่ ปุ่มสลับภาพยังไม่ขึ้นใน 0.35 วินาทีแรก ภาพยังไม่เต็มจอ", early.เฟรม > 3 && early.มากสุด === 0, early);
await p.waitForTimeout(700);
const viewer = await p.evaluate(() => [...document.querySelectorAll(".ivw-btn")].length > 0 && document.body.textContent.includes("JavDB + JavBus  800 × 538"));
check("กดรูปตัวเลือกเปิดตัวดูรูปเต็ม ป้ายบอกเว็บกับขนาด", viewer, viewer);
// ปุ่มสลับภาพลอยเหนือตัวดูรูป หายพร้อมภาพ ไม่ค้างจนตัวดูรูปถูกถอดออก (BUGS ข้อ 747)
const swOpen = await p.evaluate(() => getComputedStyle(document.querySelector("[data-ivw-switch]")).opacity);
await p.keyboard.press("Escape");
await p.waitForTimeout(200);
const swGone = await p.evaluate(() => { const e = document.querySelector("[data-ivw-switch]"); return e ? { o: getComputedStyle(e).opacity, pe: getComputedStyle(e).pointerEvents } : null; });
check("ปิดรูปใหญ่แล้วปุ่มสลับภาพหายภายใน 0.2 วินาที ตอนเปิดเห็นชัด", swOpen === "1" && (!swGone || (swGone.o === "0" && swGone.pe === "none")), { swOpen, swGone });
await p.waitForTimeout(300);

// จับคู่แล้วกดไม่ได้ จนกว่าจะเปลี่ยนปกหรือครอป · ปุ่มกรองเห็นเฉพาะที่รอจับคู่ (BUGS ข้อ 748 750 761)
const okBtn = () => p.evaluate(() => { const b = document.querySelectorAll("[data-jcov] [data-jcov-acts] button")[2]; return { t: b.textContent.trim(), off: b.getAttribute("aria-disabled") === "true", tip: b.title }; });
const shown = async (id) => { await p.click(`[data-jcov-filter-id=${id}]`); await p.waitForTimeout(200); return p.evaluate(() => document.querySelectorAll("[data-jcov]").length); };
check("ยังไม่จับคู่ กรอง รอจับคู่ เห็น 1 กรอง จับคู่แล้ว เห็น 0", (await shown("todo")) === 1 && (await shown("done")) === 0, null);
await shown("all");
await p.locator("[data-jcov] [data-jcov-acts] button").nth(2).click();
await p.waitForTimeout(400);
const b1 = await okBtn(), n1 = await p.evaluate(() => window.__updates.length);
check("จับคู่แล้วปุ่มกดไม่ได้ ขึ้น จับคู่แล้ว บอกเหตุผล", b1.off && b1.t === "จับคู่แล้ว" && b1.tip.includes("เปลี่ยนครอป"), b1);
await p.locator("[data-jcov] [data-jcov-acts] button").nth(2).click({ force: true });
await p.waitForTimeout(200);
check("กดซ้ำไม่ส่งคำสั่ง", (await p.evaluate(() => window.__updates.length)) === n1, n1);
check("จับคู่แล้ว กรอง รอจับคู่ เห็น 0 กรอง จับคู่แล้ว เห็น 1", (await shown("todo")) === 0 && (await shown("done")) === 1, null);
await shown("all");
await p.click('[data-jcov-cand="c1"] [data-jcov-cand-use]');
await p.waitForTimeout(400);
const b2 = await okBtn();
check("เปลี่ยนปกแล้วปุ่มยืนยันกดได้อีก", !b2.off && b2.t === "ยืนยันและจับคู่", b2);

// เรื่องเก่าที่ไม่มีรายการปกจากทุกเว็บ รูปเดียวกันไม่ขึ้นแถวเลือก ขนาดต่างกันยังเลือกได้ (BUGS ข้อ 749.1)
const types = async (digital) => {
  await p.evaluate((d) => Object.assign(window.__rec, { cands: [], chosen: "dvd", digital: d, dvd: "/src/assets/thanks/cover-4.png", between: { dhash: 0, ahash: 0, verdict: "same" } }), digital);
  await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(700);
  return p.evaluate(() => [...document.querySelectorAll("[data-jcov-types] button")].map((x) => x.textContent.trim()));
};
const twin = await types("/src/assets/thanks/cover-4.png"), two = await types("/src/assets/thanks/cover-2.png");
check("เรื่องเก่า รูปเดียวกันขนาดเท่ากัน ไม่ขึ้นแถวเลือก", twin.length === 0, twin);
check("เรื่องเก่า ขนาดต่างกัน ยังเลือกได้สองแบบ", two.length === 3, two);

// ปุ่มดึงปกใหม่ บนหัวหน้ากับในการ์ด (BUGS ข้อ 759)
await p.evaluate((c) => Object.assign(window.__rec, { cands: c, chosen: "cand:c3", linked: true, confirmed: true, between: null }), REC.cands);
await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(700);
const ref = () => p.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return { t: e.querySelector(".tfix > span")?.textContent ?? e.textContent, off: e.getAttribute("aria-disabled") === "true", w: Math.round(e.getBoundingClientRect().width), r: Math.round(e.closest("[data-jcov]")?.getBoundingClientRect().right - e.getBoundingClientRect().right) }; }; return { หัว: document.querySelector("[data-jcov-refetch-all]") ? t("[data-jcov-refetch-all]") : null, การ์ด: t("[data-jcov-refetch]"), ยืนยัน: document.querySelectorAll("[data-jcov-acts] button")[2].getAttribute("aria-disabled") }; });
const r0 = await ref();
check("การ์ดมีปุ่ม ดึงปกใหม่ ชิดขวาบน", r0.การ์ด.t === "ดึงปกใหม่" && r0.การ์ด.r <= 12, r0);
// เปิดโหมดเลือกก่อน กดที่การ์ดเลือก แล้วค่อยดึง ปิดแล้วการ์ดกดได้ตามเดิม (BUGS ข้อ 783 783.1)
const bar = () => p.evaluate(() => { const b = document.querySelector("[data-jcov-refetch-all]"), c = document.querySelector("[data-jcov]"); return { t: b?.querySelector(".tfix > span").textContent, off: b?.getAttribute("aria-disabled") === "true", w: b && Math.round(b.getBoundingClientRect().width), over: !!c.querySelector("[data-jcov-pick]"), on: c.querySelector("[data-jcov-pick]")?.getAttribute("aria-pressed"), h: Math.round(c.getBoundingClientRect().height), upd: window.__updates.length }; });
const m0 = await bar(); await p.click("[data-jcov-pickmode=off]"); await p.waitForTimeout(150); const m1 = await bar();
{ const r = await p.locator("[data-jcov] [data-jcov-cand-use]").last().boundingBox(); await p.mouse.click(r.x + 10, r.y + 10); await p.waitForTimeout(200); } const m2 = await bar();
check("ยังไม่เปิดโหมดเลือก ไม่มีปุ่มดึงรวมและการ์ดกดได้ปกติ", m0.t === undefined && !m0.over, m0);
check("เปิดแล้วยังไม่เลือก ปุ่มดึงกดไม่ได้ การ์ดสูงเท่าเดิม", m1.t === "ดึงปกใหม่" && m1.off && m1.over && m1.h === m0.h, [m0.h, m1]);
check("กดตรงปุ่มในการ์ดก็แค่เลือกเรื่อง ปุ่มบอกจำนวนกับเวลา ไม่เปลี่ยนความกว้าง", m2.on === "true" && m2.upd === m1.upd && m2.t.startsWith("ดึงปกใหม่ (1) ใช้") && !m2.off && m2.w === m1.w, m2);
await p.click("[data-jcov-pickall]"); await p.waitForTimeout(120); const m3 = await bar(); await p.click("[data-jcov-pickall]"); await p.waitForTimeout(120); const m4 = await bar();
check("เลือกทั้งหมดที่แสดงสลับได้", m3.on === "false" && m4.on === "true", [m3.on, m4.on]);
await p.click("[data-jcov-pickmode=on]"); await p.waitForTimeout(150); check("เลิกเลือกแล้วกลับเป็นปกติ", !(await bar()).over, null);
const top0 = await p.evaluate(() => document.querySelector("[data-jcov] .jcov-cand-list").getBoundingClientRect().top);
await p.evaluate(() => { window.__fetchMs = 1500; }); await p.click("[data-jcov-refetch]"); await p.waitForTimeout(150); await p.evaluate(() => { window.__fetchMs = undefined; });
await p.evaluate(() => window.__emit("jav-fetch-step", { code: "ABC-001", source: "JavDB", n: 5, total: 20 })); await p.waitForTimeout(80);
const r1 = await ref(), veil = await p.evaluate(() => ({ t: document.querySelector("[data-jcov-veil]")?.textContent ?? "", top: document.querySelector("[data-jcov] .jcov-cand-list").getBoundingClientRect().top }));
check("กำลังดึง ปุ่มในการ์ดรอ ความกว้างปุ่มไม่เปลี่ยน", r1.การ์ด.t === "กำลังดึง…" && r1.ยืนยัน === "true" && r1.หัว.t === "กำลังดึง เรื่องที่ 1 จาก 1" && r1.การ์ด.w === r0.การ์ด.w, r1);
check("บนการ์ดบอกเว็บ ลำดับเว็บ เวลา การ์ดไม่ขยับ (BUGS ข้อ 762)", veil.t.includes("กำลังถาม JavDB เว็บที่ 5 จาก 20") && /ผ่านไป \d+ วินาที/.test(veil.t) && veil.top === top0, veil);
// เว็บชื่อสั้นชื่อยาวสลับกัน รหัสกับแถบอยู่ที่เดิม (BUGS ข้อ 784)
const spot = async (source, n) => { await p.evaluate(([source, n]) => window.__emit("jav-fetch-step", { code: "ABC-001", source, n, total: 8 }), [source, n]); await p.waitForTimeout(60); return p.evaluate(() => ["b", ".cfetch-bar", ".cfetch-step"].map((q) => { const r = document.querySelector(".cfetch-row .cfetch-info " + q).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })); };
const sp1 = await spot("FC2", 1), sp2 = await spot("FANZA รูปใหญ่ DLgetchu", 7);
check("เปลี่ยนเว็บชื่อสั้นเป็นชื่อยาว รหัส แถบ ข้อความอยู่ที่เดิม", JSON.stringify(sp1) === JSON.stringify(sp2), [sp1, sp2]);
await p.evaluate(() => window.__emit("jav-fetch-step", { code: "ABC-001", source: "JavDB", n: 5, total: 20 })); await p.waitForTimeout(60);
const win = await p.evaluate(() => ({ t: document.querySelector(".cfetch")?.textContent ?? "", h: document.querySelector("[role=dialog]")?.getBoundingClientRect().height }));
check("ดึงเรื่องเดียวเปิดหน้าต่างเดียวกับดึงรวมตั้งแต่เริ่ม บอกเว็บกับเวลา (BUGS ข้อ 762.3)", win.t.includes("กำลังดึงเรื่องที่ 1 จาก 1") && win.t.includes("กำลังถาม JavDBเว็บที่ 5 จาก 20"), win);
// ถามเว็บเป็นโครงว่าง ไม่มีปกเดิม · ได้รูปแล้วขึ้นการ์ดจริงกับกรอบกวาด · แถวสูงเท่าเดิมทุกขั้น (BUGS ข้อ 768)
const stage = () => p.evaluate(() => { const r = document.querySelector(".cfetch-row"); return { โครง: r.querySelectorAll(".cfetch-ghost").length, การ์ด: r.querySelectorAll("[data-jcov-cand]").length, กวาด: !!r.querySelector("[data-cfetch-scan]"), รูป: r.querySelectorAll("img").length, t: r.textContent, h: Math.round(r.getBoundingClientRect().height) }; });
const sA = await stage();
await p.evaluate(() => window.__emit("jav-cover-cands", { code: "ABC-001", cands: window.__rec.cands, chosen: "cand:c1", digital: null, dvd: null })); await p.waitForTimeout(80);
const sB = await stage();
check("ถามเว็บ ขึ้นโครงการ์ดว่างสามใบ ไม่มีปกเดิม", sA.โครง === 3 && sA.การ์ด === 0 && sA.รูป === 0, sA);
check("ได้รูปแล้วขึ้นการ์ดจริงครบ กรอบกวาดบอกว่ากำลังครอปปก", sB.โครง === 0 && sB.การ์ด === 3 && sB.กวาด && sB.t.includes("กำลังครอปปก"), sB);
await p.waitForSelector("[data-cfetch-state=ok]", { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(250);
const got = await p.evaluate(() => ({ force: window.__fetched.at(-1)?.force, on: document.querySelector('[data-jcov-cand="big"]')?.classList.contains("on"), linked: window.__rec.linked, confirmed: window.__rec.confirmed, saved: window.__saved, pop: document.querySelector(".cfetch-row")?.textContent ?? "" }));
check("ดึงเสร็จใช้รูปใหญ่ จับคู่ใหม่ให้ ไม่บันทึกข้อมูลเรื่อง", got.force === true && got.on && got.linked && got.confirmed && got.saved === 0, got);
const sC = await stage();
check("สามขั้นแถวสูงเท่ากัน ไม่ขยับ", Math.max(sA.h, sB.h, sC.h) - Math.min(sA.h, sB.h, sC.h) <= 2, [sA.h, sB.h, sC.h]);
const tk = await p.evaluate(() => ({ t: document.querySelector("[data-cfetch-took]")?.textContent, web: window.__web, all: document.querySelector(".cfetch-top")?.textContent }));
const cut = await p.evaluate(() => { const r = document.querySelector(".cfetch-row"), x = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }; return { f: x(r.querySelector("[data-cfetch-cut=full]")), a: [...r.querySelectorAll(".jcov-arrow")].map(x), c: x(r.querySelector("[data-cfetch-cut=crop]")), info: Math.round(r.querySelector(".cfetch-info").getBoundingClientRect().width) }; });
check("ต้นฉบับ ลูกศร แล้วสันกับปก เรียงไม่ทับกัน ช่องชื่อไม่เกิน 196 (BUGS ข้อ 779)", cut.a.length === 2 && cut.a[0][1] <= cut.f[0] && cut.f[1] <= cut.a[1][0] && cut.a[1][1] <= cut.c[0] && cut.info <= 196, cut);
check("ดึงเสร็จเขียนเวลาที่ใช้ของเรื่อง กับเวลารวมของรอบ (BUGS ข้อ 778)", tk.web >= 350 && tk.t === `ใช้เวลา ${((tk.web + 1500) / 1000).toFixed(1)} วินาที` && /ใช้เวลา \d+:\d\d นาที/.test(tk.all), tk);
check("ได้ปกแล้วขึ้นหน้าต่างให้ดู บอกขนาดก่อนหลัง", got.pop.includes("กว้าง 800 เป็น 2184 จุด") && got.pop.includes("จับคู่แล้ว"), got.pop);
// หน้าต่างผลขึ้นการ์ดปกครบทุกใบเท่าในการ์ดตรวจทาน กดใช้ใบอื่นแล้วการ์ดข้างหลังเปลี่ยนตาม (BUGS ข้อ 762.2)
const cards = await p.evaluate(() => [...document.querySelectorAll(".cfetch-row [data-jcov-cand]")].map((x) => x.dataset.jcovCand));
check("หน้าต่างผลขึ้นการ์ดปกจากทุกเว็บครบทุกใบ", cards.length === 4 && cards.includes("big") && cards.includes("c2"), cards);
await p.click('.cfetch-row [data-jcov-cand="c3"] [data-jcov-cand-use]'); await p.waitForTimeout(300);
const swap = await p.evaluate(() => ({ pop: document.querySelector('.cfetch-row [data-jcov-cand="c3"]')?.classList.contains("on"), back: document.querySelector('[data-jcov-review] [data-jcov-cand="c3"]')?.classList.contains("on"), state: document.querySelector(".cfetch-row [data-jcov-state]")?.textContent }));
check("กดใช้ใบอื่นในหน้าต่าง การ์ดข้างหลังเปลี่ยนตาม ขึ้นรอจับคู่", swap.pop && swap.back && swap.state === "รอจับคู่", swap);
await p.click("[data-cfetch-close]"); await p.waitForTimeout(300);

// ระบบไม่มั่นใจ ดึงแล้วไม่จับคู่ให้เอง ขึ้นรอจับคู่ (BUGS ข้อ 761)
await p.evaluate((c) => Object.assign(window.__rec, { cands: c, chosen: "cand:c3", linked: false, confirmed: false, confident: false }), REC.cands);
await p.click("[data-jcov-refetch]"); await p.waitForSelector("[data-cfetch-state=ok]", { timeout: 4000 }).catch(() => {});
const hold = await p.evaluate(() => ({ linked: window.__rec.linked, pop: document.querySelector(".cfetch-row")?.textContent ?? "" }));
check("ไม่มั่นใจ ดึงแล้วไม่จับคู่ให้ ป้ายขึ้น รอจับคู่", hold.linked === false && hold.pop.includes("รอจับคู่") && hold.pop.includes("ไม่มั่นใจ"), hold);
await p.click("[data-cfetch-close]").catch(() => {}); await p.waitForTimeout(300);
await p.evaluate(() => Object.assign(window.__rec, { confident: true }));

// ปกดาวน์โหลดกับปกดีวีดีเป็นไฟล์เดียวกัน รายการเหลือปกเดียว เปิดรูปใหญ่ไม่มีปุ่มสลับ (BUGS ข้อ 749.2)
await p.evaluate((c) => Object.assign(window.__rec, { cands: [c], chosen: "dvd" }), REC.cands[0]);
await p.click("[data-setnav=adult]"); await p.waitForTimeout(200); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(700);
await p.click("[data-jcov] .jcov-frame"); await p.waitForTimeout(900);
const solo = await p.evaluate(() => ({ เปิด: document.querySelectorAll(".ivw-btn").length > 0, ปุ่มสลับ: [...document.querySelectorAll("[data-ivw-switch] button")].map((x) => x.textContent) }));
// ตัวดูรูปมีปกที่ครอปแล้วกับต้นฉบับเสมอ (BUGS ข้อ 773) ต้นฉบับใบเดียวกันต้องไม่ซ้ำ
check("ปกเดียว เปิดรูปใหญ่มีปกที่ครอปกับต้นฉบับใบเดียว ไม่ซ้ำ", solo.เปิด && solo.ปุ่มสลับ.length === 2 && solo.ปุ่มสลับ[0] === "ปก" && solo.ปุ่มสลับ[1].startsWith("XCITY"), solo);
await p.keyboard.press("Escape"); await p.waitForTimeout(500);

// หน้าตั้งค่า เลือกเว็บที่เอาปก
await p.click("[data-setnav=adult]");
await p.waitForTimeout(600);
const st = await p.evaluate(() => ({
  collect: document.querySelector('[data-jav-cover-collect] [role="switch"]')?.getAttribute("aria-checked"),
  sites: [...document.querySelectorAll("[data-jav-cover-site]")].map((x) => x.getAttribute("data-jav-cover-site")),
  pressed: [...document.querySelectorAll("[data-jav-cover-site]")].every((x) => x.getAttribute("aria-pressed") === "true"),
}));
check("สวิตช์ ดึงปกจากทุกเว็บให้เลือกเอง ตั้งต้นเปิด", st.collect === "true", st.collect);
check("ปุ่มเว็บที่เอาปกครบ 20 เว็บ รวม XCITY av-channel av-wiki เปิดอยู่ทั้งหมด", st.sites.length === 20 && st.sites.includes("av-wiki") && st.sites.includes("XCITY") && st.sites.includes("av-channel") && st.pressed, st);
await p.click('[data-jav-cover-site="JavDB"]');
await p.waitForTimeout(300);
const off = await p.evaluate(() => ({ patch: window.__setCalls.at(-1), pressed: document.querySelector('[data-jav-cover-site="JavDB"]')?.getAttribute("aria-pressed") }));
check("กดปิด JavDB ส่ง javCoverSkip ที่มี JavDB ปุ่มเปลี่ยนเป็นปิด", JSON.stringify(off.patch) === JSON.stringify({ javCoverSkip: ["JavDB"] }) && off.pressed === "false", off);
await p.click('[data-jav-cover-site="JavDB"]');
await p.waitForTimeout(300);
const on = await p.evaluate(() => window.__setCalls.at(-1));
check("กดอีกครั้งเปิดกลับ javCoverSkip ว่าง", JSON.stringify(on) === JSON.stringify({ javCoverSkip: [] }), on);
const lines = await p.evaluate(() => [...document.querySelectorAll("[data-jav-cover-collect] .small, [data-jav-cover-sites] .small")].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; }));
check("คำอธิบายสองแถวใหม่บรรทัดเดียวที่จอ 1280", lines.length === 2 && lines.every((n) => n === 1), lines);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
if (process.env.SHOTS) {
  await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(500);
  await blurred(p, () => p.locator("[data-jcov]").first().screenshot({ path: `${process.env.SHOTS}/cands-card.png` }));
  await p.click("[data-jcov-cands-compare]"); await p.waitForTimeout(600);
  await blurred(p, () => p.screenshot({ path: `${process.env.SHOTS}/cands-compare.png` }));
  await p.keyboard.press("Escape"); await p.click("[data-setnav=adult]"); await p.waitForTimeout(500);
  await p.locator("[data-jav-cover-sites]").scrollIntoViewIfNeeded();
  await blurred(p, () => p.locator("[data-jav-fields]").screenshot({ path: `${process.env.SHOTS}/cands-settings.png` }));
}
// ---- ดึงใหม่แล้วจับคู่ต่อให้เองเฉพาะปกมีสัน · ยืนยันโดยไม่ครอปขึ้นว่าใช้ทั้งรูป (BUGS ข้อ 793)
{
  const got = await p.evaluate(async () => {
    const { pairAgain } = await import("/src/pages/settings/coverState.ts"), { methodOf } = await import("/src/pages/settings/coverParts.tsx");
    const r = (o) => ({ ...structuredClone(window.__rec), existing: null, nowPrinting: false, confirmed: false, confident: false, linked: false, x: 0, w: 1, ...o }), old = r({ linked: true });
    return { photo: pairAgain(old, r({ method: "notCover" })), flat: pairAgain(old, r({ method: "noSpine" })), spine: pairAgain(r({ linked: true, x: 0.526 }), r({ method: "spine", x: 0.527 })), by: pairAgain(old, r({ method: "notCover", confirmed: true })), say: methodOf(r({ method: "notCover", confirmed: true })).text };
  });
  check("รูปปกติกับปกไม่มีสัน ดึงใหม่แล้วไม่จับคู่ให้เอง มีสันหรือคนยืนยันแล้วจับคู่ต่อ", !got.photo && !got.flat && got.spine && got.by && got.say === "ใช้ทั้งรูป", got);
}
// ---- กรองตามจำนวนปก กดได้หลายเลข เลขที่ไม่มีเรื่องกดไม่ได้ (BUGS ข้อ 809)
{
  await p.click("[data-setnav=adultCovers]"); await p.waitForSelector("[data-jcov-count-id]"); await p.waitForTimeout(400);
  const n = await p.evaluate(() => window.__rec.cands.length), other = n === 1 ? 2 : 1;
  const chip = (i) => p.evaluate((x) => { const b = document.querySelector(`[data-jcov-count-id="${x}"]`); return { t: b?.textContent, on: b?.getAttribute("aria-pressed"), off: b?.getAttribute("aria-disabled") }; }, i);
  const has = await chip(n), none = await chip(other);
  check("เลขจำนวนปกบอกว่ามีกี่เรื่อง เลขที่ไม่มีเรื่องกดไม่ได้ มีครบ 0 ถึง 5", has.t === `${n} (1)` && none.off === "true" && (await p.locator("[data-jcov-count-id]").count()) >= 6, [has, none]);
  await p.click(`[data-jcov-count-id="${n}"]`); await p.waitForTimeout(200);
  check("กดแล้วเหลือเฉพาะเรื่องที่มีเท่านั้น กดซ้ำกลับมาทุกเรื่อง", (await chip(n)).on === "true" && (await p.locator(".jcov-grid [data-jcov]").count()) === 1);
  await p.click(`[data-jcov-count-id="${n}"]`); check("กดซ้ำแล้วเลขดับ", (await chip(n)).on === "false");
}
// ---- เรื่องที่คนจับคู่เองไว้แล้วดึงใหม่ กดจับคู่ต้องถามก่อนทับ (BUGS ข้อ 794)
{
  await p.evaluate(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver.jav_cover_on_shelf = new AF("a", "return '/src/assets/thanks/cover-2.png';");
    Object.assign(window.__rec, { askOver: true, kept: false, linked: false, confirmed: true, confident: true, method: "spine" });
    window.__updates.length = 0;
  });
  await p.click("[data-setnav=adult]"); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(600);
  const go = () => p.locator("[data-jcov-acts] button", { hasText: "ยืนยันและจับคู่" }).first().click();
  await go(); await p.waitForSelector("[data-cover-over-go]");
  check("กดจับคู่แล้วถามก่อน วางปกเดิมกับปกใหม่ข้างกัน ยังไม่บันทึกอะไร", (await p.locator("[data-cover-over]").count()) === 2 && (await p.evaluate(() => window.__updates.length)) === 0);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  check("ยกเลิกแล้วไม่จับคู่ ไม่บันทึก", (await p.evaluate(() => window.__updates.length === 0 && !window.__rec.linked)));
  await go(); await p.click("[data-cover-over-keep]"); await p.waitForTimeout(300);
  const kept = await p.evaluate(() => ({ u: window.__updates.at(-1), linked: window.__rec.linked }));
  check("เก็บภาพเดิม บอกฝั่งเครื่องว่าเก็บ ไม่จับคู่", kept.u?.keepOld === true && !kept.linked, kept);
  await go(); await p.click("[data-cover-over-go]"); await p.waitForTimeout(400);
  check("ทับด้วยปกใหม่ จับคู่ทันที", await p.evaluate(() => window.__rec.linked));
  await p.evaluate(() => { window.__rec.askOver = false; });
}
// ---- ปกมีสัน ปกไม่มีสัน ขึ้นป้ายทุกใบ · ไม่มีใบไหนมีสัน ไม่ครอป กดยืนยันไม่ได้จนกว่าจะครอปเอง (BUGS ข้อ 785.1 787.1)
{
  await p.evaluate((c) => Object.assign(window.__rec, { cands: c, chosen: "cand:c1" }), REC.cands);
  await p.click("[data-setnav=adult]"); await p.click("[data-setnav=adultCovers]"); await p.waitForTimeout(600);
  const kinds = await p.evaluate(() => [...document.querySelectorAll("[data-jcov-cand-kind]")].map((e) => e.textContent.trim()));
  check("ทุกใบมีป้ายว่ามีสันไหม", kinds.filter((k) => k === "ปกมีสัน").length >= 2 && kinds.includes("ปกไม่มีสัน"), kinds);
  await p.evaluate(() => { Object.assign(window.__rec, { method: "noSpine", x: 0, w: 1, confident: false, confirmed: false, linked: false, spine: null }); });
  await p.click("[data-setnav=adult]"); await p.click("[data-setnav=adultCovers]");
  await p.waitForSelector("[data-jcov-nocrop]", { timeout: 8000 }).catch(() => {});
  const bare = await p.evaluate(() => { const c = document.querySelector("[data-jcov]"), y = [...c.querySelectorAll("[data-jcov-acts] button")].find((x) => x.textContent.includes("ครอปรูปก่อนจับคู่")), png = [...c.querySelectorAll("[data-jcov-acts] button")].find((x) => x.textContent.includes("PNG")); return { fake: /ยืนยันและจับคู่/.test(c.innerText), png: png?.getAttribute("aria-disabled"), box: !!c.querySelector("[data-jcov-nocrop]"), off: y?.getAttribute("aria-disabled"), main: y?.classList.contains("jcov-need"), tip: y?.title }; });
  check("ยังไม่มีปก สองปุ่มครอปเป็นสีเข้ม (BUGS ข้อ 803.2)", await p.evaluate(() => ["ครอปละเอียด", "ครอป/แปลงรูป"].every((t) => [...document.querySelectorAll("[data-jcov-acts] button")].find((b) => b.textContent.trim() === t)?.classList.contains("btn-main"))));
  check("ปกไม่มีสัน ขึ้นช่องยังไม่ครอป ปุ่มยืนยันเปลี่ยนเป็นครอปรูปก่อนจับคู่ กดไม่ได้ สีต่างจากปุ่มเหลือง", bare.box && !bare.fake && bare.png === "true" && bare.off === "true" && bare.main && /ไม่มีสัน/.test(bare.tip ?? ""), bare);
  // ดึงปกของเรื่องที่ไม่มีสัน ช่องปกตั้งมีสองปุ่มครอปเอง กดแล้วหน้าครอปซ้อนขึ้นบนสุด (BUGS ข้อ 790)
  await p.evaluate(() => { const AF = Object.getPrototypeOf(async function () {}).constructor; window.__fxOver.jav_cover_prepare = new AF("a", "return structuredClone(window.__rec);"); });
  await p.click("[data-jcov-refetch]"); await p.waitForSelector(".cfetch-row [data-jcov-nocrop] button", { timeout: 8000 }).catch(() => {});
  const by = await p.evaluate(() => [...document.querySelectorAll(".cfetch-row [data-jcov-nocrop] button")].map((x) => [x.textContent.trim(), !!x.querySelector("svg")]));
  check("ช่องไม่มีสันในหน้าต่างดึงปก มีปุ่มครอปละเอียดกับครอป/แปลงรูป มีไอคอน", JSON.stringify(by) === JSON.stringify([["ครอปละเอียด", true], ["ครอป/แปลงรูป", true]]), by);
  await p.locator(".cfetch-row [data-jcov-nocrop] button", { hasText: "ครอปละเอียด" }).click(); await p.waitForTimeout(500);
  check("กดครอปละเอียดแล้วหน้าครอปซ้อนขึ้นมา Esc ปิดแค่หน้าครอป", (await p.locator(".dlg").count()) === 2);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector("[data-cfetch-close]")?.click());
}
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
