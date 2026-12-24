// ไฟล์เทสของหน้าเทียบเฟรมสามไฟล์ แปลงธรรมดา ตัดหัวเรื่อง เปลี่ยนเฟรมเรตกับขนาด (แผน encode ชั้น 4.1 · ข้อตกลง 4.1 หัวข้อ 4)
// เรียกจาก scripts/make-test-media.mjs · ใช้ไฟล์เทส 1 นาทีของชุด encode เป็นต้นฉบับ · สร้างเสร็จแต่ละไฟล์อ่านเลขเฟรมกลับมาเทียบทุกเฟรม
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { readFrames } from "../lib/frame-code.mjs";
import { COMPARE_MEDIA, HEAD, compareMedia } from "./compare-files.mjs";
import { encodeMedia } from "./encode-files.mjs";
import { TMP, ffmpeg, tmp } from "./encode-tools.mjs";

const SRC = ["-i", encodeMedia("main"), "-map_chapters", -1, "-map_metadata", -1, "-map", "0:V:0"],
  COLOR = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"],
  /** เวลาของทุกเฟรมตามที่ตัวกรองให้ ไม่ให้ ffmpeg เติมหรือทิ้งเฟรมเอง */
  KEEP = ["-fps_mode", "passthrough"];

/** บีบหนักกว่าต้นฉบับทุกไฟล์ คนละตัวเข้ารหัส ชนิดเฟรมจะได้ไม่ตรงกันเหมือนไฟล์จริง */
const MAKE = {
  plain: (out) => ffmpeg(SRC, KEEP, "-c:v", "libx264", "-preset", "fast", "-crf", 30, COLOR, out),
  head: (out) =>
    ffmpeg(
      [...SRC, ...KEEP, "-vf", `trim=start_frame=${HEAD},setpts=PTS-STARTPTS,format=yuv420p10le`],
      ["-c:v", "libx265", "-preset", "fast", "-crf", 28, "-x265-params", "log-level=error", ...COLOR, out],
    ),
  // เวลาในไฟล์ MKV ปัดเป็นมิลลิวินาที สิบเฟรมที่อยู่กึ่งกลางพอดีจึงลงช่องผิด ตั้งเวลาใหม่ให้ตรงก่อน (ลองแล้ว)
  rate: (out) =>
    ffmpeg(
      [
        ...SRC,
        ...KEEP,
        "-vf",
        "settb=1/24,setpts=N,fps=30000/1001:round=near,scale=1280:720:flags=lanczos,format=yuv420p10le",
      ],
      ["-c:v", "libsvtav1", "-preset", 8, "-crf", 36, ...COLOR, out],
    ),
};

/** เลขบนภาพทุกเฟรมตรงกับที่ต้องเป็นไหม */
export function proveCompare(key, file = compareMedia(key)) {
  const got = readFrames(file),
    want = COMPARE_MEDIA[key].frames,
    wrong = want.flatMap((n, i) => (got[i] === n ? [] : [`เฟรม ${i} ได้ ${got[i]} ต้องเป็น ${n}`]));
  return {
    ok: got.length === want.length && !wrong.length,
    text: `${got.length} เฟรม จาก ${want.length} ${wrong.length ? `ผิด ${wrong.length} (${wrong.slice(0, 4).join(" · ")})` : "เลขบนภาพตรงทุกเฟรม"}`,
  };
}

const force = process.argv.includes("--force");
mkdirSync(TMP, { recursive: true });
try {
  if (!existsSync(encodeMedia("main"))) throw new Error("ยังไม่มีไฟล์เทส 1 นาที สร้างชุด encode ก่อน (--only=encode)");
  for (const [key, make] of Object.entries(MAKE)) {
    const { name } = COMPARE_MEDIA[key],
      out = compareMedia(key);
    if (existsSync(out) && !force) {
      console.log(`มีแล้ว  encode/${name}`);
      continue;
    }
    const part = tmp(`เสร็จ-${name}`);
    make(part);
    const { ok, text } = proveCompare(key, part);
    if (!ok) throw new Error(`${name} ไม่ตรงที่ตั้งใจ ${text}`);
    renameSync(part, out);
    console.log(`สร้างแล้ว  encode/${name} ${(statSync(out).size / 1e6).toFixed(1)} MB · ${text}`);
  }
} catch (e) {
  console.log(`พัง  ชุด compare\n${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
