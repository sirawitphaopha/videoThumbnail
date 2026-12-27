#!/usr/bin/env node
// ตัวคุมงานหนัก กันคอมค้าง (BUGS ข้อ 203.7 · พี่กันสั่ง "ไปหาวิธีจััดการไม่ให้มันเกิดขึ้นอีก")
// เครื่องพี่กันแรม 8 GB · 5 ธ.ค. 2569 cargo test ซ้อนกับสคริปต์ที่โหลดไฟล์ 793 MB แรมว่างเหลือราว 1 GB เครื่องค้างทั้งเครื่อง
// ใช้: node scripts/heavy-guard.mjs [--min-start 1000] [--kill-below 400] [--disk-idle 5] [--pages 2500] -- <คำสั่ง> [อาร์กิวเมนต์...]
//   คำสั่ง cargo กับ npm run tauri รันผ่าน powershell ที่เรียก dev.ps1 ให้เอง (8 เธรด ความสำคัญต่ำสุด)
//   จำนวนงานคอมไพล์ตามแรมว่างตอนเริ่ม (ข้อ 203.10) ว่าง 3 GB ขึ้นไป 4 งาน · 2 GB ขึ้นไป 3 งาน · น้อยกว่านั้น 2 งาน ส่งผ่าน MS_JOBS ให้ dev.ps1
//   เกณฑ์เริ่มต่ำ เพราะเครื่องพี่กันตอนว่างก็เหลือแรมราว 1.6 GB (โครมกินไว้) ตัวบอกว่าคอมจะค้างจริงคือการย้ายแรมลงดิสก์กับดิสก์ไม่ว่าง จึงใช้สองตัวนั้นเป็นตัวหยุดหลัก
//   คอมบ้าน จำนวนงานตามแรมที่ Windows ยังให้จองได้โดยไม่ขยายไฟล์แรมสำรองบนไดรฟ์ D งานละราว 1 GB ไม่ต่ำกว่า 4 งาน (BUGS ข้อ 1254)
// ① แรมว่างไม่ถึง --min-start MB ไม่เริ่ม บอกโปรแกรมที่กินแรมมากสุด
// ② งานหนักรันทีละอย่างทั้งเครื่อง (lib/heavy-turn.mjs · BUGS ข้อ 1158 พี่กันสั่ง "เธอควรจัดสรรค์การทำานเรื่องนี้มากกว่านะ ว่าจะทำยังไงไม่ซ้อนกัน")
//    คอมบ้านรอคิวเองจนว่าง · คอมห้องยาหรือใส่ --no-wait ไม่รอ ออกรหัส 74 · --first ได้คิวก่อนงานทั่วไป
// ③ ระหว่างรัน แรมว่างต่ำกว่า --kill-below MB ติดกันสองรอบ (รอบละ 1.5 วินาที) หยุดงานของตัวเองทั้งชุด (taskkill /T) ไม่แตะโปรเซสอื่น
// ④ ดิสก์ (พี่กันสั่ง "ดูเรื่องดิืสด้วยนี่ ถ้ามันรันผิดปกติ ยกเลิกทันที" ข้อ 203.9) อ่านจาก typeperf ทุก 2 วินาที
//    ดิสก์ว่างต่ำกว่า --disk-idle % (ตั้งต้น 5) หรือแรมถูกย้ายลงดิสก์เกิน --pages ต่อวินาที (ตั้งต้น 2500) คู่กับดิสก์ว่างต่ำกว่า 20% ติดกัน 3 รอบ หยุดงานของตัวเองทั้งชุด
//    ห้ามครอบโหมดพัฒนา (tauri dev) ที่เปิดค้างยาว ตัวคุมใช้กับงานที่จบเอง cargo test clippy build
// ⑥ เฝ้าแบบลำดับเวลา (BUGS ข้อ 203.70 พี่กันสั่ง "เธอควรดูดิส cpu ram แบบเรียงไทม์ตอนทำพวกนี้ด้วยสิ มารอให้มันกระตุกก่อนทำไม")
//    ทุก 2 วินาทีเก็บ เวลา แรมว่าง CPU ดิสก์ว่าง ย้ายแรมลงดิสก์ ลงไฟล์ %TEMP%/movie-shelf-guard/last-run.csv
//    เข้าเขตเตือน (แรมว่างต่ำกว่า 700 MB · ดิสก์ว่างต่ำกว่า 30% · CPU เกิน 90%) พิมพ์ ⚠️ พร้อมตัวเลขทันที ก่อนถึงเกณฑ์หยุด
//    --watch-only ไม่กันตอนเริ่มเรื่องแรม (ใช้ตอนพี่กันสั่งให้รันเลย) ยังเฝ้าและหยุดเองเมื่อถึงเกณฑ์เหมือนเดิม
//    --full เต็มเครื่อง ใช้เฉพาะเมื่อพี่กันสั่ง (เครื่องบ้านแรม 23 GB · BUGS ข้อ 498.11.1) ยังเฝ้าและหยุดเองเหมือนเดิม
// ⑤ จบแล้วบอกแรมว่างต่ำสุด ดิสก์ว่างต่ำสุด การย้ายแรมลงดิสก์สูงสุด · ออกรหัสเดียวกับคำสั่ง · หยุดเพราะแรมหรือดิสก์ออกรหัส 75
import { spawn, execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, statfsSync, writeFileSync } from "node:fs";
import { freemem, totalmem, availableParallelism } from "node:os";
import { join } from "node:path";
import { DIR, holder, takeTurn } from "./lib/heavy-turn.mjs";

const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
const opts = sep < 0 ? argv : argv.slice(0, sep);
const cmd = sep < 0 ? [] : argv.slice(sep + 1);
const num = (k, d) => {
  const i = opts.indexOf(k);
  return i >= 0 ? Number(opts[i + 1]) : d;
};
const MIN_START = num("--min-start", 1000);
const KILL_BELOW = num("--kill-below", 400);
const TICK = num("--tick", 1500);
const DISK_IDLE = num("--disk-idle", 5);
const PAGES = num("--pages", 2500);
// คอมบ้าน (แรมตั้งแต่ 16 GB) ใช้เต็มเครื่องให้เอง ทีละงาน ไม่หยุดเพราะดิสก์ · พี่กันสั่ง 20 ธ.ค. 2569 "ตอนนี้ใช้คอมบ้าน ไม่ต้องสนใจ รันเต็ที่ 100% ได้ทุกอย่าง" (BUGS ข้อ 800)
//   หยุดเหตุเดียว ไดรฟ์ D เหลือที่ไม่พอ แล้วบอกพี่กัน (พี่กัน "งานจะหยุดมีัเดรื้่องเดียว คือ D เต็ม นั่นเธอต้องมาบอกเรา" ข้อ 801) · คอมห้องยาแรม 8 GB ใช้เกณฑ์เดิมทุกข้อ
const STRONG = totalmem() >= 15 * 1024 ** 3;
const WATCH_ONLY = STRONG || opts.includes("--watch-only");
if (!cmd.length) {
  console.error("ใช้: node scripts/heavy-guard.mjs [--min-start MB] [--kill-below MB] -- <คำสั่ง>");
  process.exit(2);
}

const mb = (b) => Math.round(b / 1048576);
const free = () => mb(freemem());

function topProcs() {
  if (process.platform !== "win32") return "";
  try {
    return execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 6 | ForEach-Object { '{0} {1} MB' -f $_.Name, [math]::Round($_.WorkingSet64/1MB) }",
      ],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    )
      .trim()
      .split(/\r?\n/)
      .map((s) => "  " + s)
      .join("\n");
  } catch {
    return "";
  }
}

// ② คิวงานหนัก
mkdirSync(DIR, { recursive: true });
const release = await takeTurn(cmd.join(" "), {
  first: opts.includes("--first"),
  wait: STRONG && !opts.includes("--no-wait"),
});
if (!release) {
  const held = holder();
  console.error(`🛑 ไม่เริ่ม มีงานหนักรันอยู่แล้ว${held ? ` (หมายเลข ${held.pid} เริ่ม ${held.at}) ${held.cmd}` : ""}`);
  process.exit(74);
}

// ไดรฟ์ D เหลือน้อยกว่านี้นับว่าเต็ม งานสร้างหนึ่งรอบเขียนได้หลายกิกะไบต์ เต็มกลางคันแล้วไฟล์ที่กำลังเขียนเสีย
// พี่กันสั่ง 500 MB 20 ธ.ค. 2569 (BUGS ข้อ 801.1) เดิม 3 GB แคลร์ตั้งเอง หยุดงานทั้งที่ไดรฟ์ยังไม่เต็ม
const D_FULL = num("--min-disk", 0.5);
const freeD = () => {
  try {
    const d = statfsSync("D:\\");
    return (d.bavail * d.bsize) / 1024 ** 3;
  } catch {
    return Infinity;
  }
};
const tellFull = (g) =>
  console.error(
    `\n🛑 หยุดงาน ไดรฟ์ D เต็ม เหลือ ${Math.round(g * 1024)} MB ต่ำกว่า ${Math.round(D_FULL * 1024)} MB · บอกพี่กันทันที อย่าลบอะไรเอง`,
  );
if (STRONG && freeD() < D_FULL) {
  tellFull(freeD());
  process.exit(76);
}

// ① แรมก่อนเริ่ม
const f0 = free();
if (f0 < MIN_START && !WATCH_ONLY) {
  console.error(
    `🛑 ไม่เริ่ม แรมว่าง ${f0} MB น้อยกว่า ${MIN_START} MB (ทั้งเครื่อง ${mb(totalmem())} MB) · โปรแกรมที่กินแรมมากสุด\n${topProcs()}`,
  );
  process.exit(73);
}

// จำนวนงานคอมไพล์กับเทสตามแรมว่าง dev.ps1 อ่าน MS_JOBS MS_TEST_THREADS
// --full เต็มเครื่อง (BUGS ข้อ 498.11.1 พี่กันสั่งบนเครื่องบ้าน "เหลือเยอะ จัดเต็มได้") ใช้ได้เมื่อแรมว่าง 6 GB ขึ้นไป
//   งานคอมไพล์เท่าจำนวนเธรด เทสพร้อมกัน 8 ตัว dev.ps1 ปลดล็อกให้วิ่งทุกเธรด (MS_FULL) ความสำคัญยังต่ำสุด เกณฑ์หยุดยังเหมือนเดิม
//   ไม่ใส่ --full ค่าตั้งต้นเดิมสำหรับคอมห้องยาแรม 8 GB ไม่เปลี่ยน
const FULL = STRONG || (opts.includes("--full") && f0 >= 6000);
if (opts.includes("--full") && !FULL)
  console.error(`⚠️ --full ใช้ไม่ได้ แรมว่าง ${f0} MB ไม่ถึง 6000 MB ใช้จำนวนงานตามแรมแทน`);
const CPUS = availableParallelism();
/** แรมจริงที่ยังไม่มีใครจอง (GB) · จองเกินแรมจริงเมื่อไหร่ Windows ขยาย pagefile.sys บน D ถึงแรมที่ใช้จริงจะยังไม่เต็ม
 * และขนาดไฟล์แรมสำรองตอนนี้ (GB) · อ่านไม่ได้คืนค่าว่าง ใช้เต็มเครื่องตามเดิม */
function memory() {
  try {
    const out = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$o=Get-CimInstance Win32_OperatingSystem; $p=(Get-CimInstance Win32_PageFileUsage | Measure-Object AllocatedBaseSize -Sum).Sum; '{0} {1}' -f [long](($o.TotalVisibleMemorySize-($o.TotalVirtualMemorySize-$o.FreeVirtualMemory))/1024), [long]$p",
      ],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    const [room, page] = out
      .trim()
      .split(" ")
      .map((x) => Number(x) / 1024);
    return { room, page };
  } catch {
    return { room: null, page: null };
  }
}
const mem0 = STRONG && process.platform === "win32" ? memory() : { room: null, page: null };
const d0 = STRONG ? freeD() : null;
const FIT = mem0.room === null ? CPUS : Math.min(CPUS, Math.max(4, Math.floor(mem0.room)));
const JOBS = FULL ? FIT : f0 >= 3000 ? 4 : f0 >= 2000 ? 3 : 2;
process.env.MS_JOBS = String(JOBS);
process.env.MS_TEST_THREADS = String(STRONG ? CPUS : FULL ? 8 : Math.min(3, JOBS));
if (FULL) process.env.MS_FULL = "1";
console.error(
  `ℹ️ ตัวคุมงานหนัก แรมว่าง ${f0} MB คอมไพล์พร้อมกัน ${JOBS} งาน${FULL ? ` ใช้ได้ ${CPUS} เธรด เทสพร้อมกัน ${process.env.MS_TEST_THREADS} ตัว` : ""}${mem0.room === null ? "" : ` · แรมที่ยังจองได้ ${mem0.room.toFixed(1)} GB ไฟล์แรมสำรอง ${mem0.page.toFixed(1)} GB ไดรฟ์ D ว่าง ${d0.toFixed(1)} GB`}`,
);

// คำสั่งสร้างโปรแกรมรันผ่าน dev.ps1 ให้ได้ค่าจำกัดงานกับความสำคัญต่ำสุด
const viaDev = process.platform === "win32" && /^(cargo|npm|npx)$/i.test(cmd[0]);
const q = (s) => (/[\s'"]/.test(s) ? `'${s.replace(/'/g, "''")}'` : s);
const child = viaDev
  ? spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `. 'D:\\movie-shelf\\dev.ps1'; Set-Location '${process.cwd()}'; & ${cmd.map(q).join(" ")}; exit $LASTEXITCODE`,
      ],
      { stdio: "inherit", windowsHide: true },
    )
  : spawn(cmd[0], cmd.slice(1), { stdio: "inherit", windowsHide: true });

let minFree = f0,
  low = 0,
  killed = false,
  full = false;
const killTree = () => {
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } catch {
      /* จบไปแล้ว */
    }
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
};
const timer = setInterval(() => {
  const f = free();
  if (f < minFree) minFree = f;
  if (STRONG) {
    const g = freeD();
    if (g < D_FULL && !killed) {
      killed = full = true;
      tellFull(g);
      killTree();
    }
    return;
  }
  low = f < KILL_BELOW ? low + 1 : 0;
  if (low >= 2 && !killed) {
    killed = true;
    console.error(
      `\n🛑 หยุดงานเอง แรมว่างเหลือ ${f} MB ต่ำกว่า ${KILL_BELOW} MB สองรอบติด กันคอมค้าง · โปรแกรมที่กินแรมมากสุด\n${topProcs()}`,
    );
    killTree();
  }
}, TICK);
// ④ ตัวเฝ้าดิสก์ typeperf ตัวเดียวรันยาว เบากว่าเรียก powershell ทุกรอบ
let minIdle = 100,
  maxPages = 0,
  maxCpu = 0,
  diskBad = 0,
  perf = null,
  warned = 0;
const CSV = join(DIR, "last-run.csv");
writeFileSync(CSV, "เวลา,แรมว่าง MB,CPU %,ดิสก์ว่าง %,ย้ายแรมลงดิสก์ ต่อวินาที\n");
if (process.platform === "win32") {
  perf = spawn(
    "typeperf",
    ["\\PhysicalDisk(_Total)\\% Idle Time", "\\Memory\\Pages/sec", "\\Processor(_Total)\\% Processor Time", "-si", "2"],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  let buf = "";
  perf.stdout.on("data", (d) => {
    buf += d.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const l of lines) {
      const m = l.match(/^"([^"]+)","([\d.]+)","([\d.]+)","([\d.]+)"$/);
      if (!m) continue;
      const idle = Number(m[2]),
        pages = Number(m[3]),
        cpu = Number(m[4]),
        f = free();
      minIdle = Math.min(minIdle, idle);
      maxPages = Math.max(maxPages, pages);
      maxCpu = Math.max(maxCpu, cpu);
      try {
        appendFileSync(
          CSV,
          `${m[1].split(" ")[1] ?? m[1]},${f},${cpu.toFixed(0)},${idle.toFixed(0)},${pages.toFixed(0)}\n`,
        );
      } catch {
        /* เขียนไม่ได้ ไม่หยุดงาน */
      }
      // เขตเตือนก่อนถึงเกณฑ์หยุด เตือนไม่ถี่กว่า 10 วินาทีครั้ง
      if ((f < 700 || (!STRONG && (idle < 30 || cpu > 90))) && Date.now() - warned > 10000) {
        warned = Date.now();
        console.error(
          `⚠️ เครื่องเริ่มหนัก แรมว่าง ${f} MB · CPU ${cpu.toFixed(0)}% · ดิสก์ว่าง ${idle.toFixed(0)}% · ย้ายแรมลงดิสก์ ${pages.toFixed(0)} ต่อวินาที`,
        );
      }
      // ย้ายแรมลงดิสก์สูงอย่างเดียวไม่นับ ตอนคอมไพล์ค่านี้ขึ้นถึง 26,504 ทั้งที่ดิสก์ยังว่าง 42% เครื่องไม่ค้าง (เตือนผิด 5 ธ.ค. 2569 ข้อ 203.14) ต้องคู่กับดิสก์ว่างต่ำกว่า 20%
      diskBad = idle < DISK_IDLE || (pages > PAGES && idle < 20) ? diskBad + 1 : 0;
      if (diskBad >= 3 && !killed && !STRONG) {
        killed = true;
        console.error(
          `\n🛑 หยุดงานเอง ดิสก์ผิดปกติสามรอบติด ดิสก์ว่าง ${idle.toFixed(0)}% แรมถูกย้ายลงดิสก์ ${pages.toFixed(0)} หน้าต่อวินาที กันคอมค้าง`,
        );
        killTree();
      }
    }
  });
}
const stopAll = () => {
  if (!killed) {
    killed = true;
    killTree();
  }
};
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);

child.on("exit", (code) => {
  clearInterval(timer);
  release();
  perf?.kill();
  console.error(
    `ℹ️ ตัวคุมงานหนัก แรมว่างตอนเริ่ม ${f0} MB ต่ำสุด ${minFree} MB · ดิสก์ว่างต่ำสุด ${minIdle.toFixed(0)}% · ย้ายแรมลงดิสก์สูงสุด ${maxPages.toFixed(0)} หน้าต่อวินาที · CPU สูงสุด ${maxCpu.toFixed(0)}% · ค่าทุก 2 วินาทีอยู่ ${CSV}${killed ? (full ? " · หยุดเพราะไดรฟ์ D เต็ม" : " · หยุดเพราะแรมหรือดิสก์") : ""}`,
  );
  if (mem0.room !== null)
    console.error(
      `ℹ️ ไดรฟ์ D ว่าง ${d0.toFixed(1)} → ${freeD().toFixed(1)} GB · ไฟล์แรมสำรอง ${mem0.page.toFixed(1)} → ${memory().page?.toFixed(1) ?? "อ่านไม่ได้"} GB`,
    );
  process.exit(full ? 76 : killed ? 75 : (code ?? 1));
});
