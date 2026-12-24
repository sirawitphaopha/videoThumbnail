// วัดคะแนนของเครื่องยนต์ตัวแทน ทีละเฟรมด้วยตัวกรองของ ffmpeg แล้วสรุปเป็น Score (live-engine.mjs)
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { FPS, ffmpeg, low1Of, meanOf } from "./live-media.mjs";

/** ตัวกรอง ไฟล์บันทึก กับตัวอ่านค่าของทุกเฟรม · SSIM เท่ากับ 1 เมื่อเหมือนกันทุกจุด */
const WAYS = {
  ssimulacra2: {
    filter: (log) => `ssim=stats_file=${log}`,
    read: (text) => [...text.matchAll(/All:([\d.]+)/g)].map((m) => Number(m[1]) * 100),
  },
  vmaf: {
    filter: (log) => `libvmaf=log_fmt=json:log_path=${log}:n_threads=8:shortest=1`,
    // เฟรมแรกไม่มีเฟรมก่อนหน้า โปรแกรมไม่นับ
    skip: 1,
    read: (text) => JSON.parse(text).frames.map((f) => f.metrics.vmaf),
  },
  // PSNR แทน ลำดับกับการจับคู่เฟรมเหมือนกัน
  xpsnr: {
    filter: (log) => `psnr=stats_file=${log}`,
    read: (text) => [...text.matchAll(/psnr_avg:(\S+)/g)].map((m) => (m[1] === "inf" ? 100 : Number(m[1]))),
  },
};
const round = (v) => Math.round(v * 1000) / 1000;

export function scorer({ TEMP, wrong }) {
  let serial = 0;
  /** from กับ seconds ช่วงของ a · shift เวลาของต้นฉบับตรงเฟรมแรกของ b · crop ขอบที่ไฟล์ใหม่ตัดออก */
  async function spots(kind, { a, b, from, seconds, crop, shift, keep }) {
    const { filter, read, skip = 0 } = WAYS[wrong === "name" ? "ssimulacra2" : kind],
      // ชื่อไฟล์ในสายตัวกรองห้ามมีภาษาไทยหรือเครื่องหมาย : ffmpeg ตัดคำผิด
      log = `score-${process.pid}-${++serial}.txt`,
      even = `settb=1/${FPS},setpts=N,format=yuv420p`,
      cut = crop ? `crop=iw-${crop.left + crop.right}:ih-${crop.top + crop.bottom}:${crop.left}:${crop.top},` : "";
    await ffmpeg(
      [
        ["-t", seconds, "-i", b, "-ss", from, "-t", seconds, "-i", a],
        ["-lavfi", `[0:V:0]${even}[d];[1:V:0]${cut}${even}[r];[d][r]${filter(log)}`, "-f", "null", "-"],
      ],
      { cwd: TEMP, ...keep },
    );
    const values = read(readFileSync(join(TEMP, log), "utf8"));
    rmSync(join(TEMP, log), { force: true });
    return values.map((value, n) => ({ at: round(shift + n / FPS), value: round(value) })).slice(skip);
  }
  function summed(kind, list) {
    const sorted = list.toSorted((x, y) => x.value - y.value),
      worst = [];
    for (const s of sorted) if (worst.length < 5 && worst.every((x) => Math.abs(x.at - s.at) >= 1)) worst.push(s);
    const values = list.map((s) => s.value),
      mean = round(meanOf(values));
    return {
      kind,
      mean,
      low1: wrong === "low1" ? mean : round(low1Of(values)),
      min: sorted[0].value,
      worst: wrong === "flip" ? worst.toReversed() : worst,
      frames: list.length,
      notes: [],
      why: "",
    };
  }
  /** จุดหนึ่งแทนหลายเฟรม เก็บค่าที่แย่สุดของช่วงนั้น */
  function points(list) {
    const width = Math.ceil(list.length / 2000);
    return Array.from({ length: Math.ceil(list.length / width) }, (_, i) =>
      list.slice(i * width, (i + 1) * width).reduce((a, b) => (b.value < a.value ? b : a)),
    ).map(({ at, value }) => [at, value]);
  }
  const sizeOf = (file) => {
    const r = spawnSync(
      resolve("src-tauri/tools/ffprobe.exe"),
      ["-v", "error", "-select_streams", "V:0", "-show_entries", "stream=width,height", "-of", "json", file],
      { encoding: "utf8", windowsHide: true },
    );
    return JSON.parse(r.stdout).streams[0];
  };
  return { spots, summed, points, sizeOf };
}
