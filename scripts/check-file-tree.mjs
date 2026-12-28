// ตัวตรวจหน้าผังไฟล์ในหัวข้อบรรทัดโค้ด (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md)
// ใช้: node scripts/check-file-tree.mjs · เปิดในหน้าจำลองของโปรแกรม ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิดเองแล้วปิดตอนจบ
//   UI_PORT=<พอร์ต> ใช้เซิร์ฟเวอร์ของสำเนาอื่น · SHOTS=<โฟลเดอร์> เก็บภาพไว้ดู
// ข้อมูลเทียบกับ git ตรง ๆ อยู่ check-file-tree/data.mjs · ผังกับการกด tree.mjs · ธีม 22 แบบ themes.mjs · ทุกธีมทุกโทนทุกขนาดจอทุกสถานะ angles.mjs · แถบเวลา รายละเอียด และหน้าขอบคุณ extras.mjs · กล่องรายละเอียดไฟล์ card.mjs ช่องโค้ดในกล่อง card-code.mjs
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import "./lib/browsers.mjs";
import { startVite } from "./check-line-files/vite.mjs";
import { angleChecks } from "./check-file-tree/angles.mjs";
import { cardChecks } from "./check-file-tree/card.mjs";
import { codeChecks } from "./check-file-tree/card-code.mjs";
import { dataChecks } from "./check-file-tree/data.mjs";
import { extraChecks } from "./check-file-tree/extras.mjs";
import { themeChecks } from "./check-file-tree/themes.mjs";
import { treeChecks } from "./check-file-tree/tree.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = `http://127.0.0.1:${process.env.UI_PORT ?? 1420}/docs/mockups/`,
  APP = `${BASE}theme-live-app.html`;
let ok = 0,
  all = 0;
const check = (name, pass, why = "") => {
  all++;
  if (pass) ok++;
  console.log(
    `${pass ? "ผ่าน" : "ตก  "} ${name}${pass ? "" : `  ${typeof why === "string" ? why : JSON.stringify(why)}`}`,
  );
};
const read = (f) => JSON.parse(readFileSync(join(ROOT, "src/generated", f), "utf8")),
  json = read("fileTree.json");
const ctx = { ROOT, BASE, APP, check, json, cards: read("fileCards.json"), shots: process.env.SHOTS };

dataChecks(ctx);
const stop = await startVite(APP);
const { chromium } = await import("playwright");
const b = await chromium.launch();
const errs = [];
/** เปิดหน้าผังไฟล์ · saved ค่าที่จำไว้ ไม่ส่งคือเปิดครั้งแรก */
ctx.open = async (width, height, { saved, tone, icons } = {}) => {
  const c = await b.newContext({ viewport: { width, height }, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await c.newPage();
  p.on("pageerror", (e) => errs.push(e.message.slice(0, 160)));
  if (icons) await p.addInitScript((s) => localStorage.setItem("ms.iconSet", s), icons);
  await p.addInitScript((s) => {
    if (localStorage.getItem("lines-side")) return;
    localStorage.setItem("lines-side", "tree");
    if (s) localStorage.setItem("files-tree", JSON.stringify(s));
  }, saved);
  await p.goto(APP);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(1500);
  if (tone) await p.evaluate((t) => window.__applyTone(t), tone);
  await ctx.show(p);
  return p;
};
ctx.show = async (p) => {
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
      .click(),
  );
  await p.click("[data-setnav=lines]");
  await p.waitForSelector("[data-tree-pane=a] .ft-row", { timeout: 60000 });
  await p.waitForTimeout(400);
};
ctx.shot = async (p, name) => {
  if (ctx.shots) await p.screenshot({ path: join(ctx.shots, `file-tree-${name}.png`) });
};
ctx.browser = b;
try {
  // แต่ละส่วนเปิดหน้าของตัวเอง รันพร้อมกันได้ · ใส่ชื่อส่วนต่อท้ายคำสั่งเพื่อรันเฉพาะส่วนนั้น
  const parts = {
      tree: treeChecks,
      extras: extraChecks,
      themes: themeChecks,
      angles: angleChecks,
      card: cardChecks,
      code: codeChecks,
    },
    want = process.argv.slice(2);
  const go = ([k, run]) => (!want.length || want.includes(k) ? run(ctx) : null);
  // แท็บโค้ดจับเวลาวาด รันคนเดียวหลังส่วนอื่น ไม่งั้นได้เวลาที่เครื่องแย่งกัน (BUGS ข้อ 1298.10)
  const { code, ...rest } = parts;
  await Promise.all(Object.entries(rest).map(go));
  await go(["code", code]);
  check("ไม่มีข้อผิดพลาดในหน้าตลอดการตรวจ", !errs.length, errs.slice(0, 3).join(" | "));
} catch (e) {
  check("ตัวตรวจทำงานจนจบ", false, e.stack?.split("\n").slice(0, 4).join(" ") ?? String(e));
} finally {
  await b.close();
  stop();
}
console.log(`ผ่าน ${ok} จาก ${all}`);
process.exit(ok === all ? 0 : 1);
