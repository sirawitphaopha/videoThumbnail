// อ่านข้อมูลความสว่างของทุกเฟรมด้วย ffprobe ซึ่งเป็นตัวถอดของ ffmpeg เอง ไม่ใช่ตัวอ่านของโปรแกรม (แผน encode ชั้น 5.2)
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const run = (args) => {
  const r = spawnSync(join("src-tauri", "tools", "ffprobe.exe"), ["-v", "error", "-select_streams", "V:0", ...args], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1 << 28,
  });
  if (r.status) throw new Error(`อ่านไฟล์ไม่ออก ${r.stderr.trim().slice(0, 300)}`);
  return JSON.parse(r.stdout);
};
/** ค่าเฉลี่ยของแต่ละเฟรมเรียงตามที่ขึ้นจอ เฟรมไหนไม่มีข้อมูลเป็น null */
export function seenLight(file) {
  const { frames } = run(["-show_frames", "-show_entries", "frame=pts_time:frame_side_data", "-of", "json", file]),
    of = (key) =>
      frames.map(({ side_data_list = [] }) => {
        const got = new RegExp(`"${key}":"?(\\d+)`).exec(JSON.stringify(side_data_list));
        return got ? Number(got[1]) : null;
      });
  return { frames: frames.length, dv: of("source_max_pq"), plus: of("average_maxrgb") };
}
/** โปรไฟล์ในหัวไฟล์ เช่น 8.1 ว่างคือหัวไฟล์ไม่ได้บอก */
export function profileOf(file) {
  const { streams } = run(["-show_entries", "stream=codec_name:stream_side_data", "-of", "json", file]),
    [{ codec_name, side_data_list = [] }] = streams,
    dv = side_data_list.find((s) => s.dv_profile !== undefined);
  return {
    codec: codec_name,
    dv: dv ? `${dv.dv_profile}.${dv.dv_bl_signal_compatibility_id}` : "",
    layer: dv?.el_present_flag === 1,
  };
}
