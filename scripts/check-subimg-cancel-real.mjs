// ตัวตรวจยกเลิกการเปิดซับรูปจากหนังยาวในโปรแกรมจริง (BUGS ข้อ 162.8)
// ใช้: เปิดโปรแกรม (dev-app.ps1 หรือ -Built ใช้ __subOpen ที่มีทั้งสองแบบ) แล้ว node scripts/check-subimg-cancel-real.mjs
// หนังทดสอบ D:\dev\tmp\ชั้นเทสซับรูปยาว\ซับรูปยาว (2025).mkv หนังสังเคราะห์ 20 นาทีที่ใส่ซับไทย PGS ทดสอบ (th.sup 17 ภาพ)
// ภาพที่ถอดแล้วโปรแกรมจำไว้ตามที่อยู่ไฟล์ เปิดซ้ำเสร็จทันทีจนไม่มีจังหวะยกเลิก จึงคัดลอกเป็นชื่อใหม่ทุกรอบแล้วลบตอนจบ
import { existsSync, copyFileSync, rmSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:\\dev\\tmp\\ชั้นเทสซับรูปยาว\\ซับรูปยาว (2025).mkv";
if (!existsSync(SRC)) {
  console.log("ยังไม่มีไฟล์ " + SRC);
  process.exit(2);
}
const M = `D:\\dev\\tmp\\ชั้นเทสซับรูปยาว\\ยกเลิก ${Date.now()}.mkv`;
copyFileSync(SRC, M);
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (js, ms) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js).catch(() => false)) return Date.now() - t;
    await sleep(100);
  }
  return -1;
};
try {
  await q(
    `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ซับไตเติล")?.click(); return 1;`,
  );
  await sleep(800);
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(M)}); return 1;`);
  const prog = await waitFor("return !!document.querySelector('[data-simg-cancel]');", 60000);
  check("162.8 เปิดซับรูปจากหนังยาวขึ้นแถบความคืบหน้าพร้อมปุ่มยกเลิก", prog >= 0, `${prog} ms`);
  if (prog >= 0) await c.click("[data-simg-cancel]").catch(() => {});
  const t = await waitFor(
    "return !!document.querySelector('[data-simg-cancelled]') && !document.querySelector('[data-simg-cancel]');",
    15000,
  );
  const msg = await q("return document.querySelector('[data-simg-cancelled]')?.innerText.replace(/\\s+/g, ' ') ?? '';");
  check(
    "162.8 กดยกเลิกแล้วหยุดภายในไม่กี่วินาที ขึ้นว่ายกเลิกการเปิดซับรูปแล้ว",
    t >= 0 && t < 8000 && /ยกเลิก/.test(msg),
    `${t} ms · ${msg.slice(0, 120)}`,
  );
  // เปิดใหม่ต้องอ่านครบ ไม่ใช้ผลครึ่งทางที่ค้าง
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(M)}); return 1;`);
  const full = await waitFor(
    "return / จาก [0-9,]+ ภาพ/.test(document.querySelector('[data-simg-count]')?.textContent ?? '');",
    240000,
  );
  const n = Number(
    ((await q("return document.querySelector('[data-simg-count]')?.textContent ?? '';")).match(/จาก ([0-9,]+) ภาพ/) ?? [
      0,
      "0",
    ])[1].replace(/,/g, ""),
  );
  const cancelled = await q("return !!document.querySelector('[data-simg-cancelled]');");
  check(
    "162.8 เปิดซ้ำหลังยกเลิกอ่านจนจบ ได้ภาพซับครบ 17 ภาพ ไม่ค้างที่ยกเลิก",
    full >= 0 && !cancelled && n === 17,
    `${full} ms ภาพ ${n}`,
  );
} finally {
  await q("window.__subClear(); return 1;").catch(() => {});
  await sleep(1000);
  try {
    rmSync(M, { force: true });
  } catch (e) {
    console.log("   ลบสำเนาไม่ได้ " + String(e).slice(0, 80));
  }
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
