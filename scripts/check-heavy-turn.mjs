#!/usr/bin/env node
// ตรวจคิวงานหนัก (BUGS ข้อ 1158) งานคอมไพล์กับเทส Rust ต้องไม่ซ้อนกัน และคิวต้องไม่ค้าง
// ใช้ตัวคุมงานหนักตัวจริงกับงานปลอมสั้น ๆ คิวแยกชื่อ ไม่ไปต่อกับงานจริงที่รันอยู่ ไม่แตะโปรแกรม
//   node scripts/check-heavy-turn.mjs [โฟลเดอร์สคริปต์] · --red ทำคิวพังทีละแบบ ตัวตรวจต้องแดงทุกแบบ
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");
/** ที่เดียวกับที่ตัวคิวใช้ ไม่ตามค่า TEMP */
const HOME = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp") : tmpdir();
const args = process.argv.slice(2),
  from = args.find((a) => !a.startsWith("--")) ?? join(ROOT, "scripts");

if (args.includes("--red")) await red();
else await green();

async function green() {
  const name = `medikammer-turn-test-${process.pid}`,
    dir = mkdtempSync(join(tmpdir(), "heavy-turn-")),
    log = join(dir, "log.txt"),
    job = join(dir, "job.mjs"),
    guard = join(from, "heavy-guard.mjs"),
    kids = [];
  let bad = 0,
    good = 0;
  const check = (what, ok, saw = "") => {
    if (ok) good++;
    else bad++;
    console.log(`${ok ? "✓" : "✗"} ${what}${ok ? "" : ` · ${JSON.stringify(saw)}`}`);
  };
  writeFileSync(
    job,
    `import { appendFileSync } from "node:fs";
const [, , log, name, ms] = process.argv;
appendFileSync(log, \`เริ่ม \${name}\\n\`);
setTimeout(() => appendFileSync(log, \`จบ \${name}\\n\`), Number(ms));\n`,
  );
  // ตัวคอมไพล์ปลอม คือ ping ที่เปลี่ยนชื่อ ไม่ปนกับตัวคอมไพล์จริงที่อาจรันอยู่
  const fake = `fake-rustc-${process.pid}.exe`,
    env = { ...process.env, MS_TURN_NAME: name, MS_COMPILERS: fake };
  delete env.MS_HEAVY_TURN;
  const startIn = (env, ...a) => {
    const kid = spawn(process.execPath, a, { env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    kid.said = "";
    kid.stderr.on("data", (d) => (kid.said += d));
    kid.ended = once(kid, "exit").then(([code]) => code);
    kids.push(kid);
    return kid;
  };
  const start = (...a) => startIn(env, ...a);
  /** งานหนักปลอมผ่านตัวคุมตัวจริง */
  const heavy = (what, ms, ...flags) => start(guard, ...flags, "--", process.execPath, job, log, what, String(ms));
  const lines = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []);
  /** รอจนเห็น ไม่เห็นในเวลาที่ให้ คืนเท็จ ไม่ค้าง */
  const until = async (seen, ms = 20_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (seen()) return true;
    return false;
  };
  const wrote = (line) => until(() => lines().includes(line));
  const over = (...some) => until(() => some.every((k) => k.exitCode !== null || k.signalCode !== null));
  const fresh = () => rmSync(log, { force: true });

  {
    const a = heavy("ก", 1500);
    await wrote("เริ่ม ก");
    const b = heavy("ข", 100);
    check("งานที่มาทีหลังบอกว่ารอใคร", await until(() => b.said.includes(`หมายเลข ${a.pid} `)), b.said);
    await over(a, b);
    check("สองงานไม่ซ้อนกัน", lines().join() === "เริ่ม ก,จบ ก,เริ่ม ข,จบ ข", lines());
    check("ได้คิวแล้วบอกว่ารอไปนานเท่าไหร่", b.said.includes("ได้คิวแล้ว"), b.said);
  }
  {
    fresh();
    const a = heavy("ก", 3000);
    await wrote("เริ่ม ก");
    const b = heavy("ผู้ช่วย", 100);
    await until(() => b.said.includes("รอคิว"));
    const c = heavy("เทสก่อน commit", 100, "--first");
    await over(a, b, c);
    const order = lines().filter((l) => l.startsWith("เริ่ม"));
    check("เทสก่อน commit ได้คิวก่อนงานที่รออยู่", order.join() === "เริ่ม ก,เริ่ม เทสก่อน commit,เริ่ม ผู้ช่วย", order);
  }
  {
    fresh();
    const a = heavy("ก", 3000);
    await wrote("เริ่ม ก");
    const moved = { ...env, TEMP: dir, TMP: dir },
      b = startIn(moved, guard, "--", process.execPath, job, log, "ย้ายที่เก็บชั่วคราว", "1500");
    await until(() => b.said.includes("รอคิว"));
    check("งานที่ย้ายโฟลเดอร์ชั่วคราวไปที่อื่น ยังเห็นว่ารอใคร", b.said.includes(`หมายเลข ${a.pid} `), b.said);
    const c = heavy("มาก่อน", 100, "--first");
    await over(a, b, c);
    const order = lines().filter((l) => l.startsWith("เริ่ม"));
    check("และยังเข้าคิวเดียวกัน", order.join() === "เริ่ม ก,เริ่ม มาก่อน,เริ่ม ย้ายที่เก็บชั่วคราว", order);
  }
  {
    fresh();
    const a = start(guard, "--", process.execPath, guard, "--", process.execPath, job, log, "ข้างใน", "100");
    check("ตัวคุมที่ถูกเรียกจากงานที่ถือคิวอยู่ ไม่รอตัวเอง", (await wrote("จบ ข้างใน")) && (await over(a)), a.said);
    a.kill();
  }
  {
    fresh();
    const a = heavy("ก", 60_000);
    await wrote("เริ่ม ก");
    a.kill("SIGKILL");
    heavy("ข", 100);
    check("ตัวที่ถือคิวโดนปิดกลางทาง คิวไม่ค้าง", await wrote("จบ ข"), lines());
  }
  {
    fresh();
    const a = heavy("ก", 2500);
    await wrote("เริ่ม ก");
    const b = heavy("ไม่รอ", 100, "--no-wait");
    await over(b);
    check("คอมห้องยาไม่รอคิว ออกรหัส 74 พร้อมบอกว่าใครรันอยู่", b.exitCode === 74 && b.said.includes(`หมายเลข ${a.pid} `), [
      b.exitCode,
      b.said,
    ]);
    check("ไม่ได้คิวแล้วงานต้องไม่เริ่ม", !lines().includes("เริ่ม ไม่รอ"), lines());
    await over(a);
  }
  {
    fresh();
    const queue = join(HOME, name, "queue"),
      ticket = join(queue, "0-1-1");
    writeFileSync(ticket, "บัตรของตัวที่ปิดไปแล้ว");
    utimesSync(ticket, new Date(0), new Date(0));
    heavy("ก", 100);
    check("บัตรของตัวที่ปิดไปแล้วไม่ขวางคิว", await wrote("จบ ก"), lines());
    check("เก็บบัตรนั้นทิ้งให้ด้วย", !existsSync(ticket));
  }
  if (process.platform === "win32") {
    fresh();
    const exe = join(dir, fake);
    copyFileSync("C:/Windows/System32/PING.EXE", exe);
    const other = spawn(exe, ["-n", "60", "127.0.0.1"], { windowsHide: true, stdio: "ignore" });
    kids.push(other);
    const a = heavy("ก", 100),
      app = start(join(from, "wait-heavy.mjs")),
      no = heavy("ไม่รอ", 100, "--no-wait");
    check(
      "มีคนคอมไพล์นอกคิว งานในคิวรอและบอกว่ารอใคร",
      await until(() => a.said.includes(fake) || app.said.includes(fake)),
      a.said,
    );
    await over(no);
    check("มีคนคอมไพล์นอกคิว งานแบบไม่รอออกรหัส 74", no.exitCode === 74, [no.exitCode, no.said]);
    await sleep(2500);
    check("ระหว่างนั้นงานต้องไม่เริ่ม และตัวเปิดโปรแกรมต้องไม่ผ่าน", !lines().includes("เริ่ม ก") && app.exitCode === null, lines());
    other.kill();
    check("คนนั้นคอมไพล์จบ ทั้งสองงานไปต่อเอง", (await wrote("จบ ก")) && (await over(app)) && app.exitCode === 0, [
      lines(),
      app.said,
    ]);
  }
  for (const kid of kids) if (kid.exitCode === null) kid.kill();
  rmSync(join(HOME, name), { recursive: true, force: true });
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  const level = readFileSync(join(from, "test/level.mjs"), "utf8");
  check("ตัวรันเทสตามระดับถือคิวทั้งชุด", /if \(!plan\) await takeTurn\(/.test(level));
  console.log(`\nผ่าน ${good} ไม่ผ่าน ${bad}`);
  process.exit(bad ? 1 : 0);
}

async function red() {
  const BREAKS = [
    [
      "ไม่มีคิว ทุกงานเริ่มเลย",
      "lib/heavy-turn.mjs",
      "if (process.env.MS_HEAVY_TURN === NAME) return () => {};",
      "return () => {};",
    ],
    [
      "ไม่ดูลำดับบัตร",
      "lib/heavy-turn.mjs",
      "ahead(mine) ? null : await open()",
      "await sleep(first ? 900 : 0).then(open)",
    ],
    ["เทสก่อน commit ไม่ได้คิวก่อน", "lib/heavy-turn.mjs", "${first ? 0 : 1}-", "1-"],
    ["งานข้างในเข้าคิวซ้ำ", "lib/heavy-turn.mjs", "process.env.MS_HEAVY_TURN = NAME;", ""],
    [
      "บัตรคิวตามค่า TEMP ของแต่ละงาน",
      "lib/heavy-turn.mjs",
      'process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp") : tmpdir()',
      "tmpdir()",
    ],
    ["บัตรเก่าขวางคิว", "lib/heavy-turn.mjs", "!!at && Date.now() - at.mtimeMs < GONE", "!!at"],
    ["บัตรเก่าค้างในคิว", "lib/heavy-turn.mjs", "if (!waiting) rmSync(ticket, { force: true });", ""],
    ["ไม่บอกว่ารอใคร", "lib/heavy-turn.mjs", "if (line !== told) tell(", "if (false) tell("],
    ["คอมห้องยารอคิวด้วย", "heavy-guard.mjs", '&& !opts.includes("--no-wait")', ""],
    ["ไม่ดูตัวคอมไพล์นอกคิว", "lib/heavy-turn.mjs", "await quiet(tell);", ""],
    ["ตัวรันเทสไม่ถือคิว", "test/level.mjs", "if (!plan) await takeTurn(", "if (false) await takeTurn("],
  ];
  const dir = mkdtempSync(join(tmpdir(), "heavy-turn-red-"));
  const runs = BREAKS.map(async ([what, file, was, now], n) => {
    const at = join(dir, String(n));
    mkdirSync(join(at, "lib"), { recursive: true });
    mkdirSync(join(at, "test"));
    for (const f of ["heavy-guard.mjs", "wait-heavy.mjs", "lib/heavy-turn.mjs", "test/level.mjs"])
      copyFileSync(join(from, f), join(at, f));
    const code = readFileSync(join(at, file), "utf8");
    if (!code.includes(was)) throw new Error(`หาจุดที่จะทำพังไม่เจอ ${what}`);
    writeFileSync(
      join(at, file),
      code.replace(was, () => now),
    );
    const kid = spawn(process.execPath, [fileURLToPath(import.meta.url), at], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    let said = "";
    kid.stdout.on("data", (d) => (said += d));
    const [code2] = await once(kid, "close");
    console.log(
      `${code2 ? "✓" : "✗"} ${what} · ${code2 ? "แดง" : "ยังเขียว"} ${said
        .split("\n")
        .filter((l) => l.startsWith("✗"))
        .map((l) => l.split(" · ")[0].slice(2))
        .join(" / ")}`,
    );
    return code2;
  });
  const missed = (await Promise.all(runs)).filter((c) => !c).length;
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  console.log(missed ? `\nจับไม่ได้ ${missed} แบบ` : `\nแดงครบ ${BREAKS.length} แบบ`);
  process.exit(missed ? 1 : 0);
}
