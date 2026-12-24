// สร้างหนังสมมติไว้ลองหาหนังซ้ำในโปรแกรมจริง (BUGS ข้อ 1186 · แผน encode ชั้น 6.2)
// คู่ที่ต้องเจอ เรื่องเดียวกันคนละขนาด คนละขอบดำ มีโลโก้นำหน้าสิบวินาที · คู่ที่ต้องไม่เจอ สองตอนที่เพลงเปิดเดียวกัน กับคนละเรื่อง
// ใช้: import { makeMovies } from "./make-test-media/same-movie.mjs"
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const FFMPEG = resolve("src-tauri/tools/ffmpeg.exe");

function ffmpeg(args, out) {
  const r = spawnSync(FFMPEG, ["-v", "error", "-nostdin", "-y", ...args, out], { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`สร้าง ${out} ไม่ได้ ${r.stderr.trim()}`);
  return out;
}
/** ฉากละสามวินาที แต่ละฉากมีก้อนสว่างสามก้อนคนละที่ ลายไม่ซ้ำกันจาก seed */
function picture(seed, seconds) {
  const scene = `(floor(T/3)+${seed}*1000)`,
    place = (k) => `abs(mod(sin(${scene}*${k}.7)*43758.5\\,1))`,
    blob = (n) => `130*exp(-(pow(X/W-${place(n * 7 + 1)}\\,2)+pow(Y/H-${place(n * 7 + 2)}\\,2))*18)`,
    light = `30+${blob(1)}+${blob(2)}+${blob(3)}`;
  return `nullsrc=s=320x180:r=4:d=${seconds},geq=lum='${light}':cb=118:cr=136`;
}
const join_ = (parts, more = "") => [
  ...parts.flatMap((p) => ["-f", "lavfi", "-i", p]),
  "-filter_complex",
  `${parts.map((_, i) => `[${i}]`).join("")}concat=n=${parts.length}:v=1${more}[v]`,
  "-map",
  "[v]",
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
];

/** คืนที่อยู่ไฟล์ { big, small, one, two, other } */
export function makeMovies(dir) {
  mkdirSync(dir, { recursive: true });
  const at = (name) => join(dir, `${name}.mkv`),
    story = picture(1, 600),
    song = picture(9, 90),
    black = "color=black:s=320x180:r=4:d=10";
  return {
    big: ffmpeg([...join_([story], ",scale=1280:720"), "-crf", "18", "-g", "40"], at("หนังเทสซ้ำ ฉบับเต็ม")),
    small: ffmpeg(
      [...join_([black, story], ",scale=640:360,pad=640:480:0:60"), "-crf", "30", "-g", "12"],
      at("Test Same Movie 360p"),
    ),
    one: ffmpeg([...join_([picture(3, 120), song, picture(4, 390)]), "-g", "40"], at("เรื่องเทสตอน - 01")),
    two: ffmpeg([...join_([picture(5, 150), song, picture(6, 360)]), "-g", "40"], at("เรื่องเทสตอน - 02")),
    other: ffmpeg([...join_([picture(8, 600)]), "-g", "40"], at("คนละเรื่อง")),
  };
}
