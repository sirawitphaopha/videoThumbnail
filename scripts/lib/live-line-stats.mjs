// นับบรรทัดโค้ดใหม่เองระหว่างเปิดโหมดพัฒนา (BUGS ข้อ 165)
// พี่กันสั่ง 29 พ.ย. 2569 "แค่เฉพาะโหมดพัฒนา ขอเรียลไทม์ละกัน" · ตัวที่ติดตั้งจริงยังนับตอนสร้างตัวติดตั้งครั้งเดียวเหมือนเดิม
// ตัวเสริมของ vite ใช้เฉพาะ vite dev (apply: "serve") · npm run dev นับรอบแรกก่อนเปิดเซิร์ฟเวอร์อยู่แล้ว ตัวนี้นับรอบต่อ ๆ ไป
// ① เฝ้าไฟล์ที่นับ (กติกาเดียวกับตัวนับ roleOf) รวมรูปกับไฟล์ข้อมูลของหน้าไฟล์ แก้ เพิ่ม ลบ แล้วแถวตอนนี้ขยับ (BUGS ข้อ 1178)
// ② เฝ้าประวัติของ git (.git/logs/HEAD เปลี่ยนทุกครั้งที่ commit ย้อน หรือสลับกิ่ง) แล้วจุดของ commit ใหม่ขึ้นในกราฟกับตาราง
// เปลี่ยนติดกันหลายไฟล์รอให้นิ่ง 1.5 วินาทีแล้วนับครั้งเดียว · กำลังนับอยู่แล้วมีเปลี่ยนอีก นับซ้ำอีกรอบหลังจบ
// ตัวนับเขียน src/generated/lineStats.json แล้ว vite ส่งค่าใหม่ให้หน้าตั้งค่าเอง (HMR) ไม่ต้องโหลดหน้าใหม่
// โฟลเดอร์ generated กับ node_modules ไม่นับ ไม่งั้นไฟล์ผลของตัวนับเองจะปลุกให้นับวนไม่จบ
import { spawn } from "child_process";
import { existsSync, unwatchFile, watch, watchFile } from "fs";
import { join, relative, sep } from "path";
import { roleOf } from "./file-class.mjs";

/** ตัวจัดจังหวะการนับ แยกออกมาให้ตัวตรวจเรียกตรงได้โดยไม่ต้องเปิด vite · run คืน Promise ที่จบเมื่อนับเสร็จ */
export function makeScheduler(run, wait = 1500) {
  let timer = null,
    busy = false,
    again = false,
    count = 0;
  const go = async () => {
    timer = null;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      await run();
      count++;
    } catch {
      /* นับไม่สำเร็จ รอเปลี่ยนครั้งหน้า */
    }
    busy = false;
    if (again) {
      again = false;
      poke();
    }
  };
  const poke = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(go, wait);
  };
  return {
    poke,
    stop: () => {
      if (timer) clearTimeout(timer);
      timer = null;
    },
    get count() {
      return count;
    },
    get busy() {
      return busy;
    },
  };
}

/** ไฟล์นี้ (ที่อยู่เทียบโฟลเดอร์โปรเจกต์ แบบ /) ทำให้ต้องนับใหม่ไหม */
export function counts(rel) {
  const p = rel.split(sep).join("/");
  if (
    !p ||
    p.startsWith(".git/") ||
    p.startsWith("node_modules/") ||
    p.includes("/generated/") ||
    p.startsWith("src-tauri/target/")
  )
    return false;
  return roleOf(p) != null;
}

export default function liveLineStats(root) {
  return {
    name: "medikammer-live-line-stats",
    apply: "serve",
    configureServer(server) {
      const log = (m) => server.config.logger.info(m, { timestamp: true });
      const job = makeScheduler(
        () =>
          new Promise((res) => {
            const ch = spawn(process.execPath, [join(root, "scripts/line-stats.mjs")], {
              cwd: root,
              stdio: ["ignore", "pipe", "pipe"],
              windowsHide: true,
            });
            let out = "";
            ch.stdout.on("data", (d) => {
              out += d;
            });
            ch.stderr.on("data", (d) => {
              out += d;
            });
            ch.on("close", () => {
              if (out.trim()) log(out.trim());
              res();
            });
            ch.on("error", () => res());
          }),
      );
      const watchers = [];
      // โฟลเดอร์ที่มีไฟล์ที่นับ · ระดับบนสุดกับ src-tauri เฝ้าแบบไม่ลงโฟลเดอร์ย่อย ห้ามเฝ้า src-tauri/target ไฟล์ในนั้นเปลี่ยนตลอดตอนคอมไพล์
      for (const [dir, deep] of [
        ["src", true],
        ["scripts", true],
        ["src-tauri/src", true],
        ["docs", true],
        ["test-media", true],
        ["test-data", true],
        ["public", true],
        ["vendor", true],
        ["src-tauri/icons", true],
        ["src-tauri/data", true],
        ["src-tauri/tools/licenses", true],
        ["src-tauri", false],
        [".", false],
      ]) {
        const abs = join(root, dir);
        if (!existsSync(abs)) continue;
        try {
          watchers.push(
            watch(abs, { recursive: deep }, (_ev, name) => {
              if (name && counts(relative(root, join(abs, String(name))))) job.poke();
            }),
          );
        } catch {
          /* ระบบนี้เฝ้าโฟลเดอร์แบบลงลึกไม่ได้ ข้ามโฟลเดอร์นี้ */
        }
      }
      // ประวัติ git ใช้การเช็กทุกวินาที เพราะ git เขียนไฟล์นี้แบบแทนที่ทั้งไฟล์ ตัวเฝ้าแบบเหตุการณ์บางระบบหลุด
      const gitLog = join(root, ".git/logs/HEAD");
      watchFile(gitLog, { interval: 1000 }, (a, b) => {
        if (a.mtimeMs !== b.mtimeMs || a.size !== b.size) job.poke();
      });
      server.httpServer?.once("close", () => {
        job.stop();
        watchers.forEach((w) => w.close());
        unwatchFile(gitLog);
      });
    },
  };
}
