// หน้าต่างดึงข้อมูลจากรหัส ขนาด ชื่อไฟล์ ความคืบหน้า ปุ่มหยุดดึง (BUGS ข้อ 580 ถึง 580.6 · src/pages/shelf/JavBatchDialog.tsx)
// ชุดข้อ 584 ข้อความดึงไม่สำเร็จ ชื่อสี่บรรทัด ป้ายรุ่นสี การ์ดสามช่อง ปกใหญ่ ภาพลอย ปุ่มดึง หาชื่อนักแสดง เมนูคลิกขวาช่องรหัส Uncensored หน้าต่างตั้งค่าปก หน้าต่างเปิดเว็บ
// ระบบจำลองหน้าโปรแกรม เรื่องตัวอย่าง 8 เรื่องชื่อยาว ตัวดึงจำลองหน่วงเรื่องละ 700 มิลลิวินาที ลองที่จอ 1920 × 1032 กับหน้าต่าง 1280 × 800
// node scripts/check-jav-batch.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิดเอง
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420", URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => { try { return (await fetch(URL)).ok; } catch { return false; } };
let vite = null;
if (!(await up())) {
  vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");

const N = 8;
const codes = Array.from({ length: N }, (_, i) => `ABC-${String(101 + i).padStart(3, "0")}`);
// ชื่อไฟล์ยาวแบบในคลังจริง รหัสอยู่ต้นชื่อ ตัวสุดท้ายเขียนรหัสไม่มีขีด
const names = codes.map((c, i) => `${i === 0 ? "[Reducing Mosaic]" : ""}${i === N - 1 ? c.replace("-", "") : c} The Most Beautiful Woman In The History Of The Girl World And The Ultimate Voluptuous Body Makes Her Debut Part ${i + 1}`);
// เรื่องที่ 3 เขียน Debutante ไม่ใช่ป้าย debut ส่วนเรื่องอื่นมีคำ Debut ทั้งคำ (ข้อ 584.24)
names[2] = names[2].replace("Debut Part", "Debutante Part");

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };

async function open(vw, vh) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: vw, height: vh } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(([codes, names]) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    (window.__fxOver ??= {});
    window.__codes = codes; window.__names = names; window.__fetches = [];
    window.__fxOverBase = new Proxy({}, { get: (_, c) => (x) => { const o = window.__fxOver; window.__fxOver = undefined; const r = window.__TAURI_INTERNALS__.invoke(c, x); window.__fxOver = o; return r; } });
    window.__fxOver.jav_meta_list = new AF("a", "return [];");
    window.__fxOver.jav_cover_list = new AF("a", "return [];");
    window.__fxOver.jav_parse_code = new AF("a", "const m = a.filename.match(/([A-Z]+)-?(\\d+)/); return { code: m ? m[1] + '-' + m[2] : '', confidence: 'exact', tags: [...(a.filename.includes('Reducing') ? ['reduced-mosaic', 'uncensored'] : []), ...(/Debut(?!ante)/.test(a.filename) ? ['debut'] : [])] };");
    window.__fxOver.jav_fetch_one = new AF("a", `window.__fetches.push(a.code); await new Promise((r) => setTimeout(r, 700));
      if (a.code === "ABC-108") throw "ดึงข้อมูล ABC-108 ไม่สำเร็จ (r18.dev: curl: (22) The requested URL returned error: 404 · JavDB: ไม่พบรหัส ABC-108 บน JavDB · JavLibrary: ไม่พบรหัส ABC-108 บน JavLibrary) · ใช้เวลา r18.dev 1.0 · JavDB 2.0 · JavLibrary 3.0 วินาที";
      const noCast = a.code === "ABC-102";
      return { movieId: a.movieId, code: a.code, titleOrig: "ぽっちゃりかわいい女芸人は業界みんなの肉オナホとして遊ばれる 射精後チ●ポも追撃フェラでまた顔射させてくれる学園アイドル " + a.code, titleEn: "Middle-aged Men Are Dangerous An Innocent Young Girl Gets Covered By Them As If It Were The Most Natural Thing In The World " + a.code,
        releaseDate: "2024-01-01", studio: "Studio", label: "", series: "", director: "", actresses: noCast ? [] : [{ name: "Aoi Rena", romaji: "Aoi Rena", kanji: "", aliases: [] }], tags: ["kawaii"], coverUrl: "", source: "r18.dev", updatedAt: "" };`);
    window.__fxOver.get_library = new AF("a", `
      const r = await window.__fxOverBase.get_library(a);
      const base = r.movies[0];
      const ms = window.__codes.map((c, i) => ({ ...structuredClone(base), video: i === 0 ? "1920 × 1080 H.264" : i === 1 ? "1280 × 720 H.264" : null, id: "j" + i, name: window.__names[i], ext: "mp4", path: "D:\\\\AV\\\\" + window.__names[i] + ".mp4", root: "D:\\\\AV" }));
      return { ...r, movies: [...r.movies, ...ms], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: ms.length, error: null }] };`);
    window.__fxOver.get_settings = new AF("a", `
      const r = await window.__fxOverBase.get_settings(a);
      Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javNameMode: "romaji", viewMode: "grid", javOnlineEnabled: true });
      window.__S = r.settings;
      return r;`);
    window.__fxOver.set_settings = new AF("a", "Object.assign(window.__S, a.patch); return window.__S;");
  }, [codes, names]);
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  await p.evaluate(() => { const x = [...document.querySelectorAll("[data-navbar] button")].find((y) => y.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่"); x?.click(); });
  await p.waitForSelector("[data-jav-bar]");
  await p.waitForTimeout(600);
  await p.evaluate(() => { const x = [...document.querySelectorAll("button")].find((y) => y.offsetParent && y.textContent.trim().startsWith("ดึงข้อมูลจากรหัส")); x?.click(); });
  await p.waitForSelector("[data-jav-batch-wrap] [data-jav-src]");
  await p.waitForTimeout(500);
  return { b, p, errs };
}

const measure = (p) => p.evaluate(() => {
  const dlg = document.querySelector("[role=dialog]:has([data-jav-batch-wrap])");
  const wrap = dlg.querySelector("[data-jav-batch-wrap]");
  const wr = wrap.getBoundingClientRect();
  const ths = [...wrap.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect());
  const srcs = [...wrap.querySelectorAll("[data-jav-src] .jsrc-in")];
  const lh = srcs.length ? parseFloat(getComputedStyle(srcs[0]).lineHeight) : 0;
  const rowsSeen = [...wrap.querySelectorAll("[data-jav-src]")].filter((td) => { const r = td.getBoundingClientRect(); return r.top >= wr.top - 1 && r.bottom <= wr.bottom + 1; }).length;
  const titles = [...wrap.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]")].map((d) => ({ ja: d.hasAttribute("data-jav-title-ja"), h: d.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(d).lineHeight), right: d.getBoundingClientRect().right }));
  const rowGap = Math.max(0, ...[...wrap.querySelectorAll("tbody tr")].map((tr) => { const hs = [...tr.children].map((td) => td.getBoundingClientRect().height); return Math.max(...hs) - Math.min(...hs); }));
  return {
    dlgW: Math.round(dlg.getBoundingClientRect().width), dlgH: Math.round(dlg.getBoundingClientRect().height),
    overX: wrap.scrollWidth - wrap.clientWidth, wrapRight: wr.right, lastThRight: ths.length ? ths[ths.length - 1].right : 0,
    coverTh: [...wrap.querySelectorAll("thead th")].some((th) => th.textContent.trim() === "ปก" && th.getBoundingClientRect().right <= wr.right + 1),
    srcMaxH: Math.max(...srcs.map((s) => s.getBoundingClientRect().height)), srcMinH: Math.min(...srcs.map((s) => s.getBoundingClientRect().height)), srcCut: srcs.filter((s) => s.scrollHeight > s.clientHeight + 1).length, lh,
    bold: srcs.map((s) => s.querySelector("b")?.textContent ?? ""),
    rowsSeen, titles, rowGap,
    closeIcon: !!dlg.querySelector("[data-jav-close] svg"),
    emptyCovers: wrap.querySelectorAll("[data-jav-cover-empty]").length,
  };
});

// ---------- จอ 1920 × 1032 แบบที่พี่กันใช้ ----------
{
  const { b, p, errs } = await open(1920, 1032);
  const m = await measure(p);
  check("จอ 1920 หน้าต่างกว้างอย่างน้อย 1,500 จุด (เดิม 920)", m.dlgW >= 1500, m.dlgW);
  check("หน้าต่างสูงเกือบเต็มจอ (เกิน 950 จุด)", m.dlgH >= 950, m.dlgH);
  check("ตารางไม่ล้นขวา ไม่มีแถบเลื่อนแนวนอน", m.overX <= 1, m.overX);
  check("คอลัมน์ปกกับคอลัมน์สุดท้ายอยู่ในกรอบตาราง", m.coverTh && m.lastThRight <= m.wrapRight + 1, { cover: m.coverTh, last: m.lastThRight, wrap: m.wrapRight });
  // จองที่สี่บรรทัดทุกเรื่อง ชื่อยาวกว่านั้นขึ้นครบไม่ตัด (BUGS ข้อ 584.2 584.15 · เดิมตัดสองบรรทัดข้อ 580.4)
  check("ชื่อไฟล์จองที่สี่บรรทัดทุกเรื่อง", m.srcMinH >= m.lh * 4 - 1, { min: m.srcMinH, lh: m.lh });
  check("ชื่อไฟล์ขึ้นครบทุกเรื่อง ไม่มีส่วนที่ถูกซ่อน", m.srcCut === 0, m.srcCut);
  // เทียบแบบไม่สนลำดับแถว ชื่อที่ขึ้นต้น [Reducing Mosaic] เรียงคนละที่ (ข้อ 584.3)
  check("ตัวหนาเฉพาะรหัส ทุกเรื่องรวมชื่อที่เขียนรหัสไม่มีขีด", [...m.bold].sort().join(",") === [...codes.slice(0, N - 1), codes[N - 1].replace("-", "")].sort().join(","), m.bold);
  // ปกสูง 150 ชื่อจองสี่บรรทัด แถวสูงขึ้นตามที่สั่ง (BUGS ข้อ 584.19 · เกณฑ์เดิม 5 เรื่อง)
  check("เห็นอย่างน้อย 4 เรื่องโดยไม่เลื่อน (เดิมสองเรื่องครึ่ง)", m.rowsSeen >= 4, m.rowsSeen);
  check("ปุ่มปิดมีไอคอน", m.closeIcon);
  check("เรื่องที่ยังไม่มีปกขึ้นกรอบปกว่างครบทุกเรื่อง", m.emptyCovers === 8, m.emptyCovers);

  // ดึงทุกเรื่อง ดูความคืบหน้า แล้วกดหยุด
  const fetchBtn = () => p.evaluate(() => { const x = [...document.querySelectorAll("[role=dialog] .acts button")][0]; const v = x.querySelector(".keep > span") ?? x; return { t: v.textContent.trim(), w: Math.round(x.getBoundingClientRect().width) }; });
  await p.evaluate(() => [...document.querySelectorAll("[role=dialog] .acts button")][0].click());
  await p.waitForTimeout(300);
  const s1 = await fetchBtn();
  check("ปุ่มบอกเรื่องที่ 1 จาก 8 กับเวลาที่ผ่านไป", /^ดึงเรื่องที่ 1 จาก 8 ผ่านไป 0:0\d$/.test(s1.t), s1.t);
  check("ระหว่างดึงมีปุ่มหยุดดึงแทนปุ่มปิด", await p.evaluate(() => !!document.querySelector("[data-jav-stop]") && !document.querySelector("[data-jav-close]")));
  await p.waitForTimeout(1700);
  const s2 = await fetchBtn();
  check("ดึงไปแล้วบอกเวลาที่เหลือ", /^ดึงเรื่องที่ [3] จาก 8 ผ่านไป 0:0\d เหลือไม่ถึงนาที$/.test(s2.t), s2.t);
  check("ปุ่มกว้างคงที่ตอนตัวเลขเปลี่ยน", Math.abs(s1.w - s2.w) <= 1, [s1.w, s2.w]);
  const s3 = await p.evaluate(async () => { const n = window.__fetches.length; document.querySelector("[data-jav-stop]").click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const x = document.querySelector("[data-jav-stop] .keep > span"); window.__atStop = n; return x?.textContent.trim(); });
  check("กดหยุดแล้วขึ้น กำลังหยุด… รอเรื่องที่ดึงอยู่", s3 === "กำลังหยุด…", s3);
  await p.waitForTimeout(1500);
  const [fetched, atStop] = await p.evaluate(() => [window.__fetches.length, window.__atStop]);
  check("หยุดหลังเรื่องที่กำลังดึง ไม่เริ่มเรื่องใหม่หลังกด ไม่ดึงครบ 8 เรื่อง", fetched === atStop && fetched < 8, { fetched, atStop });
  const after = await p.evaluate(() => ({ close: !!document.querySelector("[data-jav-close] svg"), stop: !!document.querySelector("[data-jav-stop]"), confirm: document.querySelector("[data-jav-confirm]")?.textContent.trim() }));
  check("หยุดแล้วกลับเป็นปุ่มปิด เรื่องที่ได้แล้วยังเลือกบันทึกได้", after.close && !after.stop && after.confirm === `ยืนยันที่เลือก (${fetched})`, after);
  const m2 = await measure(p);
  check("เรื่องที่ดึงแล้วมีชื่อญี่ปุ่นกับชื่ออังกฤษในช่องข้อมูล", m2.titles.filter((x) => x.ja).length === fetched && m2.titles.filter((x) => !x.ja).length === fetched, m2.titles.length);
  check("ชื่อญี่ปุ่นกับอังกฤษไม่เกินสองบรรทัด ไม่ล้นขวา", m2.titles.every((x) => x.h <= x.lh * 2 + 2 && x.right <= m2.wrapRight + 1), m2.titles);
  check("ทุกช่องในแถวสูงเท่ากัน เส้นใต้แถวไม่ขาด", m2.rowGap <= 1, m2.rowGap);
  await p.locator("[role=dialog]:has([data-jav-batch-wrap])").screenshot({ path: "docs/report-2026-12-14/580-ดึงข้อมูลจากรหัส-1920.png" }).catch(() => {});
  check("ไม่มีข้อผิดพลาดในหน้า (จอ 1920)", errs.length === 0, errs);
  await b.close();
}

// ---------- หน้าต่าง 1280 × 800 ----------
{
  const { b, p, errs } = await open(1280, 800);
  const m = await measure(p);
  check("หน้าต่าง 1280 ตารางไม่ล้นขวา", m.overX <= 1, m.overX);
  check("หน้าต่าง 1280 คอลัมน์ปกอยู่ในกรอบตาราง", m.coverTh && m.lastThRight <= m.wrapRight + 1, { last: m.lastThRight, wrap: m.wrapRight });
  // ปกสูงขึ้นเป็น 120 ชื่อจองสี่บรรทัด แถวสูงขึ้น (BUGS ข้อ 584.2 584.5 · เดิมเกณฑ์ 4 เรื่อง)
  check("หน้าต่าง 1280 เห็นอย่างน้อย 3 เรื่อง", m.rowsSeen >= 3, m.rowsSeen);
  await p.locator("[role=dialog]:has([data-jav-batch-wrap])").screenshot({ path: "docs/report-2026-12-14/580-ดึงข้อมูลจากรหัส-1280.png" }).catch(() => {});
  check("ไม่มีข้อผิดพลาดในหน้า (หน้าต่าง 1280)", errs.length === 0, errs);
  await b.close();
}

// ---------- ชุดข้อ 584 จอ 1920 ----------
{
  const { b, p, errs } = await open(1920, 1032);
  // ติดป้ายแถวตามรหัส ลำดับแถวขึ้นกับการเรียงของชั้นวาง
  await p.evaluate(() => document.querySelectorAll("[data-jav-batch-wrap] tbody tr").forEach((tr) => { const m = tr.querySelector("[data-jav-src]")?.textContent.match(/ABC-?(\d+)/); if (m) tr.setAttribute("data-tc", m[1]); }));
  const row = (i) => `[data-jav-batch-wrap] tbody tr[data-tc="${100 + i}"]`;
  // แถบกรองข้างหลังหน้าต่าง เรื่องตัวอย่างยังไม่มีข้อมูลสักเรื่อง (584.37 584.41)
  const bar = await p.evaluate(() => ({ n: document.querySelector("[data-jav-open-batch]")?.textContent.trim(), clr: document.querySelector("[data-jav-clear-filter]")?.getAttribute("aria-disabled"), clrIcon: !!document.querySelector("[data-jav-clear-filter] svg"), picked: document.querySelectorAll("[data-jav-pick][aria-checked=true]").length }));
  check("584.41 ปุ่มดึงนับเรื่องที่ยังไม่มีข้อมูล 8 เรื่อง หน้าต่างเลือกไว้ครบ 8", /\(\d+\)$/.test(bar.n ?? "") && bar.picked === 8, bar);
  check("584.37 ปุ่มล้างตัวกรองมีไอคอน อยู่ตลอด ไม่ได้กรองจางกดไม่ได้", bar.clr === "true" && bar.clrIcon, bar);
  // ปุ่มดึง ไม่ใช้คำว่าติ๊ก ไม่มีแว่นขยาย (584.6)
  const btn = await p.evaluate(() => { const x = [...document.querySelectorAll("[role=dialog] .acts button")][0]; return { t: x.textContent.trim(), search: !!x.querySelector("svg circle") }; });
  check("584.6 ปุ่มชื่อ ดึงข้อมูลเรื่องที่เลือก ไม่มีไอคอนแว่นขยาย", btn.t === "ดึงข้อมูลเรื่องที่เลือก" && !btn.search, btn);
  const tick = await p.evaluate(() => { const d = document.querySelector("[role=dialog]:has([data-jav-batch-wrap])"); return [d.innerText, ...[...d.querySelectorAll("[title]")].map((e) => e.getAttribute("title"))].filter((s) => s.includes("ติ๊ก")); });
  check("584.6 ไม่มีคำว่าติ๊กบนจอและในข้อความตอนชี้", tick.length === 0, tick);
  // คำบอกรุ่นในชื่อสีเขียวหัวเป็ด ต่างจากรหัสตัวหนา (584.3)
  const tag = await p.evaluate((r) => { const s = document.querySelector(r + " [data-jav-name-tag]"); const b = document.querySelector(r + " .jsrc-in b"); return s ? { t: s.textContent, c: getComputedStyle(s).color, bc: getComputedStyle(b).color } : null; }, row(1));
  check("584.3 คำ [Reducing Mosaic] ในชื่อเป็นป้ายสีเขียวหัวเป็ดเข้ม ต่างจากสีรหัส", tag?.t === "[Reducing Mosaic]" && tag.c === "rgb(18, 107, 99)" && tag.c !== tag.bc, tag);
  // ป้ายรุ่นใต้ช่องรหัส (584.8 584.10)
  const eds = await p.evaluate((r) => [...document.querySelectorAll(r + " [data-jav-edition]")].map((e) => ({ k: e.dataset.javEdition, t: e.textContent, c: e.className })), row(1));
  check("584.8 ป้าย Reduced Mosaic สีป้ายรุ่น (javpill tag)", eds.some((e) => e.k === "reduced-mosaic" && e.t === "Reduced Mosaic" && e.c.includes("tag")), eds);
  check("584.10 ป้ายไม่เซ็นเซอร์เป็นภาษาอังกฤษ Uncensored", eds.some((e) => e.k === "uncensored" && e.t === "Uncensored"), eds);
  // ปกว่างสูง 120 (584.5)
  const empH = await p.evaluate((r) => document.querySelector(r + " [data-jav-cover-empty]")?.getBoundingClientRect().height, row(1));
  check("584.5 584.19 584.21 กรอบปกว่างสูง 162 จุด (80 เป็น 120 เป็น 150 แล้ว 162)", Math.round(empH) === 162, empH);
  // ดึงสองเรื่องแรกกับเรื่องสุดท้ายทีละแถว
  for (const i of [1, 2, 8]) { await p.click(row(i) + " td:last-child .btn"); }
  await p.waitForTimeout(1200);
  // การ์ดสามช่องเท่ากัน (584.4)
  const cards = await p.evaluate((r) => [...document.querySelectorAll(r + " [data-jav-card]")].map((c) => ({ k: c.dataset.javCard, w: Math.round(c.getBoundingClientRect().width), top: Math.round(c.getBoundingClientRect().top), v: c.querySelector(".jinfo-v")?.textContent })), row(1));
  const bgs = await p.evaluate((r) => [...document.querySelectorAll(r + " [data-jav-card]")].map((c) => getComputedStyle(c).backgroundColor), row(1));
  const tops = await p.evaluate(() => [...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].map((tr) => Math.round(tr.querySelector("[data-jav-cover-set]").getBoundingClientRect().top - tr.querySelector("td:last-child .btn").getBoundingClientRect().top)));
  check("584.17 ปุ่มตั้งค่าปกแนวบนเดียวกับปุ่มดึงซ้ำทุกแถว", tops.every((d) => Math.abs(d) <= 1), tops);
  const lay = await p.evaluate(() => { const w = document.querySelector("[data-jav-batch-wrap]"); const th = [...w.querySelectorAll("thead th")].map((x) => Math.round(x.getBoundingClientRect().width)); let over = 0; const center = []; for (const tr of w.querySelectorAll("tbody tr")) { const td = tr.querySelector("[data-jav-cover]"); const r = td.getBoundingClientRect(); for (const e of td.querySelectorAll("*")) { const q = e.getBoundingClientRect(); if (q.width && q.right > r.right + 0.5) over++; } const im = td.querySelector(".jcov-empty, .jcov-tall, .jcov-whole").getBoundingClientRect(); const b = tr.getBoundingClientRect(); center.push(Math.round((im.top - b.top) - (b.bottom - im.bottom))); } return { th, over, center }; });
  check("584.20 คอลัมน์ปก 250 คอลัมน์แหล่งข้อมูล 140 รหัส 168 กว้างตามที่ล็อก", lay.th[2] === 168 && lay.th[4] === 250 && lay.th[5] === 140, lay.th);
  check("584.20 ไม่มีของในช่องปกล้นเข้าคอลัมน์ข้างขวา", lay.over === 0, lay.over);
  check("584.21 ปกอยู่กลางแถวทุกแถว", lay.center.every((d) => Math.abs(d) <= 2), lay.center);
  const res = await p.evaluate((rs) => rs.map((s) => document.querySelector(s + " [data-jav-res]")?.textContent ?? ""), [row(1), row(2), row(3)]);
  check("584.27 584.28 ป้ายความละเอียดจริง 1920 × 1080 เป็น FHD 1280 × 720 เป็น HD ไม่รู้ขนาดไม่ขึ้น", res.join() === "FHD,HD,", res);
  const deb = await p.evaluate((rs) => rs.map((s) => [!!document.querySelector(s + " [data-jav-edition=debut]"), [...document.querySelectorAll(s + " [data-jav-name-tag]")].map((e) => e.textContent).join("|")]), [row(1), row(3)]);
  check("584.24 ป้าย Debut ใต้รหัสและคำ Debut ในชื่อไฮไลต์ Debutante ไม่ขึ้น", deb[0][0] && deb[0][1].includes("Debut") && !deb[1][0] && !deb[1][1].includes("Debut"), deb);
  const one = await p.evaluate((r) => [...document.querySelectorAll(r + " [data-jav-card]")].map((c) => Math.round(c.querySelector(".jinfo-k").getBoundingClientRect().bottom - c.querySelector(".jinfo-v").getBoundingClientRect().bottom)), row(1));
  check("584.25 การ์ดแถวเดียว หัวกับค่าบรรทัดเดียวกัน", one.length === 3 && one.every((d) => Math.abs(d) <= 3), one);
  const gapPill = await p.evaluate(() => [...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].map((tr) => { const b = tr.querySelector("[data-jav-cover-set]").getBoundingClientRect(); const s = tr.querySelector(".jcov-side"); return s && s.childElementCount ? Math.round(s.getBoundingClientRect().top - b.bottom) : 6; }));
  check("584.29 ป้ายใต้ปุ่มตั้งค่าปกต่อจากปุ่มทันที ห่างไม่เกิน 8 จุด", gapPill.every((g) => g >= 0 && g <= 8), gapPill);
  check("584.16 การ์ดสามใบคนละสี", new Set(bgs).size === 3, bgs);
  check("584.13 การ์ดพื้นสีเข้มกว่าพื้นแถว ไม่ใช่ขาวหรือชมพูจางเดิม", !bgs.includes("rgb(253, 246, 248)") && !bgs.includes("rgb(255, 255, 255)"), bgs);
  check("584.4 การ์ดนักแสดง ค่าย วางขาย สามใบ แถวเดียว กว้างเท่ากัน", cards.length === 3 && cards.map((c) => c.k).join() === "actresses,studio,release" && new Set(cards.map((c) => c.w)).size === 1 && new Set(cards.map((c) => c.top)).size === 1, cards);
  // นักแสดงว่าง มีปุ่มหาจาก JavLibrary เปิดหน้าต่างเปิดเว็บที่เลือก JavLibrary ไว้ (584.7 584.11)
  const cast = await p.evaluate((r) => ({ none: document.querySelector(r + " [data-jav-card=actresses] .jinfo-none")?.textContent, btn: !!document.querySelector(r + " [data-jav-find-cast]"), other: !!document.querySelector("[data-jav-batch-wrap] tbody tr[data-tc=\"101\"] [data-jav-find-cast]") }), row(2));
  check("584.7 เรื่องที่ไม่มีนักแสดงขึ้น ยังไม่ได้ชื่อนักแสดง พร้อมปุ่มหาจาก JavLibrary เรื่องที่มีชื่อไม่มีปุ่ม", cast.none === "ยังไม่ได้ชื่อนักแสดง" && cast.btn && !cast.other, cast);
  await p.click(row(2) + " [data-jav-find-cast]");
  await p.waitForSelector("[data-jav-web-open]");
  await p.waitForTimeout(500); // รอแอนิเมชันเปิดหน้าต่างจบ ก่อนวัดตำแหน่ง
  const web = await p.evaluate(() => { const d = [...document.querySelectorAll("[role=dialog]")].pop(); const q = (s) => d.querySelector(s); return { site: q("button.dd")?.textContent.trim(), open: q("[data-jav-web-open]").className, openT: q("[data-jav-web-open]").textContent.trim(), grab: q("[data-jav-web-grab]").getAttribute("aria-disabled"), grabWhy: q("[data-jav-web-grab]").title, region: q("[data-jav-region]").getAttribute("aria-disabled"), now: [...d.querySelectorAll(".jweb-step")].map((s) => s.hasAttribute("data-now")) }; });
  check("584.11 หน้าต่างเปิดเว็บเลือก JavLibrary ไว้ ปุ่มเปิดเว็บเป็นปุ่มหลักบอกรหัส", web.site === "JavLibrary (javlibrary.com)" && web.open.includes("btn-main") && web.openT === "เปิด JavLibrary หน้า ABC-102", web);
  check("584.11 ก่อนเปิดเว็บ ปุ่มอ่านทั้งหน้ากับลากกรอบกดไม่ได้และบอกเหตุผล", web.grab === "true" && web.region === "true" && web.grabWhy.includes("เปิดหน้าต่างเว็บ"), web);
  check("584.11 ไฮไลต์เฉพาะขั้นที่ 2", web.now.join() === "false,true,false", web.now);
  const dd = await p.evaluate(async () => { const d = [...document.querySelectorAll("[role=dialog]")].pop(); const h = () => Math.round(d.getBoundingClientRect().height) + "/" + Math.round(d.getBoundingClientRect().top); const a = h(); d.querySelector("button.dd").click(); await new Promise((r) => setTimeout(r, 200)); const b = h(); const lb = document.querySelector("[role=listbox]"); const inBody = lb?.parentElement === document.body; [...document.querySelectorAll("[role=option]")].find((o) => o.textContent.includes("JavBus")).click(); await new Promise((r) => setTimeout(r, 200)); return { a, b, c: h(), inBody }; });
  check("584.11 ดรอปดาวน์เลือกเว็บลอยบนสุด หน้าต่างไม่ยืดหดตอนกางและเลือก", dd.inBody && dd.a === dd.b && dd.b === dd.c, dd);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  // ดึงไม่สำเร็จสรุปบรรทัดเดียว กางดูทีละเว็บ (584.1)
  const err = await p.evaluate((r) => { const e = document.querySelector(r + " [data-jav-err]"); return e ? { t: e.querySelector(".toolbad")?.textContent, h: Math.round(e.getBoundingClientRect().height) } : null; }, row(8));
  check("584.1 ดึงไม่สำเร็จขึ้นบรรทัดเดียว ไม่พบข้อมูล ลองแล้ว 3 เว็บ", err?.t === "ไม่พบข้อมูล ลองแล้ว 3 เว็บ" && err.h <= 40, err);
  await p.click(row(8) + " [data-jav-err-more]");
  const list = await p.evaluate((r) => [...document.querySelectorAll(r + " .jerr-row b")].map((b) => b.textContent), row(8));
  const al = await p.evaluate((r) => { const b = document.querySelector(r + " [data-jav-err] .toolbad"); const n = document.querySelector(r + " .jerr-row b"); return [Math.round(b.getBoundingClientRect().left + parseFloat(getComputedStyle(b).paddingLeft)), Math.round(n.getBoundingClientRect().left)]; }, row(8));
  check("584.14 ชื่อเว็บตรงแนวตัวหนังสือในป้าย ไม่พบข้อมูล", Math.abs(al[0] - al[1]) <= 1, al);
  check("584.1 กางเหตุผลแล้วเห็นทีละเว็บครบ 3 เว็บ", list.join() === "r18.dev,JavDB,JavLibrary", list);
  // คลิกขวาช่องรหัส เมนูสามข้อ (584.8)
  const box = await p.locator(row(1) + " [data-jav-code]").boundingBox();
  await p.mouse.click(box.x + 30, box.y + 15, { button: "right" });
  await p.waitForTimeout(200);
  const menu = await p.evaluate(() => [...document.querySelectorAll("[role=menu] [role=menuitem], .ctx [role=menuitem], [data-ctx] [role=menuitem]")].map((x) => x.textContent.trim()));
  check("584.8 คลิกขวาช่องรหัสขึ้นเมนู คัดลอก วาง แกะใหม่", ["คัดลอกรหัส", "วางรหัสจากคลิปบอร์ด", "แกะรหัสจากชื่อไฟล์อีกครั้ง"].every((s) => menu.some((m) => m.includes(s))), menu);
  await p.keyboard.press("Escape");
  check("ไม่มีข้อผิดพลาดในหน้า (ชุดข้อ 584)", errs.length === 0, errs);
  await b.close();
}

if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
