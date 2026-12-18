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
const A = "/src/assets/thanks/";
const cand = (id, sites, file, w, h, bytes, ext, watermark = "") => ({ id, sites, urls: sites.map((s) => `https://${s.toLowerCase()}/x.${ext}`), path: A + file, bytes, w, h, ext, watermark });
const REC = {
  code: "ABC-001", movieId: "av1", movieIds: ["av1"], digital: A + "ffmpeg.png", dvd: A + "image-rs.png", chosen: "cand:c1", x: 0.53, w: 0.47, method: "spine", confident: true,
  confirmed: false, linked: false, nowPrinting: false, retryAfter: 0, between: null, existing: null, existingPath: null, watermark: "", geo: null, note: "", at: 1, picked: false,
  cands: [
    cand("c1", ["XCITY"], "gmkvextractgui.png", 1600, 1080, 300000, "jpg"),
    cand("c2", ["JavDB", "JavBus"], "ffmpeg.png", 800, 538, 131072, "jpg", "javdb.com"),
    cand("c3", ["AVEntertainment"], "bdsup2sub.png", 800, 538, 200000, "webp"),
  ],
};

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((rec) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__fxOverBase = new Proxy({}, { get: (_, c) => (x) => { const o = window.__fxOver; window.__fxOver = undefined; const r = window.__TAURI_INTERNALS__.invoke(c, x); window.__fxOver = o; return r; } });
  window.__rec = rec; window.__updates = []; window.__setCalls = [];
  window.__fxOver.jav_cover_list = new AF("a", "return [structuredClone(window.__rec)];");
  window.__fxOver.jav_local_covers = new AF("a", "return {};");
  window.__fxOver.jav_cover_update = new AF("a", "window.__updates.push(a); if (a.chosen) { window.__rec.chosen = a.chosen; window.__rec.picked = true; } return structuredClone(window.__rec);");
  window.__fxOver.get_settings = new AF("a", "const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ['D:\\\\AV'] }); window.__S = r.settings; return r;");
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
const mainSrc = await p.evaluate(() => document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src"));
check("ภาพใหญ่ของการ์ดเป็นไฟล์ของตัวเลือกที่ใช้อยู่", mainSrc === "/src/assets/thanks/gmkvextractgui.png", mainSrc);

await p.click('[data-jcov-cand="c3"] [data-jcov-cand-use]');
await p.waitForTimeout(400);
const after = await p.evaluate(() => ({ upd: window.__updates.at(-1), on: document.querySelector('[data-jcov-cand="c3"]')?.classList.contains("on"), head: document.querySelector("[data-jcov-cands] .jcov-two-t")?.textContent, src: document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src") }));
check("กด ใช้ปกนี้ ส่ง chosen cand:c3 การ์ดเปลี่ยนเป็นตัวนั้น ภาพใหญ่เปลี่ยนตาม บอกว่าเลือกเองไว้แล้ว", after.upd?.chosen === "cand:c3" && after.on && after.src === "/src/assets/thanks/bdsup2sub.png" && after.head === "ปกจากทุกเว็บ 3 แบบ เลือกเองไว้แล้ว", after);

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

await p.click('[data-jcov-cand="c2"] .jcov-cand-img');
await p.waitForTimeout(600);
const viewer = await p.evaluate(() => [...document.querySelectorAll(".ivw-btn")].length > 0 && document.body.textContent.includes("JavDB + JavBus  800 × 538"));
check("กดรูปตัวเลือกเปิดตัวดูรูปเต็ม ป้ายบอกเว็บกับขนาด", viewer, viewer);
await p.keyboard.press("Escape");
await p.waitForTimeout(300);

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
  await p.locator("[data-jcov]").first().screenshot({ path: `${process.env.SHOTS}/cands-card.png` });
  await p.click("[data-jcov-cands-compare]"); await p.waitForTimeout(600);
  await p.screenshot({ path: `${process.env.SHOTS}/cands-compare.png` });
  await p.keyboard.press("Escape"); await p.click("[data-setnav=adult]"); await p.waitForTimeout(500);
  await p.locator("[data-jav-cover-sites]").scrollIntoViewIfNeeded();
  await p.locator("[data-jav-fields]").screenshot({ path: `${process.env.SHOTS}/cands-settings.png` });
}
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
