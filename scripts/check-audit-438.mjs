// แก้บั๊กสีส้มห้าข้อของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 438 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ ตรวจเฉพาะฝั่งหน้าจอ ฝั่ง Rust ตรวจด้วยเทส Rust
//   ข้อ 16 คลังหนังอ่านไม่ได้ ฝั่ง Rust ส่ง loadWarning หน้าจอขึ้นแถบแดงไม่หายเอง (เทส Rust library/tests.rs broken_library_is_kept_and_warned)
//   ข้อ 22 ปุ่มยกเลิกเปิดซับรูปส่งไฟล์กับแทร็ก ไม่หยุดงานของหน้าอื่น (เทส Rust subtitle/imgstop_tests.rs)
//   ข้อ 21 คำอธิบายการ์ดความดังมาตรฐานบอกว่าวัดก่อนหนึ่งรอบ และบอกกรณียอดเสียงเกิน −1 dBTP (เทส Rust audio/encode/loud_tests.rs)
//   ข้อ 14 จดไฟล์ทำค้างของงานใส่ปกกับรวมไฟล์ ตรวจด้วยการอ่านซอร์ส Rust (ไฟดับจริงต้องลองบนคอม)
// ข้อ 27 พจนานุกรมอ่านไม่ได้ไม่เขียนทับ เป็นฝั่ง Rust ล้วน (เทส Rust ocr/userdict_tests.rs)
// node scripts/check-audit-438.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync } from "fs";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const WARN = "อ่านไฟล์คลังหนังไม่ได้ทั้งสองไฟล์ เก็บสำเนาไว้ที่ library.broken-1.json";

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((warn) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__calls = [];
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
  window.__fxOver.sub_images_cancel = new AF("a", "window.__calls.push(['sub_images_cancel', a]); return null;");
  window.__fxOver.get_library = new AF(
    "a",
    `const r = await window.__fxOverBase.get_library(a); return { ...r, loadWarning: ${JSON.stringify(warn)} };`,
  );
}, WARN);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1500);

// ---------------------------------------------------------------- ข้อ 16
const toast = await p.evaluate(() => [...document.querySelectorAll(".toasts > *")].map((x) => x.textContent));
check(
  "ข้อ 16 คลังเดิมอ่านไม่ได้ ขึ้นแถบ อ่านคลังหนังเดิมไม่ได้ พร้อมที่เก็บสำเนา",
  toast.some((t) => t.includes("อ่านคลังหนังเดิมไม่ได้") && t.includes("library.broken-1.json")),
  toast,
);
await p.waitForTimeout(6500);
const still = await p.evaluate(() =>
  [...document.querySelectorAll(".toasts > *")].some((x) => x.textContent.includes("อ่านคลังหนังเดิมไม่ได้")),
);
check("ข้อ 16 แถบแดงยังอยู่หลัง 8 วินาที (ผิดพลาดไม่หายเอง)", still, still);

// ---------------------------------------------------------------- ข้อ 22
const cancel = await p.evaluate(async () => {
  const { subApi } = await import("/src/lib/api/subs.ts");
  await subApi.cancelImages("D:\\หนัง\\A.mkv", 3);
  return window.__calls.filter((c) => c[0] === "sub_images_cancel").map((c) => c[1]);
});
check(
  "ข้อ 22 ยกเลิกเปิดซับรูปส่ง path กับ ff ของแทร็กนั้น",
  cancel.length === 1 && cancel[0]?.path === "D:\\หนัง\\A.mkv" && cancel[0]?.ff === 3,
  cancel,
);
// อ่านจากไฟล์บนดิสก์ (vite แปลง JSX แล้ว ข้อความในหน้าไม่ตรงซอร์ส)
const rd = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const src = {
  iv: rd("src/components/subviewer/ImageView.tsx"),
  oo: rd("src/pages/ocr/OcrOpening.tsx"),
  op: rd("src/pages/ocr/OcrPage.tsx"),
};
check("ข้อ 22 ตัวดูซับรูปส่งไฟล์กับแทร็กของตัวเอง", src.iv.includes("subApi.cancelImages(p.path, p.ff)"), null);
check(
  "ข้อ 22 หน้า OCR ส่งไฟล์กับแทร็กที่กำลังเปิดให้ปุ่มยกเลิก",
  src.oo.includes("subApi.cancelImages(p.path, p.ff)") &&
    src.op.includes("<OcrOpening percent={job.openPercent} path={path} ff={ff} />"),
  null,
);
check("ข้อ 22 ไม่มีที่ไหนเรียกยกเลิกแบบไม่บอกแทร็ก", !/cancelImages\(\)/.test(src.iv + src.oo), null);

// ---------------------------------------------------------------- ข้อ 21
const loud = await p.evaluate(async () => (await import("/src/lib/codecAdv.ts")).TIPS?.loud ?? null);
const w = loud?.w ?? "";
check("ข้อ 21 คำอธิบายบอกว่าวัดทั้งแทร็กก่อนหนึ่งรอบ แล้วปรับทั้งแทร็กเท่ากัน", w.includes("ก่อนหนึ่งรอบ") && w.includes("ทั้งแทร็กเท่ากัน"), w);
check("ข้อ 21 คำอธิบายบอกกรณียอดเสียงเกิน −1 dBTP ffmpeg ปรับตามช่วงแทน", w.includes("−1 dBTP") && w.includes("ปรับตามช่วง"), w);
check("ข้อ 21 ข้อเสียบอกว่าอ่านไฟล์เพิ่มอีกหนึ่งรอบ", JSON.stringify(loud?.o ?? []).includes("อ่านไฟล์เพิ่มอีกหนึ่งรอบ"), loud?.o);
check("ข้อ 21 ข้อความบนจอไม่ใช้ · คั่น", !w.includes("·"), w);

// ---------------------------------------------------------------- ข้อ 14 (อ่านซอร์ส Rust · ไฟดับจริงต้องลองบนคอม)
// งานห่อเป็น MKV ส่งออก MP4 และรวมไฟล์ ต้องจด .partial ลงทะเบียนไฟล์ทำค้างพร้อมชื่อจริง และติดว่าเสร็จก่อนย้ายเข้าชื่อจริง
// งานใส่ปกแบบไฟล์ใหม่แยกไป apply_new.rs ตอนแบ่ง apply.rs (BUGS ข้อ 456) ต่อกันตามลำดับที่ทำงาน · ชื่อตัวแปรในไฟล์ใหม่ไม่มี & (แก้ตัวตรวจตาม BUGS ข้อ 464)
for (const [name, f] of [
  ["ใส่ปก ห่อเป็น MKV ส่งออก MP4", ["src-tauri/src/cover/poster/apply_new.rs", "src-tauri/src/cover/poster/apply.rs"]],
  ["รวมไฟล์", ["src-tauri/src/merge/apply.rs"]],
]) {
  const t = f.map(rd).join("\n");
  const at = Math.max(
    t.indexOf("inflight::track(&partial, Some(&target)"),
    t.indexOf("inflight::track(partial, Some(target)"),
  );
  const ready = at < 0 ? -1 : t.slice(at).search(/\.ready\(\)/) + at; // ต่อท้ายด้วย ? หรือ .map_err ก็ได้
  const fin = t.indexOf("finish_output(", at);
  check(`ข้อ 14 ${name} จด .partial พร้อมชื่อจริงลงทะเบียนไฟล์ทำค้าง`, at > 0, at);
  check(`ข้อ 14 ${name} ติดว่าเสร็จก่อนย้ายเข้าชื่อจริง`, at > 0 && ready > at && fin > ready, { at, ready, fin });
}

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
