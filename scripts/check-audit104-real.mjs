// ตัวตรวจ AUDIT ข้อ 104 ในโปรแกรมจริง หน้าเทียบสองไฟล์ตอนกำลังอ่านมีปุ่มหยุด และกดกลับแล้ว ffmpeg ที่อ่านอยู่หยุดจริง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน (ใช้ทางลัด __cmpPick ของรุ่นทดสอบ) แล้ว node scripts/check-audit104-real.mjs
// คัดลอก D:\dev\tmp\ชั้นเทสไฟล์ค้าง\เพลงยาว.wav (เสียงชมพู 40 นาที) เป็นชื่อใหม่ทุกรอบ ให้ต้องอ่านใหม่จริง แล้วลบตอนจบ · คืนรายการเปิดล่าสุดเดิม
import { existsSync, copyFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:\\dev\\tmp\\ชั้นเทสไฟล์ค้าง\\เพลงยาว.wav";
if (!existsSync(SRC)) {
  console.log("ยังไม่มีไฟล์ " + SRC);
  process.exit(2);
}
const stamp = Date.now(),
  A = `D:\\dev\\tmp\\ชั้นเทสไฟล์ค้าง\\เทียบ ก ${stamp}.wav`,
  B = `D:\\dev\\tmp\\ชั้นเทสไฟล์ค้าง\\เทียบ ข ${stamp}.wav`;
copyFileSync(SRC, A);
copyFileSync(SRC, B);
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
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return Date.now() - t;
    await sleep(150);
  }
  return -1;
};
const ffCount = () =>
  Number(
    spawnSync(
      "powershell",
      ["-NoProfile", "-Command", "(Get-Process ffmpeg -ErrorAction SilentlyContinue | Measure-Object).Count"],
      { encoding: "utf8" },
    ).stdout.trim() || 0,
  );
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
try {
  const nameA = A.split("\\").pop();
  await c.evaluate(
    `localStorage.setItem("graph-recent", ${JSON.stringify(JSON.stringify([{ path: A, name: nameA, size: 1, duration: 2400, audioOnly: true, layout: "stereo", at: Date.now() }]))}); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง")
      ?.click(),
  );
  await sleep(600);
  if (!(await ev(() => !!document.querySelector("[data-graphrecent]")))) await c.click("[data-graphhome]");
  await waitFor((n) => !!document.querySelector(`[data-graphrecentpick="${n}"]`), 10000, nameA);
  await c.click(`[data-graphrecentpick="${nameA}"]`);
  const ready = await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 300000);
  check("เตรียม เปิดเพลงยาว 40 นาทีในหน้ากราฟจนอ่านเสร็จ", ready >= 0, `${ready} ms`);
  const ff0 = ffCount();
  await c.evaluate(`window.__cmpPick = ${JSON.stringify(B)}; true`);
  await ev(() =>
    [...document.querySelectorAll("button")].find((b) => (b.title ?? "").startsWith("เลือกไฟล์อื่นมาเทียบ"))?.click(),
  );
  const stopBtn = await waitFor(() => !!document.querySelector("[data-cmpstop]"), 20000);
  await sleep(800);
  const ff1 = ffCount();
  check(
    "AUDIT 104 หน้าเทียบตอนกำลังอ่านไฟล์ที่สองมีปุ่มหยุด",
    stopBtn >= 0,
    `${stopBtn} ms ffmpeg ก่อนเทียบ ${ff0} ระหว่างอ่าน ${ff1}`,
  );
  await c.click("[data-cmpback]");
  let ff2 = ff1;
  for (let i = 0; i < 20 && ff2 > ff0; i++) {
    await sleep(250);
    ff2 = ffCount();
  }
  check(
    "AUDIT 104 กดกลับระหว่างยังอ่านไม่จบ ffmpeg ที่อ่านไฟล์ที่สองหยุดภายใน 5 วินาที",
    ff1 > ff0 && ff2 <= ff0,
    `ระหว่างอ่าน ${ff1} หลังกดกลับ ${ff2}`,
  );
} finally {
  await c.evaluate(
    `delete window.__cmpPick; ${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; true`,
  );
  await sleep(1500);
  for (const f of [A, B]) {
    try {
      rmSync(f, { force: true });
    } catch (e) {
      console.log("   ลบสำเนาไม่ได้ " + String(e).slice(0, 80));
    }
  }
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
