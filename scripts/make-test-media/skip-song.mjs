// สร้างสี่ตอนของเรื่องสมมติไว้ลองหาเพลงเปิดเพลงปิดในโปรแกรมจริง (BUGS ข้อ 1185 · แผน encode ชั้น 6.1)
// ทุกตอนมีเพลงเดียวกันคนละเวลา ภาพเปลี่ยนสีตรงเฟรมแรกของเพลงกับเฟรมแรกหลังเพลง จึงรู้จุดที่ถูกเป็นเลขเฟรม
// ตอนที่ 4 ไม่มีเพลงเลย · ใช้: import { makeEpisodes, EPISODES } from "./make-test-media/skip-song.mjs"
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const FFMPEG = resolve("src-tauri/tools/ffmpeg.exe"),
  RATE = 11025,
  FPS = 24;
/** วินาทีที่เพลงเริ่ม เพลงยาว 90 วินาที ตอนหนึ่งยาว 640 วินาที · null คือไม่มีเพลง */
export const SONG = 90;
export const LONG = 640;
export const EPISODES = [
  { name: "เรื่องเทสเพลง - 01.mkv", op: 40, ed: 520, audio: ["aac", "-b:a", "96k"] },
  { name: "เรื่องเทสเพลง - 02.mkv", op: 75, ed: 505, audio: ["libopus", "-b:a", "64k"] },
  { name: "เรื่องเทสเพลง - 03.mkv", op: 12, ed: 540, audio: ["flac"] },
  { name: "เรื่องเทสเพลง - 04.mkv", op: null, ed: null, audio: ["aac", "-b:a", "128k"] },
];

/** ทำนองสุ่มที่ทำซ้ำได้ เปลี่ยนโน้ตสามเสียงทุกหนึ่งในสี่วินาที */
function tune(seed, seconds) {
  const out = new Int16Array(seconds * RATE),
    step = Math.floor(RATE / 4);
  let x = (seed * 2654435761) >>> 0 || 1;
  const next = () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>>= 0);
  };
  for (let from = 0; from < out.length; from += step) {
    const notes = [0, 1, 2].map(() => 110 * 2 ** ((next() % 48) / 12));
    for (let n = 0; n < step && from + n < out.length; n++)
      out[from + n] = 6000 * notes.reduce((sum, f) => sum + Math.sin((2 * Math.PI * f * n) / RATE), 0);
  }
  return out;
}

export function makeEpisodes(dir) {
  mkdirSync(dir, { recursive: true });
  const songs = { op: tune(7, SONG), ed: tune(8, SONG) };
  return EPISODES.map(({ name, op, ed, audio }, n) => {
    const sound = tune(100 + n, LONG),
      raw = join(dir, `${n}.pcm`),
      out = join(dir, name);
    for (const [key, at] of Object.entries({ op, ed })) if (at !== null) sound.set(songs[key], at * RATE);
    writeFileSync(raw, Buffer.from(sound.buffer));
    // ภาพสีเดียวแต่ละช่วง ต่อกันตรงเฟรมที่เพลงเริ่มกับจบ
    const cuts = [0, ...(op === null ? [] : [op, op + SONG, ed, ed + SONG]), LONG],
      colors = ["darkgreen", "white", "navy", "yellow", "maroon"],
      inputs = cuts
        .slice(1)
        .flatMap((to, i) => ["-f", "lavfi", "-i", `color=${colors[i]}:s=320x180:r=${FPS}:d=${to - cuts[i]}`]),
      count = cuts.length - 1,
      join_ = Array.from({ length: count }, (_, i) => `[${i}]`).join("");
    // prettier-ignore
    const r = spawnSync(FFMPEG, ["-v", "error", "-nostdin", "-y", ...inputs, "-f", "s16le", "-ar", String(RATE), "-ac", "1", "-i", raw,
      "-filter_complex", `${join_}concat=n=${count}:v=1[v]`, "-map", "[v]", "-map", `${count}:a`,
      "-c:v", "libx264", "-preset", "ultrafast", "-c:a", ...audio, "-ar", "48000", out], { encoding: "utf8", windowsHide: true });
    rmSync(raw, { force: true });
    if (r.status !== 0) throw new Error(`สร้าง ${name} ไม่ได้ ${r.stderr.trim()}`);
    return out;
  });
}
