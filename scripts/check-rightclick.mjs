// ตัวตรวจคลิกขวาทั้งโปรแกรม (BUGS ข้อ 203.50 203.52) · ระบบจำลอง เบราว์เซอร์ไม่มีหน้าต่าง · ต้องมี vite พอร์ต 1420 · PLAYWRIGHT_BROWSERS_PATH=0
// ① คลิกขวาทีเดียวขึ้นเมนู ② คลิกขวาค้างเกิน 450 มิลลิวินาทีแล้วปล่อยไม่ขึ้นเมนู ③ ลากด้วยคลิกขวาแล้วปล่อยไม่ขึ้นเมนู
// ④ ภาพเต็มจอ ลากด้วยคลิกขวาภาพไม่ขยับ ⑤ ลากด้วยคลิกซ้ายภาพเลื่อนตาม · ลองทั้งหน้าชั้นวางและหน้าคลังภาพ
import { chromium } from "playwright";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? "  · " + info : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
await p.waitForSelector("aside button", { timeout: 15000 });
await sleep(1500);
if (process.env.NO_GUARD)
  await p.evaluate(() => {
    window.__noRightGuard = true;
  }); // พิสูจน์แดง
const menuOpen = () => p.evaluate(() => !!document.querySelector(".mm[role=menu]"));
const closeMenu = async () => {
  if (await menuOpen()) {
    await p.keyboard.press("Escape");
    await sleep(250);
  }
};
const center = async (sel) => {
  const r = await p.$eval(sel, (e) => {
    const b = e.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  return r;
};
async function trio(page, sel) {
  const c = await center(sel);
  await p.mouse.move(c.x, c.y);
  await p.mouse.down({ button: "right" });
  await sleep(60);
  await p.mouse.up({ button: "right" });
  await sleep(350);
  check(`① ${page} คลิกขวาทีเดียวขึ้นเมนู`, await menuOpen());
  await closeMenu();
  await p.mouse.move(c.x, c.y);
  await p.mouse.down({ button: "right" });
  await sleep(700);
  await p.mouse.up({ button: "right" });
  await sleep(350);
  check(`② ${page} คลิกขวาค้างแล้วปล่อยไม่ขึ้นเมนู`, !(await menuOpen()));
  await closeMenu();
  await p.mouse.move(c.x, c.y);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(c.x + 40, c.y + 10, { steps: 4 });
  await p.mouse.up({ button: "right" });
  await sleep(350);
  check(`③ ${page} ลากด้วยคลิกขวาแล้วปล่อยไม่ขึ้นเมนู`, !(await menuOpen()));
  await closeMenu();
}
// หน้าชั้นวาง
await trio("ชั้นวาง", "[data-mid]");
// หน้าคลังภาพ ใส่หัวใจหนึ่งภาพให้มีช่องภาพ
await p.evaluate(async () => {
  const inv = window.__TAURI_INTERNALS__.invoke;
  const lib = await inv("get_library");
  const m = lib.movies.find((x) => !x.missing);
  await inv("set_frame_like", { id: m.id, n: 120, ms: 5005, on: true });
});
await p.evaluate(() =>
  [...document.querySelectorAll("aside button")].find((x) => x.textContent.includes("คลังภาพ"))?.click(),
);
await p.waitForSelector("[data-gal-cell] img", { timeout: 8000 });
await sleep(400);
await trio("คลังภาพ", "[data-gal-cell] .gimg");
// ภาพเต็มจอ
await p.click("[data-gal-cell] .gimg");
await p.waitForSelector(".ivw-btn", { timeout: 5000 });
await sleep(600);
const tf = () =>
  p.evaluate(() => {
    const i = [...document.querySelectorAll("img")].filter((x) => getComputedStyle(x).transform !== "none").pop();
    return i ? getComputedStyle(i).transform : "";
  });
await p.mouse.wheel(0, -400);
await sleep(400); // ขยายก่อน ภาพพอดีจออาจลากไม่ได้
const t0 = await tf();
await p.mouse.move(640, 380);
await p.mouse.down({ button: "right" });
await p.mouse.move(520, 300, { steps: 6 });
await p.mouse.up({ button: "right" });
await sleep(300);
const t1 = await tf();
check("④ ภาพเต็มจอ ลากด้วยคลิกขวาภาพไม่ขยับ", t0 === t1, `${t0} → ${t1}`);
check("④ ภาพเต็มจอ ลากด้วยคลิกขวาแล้วปล่อยไม่ขึ้นเมนู", !(await menuOpen()));
await closeMenu();
await p.mouse.move(640, 380);
await p.mouse.down({ button: "left" });
await p.mouse.move(520, 300, { steps: 6 });
await p.mouse.up({ button: "left" });
await sleep(300);
const t2 = await tf();
const still = await p.evaluate(() => !!document.querySelector(".ivw-btn"));
check("⑤ ลากด้วยคลิกซ้ายแล้วตัวดูรูปยังเปิดอยู่", still);
check("⑤ ภาพเต็มจอ ลากด้วยคลิกซ้ายภาพเลื่อนตาม", !!t2 && !!t1 && t2 !== t1, `${t1} → ${t2}`);
// เมนูพื้นฐานของเบราว์เซอร์ไม่ขึ้นทั้งโปรแกรม ทั้งรูป ตัวหนังสือ ช่องพิมพ์ (BUGS ข้อ 203.78) · คลิกขวาที่ส่งถึงหน้าต้องถูกกันค่าตั้งต้นทุกชิ้น
await p.keyboard.press("Escape");
await p.waitForTimeout(300);
const nat = await p.evaluate(() =>
  ["img", "h3, .lbl, b", "input, textarea", "aside", "main"].map((q) => {
    const el = document.querySelector(q) ?? document.body;
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    el.dispatchEvent(ev);
    return [q, ev.defaultPrevented];
  }),
);
check(
  "203.78 คลิกขวาที่รูป ตัวหนังสือ ช่องพิมพ์ แถบเมนู เนื้อหน้า เมนูพื้นฐานของเบราว์เซอร์ไม่ขึ้น",
  nat.every(([, d]) => d),
  JSON.stringify(nat),
);
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
