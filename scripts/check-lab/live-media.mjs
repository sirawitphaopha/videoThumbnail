// คำตอบที่ถูกของห้องลองค่ากับคะแนน อ่านจากไฟล์หนังตรง ๆ ไม่ผ่านโปรแกรม จึงใช้ตัดสินโปรแกรมได้ (แผน encode ชั้น 4.2)
// ความสว่าง การเคลื่อนไหว และลายละเอียดของทุกเฟรม · VMAF ทีละเฟรมจาก ffmpeg ที่แนบ · โปรเซส ffmpeg ที่รันอยู่
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { encodeMedia } from "../make-test-media/encode-files.mjs";

const TOOL = (name) => resolve("src-tauri/tools", `${name}.exe`),
  QUIET = ["-hide_banner", "-nostdin", "-loglevel", "error"];
export const FPS = 24;
export const PRESET = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8")).find(
  (p) => p.id === "general-h264-very-fast",
);

/** รัน ffmpeg จนจบ คืนสิ่งที่ออกทาง stdout · alive จดโปรเซสไว้ให้หยุดได้ */
export function ffmpeg(args, { cwd, alive } = {}) {
  return new Promise((ok, bad) => {
    const child = spawn(TOOL("ffmpeg"), [...QUIET, ...args.flat().map(String)], { cwd, windowsHide: true }),
      out = [];
    let why = "";
    alive?.add(child);
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => (why += d));
    child.on("close", (code) => {
      alive?.delete(child);
      if (code === 0) ok(Buffer.concat(out));
      else bad(new Error(why.trim().split("\n").at(-1)?.slice(0, 300) || `ffmpeg หยุดด้วยรหัส ${code}`));
    });
  });
}
export function lengthOf(file) {
  const r = spawnSync(TOOL("ffprobe"), ["-v", "error", "-show_format", "-of", "json", file], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (r.status !== 0) throw new Error(`อ่าน ${basename(file)} ไม่ได้ ${r.stderr.trim()}`);
  return Number(JSON.parse(r.stdout).format.duration);
}

const [W, H] = [64, 36];
/** ทุกเฟรมเป็นเลขสามตัว light สว่างเฉลี่ย move ต่างจากเฟรมก่อนแค่ไหน detail จุดข้างเคียงต่างกันแค่ไหน */
export async function looks(file) {
  const raw = await ffmpeg([
      ["-i", file, "-map", "0:V:0", "-vf", `scale=${W}:${H}:flags=area,format=gray`],
      ["-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    ]),
    size = W * H,
    count = raw.length / size;
  return Array.from({ length: count }, (_, n) => {
    const at = n * size;
    let light = 0,
      move = 0,
      detail = 0;
    for (let i = 0; i < size; i++) {
      light += raw[at + i];
      if (n) move += Math.abs(raw[at + i] - raw[at + i - size]);
      if (i % W) detail += Math.abs(raw[at + i] - raw[at + i - 1]);
    }
    return { light: light / size, move: move / size, detail: detail / size };
  });
}
const middle = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
/** ค่ากลางของช่วงหนึ่ง เฟรมที่ตัดฉากเฟรมเดียวไม่ลากค่าไป */
export const spanLook = (frames, from, to) => {
  const part = frames.slice(Math.round(from * FPS), Math.round(to * FPS));
  return Object.fromEntries(["light", "move", "detail"].map((k) => [k, middle(part.map((f) => f[k]))]));
};
/** อยู่อันดับที่เท่าไรของทุกช่วงที่ยาวเท่ากันในเรื่อง 0 ต่ำสุด 1 สูงสุด */
export function rankOf(frames, key, { from, to }) {
  const long = to - from,
    all = Array.from({ length: Math.floor((frames.length / FPS - long) * 2) }, (_, i) =>
      spanLook(frames, i / 2, i / 2 + long),
    ).map((x) => x[key]),
    mine = spanLook(frames, from, to)[key];
  return all.filter((v) => v < mine).length / all.length;
}

/**
 * VMAF ของทุกเฟรม · a ต้นฉบับ b ไฟล์ที่เทียบ from เริ่มที่วินาทีไหนของต้นฉบับ seconds ยาวเท่าไร
 * ให้ทั้งสองข้างนับเฟรมใหม่จากศูนย์ เวลาใน MKV ปัดเป็นมิลลิวินาที จับคู่ด้วยเวลาแล้วบางเฟรมคลาด
 */
export async function vmafOf(a, b, { from = 0, seconds, temp }) {
  const log = `vmaf-${process.pid}-${Math.round(from * 1000)}-${basename(b).replace(/[^\w.-]/g, "")}.json`,
    even = `settb=1/${FPS},setpts=N,format=yuv420p`;
  await ffmpeg(
    [
      ["-i", b, "-ss", from, "-t", seconds, "-i", a],
      [
        "-lavfi",
        `[0:V:0]${even}[d];[1:V:0]${even}[r];[d][r]libvmaf=log_fmt=json:log_path=${log}:n_threads=8:shortest=1`,
      ],
      ["-f", "null", "-"],
    ],
    { cwd: temp },
  );
  const { frames } = JSON.parse(readFileSync(join(temp, log), "utf8"));
  rmSync(join(temp, log), { force: true });
  // เฟรมแรกไม่มีเฟรมก่อนหน้า VMAF ให้ต่ำผิดจริงทุกครั้ง (วัดได้ 88.8 ทั้งที่เฟรมถัดไป 100) โปรแกรมไม่นับ ตัวตรวจจึงไม่นับ
  return frames.slice(1).map((f) => f.metrics.vmaf);
}
export const meanOf = (list) => list.reduce((a, b) => a + b, 0) / list.length;
/** ร้อยละหนึ่งที่แย่สุด อย่างน้อยหนึ่งเฟรม */
export const low1Of = (list) =>
  meanOf(list.toSorted((a, b) => a - b).slice(0, Math.max(1, Math.round(list.length / 100))));

/** เลขโปรเซสของ ffmpeg ที่รันอยู่ในเครื่อง */
export const pids = () => {
  const r = spawnSync("tasklist", ["/fo", "csv", "/nh", "/fi", "IMAGENAME eq ffmpeg.exe"], {
    encoding: "utf8",
    windowsHide: true,
  });
  return [...r.stdout.matchAll(/^"[^"]+","(\d+)"/gm)].map((m) => m[1]);
};

/** เฉพาะตัวที่คำสั่งมีคำนี้ งานอื่นในเครื่องที่ใช้ ffmpeg อยู่ไม่ปน · ช้าราวหนึ่งวินาที ใช้จับครั้งเดียว · คำต้องเป็นอังกฤษ PowerShell ส่งไทยกลับมาเพี้ยน */
export const pidsOf = (word) => {
  const script = `Get-CimInstance Win32_Process -Filter "name='ffmpeg.exe'" | Where-Object { $_.CommandLine -like '*${word}*' } | ForEach-Object { $_.ProcessId }`,
    r = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], { encoding: "utf8", windowsHide: true });
  return r.stdout.split(/\s+/).filter(Boolean);
};

/** หนังของตัวแทนเครื่องยนต์ ย่อและตัดให้สั้น ตัวตรวจพิสูจน์ตัวเองได้ในไม่กี่นาที */
export const smallFilm = (key, seconds, to) =>
  ffmpeg([
    ["-i", encodeMedia(key), "-map", "0:V:0", "-t", seconds],
    ["-vf", "scale=-2:480", "-c:v", "libx264", "-preset", "ultrafast", "-crf", 8, to],
  ]).then(() => dirname(to));
