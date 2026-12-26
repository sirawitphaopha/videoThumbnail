// กล่องรายละเอียดไฟล์ในโปรแกรมจริง โค้ดที่แนบมาเปิดอ่านได้ใต้กติกาความปลอดภัยของตัวจริง (BUGS ข้อ 1246 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// ใช้: เปิดโปรแกรมด้วย scripts/dev-app.ps1 -Built -Front จากแท็บ Terminal ก่อน แล้ว node scripts/check-file-card-live.mjs [โฟลเดอร์เก็บภาพ]
// ระบบจำลองตรวจข้อนี้ไม่ได้ เพราะโหมดพัฒนาอ่านไฟล์จากเครื่องและไม่ใช้กติกาตัวจริง · กดดูอย่างเดียว ไม่เขียนไฟล์
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";

const c = await connect({ guard: false }),
  shots = process.argv[2];
let ok = 0,
  all = 0;
const check = (name, pass, why = "") => {
  all++;
  if (pass) ok++;
  console.log(`${pass ? "ผ่าน" : "ตก  "} ${name}${pass ? "" : `  ${JSON.stringify(why)}`}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** รอจนค่านี้มีของ ไม่เกินสิบวินาที */
async function until(js) {
  for (let i = 0; i < 50; i++) {
    const v = await c.evaluate(js);
    if (v) return v;
    await wait(200);
  }
  return null;
}
const press = (sel) => c.evaluate(`(document.querySelector(${JSON.stringify(sel)})?.click(), 1)`);
const shot = async (n) => shots && (await c.shot(join(shots, `กล่องไฟล์-ตัวจริง-${n}.png`)));

/** ค้นแล้วเปิดกล่อง ไปหัวข้อที่สั่ง */
async function open(path, tab) {
  await c.evaluate(`(() => {
    const i = document.querySelector(".tree-bar .search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(path.split("/").pop())});
    i.dispatchEvent(new Event("input", { bubbles: true }));
    return 1;
  })()`);
  await until(`document.querySelector('[data-tree-pane=a] [data-tree-row="${path}"]') && 1`);
  await press(`[data-tree-pane=a] [data-tree-row="${path}"]`);
  await until(`document.querySelector('[data-fcard="${path}"]') && 1`);
  await c.evaluate(
    `([...document.querySelectorAll(".fc-headtabs button")].find((b) => b.textContent.includes("${tab}")).click(), 1)`,
  );
  await wait(500);
}

try {
  await c.evaluate(
    `([...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า").click(), 1)`,
  );
  await until(`document.querySelector("[data-setnav=lines]") && 1`);
  await press("[data-setnav=lines]");
  await wait(400);
  await c.evaluate(
    `([...document.querySelectorAll("button")].find((b) => b.offsetWidth && b.textContent.trim() === "ผังไฟล์")?.click(), 1)`,
  );
  check("หน้าผังไฟล์ขึ้น", await until(`document.querySelector("[data-tree-pane=a] .ft-row") && 1`));
  const paddle = "src-tauri/src/ocr/paddle_dl.rs";
  await open(paddle, "ภาพรวม");
  await shot("ภาพรวม");
  const said = await c.evaluate(`document.querySelector("[data-fc-about]").innerText`);
  check("มีคำอธิบายแบบอ่านง่าย", said.includes("เก้าภาษา"), said);
  check(
    "ชื่อไฟล์ใช้ Roboto Mono ที่แนบมา",
    await c.evaluate(`[...document.fonts].some((f) => f.family.includes("Roboto Mono") && f.status === "loaded")`),
  );
  await open(paddle, "โค้ด");
  await until(`document.querySelector('[data-fc-code="${paddle}"]') && 1`);
  const first = await c.evaluate(
    `[...document.querySelectorAll(".fc-line[data-line] code")].slice(0, 30).map((e) => e.textContent).join("\\n")`,
  );
  const real = readFileSync(paddle, "utf8").replace(/\r\n/g, "\n").split("\n").slice(0, 30).join("\n");
  check("โค้ดที่แนบมาตรงกับไฟล์จริง สามสิบบรรทัดแรก", first === real, first.slice(0, 200));
  await shot("โค้ด");
  const pic = "src-tauri/icons/icon.png";
  await open(pic, "โค้ด");
  check("รูปที่แนบมาเปิดดูได้", (await until(`document.querySelector(".fc-pic")?.naturalWidth`)) > 0);
  await press("[data-fc-close]");
} catch (e) {
  check("ตัวตรวจทำงานจนจบ", false, String(e));
} finally {
  c.close?.();
}
console.log(`ผ่าน ${ok} จาก ${all}`);
process.exit(ok === all ? 0 : 1);
