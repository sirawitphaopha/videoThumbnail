// คิวงานหนัก คอมไพล์กับเทส Rust รันทีละอย่างทั้งเครื่อง ใครมาทีหลังรอเอง (BUGS ข้อ 1158)
// 24 ธ.ค. 2569 ผู้ช่วยคอมไพล์ซ้อนกับเทสคอมมิต ffmpeg ในเทสไม่ได้คิวซีพียูจนหมดเวลา ตก 5 ข้อทั้งที่โค้ดไม่ผิด
// ตัวที่ถือคิวเปิดช่องสื่อสารชื่อเดียวกันไว้ Windows ยอมให้เปิดได้ตัวเดียว และปิดให้เองเมื่อโปรแกรมนั้นจบหรือถูกปิดกลางทาง คิวจึงไม่ค้าง
// ตัวที่รอวางบัตรคิวไว้ เทสก่อน commit ได้คิวก่อน ที่เหลือตามลำดับที่มา · งานที่ตัวถือคิวเรียกต่อไม่ต้องเข้าคิวซ้ำ
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

// ตัวตรวจใช้ชื่ออื่น จะได้ไม่ไปต่อคิวกับงานจริง
const NAME = process.env.MS_TURN_NAME ?? "movie-shelf-guard",
  // ไม่ใช้ค่า TEMP งานที่ย้าย TEMP ไปไดรฟ์อื่นวางบัตรคนละที่กับคนอื่น ลำดับคิวกับชื่อคนที่ถือคิวจึงผิด (เจอ 24 ธ.ค. 2569)
  TEMP = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp") : tmpdir();
/** ที่เก็บบัตรคิวกับบันทึกของตัวคุมงานหนัก ที่เดียวทั้งเครื่อง */
export const DIR = join(TEMP, NAME);
const QUEUE = join(DIR, "queue"),
  /** ใครถือคิวอยู่ ไว้บอกคนที่รอ ไม่ได้ใช้ตัดสินว่าว่างไหม */
  HOLDER = join(DIR, "heavy.lock"),
  DOOR = process.platform === "win32" ? `\\\\.\\pipe\\${NAME}` : `\0${NAME}`,
  POLL = 1000,
  /** บัตรที่เจ้าของไม่มาต่ออายุเกินเท่านี้ เจ้าของปิดไปแล้ว */
  GONE = 60_000;

const open = () =>
  new Promise((done, fail) => {
    const door = createServer((s) => s.destroy());
    door.once("error", (e) => (e.code === "EADDRINUSE" ? done(null) : fail(e)));
    door.listen(DOOR, () => done(door));
  });

/** มีบัตรที่ยังไม่หมดอายุอยู่หน้าเราไหม ชื่อบัตรเรียงตามลำดับคิว · ของตัวที่ปิดไปแล้วเก็บทิ้งให้ */
const ahead = (mine) =>
  readdirSync(QUEUE).some((name) => {
    if (name >= mine) return false;
    const ticket = join(QUEUE, name),
      at = statSync(ticket, { throwIfNoEntry: false }),
      waiting = !!at && Date.now() - at.mtimeMs < GONE;
    if (!waiting) rmSync(ticket, { force: true });
    return waiting;
  });

export function holder() {
  try {
    return JSON.parse(readFileSync(HOLDER, "utf8"));
  } catch {
    return null;
  }
}

// ตัวคอมไพล์ที่กำลังทำงาน ไม่นับ cargo เพราะ tauri dev เปิดค้างไว้ตลอดทั้งที่คอมไพล์เสร็จแล้ว · ตัวตรวจใส่ชื่อปลอม
const COMPILERS = (process.env.MS_COMPILERS ?? "rustc.exe,clippy-driver.exe,rust-lld.exe").split(",");

/** ตัวคอมไพล์ที่รันอยู่ทั้งเครื่อง รวมงานที่ไม่ได้เข้าคิว เช่น เปิดโหมดพัฒนา หรือโปรเจกต์อื่น (BUGS ข้อ 1254) */
export function compiling() {
  if (process.platform !== "win32") return [];
  try {
    const out = execFileSync("tasklist", ["/FO", "CSV", "/NH"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
    });
    return out
      .split("\n")
      .map((l) => l.match(/^"([^"]+)","(\d+)"/))
      .filter((m) => m && COMPILERS.includes(m[1].toLowerCase()))
      .map((m) => `${m[1]} หมายเลข ${m[2]}`);
  } catch {
    return [];
  }
}

/** รอจนไม่มีใครคอมไพล์สองรอบติด ช่วงต่อระหว่างไฟล์ตัวคอมไพล์หายไปแวบหนึ่ง */
async function quiet(tell) {
  let told = false;
  for (let clear = 0; clear < 2;) {
    const busy = compiling();
    clear = busy.length ? 0 : clear + 1;
    if (busy.length && !told) tell(`⏳ มีคนคอมไพล์อยู่นอกคิว รอให้จบก่อน ${busy[0]}`);
    told ||= busy.length > 0;
    if (clear < 2) await sleep(POLL);
  }
}

/**
 * ขอคิว ได้แล้วคืนฟังก์ชันคืนคิว · ไม่คืนเองก็ได้ จบโปรแกรมแล้วคิวหลุดเอง
 * first ได้คิวก่อนงานทั่วไป · wait เป็นเท็จ ไม่ว่างแล้วคืน null ทันที
 */
export async function takeTurn(what, { first = false, wait = true, tell = console.error } = {}) {
  if (process.env.MS_HEAVY_TURN === NAME) return () => {};
  mkdirSync(QUEUE, { recursive: true });
  const mine = `${first ? 0 : 1}-${Date.now()}-${process.pid}`,
    ticket = join(QUEUE, mine),
    from = Date.now();
  let told = "";
  if (!wait && compiling().length) {
    tell(`🛑 มีคนคอมไพล์อยู่นอกคิว ${compiling()[0] ?? ""}`);
    return null;
  }
  writeFileSync(ticket, what);
  try {
    for (;;) {
      const door = ahead(mine) ? null : await open();
      if (door) {
        door.unref();
        process.env.MS_HEAVY_TURN = NAME;
        writeFileSync(HOLDER, JSON.stringify({ pid: process.pid, at: new Date().toLocaleString("th-TH"), cmd: what }));
        await quiet(tell);
        if (told) tell(`▶️ ได้คิวแล้ว รอไป ${Math.round((Date.now() - from) / 1000)} วินาที`);
        return () => {
          delete process.env.MS_HEAVY_TURN;
          door.close();
        };
      }
      if (!wait) return null;
      const now = holder(),
        line = now ? `${now.cmd} (หมายเลข ${now.pid} เริ่ม ${now.at})` : "งานหนักอื่น";
      if (line !== told) tell(`⏳ รอคิว กำลังรัน ${line}`);
      told = line;
      await sleep(POLL);
      utimesSync(ticket, new Date(), new Date());
    }
  } finally {
    rmSync(ticket, { force: true });
  }
}
