// part-1 · ส่วนหนึ่งของ check-jav-cover-cands.mjs บรรทัด 1 ถึง 327 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import "../lib/browsers.mjs";
import { createRequire } from "module";
import { spawn } from "child_process";

const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
let vite = null;
if (
  !(await fetch(BASE)
    .then((r) => r.ok)
    .catch(() => false))
) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (
    let i = 0;
    i < 60 &&
    !(await fetch(BASE)
      .then((r) => r.ok)
      .catch(() => false));
    i++
  )
    await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(new globalThis.URL("../check-jav-cover-cands.mjs", import.meta.url).href)(
  "playwright",
);
const { blurred, serveCovers } = await import("../lib/real-covers.mjs");
const A = "/src/assets/thanks/";
// ปกจริงในเครื่อง ชื่อเดียวกับที่ใช้ในข้อมูลจำลอง
const COVERS = {
  "cover-1.png": { w: 1600, h: 1080 },
  "cover-2.png": { n: 1, w: 800, h: 538 },
  "cover-3.png": { kind: "flat", w: 800, h: 538 },
  "cover-4.png": { n: 2, w: 1000, h: 673 },
};
const cand = (id, sites, file, w, h, bytes, ext, watermark = "") => ({
  id,
  sites,
  urls: sites.map((s) => `https://${s.toLowerCase()}/x.${ext}`),
  path: A + file,
  bytes,
  w,
  h,
  ext,
  watermark,
});
const REC = {
  code: "ABC-001",
  movieId: "av1",
  movieIds: ["av1"],
  digital: A + "cover-2.png",
  dvd: A + "cover-4.png",
  chosen: "cand:c1",
  x: 0.53,
  w: 0.47,
  method: "spine",
  confident: true,
  confirmed: false,
  linked: false,
  nowPrinting: false,
  retryAfter: 0,
  between: null,
  existing: null,
  existingPath: null,
  watermark: "",
  geo: null,
  note: "",
  at: 1,
  picked: false,
  cands: [
    cand("c1", ["XCITY"], "cover-1.png", 1600, 1080, 300000, "jpg"),
    cand("c2", ["JavDB", "JavBus"], "cover-2.png", 800, 538, 131072, "jpg", "javdb.com"),
    cand("c3", ["AVEntertainment"], "cover-3.png", 800, 538, 200000, "webp"),
  ].map((c, i) => ({
    ...c,
    look: {
      kind: ["spine", "spine", "noSpine"][i],
      level: "high",
      sure: 99,
      spineX: 0.475,
      frontX: 0.526,
      frontW: 0.474,
      score: 9,
      noSpine: -8,
      density: 0.1,
    },
  })),
};

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await serveCovers(p, COVERS);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((rec) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__fxOverBase = new Proxy(
    {},
    {
      get: (_, c) => (x) => {
        const o = window.__fxOver;
        window.__fxOver = undefined;
        const r = window.__TAURI_INTERNALS__.invoke(c, x);
        window.__fxOver = o;
        return r;
      },
    },
  );
  window.__rec = rec;
  window.__updates = [];
  window.__setCalls = [];
  window.__fxOver.jav_cover_list = new AF("a", "return [structuredClone(window.__rec)];");
  window.__fxOver.jav_local_covers = new AF("a", "return {};");
  window.__fxOver.jav_cover_update = new AF(
    "a",
    "a = { code: a.code, ...a.patch }; window.__updates.push(a); const r = window.__rec; if (a.chosen) { if (a.chosen !== r.chosen) { r.linked = false; r.confirmed = false; } r.chosen = a.chosen; r.picked = true; } if (a.confirmed) r.confirmed = true; return structuredClone(r);",
  );
  // ดึงปกใหม่ ได้ตัวเลือกใหญ่ขึ้นหนึ่งใบ ต้องจับคู่ใหม่
  window.__fetched = [];
  window.__saved = 0;
  window.__fxOver.jav_fetch_one = new AF(
    "a",
    "window.__fetched.push(a); await new Promise((r) => setTimeout(r, window.__fetchMs ?? 400)); return { movieId: a.movieId, code: a.code, coverUrl: 'https://f/x.jpg', covers: [], actresses: [], tags: [] };",
  );
  window.__fxOver.jav_cover_prepare = new AF(
    "a",
    "const r = window.__rec; r.cands = [...r.cands.filter((c) => c.id !== 'big'), { ...r.cands[0], id: 'big', sites: ['FANZA รูปใหญ่'], w: 2184, h: 1468 }]; r.chosen = 'cand:big'; r.linked = false; window.__web = a.webMs; r.webMs = a.webMs; r.tookMs = a.webMs + 1500; return structuredClone(r);",
  );
  window.__fxOver.jav_meta_save = new AF("a", "window.__saved++;");
  window.__fxOver.jav_cover_link = new AF("a", "window.__rec.linked = true; return structuredClone(window.__rec);");
  window.__fxOver.get_settings = new AF(
    "a",
    "const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ['D:\\\\AV'], javOnlineEnabled: true }); window.__S = r.settings; return r;",
  );
  window.__fxOver.set_settings = new AF(
    "a",
    "window.__setCalls.push(a.patch); Object.assign(window.__S, a.patch); return window.__S;",
  );
}, REC);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1000);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-navbar] button")]
    .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
    ?.click(),
);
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
      id: c.getAttribute("data-jcov-cand"),
      on: c.classList.contains("on"),
      sites: c.querySelector("[data-jcov-cand-sites]")?.textContent ?? "",
      dim: c.querySelector("[data-jcov-cand-dim]")?.textContent ?? "",
      file: c.querySelector("[data-jcov-cand-file]")?.textContent ?? "",
      wm: c.querySelector("[data-jcov-cand-wm]")?.textContent ?? "",
      btn: c.querySelector("[data-jcov-cand-use]")?.textContent ?? "",
      dis: c.querySelector("[data-jcov-cand-use]")?.getAttribute("aria-disabled") ?? "",
    })),
  };
});
check("การ์ดตรวจทานปกขึ้นแถว ปกจากทุกเว็บ 3 แบบ", info?.head === "ปกจากทุกเว็บ 3 แบบ", info?.head);
check(
  "ตัวเลือกสามตัวเรียงตามที่ได้ บอกเว็บ ไฟล์เดียวกันเป๊ะบอกทุกเว็บ JavDB + JavBus",
  JSON.stringify(info?.cards.map((c) => c.sites)) === JSON.stringify(["XCITY", "JavDB + JavBus", "AVEntertainment"]),
  info?.cards,
);
check(
  "บอกขนาดภาพจริง ตัวใหญ่สุดมีป้าย ใหญ่สุด",
  info?.cards[0].dim === "1600 × 1080 ใหญ่สุด" && info?.cards[1].dim === "800 × 538",
  info?.cards.map((c) => c.dim),
);
check(
  "บอกขนาดไฟล์กับนามสกุล รูปเดียวกันต่างไฟล์แยกให้เห็น 128 KB JPG กับ 195 KB WEBP",
  info?.cards[1].file === "128 KB JPG" && info?.cards[2].file === "195 KB WEBP" && info?.cards[0].file === "293 KB JPG",
  info?.cards.map((c) => c.file),
);
check(
  "ตัวที่มีลายน้ำมีป้ายบอก",
  info?.cards[1].wm === "ลายน้ำ javdb.com" && info?.cards[0].wm === "",
  info?.cards.map((c) => c.wm),
);
check(
  "ตัวที่ใช้อยู่มีกรอบเน้น ปุ่มบอก ใช้อยู่ กดไม่ได้",
  info?.cards[0].on &&
    info?.cards[0].btn === "ใช้อยู่" &&
    info?.cards[0].dis === "true" &&
    !info?.cards[2].on &&
    info?.cards[2].btn === "ใช้ปกนี้",
  info?.cards,
);
// รูปตัวเลือกอยู่ในกรอบการ์ดทุกใบ ทั้งการ์ดในหน้าตั้งค่ากับหน้าต่างตั้งค่าปกที่รูปใหญ่กว่า ใช้รูปสัดส่วนปกจริง 800 × 538 (BUGS ข้อ 740.1)
const fit = (big) =>
  p.evaluate(async (on) => {
    const card = document.querySelector("[data-jcov]"),
      had = card.classList.contains("jcov-big"),
      imgs = [...card.querySelectorAll(".jcov-cand-img img")],
      old = imgs.map((i) => i.src);
    card.classList.toggle("jcov-big", on);
    const cover =
      "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="538"/>');
    await Promise.all(
      imgs.map(
        (i) =>
          new Promise((ok) => {
            i.onload = ok;
            i.src = cover;
          }),
      ),
    );
    const out = [...card.querySelectorAll("[data-jcov-cand]")].map((c) => {
      const a = c.getBoundingClientRect(),
        r = c.querySelector("img").getBoundingClientRect();
      return { กว้าง: Math.round(a.width), ขอบขวา: Math.round(a.right - r.right) };
    });
    imgs.forEach((i, k) => {
      i.src = old[k];
    });
    card.classList.toggle("jcov-big", had);
    return out;
  }, big);
for (const [big, name] of [
  [false, "หน้าตั้งค่า"],
  [true, "หน้าต่างตั้งค่าปก"],
]) {
  const f = await fit(big);
  check(`รูปตัวเลือกไม่ล้นกรอบการ์ดทุกใบ ${name}`, f.length === 3 && f.every((x) => x.ขอบขวา >= 6), f);
  if (big) check("การ์ดตัวเลือกในหน้าต่างตั้งค่าปกกว้างเท่ากันทุกใบ", new Set(f.map((x) => x.กว้าง)).size === 1, f);
}
// สี่ปุ่ม 2 × 2 กว้างเท่ากันเต็มการ์ด ไม่มีปุ่มขยับ รูปอยู่กลางการ์ด (BUGS ข้อ 745 746)
for (const w of [1280, 1600, 2544]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(250);
  const g = await p.evaluate(() => {
    const r = (e) => {
        const q = e.getBoundingClientRect();
        return {
          l: Math.round(q.left),
          r: Math.round(q.right),
          t: Math.round(q.top),
          w: Math.round(q.width),
          h: Math.round(q.height),
        };
      },
      card = document.querySelector("[data-jcov]"),
      line = card.querySelector(".jcov-result"),
      figs = [line.querySelector(".jcov-fig"), line.lastElementChild].map(r),
      c = r(card);
    return {
      btns: [...card.querySelectorAll("[data-jcov-acts] button")].map((b) => ({
        ...r(b),
        t: (b.querySelector(".tfix > span") ?? b).textContent.trim(),
      })),
      c,
      mid: (figs[0].l + figs.at(-1).r) / 2 - (c.l + c.r) / 2,
    };
  });
  const [a, b, d, e] = g.btns;
  check(
    `จอ ${w} สี่ปุ่ม ครอปละเอียด ครอป/แปลงรูป ยืนยันและจับคู่ บันทึกปกตั้งเป็น PNG`,
    g.btns.map((x) => x.t).join("|") === "ครอปละเอียด|ครอป/แปลงรูป|ยืนยันและจับคู่|บันทึกปกตั้งเป็น PNG",
    g.btns.map((x) => x.t),
  );
  check(
    `จอ ${w} ปุ่มเป็น 2 × 2 เท่ากันทุกปุ่ม เต็มความกว้างการ์ด`,
    g.btns.length === 4 &&
      a.t === "ครอปละเอียด" &&
      Math.max(a.w, b.w, d.w, e.w) - Math.min(a.w, b.w, d.w, e.w) <= 1 &&
      a.l === d.l &&
      b.r === e.r &&
      a.l - g.c.l <= 12 &&
      g.c.r - b.r <= 12,
    g,
  );
  check(`จอ ${w} รูปอยู่กึ่งกลางการ์ด`, Math.abs(g.mid) <= 1.5, g.mid);
}
// มีรายการปกจากทุกเว็บแล้ว ไม่ขึ้นแถวเลือกปกสองแบบซ้ำ การ์ดทุกใบจึงเริ่มแถวรูประดับเดียวกัน (BUGS ข้อ 746.1 749.1)
await p.setViewportSize({ width: 2544, height: 1300 });
await p.waitForTimeout(250);
check(
  "ไม่มีแถวเลือกปกฉบับดาวน์โหลดกับปกกล่องดีวีดี",
  (await p.evaluate(() => document.querySelectorAll("[data-jcov-types]").length)) === 0,
  null,
);
const listTops = await p.evaluate(() => {
  const by = {};
  for (const c of document.querySelectorAll("[data-jcov]")) {
    const e = c.querySelector(".jcov-cand-list");
    if (e) (by[Math.round(c.getBoundingClientRect().top)] ??= new Set()).add(Math.round(e.getBoundingClientRect().top));
  }
  return Object.values(by).map((x) => [...x]);
});
check("การ์ดแถวเดียวกัน รูปจากทุกเว็บเริ่มระดับเดียวกัน", listTops.length > 0 && listTops.every((x) => x.length === 1), listTops);
// ขนาดภาพ ขนาดไฟล์ ปุ่ม อยู่ระดับเดียวกันทุกใบ ทั้งใบชื่อยาวหลายบรรทัดและใบมีลายน้ำ (BUGS ข้อ 755)
const level = await p.evaluate(() => {
  const s = document.querySelector("[data-jcov-cand] [data-jcov-cand-sites]"),
    old = s.textContent;
  s.textContent = "r18.dev + Jav321 + libredmm + FANZA รูปเล็ก + JavLibrary + JavDB + JavBus";
  const top = (q) =>
    [...document.querySelectorAll(`[data-jcov-cand] ${q}`)].map((e) => Math.round(e.getBoundingClientRect().top));
  const out = {
    ขนาดภาพ: top("[data-jcov-cand-dim]"),
    ขนาดไฟล์: top("[data-jcov-cand-file]"),
    ปุ่ม: top("[data-jcov-cand-use]"),
  };
  s.textContent = old;
  return out;
});

export {
  createRequire,
  spawn,
  BASE,
  URL,
  vite,
  chromium,
  blurred,
  serveCovers,
  A,
  COVERS,
  cand,
  REC,
  results,
  check,
  b,
  p,
  errs,
  info,
  fit,
  listTops,
  level,
};
