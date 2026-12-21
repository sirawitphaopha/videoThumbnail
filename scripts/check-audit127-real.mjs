// ตัวตรวจ AUDIT ข้อ 127 ในโปรแกรมจริง ค่า hash ที่เริ่มจากอีกหน้า หน้า MediaInfo ที่เปิดค้างรู้ตอนกลับมา ขึ้นแถบเหลืองบอกว่ามีงานอยู่ ไม่ขึ้นแถบแดง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน (ใช้ทางลัด __miOpen) แล้ว node scripts/check-audit127-real.mjs
// ไฟล์ใหญ่ D:\dev\tmp\ชั้นเทสแรม\เสียง 7.1.flac (571 MB) · งานจากอีกหน้าเรียก hash_file ตรงแบบที่ชั้นวางเรียก · อ่านอย่างเดียว
import { existsSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const BIG = "D:\\dev\\tmp\\ชั้นเทสแรม\\เสียง 7.1.flac";
if (!existsSync(BIG)) {
  console.log("ยังไม่มีไฟล์ " + BIG);
  process.exit(2);
}
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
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
const waitFor = async (f, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f).catch(() => false)) return Date.now() - t;
    await sleep(150);
  }
  return -1;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );

await nav("MediaInfo");
await sleep(600);
await c.evaluate(`window.__miOpen(${JSON.stringify(BIG)}); true`);
check(
  "เตรียม เปิดไฟล์ใหญ่ในหน้า MediaInfo มีการ์ดค่า hash",
  (await waitFor(() => !!document.querySelector("[data-hash]"), 30000)) >= 0,
);
await nav("ชั้นวางหนัง");
await sleep(500);
// งานจากอีกหน้า (แบบที่ชั้นวางเริ่ม) ไม่รอผล
await c.evaluate(
  `window.__hashOther = null; window.__TAURI_INTERNALS__.invoke("hash_file", { path: ${JSON.stringify(BIG)}, algos: ["md5", "sha1", "sha256", "sha512", "crc32"] }).then((r) => { window.__hashOther = r ? "done" : "null"; }, (e) => { window.__hashOther = "err " + String(e); }); true`,
);
await sleep(400);
await nav("MediaInfo");
const t = await waitFor(() => !!document.querySelector("[data-hash-elsewhere]"), 5000);
const st = await ev(() => ({
  warn: document.querySelector("[data-hash-elsewhere]")?.innerText.replace(/\s+/g, " ").slice(0, 120) ?? "",
  bad: [...document.querySelectorAll("[data-hash] .stat.bad")].map((x) => x.innerText.slice(0, 80)),
  btn: document.querySelector("[data-hash-redo]")?.className ?? "",
}));
check("AUDIT 127 กลับหน้า MediaInfo ระหว่างงานจากอีกหน้ายังวิ่ง ขึ้นแถบเหลืองบอกว่ามีงานอยู่", t >= 0, `${t} ms ${st.warn}`);
// กดคำนวณระหว่างนั้น ต้องไม่ขึ้นแถบแดง
if (await ev(() => !!document.querySelector("[data-hash-redo]"))) await c.click("[data-hash-redo]").catch(() => {});
await sleep(800);
const bad = await ev(() =>
  [...document.querySelectorAll("[data-hash] .stat.bad, .toast.bad")].map((x) =>
    x.innerText.replace(/\s+/g, " ").slice(0, 100),
  ),
);
check("AUDIT 127 กดคำนวณระหว่างงานจากอีกหน้า ไม่ขึ้นแถบแดง", bad.length === 0, JSON.stringify(bad));
// รอให้งานอีกหน้าจบ แถบเหลืองหาย
const done = await waitFor(
  () => window.__hashOther === "done" && !document.querySelector("[data-hash-elsewhere]"),
  120000,
);
check("AUDIT 127 งานจากอีกหน้าจบแล้วแถบเหลืองหาย", done >= 0, String(await c.evaluate("window.__hashOther")));
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
