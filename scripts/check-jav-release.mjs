// คลังหนังผู้ใหญ่ เรียงตามวันออก กรองตามปี วันออกไม่ขึ้นบนการ์ด ขึ้นในแผงรายละเอียด (BUGS ข้อ 471.6 · เขียน 12 ธ.ค. 2569)
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// node scripts/check-jav-release.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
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
const { chromium } = createRequire(import.meta.url)("playwright");

const mk = (id, code, date) => ({
  movieId: id,
  code,
  titleOrig: code,
  titleEn: "",
  releaseDate: date,
  studio: "S1",
  label: "",
  series: "",
  director: "",
  actresses: [],
  tags: [],
  coverUrl: "",
  source: "r18.dev",
  updatedAt: "1",
});
// ตั้งใจให้ชื่อไฟล์เรียงตามตัวอักษรคนละลำดับกับวันออก · AAA ไม่มีวันออก ต้องอยู่ท้ายทั้งสองทาง
const META = {
  j1: mk("j1", "AAA-001", ""),
  j2: mk("j2", "BBB-002", "2023-05-10"),
  j3: mk("j3", "CCC-003", "2024-02-01"),
  j4: mk("j4", "DDD-004", "2023-11-20"),
};
const CODES = { j1: "AAA-001", j2: "BBB-002", j3: "CCC-003", j4: "DDD-004" };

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
  ([meta, codes]) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver ??= {};
    window.__relMeta = meta;
    window.__relCodes = codes;
    // ไดรฟ์ใกล้เต็มจำลอง ตรวจการ์ดเตือนที่ย้ายไป ShelfNotices.tsx ตอนแบ่งก้อน (BUGS ข้อ 471.6)
    window.__driveSample = [{ root: "C:\\", total: 500e9, free: 20e9, folders: [], app: true }];
    window.__openDry = true;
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
    window.__fxOver.jav_meta_list = new AF("a", "return Object.values(window.__relMeta);");
    window.__fxOver.get_library = new AF(
      "a",
      `
    const r = await window.__fxOverBase.get_library(a);
    const base = r.movies[0];
    const mk = (id, code) => ({ ...structuredClone(base), id, name: code, path: "D:\\\\AV\\\\" + code + ".mkv", root: "D:\\\\AV" });
    return { ...r, movies: [...r.movies, ...Object.entries(window.__relCodes).map(([id, c]) => mk(id, c))], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: 4, error: null }] };`,
    );
    window.__fxOver.get_settings = new AF(
      "a",
      `
    const r = await window.__fxOverBase.get_settings(a);
    Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javNameMode: "romaji", sort: "name-asc", viewMode: "grid" });
    window.__S = r.settings;
    return r;`,
    );
    window.__fxOver.set_settings = new AF("a", "Object.assign(window.__S, a.patch); return window.__S;");
  },
  [META, CODES],
);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1200);
const nav = (t) =>
  p.evaluate((t) => {
    const x = [...document.querySelectorAll("[data-navbar] button")].find(
      (y) => y.querySelector(".navtxt")?.textContent.trim() === t,
    );
    if (!x) throw new Error("ไม่เจอเมนู " + t);
    x.click();
  }, t);
await nav("คลังหนังผู้ใหญ่");
await p.waitForSelector("[data-jav-bar]");
await p.waitForTimeout(500);
// ปิดแบ่งตามวันขาย (BUGS ข้อ 1024) ไม่งั้นชั้นเรียงตามวันก่อนค่าที่เลือก
await p.click("[data-jav-more]:visible");
if (await p.evaluate(() => document.querySelector("[data-jav-byday]")?.getAttribute("aria-pressed") === "true")) {
  await p.click("[data-jav-byday]:visible");
  await p.waitForTimeout(400);
}
await p.click("[data-jav-more]:visible");
// สลับหน้าแล้วไม่โหลดใหม่ (BUGS ข้อ 359) ชั้นวางสองหน้าค้างอยู่ใน DOM ได้ อ่านเฉพาะของที่มองเห็น
const order = () =>
  p.evaluate(
    (ids) =>
      [...document.querySelectorAll("[data-mid]")]
        .filter((e) => e.offsetParent !== null)
        .map((e) => e.getAttribute("data-mid"))
        .filter((id) => ids.includes(id)),
    Object.keys(CODES),
  );
const pickSort = async (label) => {
  await p.click("[data-shelfsort]:visible");
  await p.click('[data-shelfsortmenu] [data-mm="sort"]');
  const items = await p.evaluate(() =>
    [...document.querySelectorAll('[data-mmfly="sort"] [data-mm]')].map((x) => x.textContent.trim()),
  );
  // ไม่เจอข้อที่ขอ (ของพัง) ปิดเมนูแล้วไปต่อ ข้อตรวจถัดไปแดงเอง ไม่ค้างรอเมนู
  const hit = label
    ? await p.evaluate((l) => {
        const x = [...document.querySelectorAll('[data-mmfly="sort"] [data-mm]')].find(
          (y) => y.textContent.trim() === l,
        );
        x?.click();
        return !!x;
      }, label)
    : false;
  if (!hit) {
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
  }
  await p.waitForTimeout(300);
  return items;
};

check(
  "ชั้นเริ่มเรียงตามชื่อ AAA BBB CCC DDD",
  JSON.stringify(await order()) === JSON.stringify(["j1", "j2", "j3", "j4"]),
  await order(),
);
const items = await pickSort("วันออก ใหม่ไปเก่า");
check(
  "เมนูเรียงของคลังหนังผู้ใหญ่มีวันออกสองทางต่อท้าย",
  items.includes("วันออก ใหม่ไปเก่า") &&
    items.includes("วันออก เก่าไปใหม่") &&
    items.indexOf("วันออก ใหม่ไปเก่า") > items.indexOf("ดาวมากไปน้อย"),
  items,
);
check(
  "วันออก ใหม่ไปเก่า CCC DDD BBB แล้ว AAA ที่ไม่มีวันออกท้ายสุด",
  JSON.stringify(await order()) === JSON.stringify(["j3", "j4", "j2", "j1"]),
  await order(),
);
check(
  "ปุ่มเรียงบอกเรียงตามวันออก ใหม่ไปเก่า",
  (await p.textContent("[data-shelfsort]:visible .shelfsort-t"))?.trim() === "เรียงตามวันออก ใหม่ไปเก่า",
  await p.textContent("[data-shelfsort]:visible"),
);
await pickSort("วันออก เก่าไปใหม่");
check(
  "วันออก เก่าไปใหม่ BBB DDD CCC แล้ว AAA ท้ายสุด",
  JSON.stringify(await order()) === JSON.stringify(["j2", "j4", "j3", "j1"]),
  await order(),
);

// การ์ดบนชั้นไม่มีวันออก
const cardText = await p.evaluate(
  (ids) =>
    [...document.querySelectorAll("[data-mid]")]
      .filter((e) => ids.includes(e.getAttribute("data-mid")) && e.offsetParent !== null)
      .map((e) => e.textContent)
      .join(" | "),
  Object.keys(CODES),
);
check(
  "การ์ดบนชั้นไม่มีวันออกหรือปีขึ้น (อ่านการ์ด 4 เรื่องที่เห็น)",
  cardText.split(" | ").length === 4 && !/2023|2024/.test(cardText),
  cardText.slice(0, 200),
);

// กรองปี อยู่ในแผงเพิ่มเติม (BUGS ข้อ 1404)
await p.click("[data-jav-more]:visible");
const yearBtn = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-bar] button")]
    .find((x) => (x.getAttribute("aria-label") ?? "").startsWith("กรองปี"))
    ?.getAttribute("aria-label"),
);
check("แถบตัวกรองมีดรอปดาวน์กรองปี ตั้งต้นทุกปีมี 2 ปี", yearBtn === "กรองปี: ทุกปี (2)", yearBtn);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-bar] button")]
    .find((x) => (x.getAttribute("aria-label") ?? "").startsWith("กรองปี"))
    ?.click(),
);
await p.waitForTimeout(250);
const opts = await p.evaluate(() =>
  [...document.querySelectorAll('[role="option"]')].map((o) =>
    [...o.querySelectorAll("span")].map((x) => x.textContent.trim()).join(" "),
  ),
);
check(
  "ตัวเลือกปีเรียงใหม่ไปเก่าพร้อมจำนวนเรื่อง ทุกปี ปี 2024 1 ปี 2023 2",
  JSON.stringify(opts) === JSON.stringify(["ทุกปี (2)", "ปี 2024 1", "ปี 2023 2"]),
  opts,
);
await p.evaluate(() =>
  [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.includes("ปี 2023"))?.click(),
);
await p.waitForTimeout(300);
check(
  "เลือกปี 2023 เหลือ BBB DDD เรียงเก่าไปใหม่",
  JSON.stringify(await order()) === JSON.stringify(["j2", "j4"]),
  await order(),
);
const clear = await p.evaluate(
  () => !![...document.querySelectorAll("[data-jav-bar] button")].find((x) => x.textContent.trim() === "ล้างตัวกรอง"),
);
check("เลือกปีแล้วปุ่มล้างตัวกรองขึ้น", clear, clear);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-bar] button")].find((x) => x.textContent.trim() === "ล้างตัวกรอง")?.click(),
);
await p.waitForTimeout(300);
check("กดล้างตัวกรองแล้วกลับมาครบ 4 เรื่อง", (await order()).length === 4, await order());

// แผงรายละเอียดบอกวางขาย
await p.click('[data-mid="j3"]');
await p.waitForTimeout(400);
const detail = await p.evaluate(
  () => document.querySelector(".detail, [data-detail]")?.textContent ?? document.body.textContent,
);
check("กดเรื่องแล้วแผงรายละเอียดบอกวางขาย 2024-02-01", /วางขาย\s*2024-02-01/.test(detail), detail.slice(0, 200));
await p.click('[data-mid="j3"]');

// ชั้นวางปกติ ค่าเรียงค้างเป็นวันออก ปุ่มบอกตามชื่อ ไม่มีวันออกในเมนู
await nav("ชั้นวางหนัง");
await p.waitForTimeout(500);
const regLabel = (await p.textContent("[data-shelfsort]:visible .shelfsort-t"))?.trim();
check("ชั้นวางปกติที่ค่าเรียงเป็นวันออก ปุ่มบอกเรียงตามชื่อ ก–ฮ", regLabel === "เรียงตามชื่อ ก–ฮ", regLabel);
const regItems = await pickSort(null);
check("เมนูเรียงของชั้นวางปกติไม่มีวันออก", !regItems.some((x) => x.startsWith("วันออก")) && regItems.length === 7, regItems);

// การ์ดเตือนที่ย้ายไป ShelfNotices.tsx ยังทำงานเหมือนเดิม (ไดรฟ์ใกล้เต็ม ปุ่มเปิดไดรฟ์ ไว้ทีหลัง ป้ายจางที่แถบล่าง)
const low = await p.evaluate(() => {
  const c = [...document.querySelectorAll("[data-drive-low-shelf]")].find((e) => e.offsetParent !== null);
  const n = (x) => (x ?? "").replace(/[\s\u00a0\u200b\u2060]+/g, " ").trim();
  return c
    ? {
        t: n(c.querySelector("b")?.textContent),
        btns: [...c.querySelectorAll(".minirow button")].map((x) => n(x.textContent)),
      }
    : null;
});
check(
  "ชั้นวางขึ้นการ์ดไดรฟ์ C เหลือที่ว่าง 4.0% พร้อมปุ่มสามปุ่ม",
  !!low &&
    /เหลือที่ว่าง\s4\.0%$/.test(low.t.trim()) &&
    JSON.stringify(low.btns) === JSON.stringify(["ดูความจุไดรฟ์", "เปิดไดรฟ์ C", "ไว้ทีหลัง"]),
  low,
);
await p.click("[data-drive-low-open]:visible");
check(
  "กดเปิดไดรฟ์ จดว่าเปิด C (รุ่นทดสอบไม่เปิด Explorer)",
  JSON.stringify(await p.evaluate(() => window.__openDryLog)) === JSON.stringify(["C:\\"]),
  await p.evaluate(() => window.__openDryLog),
);
await p.click("[data-drive-low-later]:visible");
await p.waitForTimeout(250);
const chip = await p.evaluate(() => {
  const c = [...document.querySelectorAll("[data-drive-low-chip]")].find((e) => e.offsetParent !== null);
  return {
    card: [...document.querySelectorAll("[data-drive-low-shelf]")].some((e) => e.offsetParent !== null),
    chip: c?.textContent.trim() ?? "",
  };
});
check("กดไว้ทีหลัง การ์ดหาย ป้ายจางที่แถบล่างขึ้น ไดรฟ์ C เหลือ 4.0%", !chip.card && /เหลือ\s4\.0%$/.test(chip.chip), chip);
// ป้ายไม่ขึ้น (ของพัง) ไม่ค้างรอ ข้อถัดไปแดงเอง
await p.evaluate(() =>
  [...document.querySelectorAll("[data-drive-low-chip]")].find((e) => e.offsetParent !== null)?.click(),
);
await p.waitForTimeout(250);
check(
  "กดป้ายที่แถบล่าง การ์ดเตือนกลับมา",
  await p.evaluate(() => [...document.querySelectorAll("[data-drive-low-shelf]")].some((e) => e.offsetParent !== null)),
  false,
);

// หน้าตั้งค่าคลังหนังผู้ใหญ่เปิดได้ไม่ล้ม มีสวิตช์รูปนักแสดงลง .actors ตั้งต้นเปิด (BUGS ข้อ 471.2 473.1 · เดิมระบบจำลองตอบรายชื่อเว็บว่างแล้วทั้งหน้าล้ม)
await nav("ตั้งค่า");
await p.waitForTimeout(500);
await p.click("[data-setnav=adult]");
await p.waitForTimeout(600);
const actRow = await p.evaluate(() => {
  const r = document.querySelector("[data-jav-actor-thumbs]");
  return r
    ? {
        t: r.querySelector(".lbl span")?.textContent ?? "",
        on: r.querySelector('[role="switch"]')?.getAttribute("aria-checked") ?? "",
      }
    : null;
});
check(
  "หน้าตั้งค่าคลังหนังผู้ใหญ่มีสวิตช์ ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors ตั้งต้นเปิด",
  !!actRow && actRow.t === "ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors" && actRow.on === "true",
  actRow,
);
const actLines = await p.evaluate(() => {
  const x = document.querySelector("[data-jav-actor-thumbs] .small");
  if (!x) return 0;
  const r = document.createRange();
  r.selectNodeContents(x);
  return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
});
check("คำอธิบายสวิตช์ .actors อยู่บรรทัดเดียวที่จอกว้าง 1280 ไม่ตัดกลางวลี", actLines === 1, actLines);
const hires = await p.evaluate(() => {
  const r = document.querySelector("[data-jav-hires]");
  if (!r) return null;
  const x = r.querySelector(".small");
  const g = document.createRange();
  g.selectNodeContents(x);
  return {
    on: r.querySelector('[role="switch"]')?.getAttribute("aria-checked"),
    lines: new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size,
  };
});
check(
  "สวิตช์หาปกความละเอียดสูงตั้งต้นเปิด คำอธิบายบรรทัดเดียว (BUGS ข้อ 475.4)",
  !!hires && hires.on === "true" && hires.lines === 1,
  hires,
);
check(
  "หน้าตั้งค่าคลังหนังผู้ใหญ่ขึ้นข้อความว่ายังไม่มีเว็บที่ผ่านด่าน Cloudflare",
  await p.evaluate(() =>
    (document.querySelector("[data-jav-cf-sites]")?.textContent ?? "").startsWith("ยังไม่มีเว็บที่ผ่านด่าน"),
  ),
  false,
);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
