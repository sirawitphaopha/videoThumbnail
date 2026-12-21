// ดึงข้อมูลจากเว็บทับเฉพาะช่องที่เลือก ในหน้าแก้ไขข้อมูลหนังผู้ใหญ่ (BUGS ข้อ 518.2 · src/pages/shelf/JavRefetchFields.tsx)
// ระบบจำลองหน้าโปรแกรม แทนคำสั่ง jav_fetch_one ด้วยข้อมูลชุดใหม่ ตรวจว่าเปลี่ยนเฉพาะช่องที่เลือก และยังไม่บันทึกจนกว่าจะกดบันทึก
// node scripts/check-jav-refetch.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิดเอง
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");

const act = (romaji, kanji = "") => ({ name: romaji, romaji, kanji, aliases: [] });
const OLD = {
  movieId: "r1",
  code: "ABC-001",
  titleOrig: "題名旧",
  titleEn: "Old Title",
  releaseDate: "2020-01-01",
  studio: "Studio Old",
  label: "",
  series: "",
  director: "Dir Old",
  actresses: [act("Old Name")],
  tags: ["oldtag"],
  coverUrl: "https://old.example/c.jpg",
  source: "nfo",
  updatedAt: "",
};
const GOT = {
  ...OLD,
  titleOrig: "題名新",
  titleEn: "New Title",
  releaseDate: "2021-02-18",
  studio: "Studio New",
  director: "Dir New",
  actresses: [{ ...act("Aoi Rena", "葵れな"), thumb: "https://pics.example/aoi.jpg" }],
  tags: ["newtag"],
  coverUrl: "https://new.example/c.jpg",
  source: "r18.dev",
};

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(
  ([old, got]) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver ??= {};
    window.__old = old;
    window.__got = got;
    window.__saves = [];
    window.__fetches = [];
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
    window.__fxOver.jav_meta_list = new AF("a", "return [window.__old];");
    window.__fxOver.jav_fetch_one = new AF("a", "window.__fetches.push(a); return structuredClone(window.__got);");
    window.__fxOver.jav_meta_save = new AF("a", "window.__saves.push(a); return a.meta;");
    window.__fxOver.get_library = new AF(
      "a",
      `
    const r = await window.__fxOverBase.get_library(a);
    const base = r.movies[0];
    const m = { ...structuredClone(base), id: "r1", name: "ABC-001", path: "D:\\\\AV\\\\ABC-001.mkv", root: "D:\\\\AV" };
    return { ...r, movies: [...r.movies, m], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: 1, error: null }] };`,
    );
    window.__fxOver.get_settings = new AF(
      "a",
      `
    const r = await window.__fxOverBase.get_settings(a);
    Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javNameMode: "romaji", viewMode: "grid" });
    window.__S = r.settings;
    return r;`,
    );
    window.__fxOver.set_settings = new AF("a", "Object.assign(window.__S, a.patch); return window.__S;");
  },
  [OLD, GOT],
);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1200);
await p.evaluate(() => {
  const x = [...document.querySelectorAll("[data-navbar] button")].find(
    (y) => y.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่",
  );
  x?.click();
});
await p.waitForSelector("[data-jav-bar]");
await p.waitForTimeout(600);
await p.click('[data-mid="r1"]:visible');
await p.waitForTimeout(600);
const opened = await p.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === "แก้ข้อมูล");
  b?.click();
  return !!b;
});
check("กดแก้ข้อมูลในแผงข้างเปิดหน้าแก้ไข", opened);
await p.waitForSelector("[data-jav-refetch]");
const val = (label) =>
  p.evaluate((l) => {
    const f = [...document.querySelectorAll(".javfld")].find(
      (x) => x.querySelector(":scope > span")?.textContent.trim() === l,
    );
    const i = f?.querySelector("input, textarea");
    return i ? i.value : null;
  }, label);

const fields = await p.evaluate(() =>
  [...document.querySelectorAll("[data-refetch-field]")].map((x) => x.textContent.trim()),
);
check("ชิปเลือกช่องครบ 11 ช่อง", fields.length === 11, fields);
const wait0 = await p.evaluate(() => {
  const b = document.querySelector("[data-refetch-run]");
  return { cls: b.className, title: b.title };
});
check("ยังไม่เลือกช่อง ปุ่มดึงทับจางพร้อมบอกเหตุผล", wait0.cls.includes("btn-wait") && wait0.title === "เลือกช่องที่จะดึงก่อน", wait0);
await p.evaluate(() => document.querySelector("[data-refetch-run]").click());
await p.waitForTimeout(300);
check("กดตอนยังไม่เลือกช่อง ไม่ยิงคำสั่งดึง", (await p.evaluate(() => window.__fetches.length)) === 0);

await p.click('[data-refetch-field="actresses"]');
const pressed = await p.evaluate(() =>
  document.querySelector('[data-refetch-field="actresses"]').getAttribute("aria-pressed"),
);
check("เลือกช่องนักแสดงแล้วชิปขึ้นสถานะเลือก", pressed === "true", pressed);
await p.click("[data-refetch-run]");
await p.waitForTimeout(600);
const f1 = await p.evaluate(() => window.__fetches);
check("ดึงใหม่จากเว็บหนึ่งครั้ง ไม่ใช้แคช (force)", f1.length === 1 && f1[0].force === true && f1[0].code === "ABC-001", f1);
check(
  "ช่องนักแสดงเปลี่ยนเป็น Aoi Rena",
  (await val("นักแสดง (คั่นด้วยจุลภาค)")) === "Aoi Rena",
  await val("นักแสดง (คั่นด้วยจุลภาค)"),
);
check("ชื่อเรื่องต้นฉบับยังเป็นของเดิม", (await val("ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)")) === "題名旧", await val("ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)"));
check("ค่ายกับผู้กำกับยังเป็นของเดิม", (await val("สตูดิโอ / ค่าย")) === "Studio Old" && (await val("ผู้กำกับ")) === "Dir Old");
check("ยังไม่บันทึกจนกว่าจะกดบันทึก", (await p.evaluate(() => window.__saves.length)) === 0);
await p
  .locator("[role=dialog]:has([data-jav-refetch])")
  .screenshot({ path: "docs/report-2026-12-14/518-ดึงทับเฉพาะช่อง-ก่อนบันทึก.png" })
  .catch(() => {});

const saved = await p.evaluate(async () => {
  const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === "บันทึก");
  b?.click();
  await new Promise((r) => setTimeout(r, 600));
  return window.__saves;
});
const meta = saved[0]?.meta;
check("กดบันทึกแล้วบันทึกหนึ่งครั้ง", saved.length === 1, saved.length);
check(
  "บันทึกนักแสดงพร้อมชื่อญี่ปุ่นกับรูปจากเว็บ ไม่ใช่ชื่อเปล่า",
  meta?.actresses?.[0]?.kanji === "葵れな" && meta?.actresses?.[0]?.thumb === "https://pics.example/aoi.jpg",
  meta?.actresses,
);
check(
  "ลิงก์ปกกับแท็กที่ไม่ได้เลือกยังเป็นของเดิม",
  meta?.coverUrl === "https://old.example/c.jpg" && JSON.stringify(meta?.tags) === JSON.stringify(["oldtag"]),
  meta && { cover: meta.coverUrl, tags: meta.tags },
);
check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);

await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
