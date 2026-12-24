// เลือกสามฉากกับคาดขนาดทั้งไฟล์ ของเครื่องยนต์ตัวแทน (live-engine.mjs) · คาดแบบเดียวกับ src-tauri/src/vencode/size.rs
import { rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { ffmpeg, lengthOf, looks, spanLook } from "./live-media.mjs";

/** ตัวเลือกของตัวเข้ารหัสจาก VideoSpec เฉพาะช่องที่ตัวตรวจตั้ง */
export const video = ({ encoder, rate, params, bits }) => [
  ["-c:v", encoder === "x265" ? "libx265" : "libx264", "-crf", rate.crf, "-preset", params.preset],
  ["-pix_fmt", bits === 10 ? "yuv420p10le" : "yuv420p"],
  encoder === "x265" ? ["-x265-params", "log-level=error"] : [],
];
/** ตัดขอบออก */
export const cut = (crop) =>
  crop ? ["-vf", `crop=iw-${crop.left + crop.right}:ih-${crop.top + crop.bottom}:${crop.left}:${crop.top}`] : [];

export function filmer(wrong) {
  async function scenesOf(path) {
    const frames = await looks(path),
      long = lengthOf(path),
      starts = Array.from({ length: Math.max(1, Math.floor(long - 4) + 1) }, (_, i) => i),
      left = new Set(starts);
    /** ช่วงที่ค่านี้น้อยสุดหรือมากสุด ไม่ซ้อนกับที่เลือกไปแล้ว */
    const best = (key, sign) => {
      const [at] = [...left].sort((a, b) => sign * (spanLook(frames, a, a + 4)[key] - spanLook(frames, b, b + 4)[key]));
      for (const s of starts) if (Math.abs(s - at) < 4) left.delete(s);
      return at;
    };
    const order = { dark: ["light", wrong === "dark" ? -1 : 1], fast: ["move", -1], flat: ["detail", 1] },
      made = [];
    for (const [why, [key, sign]] of Object.entries(order)) {
      if (!left.size) break;
      const from = best(key, sign);
      made.push({ why, from, to: Math.min(long, from + 4), name: "", note: "" });
    }
    return made;
  }

  /** คาดทั้งไฟล์แบบ size.rs ลองสี่ช่วงช่วงละห้าวินาที แล้วใช้ความต่างของแต่ละช่วงเป็นช่วงที่น่าจะเป็น */
  async function wholeOf(path, spec, crop, dir, keep) {
    const long = lengthOf(path),
      spots = long <= 20 ? [[0, long]] : [0, 1, 2, 3].map((i) => [(long * (i + 0.5)) / 4 - 2.5, 5]),
      rates = [];
    for (const [i, [from, seconds]] of spots.entries()) {
      const out = join(dir, `คาด-${i}.mkv`);
      await ffmpeg(
        [["-y", "-ss", from, "-t", seconds, "-i", path, "-map", "0:V:0"], cut(crop), ...video(spec.video), out],
        keep,
      );
      rates.push(statSync(out).size / seconds);
      rmSync(out);
    }
    const mean = rates.reduce((a, b) => a + b) / rates.length,
      spread =
        rates.length === 1 ? mean * 0.02 : Math.sqrt(rates.reduce((n, r) => n + (r - mean) ** 2, 0) / rates.length),
      share = wrong === "size" ? 0.4 : 1,
      size = (r) => Math.round(Math.max(0, r) * long * share);
    return { bytes: size(mean), low: size(mean - spread), high: size(mean + spread) };
  }
  return { scenesOf, wholeOf };
}
