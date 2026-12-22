// แถวที่เก็บปกและข้อมูลจากเว็บ ในหน้าตั้งค่าคลังหนังผู้ใหญ่ (BUGS ข้อ 1000.1 1015 · pages/settings/SetJavHome.tsx)
// ระบบจำลอง theme-live-app.html ไม่แตะไฟล์จริง · ต้องมี vite พอร์ต 1420 · ตัวย้ายไฟล์จริงมีเทส Rust ใน app/javmeta/home_tests.rs
import { chromium } from "playwright";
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
p.setDefaultTimeout(8000);
await p.addInitScript(() => {
  const C = "C:\\Users\\x\\AppData\\Local\\com.pkh.medikammer";
  window.__log = [];
  window.__home = { root: C, outside: false, missing: false, files: 8759, bytes: 994397920, free: 4e9, drive: "C" };
  window.__fxOver = {
    jav_home_info: () => window.__home,
    jav_home_open: () => (window.__log.push(["open"]), null),
    jav_home_stop: () => {
      window.__log.push(["stop"]);
      window.__end?.("ยกเลิกแล้ว ข้อมูลยังอยู่ที่เดิมครบ");
      return null;
    },
    jav_home_move: (a) => {
      window.__log.push(["move", a.dest]);
      return new Promise((ok, bad) => {
        window.__end = (err) => {
          if (err) return bad(err);
          window.__home = a.dest
            ? { ...window.__home, root: a.dest + "Medikammer", outside: true, drive: "D" }
            : { ...window.__home, root: C, outside: false, drive: "C" };
          ok(null);
        };
      });
    },
  };
});
await p.goto(BASE + "/docs/mockups/theme-live-app.html");
await p.waitForSelector('button.nav[aria-label="ตั้งค่า"]', { timeout: 40000 });
await p.waitForTimeout(1200);
await p.click('button.nav[aria-label="ตั้งค่า"]');
await p.click('[data-setnav="adult"]');
await p.waitForSelector("[data-jav-home]");
await p.locator("[data-jav-home]").scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
const E = (f, a) => p.evaluate(f, a);
const text = () => p.innerText("[data-jav-home]");
const shot = (n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);
const box = (q) =>
  E((q) => {
    const x = document.querySelector(q),
      r = x?.getBoundingClientRect();
    return r ? { l: r.left, r: r.right, t: r.top, w: r.width, h: r.height, over: x.scrollWidth - x.clientWidth } : null;
  }, q);

const t0 = await text();
check(
  "บอกที่เก็บ ขนาด จำนวนไฟล์ ที่ว่าง",
  ["AppData\\Local", "948 MB", "8,759 ไฟล์", "ไดรฟ์ C ว่าง"].every((x) => t0.includes(x)),
  t0,
);
const [open, move, cache] = [
  await box("[data-jav-home-open]"),
  await box("[data-jav-home-move]"),
  await box("[data-jav-cache]"),
];
check(
  "สองปุ่มแบ่งครึ่ง กว้างรวมเท่าปุ่มล้างแคช ข้อความไม่ล้น",
  Math.abs(open.w - move.w) < 1 &&
    Math.abs(open.l - cache.l) < 1 &&
    Math.abs(move.r - cache.r) < 1 &&
    open.over <= 0 &&
    move.over <= 0,
  { open, move, cache },
);
await p.click("[data-jav-home-move]");
await p.waitForTimeout(300);
check("กดยกเลิกในกล่องเลือกโฟลเดอร์ ไม่ย้าย", (await E(() => window.__log.length)) === 0);

const start = async () => {
  await E(() => ((window.__log = []), (window.__pickNext = "D:\\")));
  await p.click("[data-jav-home-move]");
  await p.waitForSelector("[data-jav-home-phase]");
};
await start();
await E(() => window.__emit("jav-home-progress", { phase: "copy", done: 497198960, total: 994397920 }));
await p.waitForTimeout(200);
await shot("กำลังย้าย");
const run = await p.innerText("[data-jav-home-phase]");
check("ระหว่างย้ายบอกขั้นกับเปอร์เซ็นต์", run.includes("กำลังคัดลอก") && run.includes("50%"), run);
await p.keyboard.press("Escape");
await p.mouse.click(8, 400);
check("ระหว่างย้าย Esc กับกดข้างนอกไม่ปิดหน้าต่าง", !!(await p.$("[data-jav-home-phase]")));
await p.click("[data-jav-home-stop]");
await p.waitForTimeout(400);
check(
  "ยกเลิกได้ บอกว่าของเดิมอยู่ครบ",
  JSON.stringify(await E(() => window.__log)) === JSON.stringify([["move", "D:\\"], ["stop"]]) &&
    (await p.innerText(".toasts")).includes("ข้อมูลยังอยู่ที่เดิมครบ") &&
    !(await p.$("[data-jav-home-phase]")),
);
await start();
await E(() => window.__emit("jav-home-progress", { phase: "switch", done: 1, total: 5 }));
await p.waitForTimeout(200);
check("ถึงขั้นเปลี่ยนที่เก็บ ปุ่มยกเลิกกดไม่ได้", (await p.getAttribute("[data-jav-home-stop]", "aria-disabled")) === "true");
await E(() => window.__end());
await p.waitForSelector("[data-jav-home-back]");
await p.waitForTimeout(200);
await shot("ย้ายแล้ว");
const back = await box("[data-jav-home-back]");
check(
  "ย้ายแล้วแถวบอกที่ใหม่ ปุ่มย้ายกลับอยู่แถวล่างกว้างเต็ม",
  (await text()).includes("D:\\Medikammer") &&
    Math.abs(back.w - cache.w) < 1 &&
    back.t > (await box("[data-jav-home-open]")).t,
  back,
);
await E(() => (window.__log = []));
await p.click("[data-jav-home-back]");
await p.waitForTimeout(200);
await E(() => window.__end());
await p.waitForTimeout(400);
check(
  "ย้ายกลับที่เดิม ส่งปลายทางว่าง",
  JSON.stringify(await E(() => window.__log)) === '[["move",null]]' && !(await p.$("[data-jav-home-back]")),
);
await E(() => (window.__home = { ...window.__home, root: "D:\\Medikammer", outside: true, missing: true, drive: "D" }));
await p.click('[data-setnav="sites"]');
await p.click('[data-setnav="adult"]');
await p.waitForTimeout(400);
check(
  "เข้าหน้าใหม่อ่านที่เก็บใหม่ ไดรฟ์ไม่ได้ต่อ บอกให้ต่อ และย้ายไม่ได้",
  (await text()).includes("ต่อไดรฟ์ D") && (await p.getAttribute("[data-jav-home-move]", "aria-disabled")) === "true",
  await text(),
);
await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
