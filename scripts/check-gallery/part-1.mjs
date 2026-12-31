// part-1 · ส่วนหนึ่งของ check-gallery.mjs บรรทัด 1 ถึง 327 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เมนูซ้าย · คลังว่าง · ใส่หัวใจกับภาพที่บันทึก · แบบรายชื่อเรื่อง (ค่าตั้งต้น) · ภาพย่อ · ตัวกรอง
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(new globalThis.URL("../check-gallery.mjs", import.meta.url).href);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-12-04/คลังภาพ";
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

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL);
await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  localStorage.removeItem("ms.galLayout");
  const ti = window.__TAURI_INTERNALS__,
    orig = ti.invoke.bind(ti);
  window.__log = [];
  window.__delay = {};
  ti.invoke = async (cmd, args) => {
    window.__log.push({ cmd, args: structuredClone(args ?? {}, { transfer: [] }) });
    const d = window.__delay[cmd];
    if (d) await new Promise((r) => setTimeout(r, d));
    return orig(cmd, args);
  };
});
const log = (cmd) =>
  p.evaluate(
    (c) =>
      window.__log
        .filter((x) => x.cmd === c)
        .map((x) => {
          const { out: _out, ...rest } = x.args;
          return { ...rest.req, ...rest };
        }),
    cmd,
  );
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
const goNav = (label) =>
  p.evaluate(
    (l) =>
      [...document.querySelectorAll("[data-navbar] .nav")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)
        ?.click(),
    label,
  );
const shot = async (name, sel) => {
  if (!SHOTS) return;
  const el = sel ? await p.$(sel) : null;
  await (el ?? p).screenshot({ path: `${OUT}/${name}.png` });
};
const cells = () => p.$$eval("[data-gallery] [data-gal-cell]", (xs) => xs.map((x) => x.getAttribute("data-gal-cell")));
const txt = (sel) => p.$eval(sel, (e) => e.textContent.trim()).catch(() => null);

// ---------- เมนูซ้าย ----------
const navs = await p.$$eval("[data-navbar] .nav", (xs) =>
  xs.map((x) => ({ t: x.querySelector(".navtxt")?.textContent.trim(), en: x.textContent })),
);
const iF = navs.findIndex((x) => x.t === "เฟรม"),
  iG = navs.findIndex((x) => x.t === "คลังภาพ");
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

const likesA = [120, 480, 960],
  likesB = [240, 720];
await p.evaluate(
  async ({ A, B, likesA, likesB }) => {
    const inv = window.__TAURI_INTERNALS__.invoke;
    // ข้อมูลตั้งต้นจำลองของที่เก็บก่อนโปรแกรมจดวันที่ (ไม่มี at) · ข้อ 202.5 ปิดธงแล้วกดหัวใจจริงทีหลัง
    window.__noAt = true;
    for (const n of likesA) await inv("set_frame_like", { id: A.id, n, ms: Math.round((n * 1000) / 24), on: true });
    for (const n of likesB) await inv("set_frame_like", { id: B.id, n, ms: Math.round((n * 1000) / 24), on: true });
    // เรื่อง A บันทึกเฟรม 120 (มีหัวใจ) กับเฟรม 1500 (บันทึกโดยไม่ได้กดหัวใจ รู้แค่เลขเฟรม) · เฟรม 960 เคยบันทึกแต่ไฟล์หายไปแล้ว
    const it = (n) => ({
      n,
      ms: Math.round((n * 1000) / 24),
      ss: n / 24,
      tSub: Math.round((n * 1000) / 24),
      cache: null,
    });
    await inv("grab_save", {
      req: {
        movie: A.path,
        id: A.id,
        items: [it(120), it(1500)],
        dest: "save",
        ow: 1280,
        oh: 720,
        format: "png",
        hdr: false,
      },
      doc: null,
      bg: null,
    });
    window.__savedExtra = { [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true }] };
    window.__noAt = false;
  },
  { A, B, likesA, likesB },
);
await sleep(400);
const lib2 = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
const a2 = lib2.movies.find((m) => m.id === A.id);
check(
  "ระบบจำลองจดหัวใจของเรื่อง A ครบ 3 เฟรม และภาพที่บันทึก 2 ภาพ",
  a2?.likes?.length === 3 && a2?.framesSaved?.length === 2,
  `หัวใจ ${a2?.likes?.length} บันทึก ${a2?.framesSaved?.length}`,
);

// ---------- แบบรายชื่อเรื่อง (ค่าตั้งต้น) ----------
await until(() => p.$("[data-gal-list] [data-gal-item]"));
await sleep(600);
const listItems = await p.$$eval("[data-gal-list] [data-gal-item]", (xs) =>
  xs.map((x) => ({
    k: x.getAttribute("data-gal-item"),
    t: x.querySelector(".galit b")?.textContent.trim(),
    sub: x.querySelector(".galit .small")?.textContent.trim(),
    on: x.classList.contains("on"),
  })),
);
check(
  "รายชื่อด้านซ้ายข้อแรกคือทุกเรื่อง ตามด้วยสองเรื่องที่มีภาพ",
  listItems.length === 3 && listItems[0].t === "ทุกเรื่อง",
  listItems.map((x) => x.t).join(" | "),
);
check("ทุกเรื่องบอกจำนวนภาพรวม 6 ภาพ (A 4 ภาพ B 2 ภาพ)", listItems[0]?.sub === "6 ภาพ", listItems[0]?.sub);
const rowA = listItems.find((x) => x.k === A.path);
check("แถวของเรื่อง A บอกหัวใจ 3 บันทึกแล้ว 2", rowA?.sub === "หัวใจ 3 บันทึกแล้ว 2", rowA?.sub);
check("เปิดมาเลือกเรื่องแรกในรายชื่อไว้", listItems[1]?.on === true);
const firstKey = listItems[1]?.k;
let cs = await cells();
check(
  "ทางขวาแสดงเฉพาะภาพของเรื่องที่เลือก",
  cs.length > 0 && cs.every((k) => k.startsWith(firstKey + "|")),
  `${cs.length} ภาพ`,
);
check("หัวทางขวาเป็นชื่อเรื่องที่เลือก", (await txt("[data-gal-title]")) === listItems[1]?.t, await txt("[data-gal-title]"));
await p.click(`[data-gal-list] [data-gal-item="${A.path.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`);
await sleep(300);
cs = await cells();
check(
  "กดเรื่อง A ทางขวาเหลือภาพของ A 4 ภาพ เรียงตามเวลาในหนัง",
  cs.join(",") === [120, 480, 960, 1500].map((n) => `${A.path}|${n}`).join(","),
  cs.map((k) => k.split("|")[1]).join(","),
);
const marks = await p.$$eval("[data-gallery] [data-gal-cell]", (xs) =>
  xs.map((x) => ({
    n: x.getAttribute("data-gal-cell").split("|")[1],
    like: !!x.querySelector("[data-gal-liked]"),
    saved: !!x.querySelector("[data-gal-saved]"),
    lost: !!x.querySelector("[data-gal-lost]"),
    cap: x.querySelector(".gcap")?.textContent,
  })),
);
const mk = Object.fromEntries(marks.map((m) => [m.n, m]));
check("เฟรม 120 มีทั้งป้ายหัวใจและป้ายบันทึกแล้ว", mk[120]?.like && mk[120]?.saved);
check("เฟรม 480 มีป้ายหัวใจอย่างเดียว", mk[480]?.like && !mk[480]?.saved && !mk[480]?.lost);
check("เฟรม 960 ไฟล์ที่บันทึกหายไปแล้ว ขึ้นป้ายไฟล์หาย", mk[960]?.lost === true);
check(
  "เฟรม 1500 บันทึกโดยไม่ได้กดหัวใจ ใต้ภาพบอกเลขเฟรม",
  mk[1500]?.saved && !mk[1500]?.like && /เฟรม 1,500/.test(mk[1500]?.cap ?? ""),
  mk[1500]?.cap,
);
check("ใต้ภาพที่กดหัวใจบอกเวลาในหนังกับเลขเฟรม", /0:05\.000.*เฟรม 120/.test(mk[120]?.cap ?? ""), mk[120]?.cap);
await shot("1-แบบรายชื่อเรื่อง");
await p.click('[data-gal-list] [data-gal-item=""]');
await sleep(300);
cs = await cells();
check(
  "กดทุกเรื่อง ทางขวาแสดงภาพทุกเรื่อง 6 ภาพ หัวเป็นทุกเรื่อง",
  cs.length === 6 && (await txt("[data-gal-title]")) === "ทุกเรื่อง",
  `${cs.length} ภาพ`,
);

// ---------- ภาพย่อ ----------
const thumbs = await until(async () => {
  const n = await p.$$eval("[data-gallery] [data-gal-cell] img", (xs) => xs.length);
  return n === 6 ? n : 0;
}, 6000);
check("ภาพย่อขึ้นครบทั้ง 6 ภาพ", thumbs === 6);
const fr = await log("vid_frames");
check(
  "ภาพย่อถอดจากหนังทีละภาพ สูง 216 จุด",
  fr.length >= 5 && fr.every((x) => x.count === 1 && x.h === 216),
  `${fr.length} ครั้ง`,
);
check(
  "ภาพย่อของเฟรม 480 ถอดที่เวลา 20 วินาที",
  fr.some((x) => Math.abs(x.ss - 20) < 0.01 && x.movie === A.path),
);
check(
  "เฟรม 1500 ที่รู้แค่เลขเฟรม อ่านตารางเวลาของหนังก่อนถอด",
  (await log("vid_table")).some((x) => x.movie === A.path) && fr.some((x) => Math.abs(x.ss - 62.5) < 0.01),
);
const radius = await p.$eval("[data-gallery] .gimg", (e) => getComputedStyle(e).borderTopLeftRadius);
check("ภาพในคลังมุมเหลี่ยม", radius === "0px", radius);

// ---------- ตัวกรอง ----------
const segClick = (group, label) =>
  p.evaluate(
    ({ group, label }) =>
      [...document.querySelectorAll(`[data-gal-head] [aria-label="${group}"] button`)]
        .find((x) => x.textContent.trim() === label)
        ?.click(),
    { group, label },
  );
/** ปุ่มกรองเปิดปิดในตัว กดซ้ำคือเลิก (BUGS ข้อ 1481) */
const only = async (what) => {
  await p.click(`[data-gal-only="${what}"]`);
  await sleep(200);
};
await only("like");
cs = await cells();
check("กรองหัวใจ เหลือ 5 ภาพที่กดหัวใจ", cs.length === 5 && !cs.includes(`${A.path}|1500`), `${cs.length} ภาพ`);
await only("saved");
cs = await cells();
check(
  "กรองบันทึกแล้ว เหลือ 2 ภาพที่ไฟล์ยังอยู่ ไม่นับไฟล์หาย",
  cs.length === 2 && cs.includes(`${A.path}|120`) && cs.includes(`${A.path}|1500`),
  cs.map((k) => k.split("|")[1]).join(","),
);
check(
  "กรองบันทึกแล้ว รายชื่อด้านซ้ายเหลือเฉพาะเรื่องที่มีภาพผ่านตัวกรอง",
  (await p.$$("[data-gal-list] [data-gal-item]")).length === 2,
);
await only("saved");

// ---------- ช่องค้น ----------
const nameB = B.name.replace(/\s*\(\d{4}\)$/, "");
await p.fill("[data-gal-bar] .search input", nameB.split(/\s+/)[0]);
await sleep(300);
cs = await cells();
check(
  `ค้นชื่อเรื่อง ${nameB.split(/\s+/)[0]} เหลือภาพของเรื่อง B`,
  cs.length === 2 && cs.every((k) => k.startsWith(B.path + "|")),
  `${cs.length} ภาพ`,
);
await p.fill("[data-gal-bar] .search input", "ไม่มีเรื่องนี้แน่นอน");
await sleep(300);
const noHit = await txt("[data-gal-empty]");
check("ค้นไม่เจอ บอกว่าไม่เจอเรื่องที่ชื่อมีคำนั้น ไม่ใช่คลังว่าง", /ไม่เจอเรื่องที่ชื่อมีคำว่า ไม่มีเรื่องนี้แน่นอน/.test(noHit ?? ""), noHit);
await p.fill("[data-gal-bar] .search input", "");
await sleep(200);

// ---------- เรียงภาพ ----------
const ddOff = await p
  .$eval('[data-gal-head] [aria-label="เรียงภาพ"], [data-gal-head] .dd', (e) => ({
    dis: e.getAttribute("aria-disabled") ?? e.closest("[aria-disabled]")?.getAttribute("aria-disabled"),
    title: e.getAttribute("title") ?? e.closest("[title]")?.getAttribute("title"),
    t: e.textContent.trim(),
  }))
  .catch(() => null);
check(
  "ยังไม่มีภาพที่จดวันที่ ปุ่มเรียงกดไม่ได้พร้อมบอกเหตุผล และแสดงตามเวลาในหนัง",
  !!ddOff && /ตามเวลาในหนัง/.test(ddOff.t) && /จดวันที่/.test(ddOff.title ?? ""),
  JSON.stringify(ddOff),
);

// ---------- แบบแยกตามเรื่อง ----------
await segClick("แบบหน้า", "แยกตามเรื่อง");
await sleep(300);
check("สลับเป็นแบบแยกตามเรื่อง", (await p.getAttribute("[data-gallery]", "data-gallery")) === "stack");
const grp = await p.$$eval("[data-gal-group]", (xs) =>
  xs.map((x) => ({
    k: x.getAttribute("data-gal-group"),
    name: x.querySelector(".galgname")?.textContent.trim(),
    sub: x.querySelector(".galgh .small")?.textContent.trim(),
    btn: !!x.querySelector("[data-gal-grabpage]"),
    poster: !!x.querySelector(".galposter"),
    n: x.querySelectorAll("[data-gal-cell]").length,
  })),
);
check(
  "แบบแยกตามเรื่อง มีสองกลุ่ม ภาพของทุกเรื่องเรียงต่อกันลงมา",
  grp.length === 2 && grp.reduce((a, g) => a + g.n, 0) === 6,
  grp.map((g) => `${g.name} ${g.n}`).join(" | "),
);
check(
  "หัวกลุ่มมีปก ชื่อเรื่อง ตัวนับ และปุ่มไปหน้าเฟรม",
  grp.every((g) => g.poster && g.btn && /^หัวใจ \d+ บันทึกแล้ว \d+$/.test(g.sub ?? "")),
);
check("ไม่มีรายชื่อเรื่องด้านซ้ายในแบบนี้", !(await p.$("[data-gal-list]")));
check(
  "หัวหน้าเป็นคลังภาพ บอกจำนวนเรื่องกับจำนวนภาพ",
  (await txt("[data-gal-title]")) === "คลังภาพ" && (await txt("[data-gal-sub]")) === "2 เรื่อง 6 ภาพ",
  await txt("[data-gal-sub]"),
);
await shot("2-แบบแยกตามเรื่อง");
check("จำแบบที่เลือกไว้ในเครื่อง", (await p.evaluate(() => localStorage.getItem("ms.galLayout"))) === "stack");

export {
  only,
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
  b,
  p,
  errs,
  log,
  clearLog,
  navOn,
  until,
  goNav,
  shot,
  cells,
  txt,
  navs,
  iF,
  iG,
  emp,
  lib,
  A,
  B,
  likesA,
  likesB,
  lib2,
  a2,
  listItems,
  rowA,
  firstKey,
  cs,
  marks,
  mk,
  thumbs,
  fr,
  radius,
  segClick,
  nameB,
  noHit,
  ddOff,
  grp,
};
