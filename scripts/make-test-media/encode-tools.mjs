// ตัวเรียกเครื่องมือของตัวสร้างไฟล์เทสระบบ encode กับที่พักของที่ทำไม่เสร็จ (BUGS ข้อ 1068 1074)
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ENCODE_DIR } from "./encode-files.mjs";

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), "../../src-tauri/tools");
/** ของที่ทำไม่เสร็จอยู่ในนี้ ชื่อจริงมีแต่ไฟล์ที่เสร็จแล้ว */
export const TMP = join(ENCODE_DIR, ".กำลังทำ");
export const tmp = (name) => join(TMP, name);

/** รันแล้วคืนสิ่งที่พิมพ์ออกมาเป็นไบต์ */
export function run(tool, args) {
  const r = spawnSync(join(TOOLS, `${tool}.exe`), args.map(String), { windowsHide: true, maxBuffer: 2 ** 30 });
  // mkvmerge ออก 1 เมื่อมีคำเตือน ไฟล์ยังใช้ได้
  if (r.status !== 0 && !(tool === "mkvmerge" && r.status === 1))
    throw new Error(
      `${tool} ${r.error?.message ?? (r.stderr.length ? r.stderr : r.stdout).toString("utf8").trim().slice(0, 1500)}`,
    );
  return r.stdout;
}
export const ffmpeg = (...args) =>
  run("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", ...args.flat()]);
export const mkvmerge = (...args) => run("mkvmerge", ["--quiet", "--ui-language", "en", ...args.flat()]);
export const probe = (file, ...entries) =>
  JSON.parse(run("ffprobe", ["-v", "error", "-select_streams", "V:0", ...entries, "-of", "json", file]));
