// ตัดสินไฟล์ที่ตัดหรือรวมจากโปรแกรมจริง อ่านจากไฟล์อย่างเดียว ไม่เชื่อสิ่งที่โปรแกรมบอก (แผน encode ชั้น 2.5)
// ภาพอ่านเลขเฟรมที่เผาไว้ทุกเฟรม เสียงอ่านเวลาจากความถี่ ทั้งคู่ชี้กลับไปที่ต้นฉบับเดียวกัน จึงบอกได้ว่าเสียงกับภาพคลาดกันเท่าไหร่ตรงไหน
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { readFrames } from "../lib/frame-code.mjs";
import { readSound } from "../lib/sound-clock.mjs";
import { FPS } from "../make-test-media/join-files.mjs";

const PROBE = join("src-tauri", "tools", "ffprobe.exe"),
  FRAME = 1 / FPS;
/** รอยต่อเงียบได้ไม่เกินเท่านี้ คัดลอกเสียงตัดได้ทีละก้อน ก้อนใหญ่สุดในไฟล์เทสคือ FLAC 85 มิลลิวินาที */
export const QUIET = 0.1;

const timesOf = (file, what) => {
  const r = spawnSync(
    PROBE,
    ["-v", "error", "-select_streams", "V:0", "-show_entries", `${what}=pts_time`, "-of", "csv=p=0", file],
    { encoding: "utf8", windowsHide: true, maxBuffer: 1e8 },
  );
  if (r.status !== 0) throw new Error(`อ่านเวลาของเฟรมไม่ได้ ${r.stderr.trim()}`);
  return r.stdout
    .trim()
    .split(/\r?\n/)
    .map((l) => Number(l.split(",")[0]));
};

const orders = new Map();
/** จุดจบแรกตั้งแต่เฟรม b ที่คัดลอกถึงแล้วไม่มีเฟรมหลังจากนั้นติดมา · เฟรม B ใช้เฟรมหลังมันมาถอด จบกลางกลุ่มแล้วมีเฟรมเกินกับช่องโหว่ */
function cleanEnd(file, b) {
  if (!orders.has(file))
    orders.set(
      file,
      timesOf(file, "packet").map((t) => Math.round(t * FPS)),
    );
  const order = orders.get(file);
  for (let end = b; end < order.length; end++) {
    const last = order.findLastIndex((n) => n <= end);
    if (!order.slice(0, last + 1).some((n) => n > end)) return end;
  }
  return order.length - 1;
}
/** ตัดแบบไม่เข้ารหัสใหม่ต้องได้อะไร · media ช่องใน JOIN_MEDIA file ไฟล์นั้น span เลขเฟรมในไฟล์ [แรก, สุดท้าย]
 * early วินาทีที่เริ่มเร็วขึ้น late เฟรมที่จบช้าลง burned เลขบนภาพของเฟรมแรกกับสุดท้าย */
export function copyOf(media, file, [a, b]) {
  const key = Math.max(...media.keys.filter((k) => k <= a)),
    end = cleanEnd(file, b);
  return {
    key,
    early: (a - key) / FPS,
    late: end - b,
    frames: end - key + 1,
    burned: [media.from + key, media.from + end],
    mute: !media.audio.length,
  };
}
/** เข้ารหัสใหม่ต้องได้ตรงเฟรม */
export const exactOf = (media, [a, b]) => ({
  frames: b - a + 1,
  burned: [media.from + a, media.from + b],
  mute: !media.audio.length,
});
const count = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const ms = (x) => `${Math.round(x * 1000)} ms`;

/**
 * เทียบไฟล์กับที่ต้องได้ parts เรียงตามลำดับในไฟล์ คืนรายการที่ผิดเป็นข้อความ แยกเป็นภาพ จังหวะ เสียง · ว่างคือถูก
 * tracks จำนวนแทร็กเสียงที่ต้องวัด ใช้กับไฟล์เทสที่เสียงบอกเวลาเท่านั้น
 */
export function judge(file, parts, { tracks = 0, fade = 0 } = {}) {
  const want = parts.flatMap((p) => count(...p.burned)),
    got = readFrames(file),
    times = timesOf(file, "frame"),
    picture = [],
    pace = [],
    sound = [];
  if (got.length !== want.length) picture.push(`ได้ ${got.length} เฟรม ต้องได้ ${want.length}`);
  const at = want.findIndex((n, i) => got[i] !== n);
  if (at >= 0) picture.push(`เฟรมที่ ${at} ในไฟล์เป็นเลข ${got[at]} ต้องเป็น ${want[at]}`);
  for (let i = 1; i < times.length; i++) {
    const step = times[i] - times[i - 1];
    if (Math.abs(step - FRAME) > 0.0016) pace.push(`ระหว่างเฟรมที่ ${i - 1} กับ ${i} ห่าง ${ms(step)}`);
  }

  /** รอยต่อเป็นวินาทีของไฟล์ */
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + p.burned[1] - p.burned[0] + 1, 0)),
    seams = starts.slice(1).map((i) => times[i] ?? Infinity),
    whole = (times.at(-1) ?? 0) + FRAME;
  let worst = 0;
  for (let track = 0; track < tracks; track++) {
    const { at: hear, loud } = readSound(file, track);
    parts.forEach((p, i) => {
      const from = times[starts[i]] ?? 0,
        to = seams[i] ?? whole;
      if (p.mute) {
        if (loud((from + to) / 2) > 0.02) sound.push(`แทร็ก ${track + 1} ช่วงที่ ${i + 1} ต้องเงียบ`);
        return;
      }
      // วัดถี่ที่หัวกับท้ายช่วง ห่างตรงกลาง · เว้นขอบครึ่งหน้าต่างที่ใช้วัด ไม่งั้นได้เสียงสองฉากปนกัน
      const near = [0.02, 0.05, 0.08, 0.11, 0.15, 0.2, 0.3].filter((d) => d < (to - from) / 2 && d > fade / 2),
        spots = [...near.map((d) => from + d), (from + to) / 2, ...near.map((d) => to - d)];
      for (const t of spots) {
        const heard = hear(t),
          source = p.burned[0] / FPS + (t - from),
          edge = Math.min(t - from, to - t);
        if (heard === null) {
          if (edge > QUIET) sound.push(`แทร็ก ${track + 1} เงียบที่ ${t.toFixed(2)} วินาที`);
          continue;
        }
        const off = Math.abs(heard - source);
        // ก้อนเสียงของฉากข้าง ๆ ล้นรอยต่อมาได้ไม่เกินหนึ่งก้อน ตรงนั้นวัดได้เสียงของฉากก่อน ไม่ใช่เสียงคลาด
        if (edge < QUIET && off > 1) continue;
        worst = Math.max(worst, off);
        if (off > FRAME) sound.push(`แทร็ก ${track + 1} ที่ ${t.toFixed(2)} วินาที เสียงคลาดจากภาพ ${ms(off)}`);
      }
    });
  }
  return { picture, pace, sound, worst: ms(worst), seams, times };
}
