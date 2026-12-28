// ท่อนหนังจริงสำหรับตัวตรวจในโปรแกรมจริง กับตัวเทียบว่าภาพที่เห็นเป็นเฟรมไหน (BUGS ข้อ 1354)
// ห้ามใช้วิดีโอสีล้วนหรือแถบสี ทุกช่องภาพเหมือนกัน ภาพผิดเวลาก็ยังผ่าน · พี่กันสั่งให้ใช้หนังผู้ใหญ่
// ท่อนนี้อยู่ใน test-media เท่านั้น ไม่ขึ้น git ห้ามใส่ภาพในรายงาน · เปลี่ยนเครื่องแล้วตัดใหม่ด้วย --cut <ไฟล์ .ts> <เริ่มวินาทีที่>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = resolve("test-media/สร้าง/ติดแท็กจริง"),
  FFMPEG = resolve("src-tauri/tools/ffmpeg.exe"),
  W = 32,
  H = 18,
  SIZE = W * H;
export const FILM = join(DIR, "ท่อนจริง.ts");
const run = (args, input) =>
  execFileSync(FFMPEG, ["-v", "error", "-nostdin", ...args], {
    input,
    windowsHide: true,
    maxBuffer: 2 ** 28,
    stdio: ["pipe", "pipe", "ignore"],
  });
const SMALL = ["-vf", `scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"];

const NO_FILM = "ยังไม่มีท่อนหนังจริง ตัดด้วย node scripts/lib/real-film.mjs --cut <ไฟล์ .ts> <เริ่มวินาทีที่>";

/** ภาพย่อของทุกเฟรม ถอดเรียงตั้งแต่ต้นไฟล์ ไม่กระโดด จึงเป็นเฉลย · จำไว้ใน test-media ไม่วางอะไรข้างหนังในคลัง หนังเต็มเรื่องครั้งแรกใช้หลายนาที */
export function truth(film = FILM) {
  if (!existsSync(film)) throw new Error(film === FILM ? NO_FILM : `ไม่พบหนัง ${film}`);
  const name = film === FILM ? FILM : join(DIR, createHash("sha1").update(film).digest("hex").slice(0, 12)),
    kept = `${name}.${statSync(film).size}.gray`;
  if (!existsSync(kept)) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(kept, run(["-i", film, "-map", "0:v:0", "-fps_mode", "passthrough", ...SMALL]));
  }
  const all = readFileSync(kept),
    count = Math.floor(all.length / SIZE);
  const far = (pic, n) => {
    let sum = 0;
    for (let i = 0; i < SIZE; i++) sum += Math.abs(pic[i] - all[n * SIZE + i]);
    return sum / SIZE;
  };
  return {
    count,
    /** ภาพนี้คือเฟรม n ไหม ห่างได้ไม่เกิน slack เฟรม · alike กี่ส่วนของเรื่องที่หน้าตาเหมือนกันจนแยกไม่ออก */
    match(image, n, slack) {
      const pic = run(["-i", "-", ...SMALL], image),
        d = Array.from({ length: count }, (_, i) => far(pic, i)),
        near = Math.min(...d.slice(Math.max(0, n - slack), n + slack + 1)),
        // หนังเต็มเรื่องมีสองแสนเฟรม กระจายเป็นอาร์กิวเมนต์แล้วกองเรียกล้น
        best = d.reduce((low, x, i) => (x < d[low] ? i : low), 0),
        alike = d.filter((x, i) => Math.abs(i - n) > slack + 150 && x <= near + 1.5).length / count;
      return {
        ok: near < 10 && near <= d[best] + 1.5,
        off: +near.toFixed(1),
        best: best - n,
        alike: +alike.toFixed(3),
      };
    },
  };
}

/** คลิปสั้นจากท่อนหนังจริง แปลงใหม่ให้ได้ขนาดกับอัตราเฟรมที่ข้อตรวจต้องการ · bright ยกส่วนมืดขึ้น ข้อที่หาพื้นดำบนจอจะได้ไม่นับฉากมืดของหนัง */
export function realClip(out, { secs, size = "1280x720", fps = 30, gop = 250, bright = false }) {
  if (!existsSync(FILM)) throw new Error(NO_FILM);
  const [w, h] = size.split("x"),
    look = ["setpts=PTS-STARTPTS", `fps=${fps}`, `scale=${w}:${h}`, ...(bright ? ["lutyuv=y=90+val*0.55"] : [])].join(
      ",",
    );
  run([
    "-y",
    "-i",
    FILM,
    // ไฟล์ .ts กระโดดก่อนเปิดแล้วเลยไปคีย์เฟรมถัดไป คลิปเริ่มไม่ตรงศูนย์ จึงถอดตั้งแต่ต้นแล้วทิ้ง
    "-ss",
    "60",
    ..."-map 0:v:0 -an".split(" "),
    "-t",
    `${secs}`,
    "-vf",
    look,
    "-g",
    `${gop}`,
    ..."-c:v libx264 -preset ultrafast -pix_fmt yuv420p".split(" "),
    out,
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--cut") {
  mkdirSync(DIR, { recursive: true });
  run([
    "-y",
    "-ss",
    process.argv[4] ?? "3600",
    "-i",
    resolve(process.argv[3]),
    "-t",
    "600",
    "-map",
    "0:v:0",
    "-map",
    "0:a:0",
    "-c",
    "copy",
    FILM,
  ]);
  console.log(`ตัดแล้ว ${FILM}`);
}
