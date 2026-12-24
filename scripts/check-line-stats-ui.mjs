// ข้อตรวจหน้าจอของหัวข้อบรรทัดโค้ดในหน้าตั้งค่า (BUGS ข้อ 160) เรียกจาก node scripts/check-line-stats.mjs --ui
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ต้องเปิดโปรแกรม ไม่ขึ้นจอ
// ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ · คืนตัวกรองที่จำในเครื่องเป็นค่าตั้งต้นตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { fmtBoard } from "./check-line-stats-ui/fmt-board.mjs";
import { filterPanel } from "./check-line-stats-ui/filter-panel.mjs";
import { rowsAndKinds } from "./check-line-stats-ui/rows-and-kinds.mjs";
import { step1 } from "./check-line-stats-ui/step-1.mjs";
import { step2 } from "./check-line-stats-ui/step-2.mjs";
import { step3 } from "./check-line-stats-ui/step-3.mjs";
// เนื้อในวงวนแบ่งเป็นช่วงในโฟลเดอร์ check-line-stats-ui/ (BUGS ข้อ 936)

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = `http://127.0.0.1:${process.env.UI_PORT ?? 1420}`,
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
const n = (s) =>
  Number(
    String(s)
      .replace(/[^\d−-]/g, "")
      .replace("−", "-"),
  );
// เรียงตามลำดับกลุ่ม สคริปต์ห้ากลุ่มไล่เขียวเข้มไปอ่อน
const DARK =
  "#338ced #e76624 #00a888 #8c8c8c #d28e05 #e24d8b #0a7a1c #12a02b #4fc05c #8bd68f #c6ecc5 #9887ef #eb6263".split(" ");

export async function uiChecks(check) {
  let vite = null;
  if (!(await up())) {
    vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], {
      stdio: "ignore",
      shell: process.platform === "win32",
    });
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  }
  const { chromium } = createRequire(import.meta.url)("playwright");
  const b = await chromium.launch();
  try {
    for (const [W, H] of [
      [1280, 800],
      [1920, 1032],
    ]) {
      const ctx = { DARK, H, ROOT, URL, W, b, check, join, n, readFileSync };
      await step1(ctx);
      await filterPanel(ctx);
      await step2(ctx);
      await rowsAndKinds(ctx);
      await step3(ctx);
    }
    await bigScreen(b, check);
  } finally {
    await b.close();
    vite?.kill();
  }
}

/** จอใหญ่การ์ดเจ็ดใบ จอเล็กสามใบเท่าเดิม · ปุ่ม ⓘ วิธีซูม · ปุ่มบนแถบหัวไม่ชนเส้น (BUGS ข้อ 723.2 ถึง 723.4) */
async function bigScreen(b, check) {
  const p = await b.newPage({ viewport: { width: 2544, height: 1383 } });
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  await p.evaluate(() => {
    localStorage.removeItem("lines-filter3");
    localStorage.removeItem("lines-side");
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
      .click();
  });
  await p.waitForSelector("[data-setnav=lines]");
  await p.click("[data-setnav=lines]");
  await p.waitForTimeout(1200);
  const look = () =>
    p.evaluate(() => {
      const on = (e) => e.getClientRects().length > 0,
        box = (e) => e.getBoundingClientRect(),
        card = document.querySelector('[data-setcard="lines"]'),
        h = box(card.querySelector("h3")),
        f = box(document.querySelector("[data-fmt-open]"));
      const tiles = [...card.querySelectorAll(".lst-tile")].filter(on);
      return {
        ใบ: tiles.length,
        กว้าง: Math.round(box(tiles[0]).width),
        เลข: parseFloat(getComputedStyle(tiles[0].querySelector("b")).fontSize),
        ตัดคำ: tiles
          .flatMap((t) => [...t.children])
          .filter((e) => e.scrollWidth > e.clientWidth)
          .map((e) => e.textContent),
        แถว: Math.round(box(card.querySelector(".lst-frow")).height),
        แถบซูม: Math.round(box([...card.querySelectorAll("[data-lines-zoom] .hzoom")].find(on)).width),
        ล้น: card.scrollWidth > card.clientWidth,
        ปุ่มห่างเส้น: [f.top - h.top, h.bottom - f.bottom].map(Math.round),
        ปุ่มกรอง: card.querySelector(".lst-fbtn").innerText.trim(),
        คำซูม: [...card.querySelectorAll(".lst-zhint")]
          .filter(on)
          .map((e) => e.innerText.trim())
          .join(),
      };
    });
  const big = await look();
  check(
    "จอ 2K การ์ดใหญ่ขึ้นครบเจ็ดใบ ข้อความไม่โดนตัด แถวปุ่มไม่ตกบรรทัด",
    big.ใบ === 7 &&
      big.กว้าง === 164 &&
      big.ปุ่มกรอง === "กรองส่วนที่นับ" &&
      big.เลข === 26 &&
      !big.ตัดคำ.length &&
      big.แถว <= 34 &&
      big.แถบซูม >= 80 &&
      !big.ล้น,
    JSON.stringify(big),
  );
  check(
    "ปุ่มไฟล์ที่จัดบรรทัดแล้วห่างเส้นแถบหัวทั้งบนและล่าง",
    big.ปุ่มห่างเส้น.every((x) => x >= 4),
    JSON.stringify(big.ปุ่มห่างเส้น),
  );
  // เทียบตัวเลขกับที่คิดเองจากไฟล์นับ
  const d = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8")),
    all = (x) => Object.values(x).reduce((s, c) => s + c[0] + c[1] + c[2], 0);
  const last = (d.now?.d ?? d.points.at(-1).d).slice(0, 10),
    back = new Date(`${last}T12:00:00Z`);
  back.setUTCDate(back.getUTCDate() - 6);
  const gain = (from) =>
    all((d.now ?? d.points.at(-1)).n) - all(d.points.filter((x) => x.d.slice(0, 10) < from).at(-1)?.n ?? {});
  const seen = await p.evaluate(() =>
    ["today", "week", "commits"].map((k) => Number(document.querySelector(`[data-lines-${k}] [data-v]`).dataset.v)),
  );
  check(
    "การ์ดวันนี้ 7 วัน และจำนวน commit ตรงกับที่นับเอง",
    seen[0] === gain(last) && seen[1] === gain(back.toISOString().slice(0, 10)) && seen[2] === d.points.length,
    JSON.stringify([seen, gain(last), gain(back.toISOString().slice(0, 10)), d.points.length]),
  );
  const app = d.groups.filter((g) => g.live && g.code).map((g) => (d.now ?? d.points.at(-1)).n[g.id] ?? [0, 0, 0]),
    code = app.reduce((s, c) => s + c[0], 0),
    every = app.reduce((s, c) => s + c[0] + c[1] + c[2], 0);
  const appSeen = await p.evaluate(() => {
    const t = document.querySelector("[data-lines-app]");
    return [
      Number(t.querySelector("[data-v]").dataset.v),
      t.querySelector("em").textContent,
      t.previousElementSibling.hasAttribute("data-lines-total"),
    ];
  });
  check(
    "การ์ดตัวโปรแกรมจริงอยู่ถัดจากใบแรก โค้ดล้วนกับนับทุกบรรทัดตรงกับที่นับเอง",
    appSeen[0] === code && n(appSeen[1]) === every && appSeen[2],
    JSON.stringify([appSeen, code, every]),
  );
  await p.evaluate(() =>
    [...document.querySelectorAll(".lst-zhint button")].find((e) => e.getClientRects().length).click(),
  );
  await p.waitForTimeout(400);
  const tip = await p.evaluate(
    () =>
      [...document.querySelectorAll("body *")].some(
        (e) =>
          e.children.length === 0 &&
          e.textContent.includes("กด Ctrl ค้างแล้วหมุนล้อเมาส์บนกราฟ") &&
          e.getClientRects().length,
      ) || document.body.innerText.includes("กด Ctrl ค้างแล้วหมุนล้อเมาส์บนกราฟ"),
  );
  check("ข้อความซูมสั้นเท่าเดิม ปุ่ม ⓘ เปิดวิธีใช้เต็ม", big.คำซูม === "Ctrl หมุนล้อ" && tip, JSON.stringify([big.คำซูม, tip]));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  await p.click(".lst-flab button");
  await p.waitForTimeout(400);
  const stk = await p.evaluate(() => document.body.innerText);
  check(
    "ปุ่ม ⓘ ซ้อนตามอธิบายทั้งกลุ่มและชนิดบรรทัด",
    stk.includes("แบ่งสีตามว่าเป็นโค้ดของส่วนไหน") && stk.includes("แบ่งสีตามว่าเป็น Code"),
    "",
  );
  await p.keyboard.press("Escape");
  // กดการ์ดแล้วกราฟกรองตาม กดซ้ำเลิก ใบแรกกลับเป็นภาพรวม ปุ่ม ⓘ ไม่กรอง (BUGS ข้อ 723.9)
  const state = () =>
    p.evaluate(() => ({
      เลือก: [...document.querySelectorAll(".lst-tile.picked")].map((e) => Object.keys(e.dataset)[0]).join(),
      ยอด: Number(document.querySelector("[data-lines-total] [data-v]").dataset.v),
      ชั้น: document.querySelectorAll("[data-lines-area]").length,
      แถว: document.querySelectorAll("[data-lines-row]").length,
      ซูม: ![...document.querySelectorAll("[data-lines-zoomout]")].find((e) => e.getClientRects().length).disabled,
    }));
  const tile = async (k) => {
    await p.click(`[data-lines-${k}] .lst-pick`);
    await p.waitForTimeout(250);
    return state();
  };
  const s0 = await state(),
    sApp = await tile("app");
  check(
    "กดการ์ดตัวโปรแกรมจริง กราฟเหลือโค้ดล้วนของตัวโปรแกรม ยอดเท่าเลขบนการ์ด",
    sApp.เลือก === "linesApp" && sApp.ยอด === code && sApp.ชั้น === app.length,
    JSON.stringify(sApp),
  );
  const spans = {};
  for (const k of ["since", "last", "today", "week"]) spans[k] = await tile(k);
  check(
    "กดการ์ดช่วงเวลาสี่ใบ กราฟซูมไปช่วงนั้น ตารางเหลือเฉพาะรุ่นในช่วง ตัวกรองโปรแกรมยังอยู่",
    Object.values(spans).every(
      (x) => x.ซูม && x.แถว < s0.แถว && x.ชั้น === app.length && x.เลือก.split(",").length === 2,
    ) && spans.last.แถว === 2,
    JSON.stringify(spans),
  );
  const again = await tile("week"),
    home = await (async () => {
      await tile("today");
      return tile("total");
    })();
  check(
    "กดซ้ำเลิกกรองช่วงเวลา กดใบแรกกลับเป็นภาพรวมทั้งหมด",
    !again.ซูม && again.เลือก === "linesApp" && JSON.stringify(home) === JSON.stringify(s0),
    JSON.stringify([again, home, s0]),
  );
  await p.click("[data-lines-app] .lst-tileinfo button");
  await p.waitForTimeout(300);
  const info = await p.evaluate(() => document.body.innerText.includes("เอาเลขใหญ่มารวมกับบรรทัดที่เป็น Comment")),
    after = await state();
  check("ปุ่ม ⓘ บนการ์ดอธิบายนับทุกบรรทัด กดแล้วไม่กรองกราฟ", info && after.เลือก === "", JSON.stringify(after));
  await p.keyboard.press("Escape");
  check(
    "การ์ดจำนวน commit กดไม่ได้",
    await p.evaluate(() => !document.querySelector("[data-lines-commits] .lst-pick")),
    "",
  );
  await fmtBoard({ ROOT, check, join, n, p, readFileSync });
  for (const [w, h] of [
    [2240, 1200],
    [1920, 1032],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(500);
    const s = await look();
    check(
      `จอ ${w} การ์ดสามใบขนาดเดิม`,
      s.ใบ === 3 && s.กว้าง === 156 && s.เลข === 20 && s.ปุ่มกรอง === "ส่วนที่นับ" && !s.ล้น,
      JSON.stringify(s),
    );
  }
  await p.close();
}
