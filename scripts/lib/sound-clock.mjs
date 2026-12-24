// เสียงที่บอกเวลาได้ ความถี่ไต่ขึ้นวินาทีละ 200 เฮิรตซ์ อ่านความถี่กลับมาเป็นวินาทีของต้นฉบับ (แผน encode ชั้น 2.5)
// ใช้คู่กับเลขเฟรมที่เผาในภาพ (frame-code.mjs) วัดได้ว่าเสียงกับภาพตรงกันไหมทุกจุด รวมหลังรอยต่อของไฟล์ที่ต่อกันหลายฉาก
// 60 วินาทีจบที่ 12,300 เฮิรตซ์ AAC 192 kbps ยังเก็บครบ
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), "../../src-tauri/tools"),
  LOW = 300,
  CLIMB = 200,
  RATE = 48000,
  /** ช่วงที่ใช้วัดหนึ่งครั้ง สั้นกว่าหนึ่งเฟรมของหนัง 24 เฟรมต่อวินาที */
  WINDOW = 0.03,
  /** เหลื่อมไม่เกินเท่านี้คือเศษจากการปัด ไม่ใช่ช่องโหว่ */
  SLACK = 0.002;

/** ตัวกรองต้นทางของ ffmpeg เริ่มที่วินาที from ของต้นฉบับ ยาว seconds */
export const soundClock = (from, seconds) =>
  `aevalsrc=exprs='0.4*sin(2*PI*(${LOW}*(t+${from})+${CLIMB / 2}*(t+${from})*(t+${from})))|0.4*sin(2*PI*(${LOW}*(t+${from})+${CLIMB / 2}*(t+${from})*(t+${from})))':c=stereo:s=${RATE}:d=${seconds}`;

function run(tool, args) {
  const r = spawnSync(join(TOOLS, `${tool}.exe`), args, { windowsHide: true, maxBuffer: 2 ** 30 });
  if (r.status !== 0) throw new Error(`${tool} อ่านเสียงไม่ได้ ${r.stderr.toString("utf8").trim()}`);
  return r.stdout;
}

/**
 * อ่านเสียงแทร็กที่ track (นับเฉพาะเสียง) ทั้งไฟล์ · วางตามเวลาที่เขียนไว้ในไฟล์แบบที่ตัวเล่นทำ ช่องโหว่จึงเห็นเป็นช่องโหว่
 * at(t) วินาทีของต้นฉบับที่ได้ยินตอนวินาที t ของไฟล์ เงียบ เสียงหมด หรือคร่อมรอยต่อเป็น null · loud(t) ความดังรอบ t 0 ถึง 1
 */
export function readSound(file, track = 0) {
  const pick = `a:${track}`,
    table = run("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      pick,
      "-show_entries",
      "frame=pts_time,nb_samples",
      "-of",
      "csv=p=0",
      file,
    ])
      .toString("utf8")
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(",").map(Number)),
    raw = run("ffmpeg", [
      "-v",
      "error",
      "-nostdin",
      "-i",
      file,
      "-map",
      `0:${pick}`,
      "-ac",
      "1",
      "-ar",
      String(RATE),
      "-f",
      "f32le",
      "-",
    ]),
    all = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2),
    total = table.reduce((n, [, count]) => n + count, 0);
  // ตัวถอดทิ้งตัวอย่างหัวท้ายไม่เท่ากันแล้วตำแหน่งจะเลื่อนทั้งไฟล์ ผลที่ได้เชื่อไม่ได้
  if (Math.abs(total - all.length) > 8) throw new Error(`นับตัวอย่างเสียงไม่ตรง ${total} กับ ${all.length}`);
  const end = Math.max(...table.map(([pts, count]) => pts + count / RATE)),
    line = new Float32Array(Math.ceil((end + SLACK) * RATE) + 1),
    /** ตรงไหนมีเสียงเขียนไว้จริง ช่องโหว่กับหลังเสียงหมดเป็นศูนย์ */
    filled = new Uint8Array(line.length);
  let read = 0,
    next = 0;
  for (const [pts, count] of table) {
    // เวลาใน MKV ปัดเป็นมิลลิวินาที วางตามนั้นตรง ๆ แล้วคลื่นขาดทุกก้อน ความถี่ที่วัดได้เพี้ยนไปครึ่งวินาที (เจอจริง)
    const asked = Math.max(0, Math.round(pts * RATE)),
      from = Math.abs(asked - next) < SLACK * RATE ? next : asked;
    line.set(all.subarray(read, read + count), from);
    filled.fill(1, from, from + count);
    read += count;
    next = from + count;
  }
  const slice = (t, wide, list = line) =>
    list.subarray(Math.max(0, Math.round((t - wide / 2) * RATE)), Math.round((t + wide / 2) * RATE));
  const loud = (t, wide = WINDOW) => {
    const part = slice(t, wide);
    return part.length ? Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length) : 0;
  };
  function at(t) {
    const part = slice(t, WINDOW);
    // หน้าต่างคร่อมจุดที่เสียงหมด วัดแล้วได้ความถี่ครึ่งเดียว
    if (part.length < WINDOW * RATE - 2 || slice(t, WINDOW, filled).includes(0) || loud(t) < 0.02) return null;
    // จุดที่คลื่นข้ามศูนย์ขาขึ้น คิดเศษระหว่างสองตัวอย่างด้วย
    const ups = [];
    for (let i = 1; i < part.length; i++)
      if (part[i - 1] < 0 && part[i] >= 0) ups.push(i - part[i] / (part[i] - part[i - 1]));
    if (ups.length < 5) return null;
    // สองครึ่งคนละความถี่คือคร่อมรอยต่อของสองฉาก
    const half = ups.length >> 1,
      pace = (a, b) => ((b - a) * RATE) / (ups[b] - ups[a]);
    if (Math.abs(pace(0, half) - pace(half, ups.length - 1)) > 40) return null;
    const hz = ((ups.length - 1) * RATE) / (ups.at(-1) - ups[0]),
      // ความถี่ที่ได้เป็นของกลางช่วงที่นับ ไม่ใช่กลางหน้าต่างพอดี
      middle = (ups.at(-1) + ups[0]) / 2 / RATE - part.length / 2 / RATE;
    return (hz - LOW) / CLIMB - middle;
  }
  return { at, loud, seconds: end };
}
