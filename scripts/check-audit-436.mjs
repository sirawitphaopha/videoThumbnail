// แก้บั๊กสีแดงของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 436 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ ใช้ได้บนเครื่องคลาวด์ ไม่ต้องเปิดโปรแกรม
//   ข้อ 3  ครอปรูปนักแสดงต้องส่ง target "link" ทั้งเปิดรูปและกดใช้ ไม่งั้นรูปไปทับรูปที่เตรียมไว้ในหน้าใส่โปสเตอร์
//   ข้อ 6  หน้าคลังภาพหาเวลาเฟรมด้วยสูตรเดียวกับ seekOf (บวก base ลบ start) แม้มีเวลาที่จดไว้
//   ข้อ 2  ปุ่มอ่านทั้งหน้าส่งเรื่องกับรหัสของกล่องที่กดไปให้ฝั่ง Rust
// ข้อ 1 กับ 5 เป็นฝั่ง Rust ตรวจด้วยเทส Rust (javmeta/tests.rs encinfo_tests.rs) · ข้อ 1 ปิดหน้าต่างจริงต้องลองบนคอม
// node scripts/check-audit-436.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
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
const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};

const META = {
  av1: {
    movieId: "av1",
    code: "NHDTC-272",
    titleOrig: "Train",
    titleEn: "",
    releaseDate: "",
    studio: "Natural High",
    label: "",
    series: "",
    director: "",
    actresses: [{ name: "Kurimiya Futaba", romaji: "Kurimiya Futaba", kanji: "", aliases: [] }],
    tags: [],
    coverUrl: "",
    source: "JavLibrary",
    updatedAt: "1",
  },
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((meta) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__calls = [];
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
  const rec = (cmd) =>
    new AF(
      "a",
      `window.__calls.push([${JSON.stringify(cmd)}, a]); return await window.__fxOverBase[${JSON.stringify(cmd)}](a);`,
    );
  for (const c of ["poster_open", "poster_render", "jav_save_actress_photo", "jav_web_grab"])
    window.__fxOver[c] = rec(c);
  window.__fxOver.jav_save_actress_photo = new AF(
    "a",
    "window.__calls.push(['jav_save_actress_photo', a]); return 'C:\\\\photos\\\\kurimiya.jpg';",
  );
  window.__aliasMeta = meta;
  window.__fxOver.jav_meta_list = new AF("a", "return Object.values(window.__aliasMeta);");
  window.__fxOver.get_library = new AF(
    "a",
    `const r = await window.__fxOverBase.get_library(a); const base = r.movies[0];
    return { ...r, movies: [...r.movies, { ...structuredClone(base), id: "av1", name: "NHDTC-272", path: "D:\\\\AV\\\\NHDTC-272.mkv", root: "D:\\\\AV" }] };`,
  );
  window.__fxOver.get_settings = new AF(
    "a",
    `const r = await window.__fxOverBase.get_settings(a);
    Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javFavActresses: ["Kurimiya Futaba"], javNameMode: "romaji", javActressAliases: {}, javActressPhotos: {} });
    window.__S = r.settings; return r;`,
  );
  window.__fxOver.set_settings = new AF("a", "Object.assign(window.__S, a.patch); return window.__S;");
}, META);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1500);

// ---------------------------------------------------------------- ข้อ 6 สูตรเวลาเฟรมของคลังภาพ
const g = await p.evaluate(async () => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  const m = await import("/src/pages/gallery/galleryThumbs.ts");
  const tbl = (base, start) => ({
    key: "k",
    times: Array.from({ length: 100 }, (_, i) => Math.round((i * 1000) / 24)),
    keys: [0],
    base,
    start,
    w: 1920,
    h: 1080,
    sar: "1:1",
    dar: "16:9",
    codec: "h264",
    rate: "24/1",
    fps: 24,
    duration: 4,
    partial: false,
  });
  const out = {};
  window.__fxOver.vid_table = new AF("a", `return ${JSON.stringify(tbl(83, 0))};`);
  out.liked = await m.ssOf({ m: { path: "D:\\a.mkv" }, n: 24, ms: 1000 });
  window.__fxOver.vid_table = new AF("a", `return ${JSON.stringify(tbl(83, 0.5))};`);
  out.ts = await m.ssOf({ m: { path: "D:\\b.ts" }, n: 24, ms: 1000 });
  window.__fxOver.vid_table = new AF("a", "throw 'อ่านตารางไม่ได้';");
  out.fallback = await m.ssOf({ m: { path: "D:\\c.mkv" }, n: 24, ms: 1000 });
  return out;
});
const near = (a, b) => Math.abs(a - b) < 1e-6;
check("ข้อ 6 เฟรมที่กดหัวใจ ไฟล์ที่ภาพเริ่มช้า 83 ms ได้เวลา 1.0825 วินาที (บวก base) ไม่ใช่ 0.9995", near(g.liked, 1.0825), g);
check("ข้อ 6 ไฟล์ TS ที่ไฟล์เริ่มที่ 0.5 วินาที ลบ start ด้วย ได้ 0.5825", near(g.ts, 0.5825), g);
check("ข้อ 6 เปิดตารางไม่ได้ ใช้เวลาที่จดไว้แบบเดิม", near(g.fallback, 0.9995), g);

// ---------------------------------------------------------------- ข้อ 3 ครอปรูปนักแสดงใช้ช่องแยก
await p.evaluate(() => {
  const b = [...document.querySelectorAll("[data-navbar] button")].find(
    (x) => x.querySelector(".navtxt")?.textContent.trim() === "นักแสดง",
  );
  b?.click();
});
await p.waitForSelector("[data-jav-actresses] .javact-card", { timeout: 8000 }).catch(() => {});
await p.evaluate(() => {
  window.__pickNext = "D:\\รูป\\kurimiya.jpg";
});
await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-actresses] button")]
    .find((x) => x.textContent.trim().startsWith("ใส่รูป"))
    ?.click(),
);
await p.waitForSelector("[data-use]", { timeout: 8000 }).catch(() => {});
await p.waitForTimeout(400);
const opened = await p.evaluate(() => window.__calls.filter((c) => c[0] === "poster_open").map((c) => c[1]));
check(
  "ข้อ 3 เปิดรูปนักแสดงส่ง target link ไม่แตะรูปของหน้าใส่โปสเตอร์",
  opened.length > 0 && opened.every((a) => a.target === "link"),
  opened,
);
await p.click("[data-use]").catch(() => {});
await p.waitForTimeout(800);
const used = await p.evaluate(() => ({
  render: window.__calls.filter((c) => c[0] === "poster_render").map((c) => c[1].req),
  saved: window.__calls.filter((c) => c[0] === "jav_save_actress_photo").length,
  photos: window.__S.javActressPhotos,
}));
check(
  "ข้อ 3 หน้าต่างครอปรูปนักแสดง render ทุกครั้งส่ง target link (ทั้งภาพตัวอย่างและตอนกดใช้)",
  used.render.length > 0 && used.render.every((r) => r.target === "link") && used.render.some((r) => r.choose === true),
  used.render,
);
check("ข้อ 3 กดใช้แล้วยังบันทึกรูปนักแสดงได้ตามเดิม", used.saved === 1 && Object.keys(used.photos).length === 1, used);

// ---------------------------------------------------------------- ข้อ 2 อ่านทั้งหน้าส่งเรื่องของกล่องที่กด
const grab = await p.evaluate(async () => {
  const { javApi } = await import("/src/lib/api/index.ts");
  try {
    await javApi.webGrab("av1", "NHDTC-272");
  } catch {
    /* ระบบจำลองไม่มีคำสั่งนี้ */
  }
  return window.__calls.filter((c) => c[0] === "jav_web_grab").map((c) => c[1]);
});
check(
  "ข้อ 2 อ่านทั้งหน้าส่ง movieId กับ code ของกล่องที่กด",
  grab.length === 1 && grab[0].movieId === "av1" && grab[0].code === "NHDTC-272",
  grab,
);
const dialogPass = await p.evaluate(async () =>
  (await (await fetch("/src/pages/shelf/useJavWeb.ts")).text()).includes("javApi.webGrab(p.m.id, code.trim())"),
);
check("ข้อ 2 หน้าต่างดึงข้อมูลเรียก webGrab ด้วยเรื่องของกล่องนั้น", dialogPass, dialogPass);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
