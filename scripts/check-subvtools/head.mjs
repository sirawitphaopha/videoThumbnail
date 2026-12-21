// head · ส่วนหนึ่งของ check-subvtools.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 9 ถึง 67 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";
import { linesOf } from "../lib/lines.mjs";

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv";
const TMP = "D:/dev/tmp/ชั้นแก้ซับเครื่องมือภาพ";
const MOVIE = `${TMP}/ฉากตัด (2025).mkv`.replaceAll("/", "\\");
const SHOT = "docs/report-2026-11-14/เครื่องมือบนภาพ";
const FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe";
const FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });
copyFileSync(SRC, MOVIE);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 10000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(120);
  }
  return false;
};
const S = "window.__subEdit";
const L = "window.__subVisualLib";
const mouse = (type, x, y, extra = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...extra });
/** ค่าสีของจุดหนึ่งในไฟล์ PNG [r g b a] ผ่าน ffmpeg */
const px = (file, x, y) => [
  ...execFileSync(FF, [
    "-v",
    "error",
    "-i",
    file,
    "-vf",
    `crop=1:1:${x}:${y}`,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-",
  ]),
];
const probe = (file) =>
  execFileSync(FP, ["-v", "error", "-show_entries", "stream=width,height,pix_fmt", "-of", "csv=p=0", file])
    .toString()
    .trim();

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const keep = await q(
  "try { return [localStorage.getItem('se-vzoom'), localStorage.getItem('se-vauto')]; } catch { return [null, null]; }",
);

export {
  copyFileSync,
  mkdirSync,
  readdirSync,
  rmSync,
  execFileSync,
  connect,
  sleep,
  linesOf,
  SRC,
  TMP,
  MOVIE,
  SHOT,
  FF,
  FP,
  c,
  q,
  results,
  check,
  waitFor,
  S,
  L,
  mouse,
  px,
  probe,
  keep,
};
