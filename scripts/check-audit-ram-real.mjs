// ตัวตรวจแรมตอนบันทึกรูปกราฟเสียงในโปรแกรมจริง (AUDIT ข้อ 108 113 · BUGS ข้อ 174)
// ใช้: เปิดโปรแกรม (dev-app.ps1 หรือ -Built) แล้ว node scripts/check-audit-ram-real.mjs
// เปิดไฟล์ D:\dev\tmp\ชั้นเทสแรม\เสียง 7.1.flac (เสียงชมพู 8 ช่อง 10 นาที สร้างด้วย ffmpeg) ผ่านรายการเปิดล่าสุดของหน้ากราฟ
// ตั้งบันทึกรูปไม่ถามที่เก็บชั่วคราว ลงโฟลเดอร์ทดสอบ แล้วคืนค่าตั้ง graphImg เดิมตอนจบ · วัดแรมของ medikammer.exe ทุก 150 ms ระหว่างบันทึก
import { existsSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสแรม",
  OUT = `${D}\\รูป`,
  F = `${D}\\เสียง 7.1.flac`;
if (!existsSync(F)) {
  console.log("ยังไม่มีไฟล์ " + F);
  process.exit(2);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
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
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
// ตัววัดแรม PowerShell แยกโปรเซส จดค่า WorkingSet สูงสุดของ medikammer.exe (หน้าต่างใหญ่สุดคือตัวโปรแกรม รวมทุกตัวที่ชื่อนี้)
const SAMPLE = `${D}\\ram.txt`;
const sampler = () => {
  try {
    rmSync(SAMPLE, { force: true });
  } catch {}
  return spawn(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `while ($true) { $m = (Get-Process medikammer -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum; Add-Content -Path '${SAMPLE}' -Value $m; Start-Sleep -Milliseconds 150 }`,
    ],
    { stdio: "ignore" },
  );
};
const peak = () => {
  try {
    return Math.max(
      ...readFileSync(SAMPLE, "utf8")
        .replace(/\r\n/g, "\n")
        .split(/\r?\n/)
        .map(Number)
        .filter((x) => x > 0),
    );
  } catch {
    return 0;
  }
};
const MB = (b) => (b / 1048576).toFixed(0) + " MB";
const saveOnce = async () => {
  const before0 = new Set(readdirSync(OUT)),
    n0 = before0.size;
  const base =
    (await ev(() => 0),
    Number(
      await new Promise((ok) => {
        const p = spawn("powershell", [
          "-NoProfile",
          "-Command",
          "(Get-Process medikammer -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum",
        ]);
        let s = "";
        p.stdout.on("data", (d) => (s += d));
        p.on("close", () => ok(s.trim()));
      }),
    ));
  const sp = sampler();
  await sleep(400);
  const t0 = Date.now();
  await c.click("[data-graphsave]");
  const done = await waitFor((n0) => !document.querySelector("[data-graphsave][aria-busy]") && true, 120000, n0);
  for (let i = 0; i < 100 && readdirSync(OUT).length <= n0; i++) await sleep(300);
  await sleep(600);
  sp.kill();
  const files = readdirSync(OUT);
  return {
    done,
    secs: (Date.now() - t0) / 1000,
    base,
    peak: peak(),
    added: files.length - n0,
    file: files.find((f) => !before0.has(f)),
  };
};

const before = (await inv("get_settings")).settings;
const gi0 = before.graphImg;
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
try {
  await inv("set_settings", {
    patch: { graphImg: { ...gi0, width: 8192, format: "png", bits: 8, ask: false, dirMode: "folder", dir: OUT } },
  });
  await c.evaluate(
    `localStorage.setItem("graph-recent", JSON.stringify([{ path: ${JSON.stringify(F)}, name: "เสียง 7.1.flac", size: 571313019, duration: 600, audioOnly: true, layout: "7.1", at: Date.now() }])); localStorage.removeItem("graph-prefs"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await nav("กราฟเสียง");
  await sleep(800);
  await c.click('[data-graphrecentpick="เสียง 7.1.flac"]');
  const ready = await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 180000);
  check("เตรียม เปิดไฟล์ 7.1 ในหน้ากราฟเสียงจนพร้อมบันทึก", ready);
  const r1 = await saveOnce();
  console.log(
    `   บันทึกรูปคลื่นกว้าง 8,192 จุด แรมก่อน ${MB(r1.base)} สูงสุด ${MB(r1.peak)} เพิ่ม ${MB(r1.peak - r1.base)} ใช้ ${r1.secs.toFixed(1)} วินาที ไฟล์ ${r1.file}`,
  );
  check(
    "AUDIT 108 บันทึกรูปคลื่นกว้าง 8,192 จุดของไฟล์ 7.1 ได้ไฟล์ (แรมรวมการวาดและเข้ารหัสภาพ จดไว้)",
    r1.added === 1,
    MB(r1.peak - r1.base),
  );
  // ตัวแก้ของข้อ 108 คือ graph_window ไม่จองภาพความถี่ตอนบันทึกรูปคลื่น (nospec) เทียบแรมสองแบบตรง ๆ
  const win = async (nospec) => {
    rmSync(SAMPLE, { force: true });
    const base = Number(
      await new Promise((ok) => {
        const p = spawn("powershell", [
          "-NoProfile",
          "-Command",
          "(Get-Process medikammer | Measure-Object WorkingSet64 -Sum).Sum",
        ]);
        let s = "";
        p.stdout.on("data", (d) => (s += d));
        p.on("close", () => ok(s.trim()));
      }),
    );
    const sp = sampler();
    await sleep(400);
    await c.evaluate(
      `window.__TAURI_INTERNALS__.invoke("graph_window", { req: { path: ${JSON.stringify(F)}, track: 0, t0: 0, t1: 600, cols: 8192, bins: 512, log: false, full: true, nospec: ${nospec} } }).then(() => 1, () => 0)`,
    );
    await sleep(600);
    sp.kill();
    await sleep(2000);
    return peak() - base;
  };
  const withSpec = await win(false),
    noSpec = await win(true);
  check(
    "AUDIT 108 graph_window ตอนบันทึกรูปคลื่นไม่จองภาพความถี่ แรมเพิ่มน้อยกว่าแบบจองชัดเจน",
    noSpec < 30 * 1048576 && withSpec > noSpec + 100 * 1048576,
    `จองภาพความถี่ ${MB(withSpec)} ไม่จอง ${MB(noSpec)}`,
  );
  await inv("set_settings", {
    patch: { graphImg: { ...gi0, width: 8192, format: "tiff", bits: 16, ask: false, dirMode: "folder", dir: OUT } },
  });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await nav("กราฟเสียง");
  await sleep(800);
  await c.click('[data-graphrecentpick="เสียง 7.1.flac"]');
  await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 180000);
  const r2 = await saveOnce();
  console.log(
    `   บันทึก TIFF 16 บิตกว้าง 8,192 จุด แรมก่อน ${MB(r2.base)} สูงสุด ${MB(r2.peak)} เพิ่ม ${MB(r2.peak - r2.base)} ใช้ ${r2.secs.toFixed(1)} วินาที ไฟล์ ${r2.file}`,
  );
  check(
    "AUDIT 113 บันทึก TIFF 16 บิตกว้าง 8,192 จุดได้ไฟล์ (ข้อนี้แก้เป็นคำเตือนในหน้าตั้งค่า จดแรมที่ใช้จริงไว้)",
    r2.added === 1,
    MB(r2.peak - r2.base),
  );
  check(
    "174.12 บันทึก TIFF 16 บิตกว้าง 8,192 จุด เขียนทีละแถบลงไฟล์ตรง แรมเพิ่มไม่เกิน 250 MB (เดิม 937 MB)",
    r2.added === 1 && r2.peak - r2.base < 250 * 1048576,
    MB(r2.peak - r2.base),
  );
  // BUGS ข้อ 174.12 PNG 16 บิตกว้าง 8,192 จุด เดิมถอดทั้งรูป แปลงเป็นก้อน 16 บิต แล้วคัดลอกอีกสองรอบ ตอนนี้อ่านเขียนทีละแถว
  await inv("set_settings", {
    patch: { graphImg: { ...gi0, width: 8192, format: "png", bits: 16, ask: false, dirMode: "folder", dir: OUT } },
  });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await nav("กราฟเสียง");
  await sleep(800);
  await c.click('[data-graphrecentpick="เสียง 7.1.flac"]');
  await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 180000);
  const r3 = await saveOnce();
  console.log(
    `   บันทึก PNG 16 บิตกว้าง 8,192 จุด แรมก่อน ${MB(r3.base)} สูงสุด ${MB(r3.peak)} เพิ่ม ${MB(r3.peak - r3.base)} ใช้ ${r3.secs.toFixed(1)} วินาที ไฟล์ ${r3.file}`,
  );
  check(
    "174.12 บันทึก PNG 16 บิตกว้าง 8,192 จุดได้ไฟล์ แรมเพิ่มไม่เกิน 250 MB",
    r3.added === 1 && r3.peak - r3.base < 250 * 1048576,
    MB(r3.peak - r3.base),
  );
  check(
    "174.12 บันทึกรูปคลื่น PNG 8 บิตกว้าง 8,192 จุด แรมเพิ่มไม่เกิน 200 MB (เดิม 379 MB)",
    r1.peak - r1.base < 200 * 1048576,
    MB(r1.peak - r1.base),
  );
} finally {
  await inv("set_settings", { patch: { graphImg: gi0 } });
  await c.evaluate(
    `${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; location.reload(); true`,
  );
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
