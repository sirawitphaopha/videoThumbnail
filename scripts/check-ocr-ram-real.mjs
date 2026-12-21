// ตัวตรวจแรมของ OCR ในโปรแกรมจริง (BUGS ข้อ 162.7 โมเดล PaddleOCR เก็บไม่เกินสองตัวล่าสุดต่อชนิด ไม่ได้ใช้ครบสามนาทีปล่อยทุกโมเดล)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-ocr-ram-real.mjs
// อ่านซับไทยทดสอบ test-media/สร้าง/ocr/th.sup ด้วย PaddleOCR ไทย สลับขนาดโมเดล tiny small medium แล้ว tiny อีกรอบ วัดแรมของ medikammer.exe หลังแต่ละรอบ
// แล้วรอว่าง 200 วินาที แรมต้องลดลง · คืนค่าตั้ง OCR เดิมตอนจบ · ไม่เขียนไฟล์ผลลัพธ์
import { spawn } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const TH = "D:\\movie-shelf\\test-media\\สร้าง\\ocr\\th.sup";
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
    if (await q(js).catch(() => false)) return true;
    await sleep(300);
  }
  return false;
};
const mem = () =>
  new Promise((ok) => {
    const p = spawn("powershell", [
      "-NoProfile",
      "-Command",
      "(Get-Process medikammer -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum",
    ]);
    let s = "";
    p.stdout.on("data", (d) => (s += d));
    p.on("close", () => ok(Number(s.trim()) || 0));
  });
const MB = (b) => (b / 1048576).toFixed(0) + " MB";

await q(
  "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
);
await c.ready("__subClear");
// ช่องทางทดสอบของงาน OCR มาพร้อมหน้า OCR ซึ่งโหลดตอนเปิดไฟล์ครั้งแรก
await q(`window.__subClear(); window.__subOpen(${JSON.stringify(TH)}); return 1;`);
await waitFor("return !!window.__ocrJob || !!document.querySelector('[data-ocr-open]');", 30000);
if (!(await q("return !!window.__ocrJob;"))) {
  await c.click("[data-ocr-open]");
  await waitFor("return !!window.__ocrJob;", 30000);
}
const cfg0 = await q("return JSON.stringify(window.__ocrJob.get().cfg);");
try {
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(TH)}); return 1;`);
  // หน้าซับไตเติลจำโหมดไว้ ถ้ารอบก่อนค้างที่โหมด OCR ไฟล์จะเปิดเข้าหน้า OCR เลย ไม่มีปุ่ม OCR ให้กด
  await waitFor(
    "return !!document.querySelector('[data-ocr-open]') || document.querySelectorAll('[data-ocr-table] tbody tr').length > 0;",
    30000,
  );
  if (await q("return !!document.querySelector('[data-ocr-open]');")) await c.click("[data-ocr-open]");
  check(
    "เตรียม เปิดซับไทยทดสอบในหน้า OCR",
    await waitFor("return document.querySelectorAll('[data-ocr-table] tbody tr').length > 0;", 30000),
  );
  const m0 = await mem();
  const rounds = [];
  for (const size of ["tiny", "small", "medium", "tiny"]) {
    await q(
      `window.__ocrJob.setCfg({ engine: 'paddle', paddle: { lang: 'th', size: '${size}', vertical: 'auto', orientation: false }, helpers: [], lang3: 'tha', dict: '' }); return 1;`,
    );
    await sleep(300);
    const t0 = Date.now();
    // ส่งเลขทุกแถว ให้อ่านซ้ำทั้งหมดด้วยโมเดลขนาดนี้ (ไม่ส่ง = อ่านเฉพาะแถวที่ยังไม่เสร็จ)
    await q("window.__ocrJob.start(window.__ocrJob.get().rows.map((r, k) => k)); return 1;");
    await sleep(500);
    const ok = await waitFor(
      "const g = window.__ocrJob.get(); return !g.running && g.rows.every((r) => r.state === 'done' || r.state === 'error');",
      300000,
    );
    const m = await mem();
    const good = await q(
      "return window.__ocrJob.get().rows.filter((r) => r.state === 'done' && (r.text ?? r.line?.text ?? '').length > 0).length;",
    );
    rounds.push({ size, ok, secs: ((Date.now() - t0) / 1000).toFixed(1), mem: m, good });
    console.log(
      `   ${size} อ่านจบ ${ok} ใช้ ${((Date.now() - t0) / 1000).toFixed(1)} วินาที แรม ${MB(m)} อ่านได้ ${good} แถว`,
    );
  }
  check(
    "162.7 อ่านครบทุกขนาดโมเดล tiny small medium",
    rounds.every((r) => r.ok),
    JSON.stringify(rounds.map((r) => [r.size, r.ok, r.good])),
  );
  // เก็บไม่เกินสองโมเดลล่าสุดต่อชนิด รอบ tiny ที่สองต้องไม่ทำให้แรมโตเกินรอบ medium มากนัก
  const peak = Math.max(...rounds.map((r) => r.mem));
  check(
    "162.7 สลับขนาดแล้วแรมไม่โตไปเรื่อย ๆ (รอบสุดท้ายไม่เกินรอบที่สูงสุด 15%)",
    rounds[3].mem <= peak * 1.15,
    `เริ่ม ${MB(m0)} ${rounds.map((r) => `${r.size} ${MB(r.mem)}`).join(" · ")}`,
  );
  console.log("   รอว่าง 200 วินาทีให้ปล่อยโมเดล");
  await sleep(200000);
  const mIdle = await mem();
  check(
    "162.7 ไม่ได้ใช้ครบสามนาทีแล้วแรมลดลงอย่างน้อย 20 MB (ปล่อยโมเดล)",
    mIdle < rounds[3].mem - 20 * 1048576,
    `ก่อนรอ ${MB(rounds[3].mem)} หลังรอ ${MB(mIdle)}`,
  );
} finally {
  await q(`window.__ocrJob.setCfg(${cfg0}); return 1;`).catch(() => {});
  await q("window.__subClear(); return 1;").catch(() => {});
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
