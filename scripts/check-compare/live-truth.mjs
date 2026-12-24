// คำตอบที่ถูกของไฟล์เทสหน้าเทียบเฟรม อ่านจากไฟล์หนังตรง ๆ ไม่ผ่านโปรแกรม จึงใช้ตัดสินโปรแกรมได้ (แผน encode ชั้น 4.1)
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { FPS } from "../make-test-media/compare-files.mjs";

const TOOLS = join("src-tauri", "tools"),
  MAX = 2 ** 30;
/** เฟรมแรกของทุกฉากในไฟล์เทส 1 นาที */
export const CUTS = [240, 480, 720, 960, 1200, 1320, 1344, 1368, 1392, 1416];

function run(tool, args) {
  const r = spawnSync(join(TOOLS, `${tool}.exe`), args.flat().map(String), { windowsHide: true, maxBuffer: MAX });
  if (r.status !== 0) throw new Error(`${tool} อ่านไฟล์ไม่ได้ ${r.stderr.toString("utf8").trim().slice(0, 300)}`);
  return r.stdout;
}
const later = (tool, args) =>
  new Promise((ok, bad) => {
    const child = spawn(join(TOOLS, `${tool}.exe`), args.flat().map(String), { windowsHide: true }),
      out = [];
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.resume();
    child.on("close", (code) => (code ? bad(new Error(`${tool} อ่านไฟล์ไม่ได้ รหัส ${code}`)) : ok(Buffer.concat(out))));
  });

/** เวลากับชนิดของทุกเฟรมในไฟล์ ตามลำดับที่เล่น */
export async function framesOf(file) {
  const out = await later("ffprobe", [
    ["-v", "error", "-select_streams", "V:0", "-show_entries", "frame=pts_time,pict_type", "-of", "json"],
    file,
  ]);
  return JSON.parse(out).frames.map((f) => ({ at: Number(f.pts_time), type: f.pict_type }));
}
export function factsOf(file) {
  const [s] = JSON.parse(
    run("ffprobe", ["-v", "error", "-select_streams", "V:0", "-show_streams", "-of", "json", file]),
  ).streams;
  return { width: s.width, height: s.height, fps: s.avg_frame_rate.split("/").reduce((a, b) => a / b) };
}
/** ความสว่างเฉลี่ยของทุกเฟรม 0 ถึง 255 */
export async function lightOf(file) {
  const [w, h] = [32, 18],
    raw = await later("ffmpeg", [
      ["-hide_banner", "-nostdin", "-loglevel", "error", "-i", file, "-map", "0:V:0"],
      ["-vf", `scale=${w}:${h}:flags=area,format=gray`, "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    ]);
  return Array.from(
    { length: raw.length / (w * h) },
    (_, n) => raw.subarray(n * w * h, (n + 1) * w * h).reduce((a, b) => a + b, 0) / (w * h),
  );
}

/** เลขบนภาพที่ถูกของไฟล์นี้ตรงเวลา at ของต้นฉบับ · list คือเลขบนภาพของทุกเฟรม times คือเวลาในไฟล์
 * เวลาในไฟล์ MKV ปัดเป็นมิลลิวินาที เฟรมที่อยู่กึ่งกลางพอดีระหว่างสองเฟรมของต้นฉบับจึงถูกได้ทั้งคู่ */
export function wanted({ list, times, offset }, at) {
  const far = times.map((t) => Math.abs(t.at + offset - at)),
    near = Math.min(...far);
  if (near > 0.75 / FPS) return [];
  return [...new Set(far.flatMap((d, i) => (d <= near + 0.0015 ? [list[i]] : [])))];
}

/** ต่างกันมากสุดกี่ระดับสี ระหว่างภาพที่โปรแกรมส่งมากับเฟรมที่ n ของไฟล์ · ภาพ 16 บิตก็เทียบได้ */
export function worstOff(picture, file, n) {
  const raw = (args) =>
    run("ffmpeg", [
      ["-hide_banner", "-nostdin", "-loglevel", "error", ...args],
      ["-frames:v", 1, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
    ]);
  const mine = raw(["-i", file, "-map", "0:V:0", "-vf", `select=eq(n\\,${n}),scale=in_color_matrix=bt709:in_range=tv`]),
    theirs = raw(["-i", picture]);
  if (mine.length !== theirs.length) return Infinity;
  let worst = 0;
  for (let i = 0; i < mine.length; i++) worst = Math.max(worst, Math.abs(mine[i] - theirs[i]));
  return worst;
}

/** ffmpeg กี่ตัวที่รันอยู่ในเครื่องตอนนี้ */
export function running() {
  const r = spawnSync("tasklist.exe", ["/FI", "IMAGENAME eq ffmpeg.exe", "/FO", "CSV", "/NH"], {
    encoding: "utf8",
    windowsHide: true,
  });
  return r.stdout.split("\n").filter((l) => l.toLowerCase().includes("ffmpeg.exe")).length;
}

/** คลิปคนละเรื่องยี่สิบวินาที จับคู่กับไฟล์เทสต้องไม่เจอ */
export const makeStranger = (out) =>
  run("ffmpeg", [
    ["-hide_banner", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=s=1280x720:r=24"],
    ["-t", 20, "-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", out],
  ]);
