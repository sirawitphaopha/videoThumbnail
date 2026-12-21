// part-1 · ส่วนหนึ่งของ check-framegrab-names.mjs บรรทัด 1 ถึง 295 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ① ชื่อหนังซ้ำ · ② ชื่อไฟล์ภาพพร้อมซับ · คลิกขวาเปลี่ยนชื่อในตาราง · ① หน้าดูหนัง ไฟล์นอกชั้นวางเปลี่ยนชื่อไม่ได้ · เรื่องบนชั้นวางเปลี่ยนแล้วเปิดใหม่ที่เวลาเดิม
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync } from "fs";
const require = createRequire(new globalThis.URL("../check-framegrab-names.mjs", import.meta.url).href);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-30/เฟรม-เคาะ";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !info ? "" : `  · ${info}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await chromium.launch();
/** ส่วนหนึ่งของตัวตรวจ ส่วนที่พังกลางทาง (หาปุ่มไม่เจอกับโค้ดเก่า) นับเป็นไม่ผ่านแล้วไปส่วนถัดไป ตอนพิสูจน์ว่าแดงจึงเห็นทุกส่วน */
async function section(fn) {
  try {
    await fn();
  } catch (e) {
    check("ส่วนนี้ทำต่อไม่จบ", false, String(e).split("\n")[0]);
  }
  for (const pg of b.contexts().flatMap((c) => c.pages())) await pg.close().catch(() => {});
}
async function page(w = 1280, h = 800) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(String(e)));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  return p;
}
const nav = (p, t) =>
  p.evaluate(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const shot = async (p, name) => {
  if (SHOTS) await p.screenshot({ path: `${OUT}/${name}.png` });
};
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent));
const clickText = (p, root, text) =>
  p.evaluate(
    ([root, text]) => {
      const el = [...document.querySelectorAll(`${root} *`)].find(
        (x) => x.textContent.trim() === text && x.closest("button,[role=menuitem]"),
      );
      el?.closest("button,[role=menuitem]")?.click();
      return !!el;
    },
    [root, text],
  );
const menuItem = (p, root, text) =>
  p.evaluate(
    ([root, text]) => {
      const el = [...document.querySelectorAll(`${root} *`)]
        .find((x) => x.textContent.trim() === text)
        ?.closest("button,[role=menuitem]");
      return el
        ? { off: el.getAttribute("aria-disabled") === "true", why: el.title || el.getAttribute("data-why") || "" }
        : null;
    },
    [root, text],
  );
/** ชิ้นในกล่องไม่ล้นขอบขวาของกล่อง และกล่องไม่ทำหน้าล้นแนวนอน */
const fits = (p, sel) =>
  p.evaluate((sel) => {
    const box = document.querySelector(sel);
    if (!box) return "ไม่มีกล่อง";
    const r = box.getBoundingClientRect();
    const bad = [...box.querySelectorAll("*")]
      .filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > r.right + 1)
      .map((e) => e.className || e.tagName);
    return bad.length
      ? bad.slice(0, 3).join(", ")
      : document.documentElement.scrollWidth > innerWidth + 1
        ? "หน้าล้นแนวนอน"
        : "";
  }, sel);

/** เปิดหน้าเฟรมของหนังลำดับ i บนชั้นวาง แล้วขยายภาพที่ 3 */
async function openViewer(p, i) {
  await nav(p, "ชั้นวางหนัง");
  await sleep(400);
  const m = await p.evaluate((i) => document.querySelectorAll("[data-mid]")[i]?.dataset.mid, i);
  await p.click(`[data-mid='${m}']`, { button: "right" });
  await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม");
  await sleep(1500);
  await p.click("[data-rangego]");
  await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {});
  await sleep(300);
  await p.click("[data-gcell]:nth-child(3)");
  await sleep(500);
}

// ---------------------------------------------------------------- ① ชื่อหนังซ้ำ
await section(async () => {
  const p = await page();
  const m = await p.evaluate(() => document.querySelector("[data-mid]")?.dataset.mid);
  await p.click(`[data-mid='${m}']`, { button: "right" });
  await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม");
  await sleep(1500);
  await p.click("[data-rangego]");
  await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {});
  await sleep(300);
  const before = await p.evaluate(() => window.__grab().movie);
  await p.click("[data-gcell]:nth-child(3)");
  await sleep(500);
  await p.evaluate(() => {
    window.__grabDry = true;
    window.__grabClash = ["D:\\หนังเก่า\\เรื่องที่ชื่อชน.mkv"];
  });
  await p.click("[data-gvsave]");
  await sleep(500);
  const ask = await p.$("[data-clash-ask]");
  check(
    "170.5 ① ชื่อชนกับเรื่องอื่น กดบันทึกแล้วขึ้นหน้าต่างชื่อซ้ำ ไม่บันทึก",
    !!ask && !(await p.evaluate(() => window.__lastGrabSave?.length)),
  );
  check(
    "170.5 ① ไม่ขึ้นข้อความบันทึกไม่สำเร็จแทนหน้าต่าง",
    !(await toasts(p)).some((t) => /บันทึกเฟรมไม่สำเร็จ/.test(t)),
    (await toasts(p)).join("|"),
  );
  const rows = await p.$$eval("[data-clash-row]", (e) =>
    e.map(
      (x) => x.dataset.clashRow + ":" + (x.querySelector("[data-clash-rename]")?.getAttribute("aria-disabled") ?? "on"),
    ),
  );
  check(
    "170.5 ① หน้าต่างบอกเรื่องนี้กับเรื่องที่ชน เรื่องบนชั้นวางกดเปลี่ยนชื่อได้ เรื่องนอกชั้นวางกดไม่ได้",
    rows.join() === "self:on,other:true",
    rows.join(),
  );
  check(
    "170.5 ① หน้าต่างชื่อซ้ำไม่ล้นขอบที่ 1280 × 800",
    (await fits(p, "[data-clash-ask]")) === "",
    await fits(p, "[data-clash-ask]"),
  );
  await shot(p, "01-ชื่อซ้ำ-หน้าต่าง");
  await p.click("[data-clash-row=self] [data-clash-rename]");
  await sleep(400);
  check("170.5 ① กดเปลี่ยนชื่อแล้วขึ้นช่องเปลี่ยนชื่อในหน้าต่าง", !!(await p.$("[data-rename-ask=clash] [data-rename] input")));
  await shot(p, "02-ชื่อซ้ำ-เปลี่ยนชื่อ");
  await p.fill("[data-rename-ask] [data-rename] input", "ชื่อชน");
  await sleep(400);
  check(
    "170.5 ① ชื่อใหม่ที่ใช้ไม่ได้ ปุ่มบันทึกชื่อกดไม่ได้พร้อมเหตุผล",
    (await p.$eval("[data-rename-ask] .minirow .btn", (e) => e.getAttribute("aria-disabled"))) === "true",
  );
  await p.fill("[data-rename-ask] [data-rename] input", "ชื่อใหม่ทดสอบ");
  await sleep(400);
  await p.press("[data-rename-ask] [data-rename] input", "Enter");
  await sleep(800);
  const after = await p.evaluate(() => window.__grab().movie);
  check(
    "170.5 ① เปลี่ยนชื่อแล้วหน้าต่างปิด หน้าเฟรมตามชื่อไฟล์ใหม่",
    !(await p.$("[data-clash-ask]")) &&
      !(await p.$("[data-rename-ask]")) &&
      after.endsWith("ชื่อใหม่ทดสอบ.mkv") &&
      after !== before,
    `${before} → ${after}`,
  );
  await p.evaluate(() => {
    window.__grabClash = [];
  });
  await p.click("[data-gvsave]");
  await sleep(500);
  const out = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check(
    "170.5 ① เปลี่ยนชื่อแล้วบันทึกได้ ภาพไม่มีซับไม่มีคำว่า sub ในชื่อ",
    out?.status === "saved" && !/ sub/.test(out.path),
    JSON.stringify(out),
  );
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
});

// ---------------------------------------------------------------- ② ชื่อไฟล์ภาพพร้อมซับ · คลิกขวาเปลี่ยนชื่อในตาราง
await section(async () => {
  const p = await page();
  await p.evaluate(() => {
    window.__grabDry = true;
  });
  await openViewer(p, 0);
  await p.keyboard.press("KeyS");
  await sleep(500);
  const subId = await p.evaluate(() => window.__grab().subTrack);
  await p.click("[data-gvsave]");
  await sleep(700);
  const s1 = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check(
    "170.5 ② เปิดซับแล้วบันทึก ชื่อไฟล์ต่อท้าย sub กับภาษาของแทร็ก (sub tha)",
    s1?.status === "saved" && s1.path.endsWith(" sub tha.png"),
    `${subId} ${JSON.stringify(s1)}`,
  );
  await p.click("[data-gvsave]");
  await sleep(700);
  check(
    "170.5 ② แทร็กเดิมบันทึกซ้ำ บอกว่าบันทึกไว้แล้ว",
    (await p.evaluate(() => window.__lastGrabSave?.[0]?.status)) === "exists",
  );
  const other = await p.evaluate(() => {
    const g = window.__grab();
    return g.subTrack;
  });
  await p.evaluate((cur) => {
    const ids = ["f:4"];
    window.__setGrab({ subTrack: ids.find((x) => x !== cur) ?? cur });
  }, other);
  await sleep(400);
  await p.click("[data-gvsave]");
  await sleep(700);
  const s2 = await p.evaluate(() => window.__lastGrabSave?.[0]);
  check(
    "170.5 ② แทร็กภาษาอื่นได้ชื่อของภาษานั้น (sub eng) ไม่ทับภาพเดิม",
    s2?.status === "saved" && s2.path.endsWith(" sub eng.png"),
    JSON.stringify(s2),
  );
  check(
    "170.5 ② ปุ่มบันทึกตอนเปิดซับนับภาพพร้อมซับ ขึ้นว่าบันทึกแล้ว",
    /บันทึกแล้ว/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)),
  );
  await p.evaluate(() => window.__setGrab({ subTrack: null }));
  await sleep(300);
  await p.keyboard.press("Escape");
  await sleep(300);
  // คลิกขวาเปลี่ยนชื่อในตาราง
  await p.click("[data-gcell]:nth-child(4)", { button: "right" });
  await sleep(400);
  const ren = await menuItem(p, "[data-gmenu='grabFrame']", "เปลี่ยนชื่อหนัง");
  check("170.5 ① คลิกขวาภาพในตารางมีข้อเปลี่ยนชื่อหนัง กดได้", !!ren && !ren.off, JSON.stringify(ren));
  // ข้อบันทึกภาพตัวกลาง (BUGS ข้อ 203.49) ตารางเฟรมกางชนิดไฟล์ได้เหมือนทุกจุด
  await p.hover("[data-gmenu='grabFrame'] [data-mm='save']");
  await sleep(300);
  const gsv = await p.$$eval("[data-mmfly] [data-mm]", (es) => es.map((e) => e.dataset.mm));
  check(
    "203.49 คลิกขวาภาพในตาราง ข้อบันทึกภาพกาง PNG JPG WebP HEIC TIFF",
    ["save:png", "save:jpg", "save:webp", "save:heic", "save:tiff"].every((x) => gsv.includes(x)),
    JSON.stringify(gsv),
  );
  await clickText(p, "[data-gmenu='grabFrame']", "เปลี่ยนชื่อหนัง");
  await sleep(400);
  check(
    "170.5 ① กดแล้วขึ้นหน้าต่างเปลี่ยนชื่อ ช่องพิมพ์มีชื่อเดิม",
    /\S/.test(await p.$eval("[data-rename-ask=rename] [data-rename] input", (e) => e.value).catch(() => "")),
  );
  check(
    "170.5 ① หน้าต่างเปลี่ยนชื่อไม่ล้นขอบ",
    (await fits(p, "[data-rename-ask]")) === "",
    await fits(p, "[data-rename-ask]"),
  );
  await shot(p, "03-คลิกขวา-เปลี่ยนชื่อ");
  await p.keyboard.press("Escape");
  await sleep(300);
  check("170.5 ① Esc ปิดหน้าต่างเปลี่ยนชื่อ", !(await p.$("[data-rename-ask]")));
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
  await p.close();
});

// ---------------------------------------------------------------- ① หน้าดูหนัง ไฟล์นอกชั้นวางเปลี่ยนชื่อไม่ได้ · เรื่องบนชั้นวางเปลี่ยนแล้วเปิดใหม่ที่เวลาเดิม
await section(async () => {
  const p = await page();
  await nav(p, "ดูหนัง");
  await sleep(300);
  await p.evaluate(() => window.__watchOpen("D:\\หนัง\\ฉากตัด (2025).mkv", null, 20_000));
  await sleep(1300);
  const box = await p.$("[data-wbox]");
  const r = await box.boundingBox();
  await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2, { button: "right" });
  await sleep(400);
  const it = await menuItem(p, "[data-watchmenu]", "เปลี่ยนชื่อหนัง");
  check(
    "170.5 ① หน้าดูหนัง คลิกขวามีข้อเปลี่ยนชื่อหนัง ไฟล์นอกชั้นวางกดไม่ได้พร้อมเหตุผล",
    !!it && it.off && /ไม่อยู่บนชั้นวาง/.test(it.why),
    JSON.stringify(it),
  );
  await p.keyboard.press("Escape");
  await sleep(200);
  await p.close();
});

export {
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
  section,
  page,
  nav,
  shot,
  toasts,
  clickText,
  menuItem,
  fits,
  openViewer,
};
