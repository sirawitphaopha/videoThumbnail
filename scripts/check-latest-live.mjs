// ตัวตรวจหน้าดึงล่าสุดในโปรแกรมจริง (BUGS ข้อ 1053.1) JavBus ให้หนังคนละเรื่องใช้รหัสเดียวกันได้ การ์ดต้องขึ้นครบทุกเรื่อง ไม่มีคำเตือนชื่ออ้างอิงซ้ำ
// ต้องออกเน็ตได้ · โหลดหน้าใหม่หนึ่งครั้ง กลับหน้าเดิมตอนจบ · node scripts/check-latest-live.mjs
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect({ guard: false });
const NAV = `[...document.querySelectorAll("[data-navlist] button.nav")]`;
const MENU = `${NAV}.find((b) => b.querySelector(".navtxt")?.textContent.trim() === "ดึงล่าสุด")`;
const home = await c.evaluate(`${NAV}.findIndex((b) => b.classList.contains("on"))`);
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const twice = new Set();
c.on("Runtime.consoleAPICalled", (m) => {
  const t = m.args.map((a) => a.value ?? "").join(" ");
  if (m.type === "error" && t.includes("same key")) twice.add(t.split(" ").at(-1));
});
await c.send("Runtime.enable");
await sleep(300);
await c.send("Page.reload", { ignoreCache: true });
twice.clear(); // ตอนเริ่มฟัง โปรแกรมส่งคำเตือนเก่าของหน้าก่อนโหลดใหม่มาด้วย ไม่นับ
await sleep(2000);
for (let i = 0; i < 50 && !(await c.evaluate(`!!${MENU}`).catch(() => 0)); i++) await sleep(200);
await c.evaluate(`${MENU}.click()`);
for (let i = 0; i < 100 && !(await c.evaluate(`document.querySelectorAll(".jl-grid > *").length > 1`)); i++)
  await sleep(200);
await sleep(1500);
const cards = await c.evaluate(`document.querySelectorAll(".jl-grid > *").length`);
const want = await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke("jav_latest", { page: 1 }).then((l) => [l.length, l.length - new Set(l.map((x) => x.code)).size])`,
);
check("การ์ดขึ้นครบทุกเรื่องที่เว็บให้มา", cards === want[0], { การ์ด: cards, เว็บให้: want[0], เรื่องที่รหัสซ้ำ: want[1] });
check("ไม่มีคำเตือนชื่ออ้างอิงซ้ำ", twice.size === 0, [...twice]);
if (!want[1]) console.log("⚠️ วันนี้เว็บไม่มีเรื่องที่รหัสซ้ำ ข้อสองยังพิสูจน์ไม่ได้");
await c.evaluate(`${NAV}[${Math.max(0, home)}].click()`);
c.close();
process.exit(bad ? 1 : 0);
