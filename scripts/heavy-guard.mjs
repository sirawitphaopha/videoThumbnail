#!/usr/bin/env node
// ตัวคุมงานหนัก กันคอมค้าง (BUGS ข้อ 203.7 · พี่กันสั่ง "ไปหาวิธีจััดการไม่ให้มันเกิดขึ้นอีก")
// เครื่องพี่กันแรม 8 GB · 5 ธ.ค. 2569 cargo test ซ้อนกับสคริปต์ที่โหลดไฟล์ 793 MB แรมว่างเหลือราว 1 GB เครื่องค้างทั้งเครื่อง
// ใช้: node scripts/heavy-guard.mjs [--min-start 1000] [--kill-below 400] [--disk-idle 5] [--pages 2500] -- <คำสั่ง> [อาร์กิวเมนต์...]
//   คำสั่ง cargo กับ npm run tauri รันผ่าน powershell ที่เรียก dev.ps1 ให้เอง (8 เธรด ความสำคัญต่ำสุด)
//   จำนวนงานคอมไพล์ตามแรมว่างตอนเริ่ม (ข้อ 203.10) ว่าง 3 GB ขึ้นไป 4 งาน · 2 GB ขึ้นไป 3 งาน · น้อยกว่านั้น 2 งาน ส่งผ่าน MS_JOBS ให้ dev.ps1
//   เกณฑ์เริ่มต่ำ เพราะเครื่องพี่กันตอนว่างก็เหลือแรมราว 1.6 GB (โครมกินไว้) ตัวบอกว่าคอมจะค้างจริงคือการย้ายแรมลงดิสก์กับดิสก์ไม่ว่าง จึงใช้สองตัวนั้นเป็นตัวหยุดหลัก
// ① แรมว่างไม่ถึง --min-start MB ไม่เริ่ม บอกโปรแกรมที่กินแรมมากสุด
// ② มีงานที่ตัวคุมนี้เปิดค้างอยู่ (ไฟล์ล็อก) ไม่เริ่มซ้อน
// ③ ระหว่างรัน แรมว่างต่ำกว่า --kill-below MB ติดกันสองรอบ (รอบละ 1.5 วินาที) หยุดงานของตัวเองทั้งชุด (taskkill /T) ไม่แตะโปรเซสอื่น
// ④ ดิสก์ (พี่กันสั่ง "ดูเรื่องดิืสด้วยนี่ ถ้ามันรันผิดปกติ ยกเลิกทันที" ข้อ 203.9) อ่านจาก typeperf ทุก 2 วินาที
//    ดิสก์ว่างต่ำกว่า --disk-idle % (ตั้งต้น 5) หรือแรมถูกย้ายลงดิสก์เกิน --pages ต่อวินาที (ตั้งต้น 2500) คู่กับดิสก์ว่างต่ำกว่า 20% ติดกัน 3 รอบ หยุดงานของตัวเองทั้งชุด
//    ห้ามครอบโหมดพัฒนา (tauri dev) ที่เปิดค้างยาว ตัวคุมใช้กับงานที่จบเอง cargo test clippy build
// ⑤ จบแล้วบอกแรมว่างต่ำสุด ดิสก์ว่างต่ำสุด การย้ายแรมลงดิสก์สูงสุด · ออกรหัสเดียวกับคำสั่ง · หยุดเพราะแรมหรือดิสก์ออกรหัส 75
import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { freemem, totalmem, tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
const opts = sep < 0 ? argv : argv.slice(0, sep);
const cmd = sep < 0 ? [] : argv.slice(sep + 1);
const num = (k, d) => { const i = opts.indexOf(k); return i >= 0 ? Number(opts[i + 1]) : d; };
const MIN_START = num("--min-start", 1000);
const KILL_BELOW = num("--kill-below", 400);
const TICK = num("--tick", 1500);
const DISK_IDLE = num("--disk-idle", 5);
const PAGES = num("--pages", 2500);
if (!cmd.length) { console.error("ใช้: node scripts/heavy-guard.mjs [--min-start MB] [--kill-below MB] -- <คำสั่ง>"); process.exit(2); }

const mb = (b) => Math.round(b / 1048576);
const free = () => mb(freemem());
const LOCK_DIR = join(tmpdir(), "movie-shelf-guard");
const LOCK = join(LOCK_DIR, "heavy.lock");
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function topProcs() {
  if (process.platform !== "win32") return "";
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 6 | ForEach-Object { '{0} {1} MB' -f $_.Name, [math]::Round($_.WorkingSet64/1MB) }"],
      { encoding: "utf8", windowsHide: true, timeout: 15000 }).trim().split(/\r?\n/).map((s) => "  " + s).join("\n");
  } catch { return ""; }
}

// ② ล็อกกันงานซ้อน · ล็อกของโปรเซสที่ตายแล้วล้างทิ้ง
mkdirSync(LOCK_DIR, { recursive: true });
if (existsSync(LOCK)) {
  let held = null; try { held = JSON.parse(readFileSync(LOCK, "utf8")); } catch { /* ล็อกเสีย */ }
  if (held?.pid && alive(held.pid)) {
    console.error(`🛑 ไม่เริ่ม มีงานหนักรันอยู่แล้ว (หมายเลข ${held.pid} เริ่ม ${held.at}) ${held.cmd}`);
    process.exit(74);
  }
  try { unlinkSync(LOCK); } catch { /* ไม่มีแล้ว */ }
}

// ① แรมก่อนเริ่ม
const f0 = free();
if (f0 < MIN_START) {
  console.error(`🛑 ไม่เริ่ม แรมว่าง ${f0} MB น้อยกว่า ${MIN_START} MB (ทั้งเครื่อง ${mb(totalmem())} MB) · โปรแกรมที่กินแรมมากสุด\n${topProcs()}`);
  process.exit(73);
}

// จำนวนงานคอมไพล์กับเทสตามแรมว่าง dev.ps1 อ่าน MS_JOBS MS_TEST_THREADS
const JOBS = f0 >= 3000 ? 4 : f0 >= 2000 ? 3 : 2;
process.env.MS_JOBS = String(JOBS);
process.env.MS_TEST_THREADS = String(Math.min(3, JOBS));
console.error(`ℹ️ ตัวคุมงานหนัก แรมว่าง ${f0} MB คอมไพล์พร้อมกัน ${JOBS} งาน`);
writeFileSync(LOCK, JSON.stringify({ pid: process.pid, at: new Date().toLocaleString("th-TH"), cmd: cmd.join(" ") }));
const unlock = () => { try { const h = JSON.parse(readFileSync(LOCK, "utf8")); if (h.pid === process.pid) unlinkSync(LOCK); } catch { /* ไม่มีแล้ว */ } };

// คำสั่งสร้างโปรแกรมรันผ่าน dev.ps1 ให้ได้ค่าจำกัดงานกับความสำคัญต่ำสุด
const viaDev = process.platform === "win32" && /^(cargo|npm|npx)$/i.test(cmd[0]);
const q = (s) => /[\s'"]/.test(s) ? `'${s.replace(/'/g, "''")}'` : s;
const child = viaDev
  ? spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `. 'D:\\movie-shelf\\dev.ps1'; Set-Location '${process.cwd()}'; & ${cmd.map(q).join(" ")}; exit $LASTEXITCODE`], { stdio: "inherit", windowsHide: true })
  : spawn(cmd[0], cmd.slice(1), { stdio: "inherit", windowsHide: true });

let minFree = f0, low = 0, killed = false;
const killTree = () => {
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); } catch { /* จบไปแล้ว */ } }
  else { try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); } }
};
const timer = setInterval(() => {
  const f = free();
  if (f < minFree) minFree = f;
  low = f < KILL_BELOW ? low + 1 : 0;
  if (low >= 2 && !killed) {
    killed = true;
    console.error(`\n🛑 หยุดงานเอง แรมว่างเหลือ ${f} MB ต่ำกว่า ${KILL_BELOW} MB สองรอบติด กันคอมค้าง · โปรแกรมที่กินแรมมากสุด\n${topProcs()}`);
    killTree();
  }
}, TICK);
// ④ ตัวเฝ้าดิสก์ typeperf ตัวเดียวรันยาว เบากว่าเรียก powershell ทุกรอบ
let minIdle = 100, maxPages = 0, diskBad = 0, perf = null;
if (process.platform === "win32") {
  perf = spawn("typeperf", ["\\PhysicalDisk(_Total)\\% Idle Time", "\\Memory\\Pages/sec", "-si", "2"], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  let buf = "";
  perf.stdout.on("data", (d) => {
    buf += d.toString();
    const lines = buf.split(/\r?\n/); buf = lines.pop() ?? "";
    for (const l of lines) {
      const m = l.match(/^"[^"]+","([\d.]+)","([\d.]+)"$/);
      if (!m) continue;
      const idle = Number(m[1]), pages = Number(m[2]);
      minIdle = Math.min(minIdle, idle); maxPages = Math.max(maxPages, pages);
      // ย้ายแรมลงดิสก์สูงอย่างเดียวไม่นับ ตอนคอมไพล์ค่านี้ขึ้นถึง 26,504 ทั้งที่ดิสก์ยังว่าง 42% เครื่องไม่ค้าง (เตือนผิด 5 ธ.ค. 2569 ข้อ 203.14) ต้องคู่กับดิสก์ว่างต่ำกว่า 20%
      diskBad = idle < DISK_IDLE || (pages > PAGES && idle < 20) ? diskBad + 1 : 0;
      if (diskBad >= 3 && !killed) {
        killed = true;
        console.error(`\n🛑 หยุดงานเอง ดิสก์ผิดปกติสามรอบติด ดิสก์ว่าง ${idle.toFixed(0)}% แรมถูกย้ายลงดิสก์ ${pages.toFixed(0)} หน้าต่อวินาที กันคอมค้าง`);
        killTree();
      }
    }
  });
}
const stopAll = () => { if (!killed) { killed = true; killTree(); } };
process.on("SIGINT", stopAll); process.on("SIGTERM", stopAll);

child.on("exit", (code) => {
  clearInterval(timer); unlock(); perf?.kill();
  console.error(`ℹ️ ตัวคุมงานหนัก แรมว่างตอนเริ่ม ${f0} MB ต่ำสุด ${minFree} MB · ดิสก์ว่างต่ำสุด ${minIdle.toFixed(0)}% · ย้ายแรมลงดิสก์สูงสุด ${maxPages.toFixed(0)} หน้าต่อวินาที${killed ? " · หยุดเพราะแรมหรือดิสก์" : ""}`);
  process.exit(killed ? 75 : code ?? 1);
});
