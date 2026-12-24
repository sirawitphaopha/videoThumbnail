// exe จริงที่เอามาลอง กับตัวอ่านไฟล์ที่ได้ ป้ายสี ข้อมูล HDR10 เวลาของทุกเฟรม และเวลาเริ่มเทียบเสียง (แผน encode ชั้น 3.2)
// อ่านด้วย ffprobe ตรง ๆ ไม่ผ่านโปรแกรม · ไม่มี exe ในเครื่องข้ามพร้อมบอก ไม่นับว่าผ่าน
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { encodeMedia } from "../make-test-media/encode-files.mjs";

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
export const ENCODERS = option("encoders") ?? "D:/dev/encoders";
const TOOLS = "src-tauri/tools",
  RUNTIME = ["libgcc_s_seh-1.dll", "libstdc++-6.dll", "libwinpthread-1.dll"];

/**
 * ตัวที่ลองจริง · speed ให้เสร็จเร็ว adds ค่าที่ต้องเห็นว่ามีเพิ่ม version คำสั่งที่บอกรุ่น
 * bring ต้องคัดลอกทั้งโฟลเดอร์กับ dll ก่อน ใช้ตัวนี้ลองที่อยู่ภาษาญี่ปุ่นกับไฟล์หายไปด้วย จะได้ไม่แตะของจริง
 */
export const REAL = [
  { key: "x264", codec: "x264", at: "x264/x264-r3222-b35605a.exe", speed: { preset: "veryfast" } },
  {
    key: "x264mod",
    codec: "x264",
    at: "x264-mod-patman/x264.exe",
    speed: { preset: "veryfast" },
    adds: ["aq-bias-strength"],
  },
  {
    key: "x265",
    codec: "x265",
    at: "x265/ucrt64/bin/x265.exe",
    speed: { preset: "superfast" },
    bring: ["x265.exe", "libx265-224.dll", "libhdr10plus.dll"],
  },
  {
    key: "x265mod",
    codec: "x265",
    at: "x265-mod-patman/x265.exe",
    speed: { preset: "superfast" },
    adds: ["aq-bias-strength", "auto-aq", "intra-rd-refine"],
  },
  { key: "svt", codec: "svt-av1", at: "svt-av1/ucrt64/bin/SvtAv1EncApp.exe", speed: { preset: "12" } },
  {
    key: "svtHdr",
    codec: "svt-av1",
    at: "svt-av1-hdr/SvtAv1EncApp.exe",
    speed: { preset: "12" },
    adds: ["noise", "tx-bias", "kf-tf-strength"],
  },
  {
    key: "aom",
    codec: "aom",
    at: "aom/ucrt64/bin/aomenc.exe",
    speed: { "cpu-used": "6" },
    version: "--help",
    bring: ["aomenc.exe", "libaom.dll"],
  },
  { key: "rav1e", codec: "rav1e", at: "rav1e/rav1e.exe", speed: { speed: "10" } },
];
/** --exes=x265,svt ลองเฉพาะบางตัว ไม่ใส่คือครบแปดตัว · --only มาจากตัวพิสูจน์ว่าแดง */
const ONLY = (option("exes") ?? option("only"))?.split(",");
export const WANTED = REAL.filter((e) => !ONLY || ONLY.includes(e.key));
/** ค่าของบันทึกกับไฟล์เข้าออก ไม่ใช่ค่าของการเข้ารหัส ต้องไม่ขึ้นว่ามีเพิ่ม */
export const NOT_ADDS = [
  "log-file",
  "log-file-level",
  "binary-units",
  "show-gb",
  "synth-lib",
  "reader-options",
  "help",
  "fullhelp",
];

/** เตรียมที่อยู่ของแต่ละตัว ตัวที่ไม่มีในเครื่องได้ path เป็น null */
export function findReal(temp) {
  return WANTED.map((e) => {
    const from = join(ENCODERS, e.at);
    if (!existsSync(from)) return { ...e, path: null };
    if (!e.bring) return { ...e, path: resolve(from) };
    const to = join(temp, "ตัวเข้ารหัส 日本");
    mkdirSync(to, { recursive: true });
    for (const f of e.bring) copyFileSync(join(from, "..", f), join(to, f));
    for (const f of RUNTIME) copyFileSync(join(ENCODERS, "_runtime/ucrt64/bin", f), join(to, f));
    return { ...e, path: join(to, basename(from)) };
  });
}
/** ข้อความที่ exe บอกรุ่นของตัวเอง */
export function saysVersion({ path, version = "--version" }) {
  const r = spawnSync(path, [version], { encoding: "utf8", windowsHide: true, timeout: 20_000 });
  return `${r.stdout}\n${r.stderr}`;
}

const probe = (file, ...args) => {
  const r = spawnSync(join(TOOLS, "ffprobe.exe"), ["-v", "error", ...args, "-of", "json", file], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1e8,
  });
  if (r.status !== 0) throw new Error(`อ่าน ${basename(file)} ไม่ได้ ${r.stderr.trim()}`);
  return JSON.parse(r.stdout);
};
const FIRST = ["-read_intervals", "%+#1"];
/** 13250/50000 กับ 0.265 เป็นค่าเดียวกัน · ปัดห้าตำแหน่ง แต่ละชนิดเก็บละเอียดไม่เท่ากัน */
const number = (text) => {
  const [a, b = 1] = String(text).split("/").map(Number);
  return Number((a / b).toFixed(3));
};
const plain = (side) =>
  Object.fromEntries(
    Object.entries(side)
      .filter(([k]) => k !== "side_data_type")
      .map(([k, v]) => [k, number(v)]),
  );

/** ทุกอย่างที่หายหรือเพี้ยนได้ตอนภาพเดินผ่านท่อ */
export function facts(file) {
  const [v] = probe(file, "-select_streams", "V:0", "-show_streams").streams,
    [frame] = probe(file, "-select_streams", "V:0", ...FIRST, "-show_frames").frames,
    sides = [...(frame?.side_data_list ?? []), ...(v.side_data_list ?? [])],
    side = (name) => sides.find((s) => s.side_data_type.startsWith(name)),
    times = (kind, ...more) =>
      probe(file, "-select_streams", kind, ...more, "-show_entries", "packet=pts_time")
        .packets.map((p) => Number(p.pts_time))
        .sort((a, b) => a - b),
    pts = times("V:0"),
    [sound = 0] = times("a:0", ...FIRST),
    master = side("Mastering display"),
    light = side("Content light");
  return {
    codec: v.codec_name,
    bits: /10/.test(v.pix_fmt) ? 10 : 8,
    color: [v.color_primaries, v.color_transfer, v.color_space, v.color_range].map((x) => x ?? "ไม่มี"),
    master: master ? plain(master) : null,
    light: light ? plain(light) : null,
    /** ภาพเริ่มหลังเสียงกี่วินาที */
    lead: pts[0] - sound,
    /** เวลาของทุกเฟรม นับจากเฟรมแรก */
    beats: pts.map((t) => t - pts[0]),
    tracks: probe(file, "-show_streams")
      .streams.map((s) => s.codec_type)
      .sort(),
  };
}

/** หนังที่ลอง แต่ละเรื่องจับกับดักคนละข้อ ป้ายสีกับข้อมูลจอ เวลาของทุกเฟรม เวลาเฟรมแรก */
export const FILMS = ["hdr10", "vfr", "lateVideo"];
/** ตัดหัวเรื่องมาใช้ aomenc ช้ากว่าตัวอื่นหลายเท่า · คัดลอกตรง ๆ ไม่เข้ารหัสใหม่ ป้ายสีกับเวลาเป็นของเดิม · ไม่เอาปก ffmpeg เขียนปกเป็นแทร็กภาพ */
export function shorten(key, seconds, to) {
  const maps = ["0:V:0", "0:a?", "0:s?", "0:t?"].flatMap((x) => ["-map", x]),
    args = [
      "-hide_banner",
      "-nostdin",
      "-loglevel",
      "error",
      "-n",
      "-i",
      encodeMedia(key),
      ...maps,
      "-c",
      "copy",
      "-t",
      String(seconds),
      to,
    ],
    r = spawnSync(join(TOOLS, "ffmpeg.exe"), args, { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`ตัดไฟล์เทสไม่ได้ ${r.stderr.trim()}`);
}
export const PRESET = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8")).find(
  (p) => p.id === "matroska-h265-hq",
);
