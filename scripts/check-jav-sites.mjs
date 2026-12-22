// หน้าเทียบข้อมูลจากเว็บ กับหน้าต่างเทียบของเรื่องเดียว (BUGS ข้อ 987.5 987.6 · pages/settings/sites · components/sites · lib/siteCompare.ts)
// ระบบจำลอง theme-live-app.html ด้วยหนังสมมติ 80 เรื่อง ไม่ใช้ข้อมูลคลังจริง · ต้องมี vite พอร์ต 1420 (ตั้ง BASE เปลี่ยนที่อยู่ได้)
// ตรวจ ตัวกรอง ค้นหา เรียง ภาพรวมกับทีละช่อง เว็บอื่น csv · เลื่อนแล้วไม่มีแถวว่าง · เลือกค่า บันทึก ดึงใหม่ เปิดเว็บจริง
//   · หน้าเว็บที่เก็บไว้ไม่มีสคริปต์หรือลิงก์ออกเน็ต ลบได้ · ปุ่มไม่ขยับตอนข้อความเปลี่ยน · จอ 2K · เมนูคลิกขวา · ภาพลงโฟลเดอร์ที่ส่งมาทาง SHOT
// ทุกข้อลองทำโค้ดให้พังแล้วฟ้องจริง 22 ธ.ค. 2569 · หนังสมมติกับคำสั่งแทนฝั่ง Rust อยู่ check-jav-sites/fixture.mjs
import { chromium } from "playwright";
import { fixture, mock } from "./check-jav-sites/fixture.mjs";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = process.env.BASE ?? "http://127.0.0.1:1420";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info === "" ? "" : "  " + JSON.stringify(info)}`);
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const outside = [];
p.on("request", (r) => /x\.test/.test(r.url()) && outside.push(r.url()));
const crash = [];
p.on("pageerror", (e) => crash.push(String(e).slice(0, 200)));
await p.addInitScript(mock, fixture());
p.setDefaultTimeout(8000);
await p.goto(BASE + "/docs/mockups/theme-live-app.html");
await p.waitForSelector('button.nav[aria-label="ตั้งค่า"]', { timeout: 40000 });
await p.waitForTimeout(1200);
const E = (f, a) => p.evaluate(f, a);
const codes = () => E(() => [...document.querySelectorAll("[data-site-row]")].map((x) => x.dataset.siteRow));
const keep = (k) =>
  E((k) => Number(document.querySelector(`[data-site-keep="${k}"]`)?.textContent.match(/\((\d+)\)/)?.[1]), k);
const shot = (n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);

await p.click('button.nav[aria-label="ตั้งค่า"]');
await p.click('[data-setnav="sites"]');
await p.waitForSelector("[data-sites-table]");
await p.waitForTimeout(400);
await shot("1-ภาพรวม");

// ① ตารางรวม
check(
  "นับเรื่องตามตัวกรองถูก",
  JSON.stringify([await keep("all"), await keep("diff"), await keep("nofanza"), await keep("nobook")]) === "[80,2,1,1]",
);
check(
  "หน้าไม่ล้น ตารางเลื่อนในตัวเอง",
  await E(() => {
    const s = document.querySelector("[data-settingsscroll]"),
      w = document.querySelector("[data-sites-table]");
    return s.scrollHeight <= s.clientHeight && w.scrollWidth <= w.clientWidth && w.scrollHeight > w.clientHeight;
  }),
);
check(
  "ภาพรวมบอกเว็บที่ใช้อยู่ ชื่ออังกฤษมาจาก r18.dev",
  (await E(() =>
    [...document.querySelectorAll('[data-site-row="TEST-001"] .jcmp-c')]
      .map((x) => x.textContent)
      .slice(0, 3)
      .join(),
  )) === "FANZA,r18.dev,FANZA",
);
// ชื่อเว็บยาวสุดที่ตัวดึงรู้จัก ในช่องแคบสุดตอนกางเมนูซ้ายที่ 1280 · ตัดในช่อง ชี้แล้วเห็นชื่อเต็ม
check(
  "ชื่อเว็บยาวไม่ล้นช่องภาพรวม",
  await E(() => {
    const x = document.querySelector(".jcmp-c"),
      was = x.textContent;
    x.textContent = "AVEntertainment";
    const long = x.scrollWidth > x.clientWidth,
      cut = getComputedStyle(x).overflowX === "hidden";
    x.textContent = was;
    return long && cut && x.title === was;
  }),
);
await p.click('[data-site-keep="diff"]');
await p.waitForTimeout(200);
check("กรองไม่ตรงกัน เหลือเรื่องที่เว็บให้คนละคนกับค่ายคนละชื่อ", (await codes()).join() === "TEST-005,TEST-025", await codes());
const studio25 = '[data-site-row="TEST-025"] td:nth-child(6)';
check("ค่าที่แก้เองไม่ตรงกับเว็บไหน ขึ้นว่าแก้เอง", (await p.textContent(studio25)) === "แก้เอง", await p.textContent(studio25));
await p.click('[data-site-keep="all"]');
await p.fill(".jcmp-bar input", "花子 77".replace(" ", ""));
await p.waitForTimeout(400);
check("ค้นชื่อนักแสดงภาษาญี่ปุ่นเจอ", (await codes()).join() === "TEST-077", await codes());
await p.fill(".jcmp-bar input", "ไม่มีแน่นอน");
await p.waitForTimeout(400);
check("ค้นไม่เจอบอกว่าไม่มี", await E(() => document.querySelector(".jcmp-nopage")?.innerText.includes("ไม่มีเรื่อง")));
await p.fill(".jcmp-bar input", "");
await p.waitForTimeout(400);
for (const view of ["all", "actresses"]) {
  await p.click(`[data-site-view="${view}"]`);
  await p.waitForTimeout(300);
  await p.mouse.move(800, 500);
  await E(() => {
    const w = document.querySelector("[data-sites-table]");
    window.__blank = 0;
    window.__go = true;
    const f = () => {
      const b = w.getBoundingClientRect();
      if (
        [...w.querySelectorAll("tr[data-far]")].some((r) => {
          const c = r.getBoundingClientRect();
          return c.bottom > b.top + 40 && c.top < b.bottom;
        })
      )
        window.__blank++;
      if (window.__go) requestAnimationFrame(f);
    };
    f();
  });
  for (let i = 0; i < 24; i++) {
    await p.mouse.wheel(0, 240);
    await p.waitForTimeout(14);
  }
  await p.waitForTimeout(200);
  const r = await E(() => {
    window.__go = false;
    return [window.__blank, document.querySelector("[data-sites-table]").scrollTop];
  });
  check(`เลื่อนด้วยล้อเมาส์ไม่มีแถวว่าง (${view})`, r[0] === 0 && r[1] > 500, r);
}
await p.click('[data-site-sort="code"]');
await p.waitForTimeout(250);
check(
  "กดหัวรหัสซ้ำ เรียงกลับ และเลื่อนกลับแถวแรก",
  (await codes())[0] === "TEST-080" && (await E(() => document.querySelector("[data-sites-table]").scrollTop)) === 0,
);
await p.click('[data-site-view="titleOrig"]');
await p.click('[data-site-sort="FANZA"]');
await p.waitForTimeout(250);
const top = (await codes())[0];
await E(() => document.querySelector("[data-sites-table]").scrollTo(0, 1e6));
await p.waitForTimeout(400);
check(
  "เรียงตามเว็บ เรื่องที่เว็บนั้นไม่มีไปอยู่ท้าย",
  top === "TEST-001" && (await codes()).slice(-2).join() === "TEST-010,TEST-015",
  [top, (await codes()).slice(-2)],
);
await p.fill(".jcmp-bar input", "TEST-020");
await p.waitForTimeout(400);
check(
  "เว็บนอกห้าเว็บหลักขึ้นคอลัมน์เว็บอื่น บอกชื่อเว็บกับค่า",
  await E(() => {
    const t = document.querySelector("[data-sites-table]"),
      td = t.querySelector('[data-site-row="TEST-020"]').lastElementChild.innerText;
    return (
      t.querySelector("thead th:last-child").innerText === "เว็บอื่น" && td.includes("MGStage") && td.includes("題名20")
    );
  }),
);
await p.fill(".jcmp-bar input", "");
await p.click(".jcmp-leg button");
await p.waitForTimeout(300);
check(
  "กล่องอธิบายสีเปิดได้ ไม่ล้นจอ",
  await E(() => {
    const x = document.querySelector(".infotip"),
      r = x?.getBoundingClientRect();
    return (
      !!r &&
      x.innerText.includes("7 วัน") &&
      r.left >= 0 &&
      r.top >= 0 &&
      r.right <= innerWidth &&
      r.bottom <= innerHeight
    );
  }),
);
await p.keyboard.press("Escape");
await E(() => (window.__pickNext = "D:\\x.csv"));
await p.click("[data-site-csv]");
await p.waitForTimeout(400);
check("csv มีครบทุกเรื่องบวกหัว", (await E(() => window.__csv?.split("\r\n").length)) === 81);

// ② หน้าต่างเทียบ
const cell = (f, s) => `[data-site-cell="${f}|${s}"]`;
const btns = () =>
  E(() =>
    ["[data-site-refetch]", "[data-site-close]", "[data-site-save]"]
      .map((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        return [Math.round(r.x), Math.round(r.width)];
      })
      .join("|"),
  );
await p.fill(".jcmp-bar input", "TEST001");
await p.waitForTimeout(400);
await p.click('[data-site-row="TEST-001"]');
await p.waitForSelector("[data-site-dialog]");
await p.waitForTimeout(300);
const at0 = await btns();
check(
  "เว็บที่ดึงไม่ได้บอกเหตุผลตอนชี้ กดไม่ได้",
  await E(() => {
    const h = document.querySelector('[data-site-head="Jav321"]');
    return h.title === "ตอบ 503" && h.innerText.includes("ดึงไม่ได้") && h.getAttribute("aria-disabled") === "true";
  }),
);
check(
  "ยังไม่เลือก ปุ่มบันทึกกดไม่ได้และบอกเหตุผล",
  await E(() => {
    const x = document.querySelector("[data-site-save]");
    return x.getAttribute("aria-disabled") === "true" && x.title.length > 5;
  }),
);
check(
  "แถวปก เว็บที่มีไฟล์ขึ้นรูป เว็บที่มีแต่ลิงก์บอกว่ามีปก เว็บที่ไม่มีเรื่องเป็นขีด",
  await E(() => {
    const td = (s) => document.querySelector(`[data-site-cover="${s}"]`),
      img = td("libredmm").querySelector("img");
    return (
      img?.naturalWidth === 800 &&
      img.getBoundingClientRect().height > 40 &&
      td("JavLibrary").innerText === "มีปก" &&
      td("Jav321").innerText === "—"
    );
  }),
);
await p.click(cell("studio", "JavLibrary"));
await p.click(cell("titleEn", "JavLibrary"));
check(
  "เลือกสองช่อง ปุ่มนับสอง ปุ่มทุกปุ่มอยู่ที่เดิม",
  (await E(() => document.querySelector("[data-site-save]").textContent.includes("(2)"))) && (await btns()) === at0,
  [at0, await btns()],
);
await p.click(cell("titleEn", "r18.dev"));
check("กดเว็บเดิมที่ใช้อยู่ คืนค่าเดิม", await E(() => document.querySelector("[data-site-save]").textContent.includes("(1)")));
await p.mouse.click(8, 400);
check("เลือกค้างอยู่ กดข้างนอกไม่ปิด", !!(await p.$("[data-site-dialog]")));
await p.click('[data-site-head="JavLibrary"]');
await p.waitForSelector('[data-site-page="JavLibrary"][data-ready]');
await p.waitForTimeout(300);
await shot("2-หน้าเว็บที่เก็บไว้");
const fr = await E(() => {
  const f = document.querySelector("iframe.jcmp-frame");
  return { box: f.getAttribute("sandbox"), html: f.srcdoc, w: f.getBoundingClientRect().width };
});
check(
  "หน้าเว็บที่เก็บไว้ เหลือเฉพาะข้อมูลเรื่อง ไม่มีโฆษณา",
  fr.html.includes("Test Hanako") && fr.html.includes("TEST-001") && !fr.html.includes("โฆษณา") && fr.w > 400,
);
check(
  "ไม่มีสคริปต์ ลิงก์ รูป และกรอบปิดทุกสิทธิ์",
  fr.box === "" && !/<script|<img|<iframe|<link|href=|src=|onclick/i.test(fr.html),
);
check("ไม่ออกเน็ตเลย", outside.length === 0, outside);
await p.click("[data-site-external]");
await p.click('[data-site-head="FANZA"]');
await p.waitForSelector('[data-site-page="FANZA"][data-ready]');
await p.click("[data-site-external]");
await p.waitForTimeout(200);
const opened = await E(() =>
  window.__log
    .splice(0)
    .filter((x) => x[0] === "open")
    .map((x) => x[1]),
);
check(
  "เปิดเว็บจริงไปหน้าของเรื่องนั้นในเบราว์เซอร์ของเครื่อง",
  opened.join() === "https://x.test/TEST-001,https://video.dmm.co.jp/av/content/?id=ab00001",
  opened,
);
await p.click('[data-site-head="r18.dev"]');
await p.waitForSelector("[data-site-json]");
check(
  "เว็บที่ส่งเป็นรายการข้อมูล แสดงชื่อช่องกับค่า ช่องว่างไม่ขึ้น",
  await E(() => {
    const t = document.querySelector("[data-site-json]").innerText;
    return t.includes("ab00001") && t.includes("花子1") && !t.includes("blank");
  }),
);
await p.click('[data-site-head="r18.dev"]');
check("กดชื่อเว็บซ้ำ กลับเป็นตารางเต็ม", !(await p.$("[data-site-page]")));
await p.click("[data-site-save]");
await p.waitForTimeout(400);
check(
  "บันทึกเฉพาะช่องที่เลือก",
  JSON.stringify(await E(() => window.__log)) ===
    JSON.stringify([
      ["pick", "m0", { studio: "JavLibrary" }],
      ["save", "m0"],
    ]),
  await E(() => window.__log),
);
check("บันทึกแล้วช่องที่ใช้อยู่เปลี่ยนตามคลัง", (await p.getAttribute(cell("studio", "JavLibrary"), "aria-pressed")) === "true");
// เลือกค่าไว้ก่อน ไม่งั้นปุ่มบันทึกกดไม่ได้อยู่แล้ว ดูไม่ออกว่าตอนดึงกันไว้จริงไหม
await p.click(cell("director", "JavLibrary"));
await E(() => (window.__fetchFail = true));
await p.click("[data-site-refetch]");
await p.waitForTimeout(100);
check(
  "ระหว่างดึง ปุ่มไม่ขยับและกดบันทึกไม่ได้",
  (await btns()) === at0 && (await p.getAttribute("[data-site-save]", "aria-disabled")) === "true",
);
await p.waitForTimeout(600);
check(
  "ดึงไม่สำเร็จบอกเหตุผล หน้าต่างยังใช้ต่อได้",
  await E(
    () =>
      document.querySelector(".toasts").innerText.includes("เว็บตอบ 503") &&
      document.querySelector("[data-site-refetch]").getAttribute("aria-disabled") === null,
  ),
);
await E(() => ((window.__fetchFail = false), (window.__log = [])));
await p.click("[data-site-refetch]");
await p.waitForTimeout(700);
check(
  "ดึงใหม่สำเร็จ ถามเว็บใหม่จริง ค่าที่ได้ขึ้นในตาราง และยังไม่แตะคลัง",
  (await p.textContent(cell("runtime", "FANZA"))) === "121 นาที" &&
    JSON.stringify(await E(() => window.__log)) === JSON.stringify([["fetch", "TEST-001", true]]),
  await E(() => window.__log),
);
await p.setViewportSize({ width: 2560, height: 1392 });
await p.waitForTimeout(400);
const big = await E(() => {
  const d = document.querySelector(".dlg").getBoundingClientRect(),
    c = document.querySelector(".jcmp-card").getBoundingClientRect(),
    f = document.querySelector("[data-site-foot]").getBoundingClientRect();
  return {
    d: [d.width, d.height, Math.round(d.top - (innerHeight - d.bottom))],
    end: Math.round(innerHeight - c.bottom),
    foot: f.bottom <= innerHeight,
  };
});
await shot("3-จอ-2K");
check(
  "จอ 2K หน้าต่างอยู่กลางไม่ยืดเต็มจอ ตารางข้างหลังยาวถึงขอบล่าง",
  big.d[0] === 1200 && big.d[1] === 860 && Math.abs(big.d[2]) <= 1 && big.end >= 0 && big.end <= 2 && big.foot,
  big,
);
await p.setViewportSize({ width: 1280, height: 800 });
await p.waitForTimeout(300);
await p.keyboard.press("Escape");
check("Esc ปิดหน้าต่าง", !(await p.$("[data-site-dialog]")));

// ลบหน้าเว็บที่เก็บไว้
await p.fill(".jcmp-bar input", "");
await E(() => (window.__log = []));
await p.click("[data-site-clear]");
await p.waitForTimeout(300);
const asked = !!(await p.$("[data-site-clear-yes]"));
if (asked) await p.click('.dlg >> text="ยกเลิก"');
await p.waitForTimeout(200);
check(
  "ลบหน้าเว็บ ถามก่อน กดยกเลิกแล้วไม่ลบ",
  asked && (await E(() => window.__log.length)) === 0 && !!(await p.$("[data-site-clear]")),
);
await p.click("[data-site-clear]");
await p.click("[data-site-clear-yes]");
await p.waitForTimeout(500);
check(
  "ยืนยันแล้วลบ บอกจำนวนหน้า ตารางยังอยู่ครบ",
  (await E(() => window.__log.join() === "clear" && document.querySelector(".toasts").innerText.includes("300 หน้า"))) &&
    !(await p.$("[data-site-clear]")) &&
    (await keep("all")) === 80,
);

// ③ เปิดจากเมนูคลิกขวาในคลังหนังผู้ใหญ่
const base = await E(() => window.__TAURI_INTERNALS__.invoke("get_settings"));
base.settings.adultFolders = ["D:\\หนัง"];
await p.addInitScript((s) => (window.__fxOver.get_settings = () => s), base);
await p.reload();
await p.waitForSelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]');
await p.waitForTimeout(1500);
const menu = async (nav) => {
  await p.click(`button.nav[aria-label="${nav}"]`);
  await p.waitForTimeout(700);
  await p.click('[data-mid="m0"]:visible', { button: "right" });
  await p.waitForTimeout(300);
  return p.$('[data-moviemenu] >> text="เทียบข้อมูลจากทุกเว็บ"');
};
const item = await menu("คลังหนังผู้ใหญ่");
if (item) await item.click();
await p.waitForTimeout(400);
check(
  "คลิกขวาที่หนังในคลังหนังผู้ใหญ่ เปิดหน้าต่างเทียบของเรื่องนั้น",
  (await E(() => document.querySelector("[data-site-dialog]")?.dataset.siteDialog)) === "TEST-001",
);
check("ไม่มีข้อผิดพลาดบนหน้า", crash.length === 0, crash);

await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
