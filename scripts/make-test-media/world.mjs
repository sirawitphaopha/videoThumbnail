// ไฟล์เทสแบบที่เจอในโลกจริงเก้าไฟล์ (BUGS ข้อ 1267 · AUDIT encode ข้อเสนอ 110) · เรียกจาก scripts/make-test-media.mjs --only=world
// ทุกแบบเคยทำให้งานแปลงผิดหรือล้ม · สร้างเสร็จอ่านกลับมาเทียบว่าเป็นแบบที่ตั้งใจจริง ไม่ใช่แค่สร้างผ่าน
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { checkRun, describeRun, readFrames } from "../lib/frame-code.mjs";
import { encodeMedia } from "./encode-files.mjs";
import { TMP, ffmpeg, probe, run, tmp } from "./encode-tools.mjs";
import { WORLD_MEDIA, worldMedia } from "./world-files.mjs";

const FPS = 24,
  X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", 20, "-pix_fmt", "yuv420p"],
  HD = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];

/** สิบวินาทีของไฟล์เทส 1 นาที เลขบนภาพยังอ่านได้ */
const part = (key) => ["-ss", WORLD_MEDIA[key].from / FPS, "-t", 10, "-i", encodeMedia("main")];
const tone = (hz) => ["-f", "lavfi", "-t", 10, "-i", `sine=f=${hz}:r=48000`];
const flac = (key, hz) => (out) =>
  ffmpeg(part(key), tone(hz), ["-map", "0:V:0", "-map", "1:a", "-map_chapters", -1], X264, HD, [
    "-c:a",
    "flac",
    "-frame_size",
    WORLD_MEDIA[key].block,
    out,
  ]);

const HELD = `[Script Info]
ScriptType: v4.00+
PlayResX: 640
PlayResY: 360
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, BorderStyle, Outline, Alignment
Style: Default,Tahoma,28,&H00FFFFFF,1,2,7
[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:02.00,0:02:22.00,Default,ป้ายชื่อกลุ่มที่ค้างทั้งเพลง
Dialogue: 0,0:01:40.00,0:01:42.00,Default,{\\an2}บรรทัดปกติ
`;

const MAKE = {
  openGop: (out) =>
    ffmpeg(part("openGop"), tone(440), ["-map", "0:V:0", "-map", "1:a", "-map_chapters", -1], X264, HD, [
      "-x264-params",
      "open-gop=1:keyint=48:min-keyint=48:scenecut=0:bframes=3",
      "-c:a",
      "flac",
      out,
    ]),
  flac4k: flac("flac4k", 440),
  flac8k: flac("flac8k", 660),
  // ภาพนิ่งจริง ทุกเฟรมเหมือนกัน การลบเฟรมซ้ำเคยกินแรมเกือบ 3 GB
  still: (out) =>
    ffmpeg(
      ["-f", "lavfi", "-i", `testsrc2=s=1920x1080:r=${FPS}:d=1`, "-f", "lavfi", "-t", 60, "-i", "sine=f=330:r=48000"],
      ["-vf", "trim=end_frame=1,loop=1439:1:0,setpts=N/24/TB,format=yuv420p10le", "-map", "0:v", "-map", "1:a"],
      ["-c:v", "libx265", "-preset", "ultrafast", "-crf", 20, "-x265-params", "log-level=error", "-c:a", "aac", out],
    ),
  // แบบที่โปรแกรมอัดหน้าจอเก็บ ไม่มีป้ายตารางสี
  rgb: (out) =>
    ffmpeg(part("rgb"), [
      "-map",
      "0:V:0",
      "-map_chapters",
      -1,
      "-vf",
      "scale=in_color_matrix=bt709:in_range=tv,format=gbrp",
      "-c:v",
      "libx264rgb",
      "-preset",
      "veryfast",
      "-crf",
      12,
      "-pix_fmt",
      "gbrp",
      out,
    ]),
  wmv: (out) =>
    ffmpeg(
      part("wmv"),
      ["-map", "0:V:0", "-map_metadata", -1, "-map_chapters", -1],
      ["-c:v", "wmv2", "-q:v", 3, "-pix_fmt", "yuv420p", "-an", out],
    ),
  tape: (out) =>
    ffmpeg(
      ["-f", "lavfi", "-t", 10, "-i", "testsrc2=s=720x480:r=30000/1001", "-f", "lavfi", "-t", 10, "-i"],
      [
        "sine=f=440:r=48000",
        "-vf",
        "setfield=bff,format=yuv411p",
        "-c:v",
        "dvvideo",
        "-c:a",
        "pcm_s16le",
        "-ac",
        2,
        out,
      ],
    ),
  held: (out) => {
    const subs = tmp("ค้าง.ass");
    writeFileSync(subs, HELD);
    ffmpeg(
      ["-f", "lavfi", "-t", 150, "-i", `testsrc2=s=640x360:r=${FPS}`, "-f", "lavfi", "-t", 150, "-i"],
      ["sine=f=440:r=48000", "-i", subs, "-map", 0, "-map", 1, "-map", 2, ...X264, "-c:a", "aac", "-c:s", "copy", out],
    );
  },
  silent: (out) =>
    ffmpeg(
      part("silent"),
      tone(440),
      ["-f", "lavfi", "-t", 10, "-i", "anullsrc=r=48000:cl=stereo"],
      [
        "-map",
        "0:V:0",
        "-map",
        "1:a",
        "-map",
        "2:a",
        "-map_chapters",
        -1,
        ...X264,
        ...HD,
        "-c:a",
        "flac",
        "-metadata:s:a:0",
        "language=jpn",
        "-metadata:s:a:1",
        "language=tha",
        out,
      ],
    ),
};

const text = (tool, ...args) => run(tool, args).toString("utf8");
/** สิ่งที่ทำให้ไฟล์นี้ต่างจากไฟล์ธรรมดา ต้องมีจริงในไฟล์ · คืนข้อความเมื่อไม่ตรง */
const SPECIAL = {
  openGop: (file) => {
    const keys = probe(file, "-show_entries", "packet=flags").packets.filter((p) => p.flags.startsWith("K")).length;
    // IDR มีแค่เฟรมแรก คีย์เฟรมที่เหลือมีเฟรมที่อ้างข้ามไปข้างหน้า
    const idr = tmp("idr.h264");
    ffmpeg("-i", file, "-map", "0:v", "-c", "copy", "-bsf:v", "filter_units=pass_types=5", "-f", "h264", idr);
    const pure = statSync(idr).size;
    const first = Number(probe(file, "-read_intervals", "%+#1", "-show_entries", "packet=size").packets[0].size);
    return keys === 5 && pure <= first * 1.05 ? "" : `คีย์เฟรม ${keys} ข้อมูล IDR ${pure} ไบต์ เฟรมแรก ${first}`;
  },
  flac4k: (file) => blocks(file, 4096),
  flac8k: (file) => blocks(file, 8192),
};
function blocks(file, want) {
  const line = text("ffprobe", "-v", "error", "-select_streams", "a:0", "-read_intervals", "%+#1", "-show_entries", "frame=nb_samples", "-of", "csv=p=0", file); // prettier-ignore
  const got = parseInt(line, 10);
  return got === want ? "" : `ก้อน FLAC ${got} ต้องได้ ${want}`;
}

export function proveWorld(key, file = worldMedia(key)) {
  const { from, to, pix } = WORLD_MEDIA[key],
    seen = probe(file, "-show_entries", "stream=pix_fmt,codec_name").streams[0].pix_fmt,
    frames = to === undefined ? null : checkRun(readFrames(file), { from, to }),
    why = [seen === pix ? "" : `ภาพเป็น ${seen} ต้องได้ ${pix}`, SPECIAL[key]?.(file) ?? ""].filter(Boolean);
  if (frames && !frames.ok) why.push(describeRun(frames));
  return { ok: !why.length, text: why.join(" · ") || (frames ? describeRun(frames) : pix) };
}

const force = process.argv.includes("--force");
mkdirSync(TMP, { recursive: true });
try {
  if (!existsSync(encodeMedia("main"))) throw new Error("ยังไม่มีไฟล์เทส 1 นาที สร้างชุด encode ก่อน (--only=encode)");
  for (const [key, make] of Object.entries(MAKE)) {
    const { name } = WORLD_MEDIA[key],
      out = worldMedia(key);
    if (existsSync(out) && !force) {
      console.log(`มีแล้ว  encode/${name}`);
      continue;
    }
    const ready = tmp(`เสร็จ-${name}`);
    make(ready);
    const { ok, text: said } = proveWorld(key, ready);
    if (!ok) throw new Error(`${name} ไม่ตรงที่ตั้งใจ ${said}`);
    renameSync(ready, out);
    console.log(`สร้างแล้ว  encode/${name} ${(statSync(out).size / 1e6).toFixed(1)} MB · ${said}`);
  }
} catch (e) {
  console.log(`พัง  ชุด world\n${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
