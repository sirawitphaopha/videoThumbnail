// ไฟล์เทสของการตัดและรวมฉากหกไฟล์ (แผน encode ชั้น 2.5 · ข้อตกลง 2.5 หัวข้อ 4) · เรียกจาก scripts/make-test-media.mjs
// ใช้ภาพของไฟล์เทส 1 นาทีในชุด encode ใส่เสียงที่บอกเวลาแทนเสียงเดิม · สร้างเสร็จแต่ละไฟล์อ่านเลขเฟรม คีย์เฟรม และเสียงกลับมาเทียบ
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { checkRun, describeRun, readFrames } from "../lib/frame-code.mjs";
import { readSound, soundClock } from "../lib/sound-clock.mjs";
import { encodeMedia } from "./encode-files.mjs";
import { TMP, ffmpeg, probe, tmp } from "./encode-tools.mjs";
import { FPS, JOIN_MEDIA, joinMedia } from "./join-files.mjs";

const COLOR = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"],
  AUDIO = { flac: ["flac", "-sample_fmt"], aac: ["aac", "-b"] };

/** เสียงทุกแทร็กเป็นเสียงบอกเวลาเหมือนกัน ชนิดต่างกันได้ */
const sounds = (audio) =>
  audio.flatMap((kind, i) => [
    "-map",
    "1:a",
    `-c:a:${i}`,
    AUDIO[kind][0],
    `${AUDIO[kind][1]}:a:${i}`,
    kind === "flac" ? "s16" : "192k",
  ]);

function make(key, out, video) {
  const { from, to, audio } = JOIN_MEDIA[key],
    seconds = (to - from + 1) / FPS;
  ffmpeg(
    ["-ss", from / FPS, "-t", seconds, "-i", encodeMedia("main")],
    audio.length ? ["-f", "lavfi", "-i", soundClock(from / FPS, seconds)] : [],
    [
      "-map_chapters",
      -1,
      "-map_metadata",
      -1,
      "-map",
      "0:V:0",
      ...sounds(audio),
      "-frames:v",
      to - from + 1,
      ...video,
      ...COLOR,
      out,
    ],
  );
}
/** scenecut 0 คีย์เฟรมจึงอยู่ตรงที่สั่งเท่านั้น · สามไฟล์ใช้คำสั่งเดียวกัน ค่าหัวของตัวเข้ารหัสจึงตรงกันทุกไบต์ */
// prettier-ignore
const X264 = [
  "-c:v", "libx264", "-preset", "medium", "-crf", 24, "-g", 240, "-bf", 3, "-x264-params", "scenecut=0:open-gop=0",
  "-force_key_frames", "expr:eq(n,0)+eq(n,100)+eq(n,101)+eq(mod(n,240),0)",
];
const MAKE = {
  long: X264,
  first: X264,
  second: X264,
  // open-gop คือค่าตั้งต้นของ x265 และแบบที่บลูเรย์ใช้ สองเฟรมที่ตามหลังคีย์เฟรมอ้างถึงกลุ่มก่อนหน้า ตัดตรงนั้นแล้วสองเฟรมนั้นเล่นไม่ได้
  // prettier-ignore
  hevc: [
    "-c:v", "libx265", "-preset", "fast", "-crf", 26, "-pix_fmt", "yuv420p10le",
    "-x265-params", "log-level=error:open-gop=1:keyint=48:min-keyint=48:scenecut=0:bframes=4",
  ],
  av1: ["-c:v", "libsvtav1", "-preset", 9, "-crf", 36, "-g", 48, "-svtav1-params", "scd=0", "-pix_fmt", "yuv420p10le"],
  // prettier-ignore
  mute: [
    "-vf", "scale=1280:720:flags=lanczos", "-c:v", "libx264", "-preset", "medium", "-crf", 24,
    "-g", 48, "-bf", 0, "-x264-params", "scenecut=0",
  ],
};

/** ค่าหัวของตัวเข้ารหัส ต่อกันตรง ๆ ได้ต้องเท่ากันทุกไบต์ */
export const headOf = (file) =>
  probe(file, "-show_entries", "stream=extradata_hash", "-show_data_hash", "sha256").streams[0].extradata_hash;
/** เวลาของคีย์เฟรมทุกตัวเป็นเลขเฟรมในไฟล์ */
export const keysOf = (file) =>
  probe(file, "-show_entries", "packet=pts_time,flags")
    .packets.filter((p) => p.flags.startsWith("K"))
    .map((p) => Math.round(Number(p.pts_time) * FPS));

export function proveJoin(key, file = joinMedia(key)) {
  const { from, to, keys, audio } = JOIN_MEDIA[key],
    frames = checkRun(readFrames(file), { from, to }),
    got = keysOf(file),
    seconds = (to - from + 1) / FPS,
    off = audio.map((_, track) => {
      const { at } = readSound(file, track);
      // หัวกับท้ายไฟล์เสียง AAC ยังไม่เต็ม วัดเข้ามาข้างใน
      return Math.max(
        ...[0.1, seconds / 3, seconds / 2, seconds - 0.2].map((t) => Math.abs((at(t) ?? Infinity) - t - from / FPS)),
      );
    });
  return {
    ok: frames.ok && got.join() === keys.join() && off.every((x) => x < 0.01),
    text: `${describeRun(frames)} · คีย์เฟรม ${got.join(" ")} · เสียงคลาด ${off.map((x) => `${(x * 1000).toFixed(1)} ms`).join(" ") || "ไม่มีเสียง"}`,
  };
}

const force = process.argv.includes("--force");
mkdirSync(TMP, { recursive: true });
try {
  if (!existsSync(encodeMedia("main"))) throw new Error("ยังไม่มีไฟล์เทส 1 นาที สร้างชุด encode ก่อน (--only=encode)");
  for (const [key, video] of Object.entries(MAKE)) {
    const { name } = JOIN_MEDIA[key],
      out = joinMedia(key);
    if (existsSync(out) && !force) {
      console.log(`มีแล้ว  encode/${name}`);
      continue;
    }
    const part = tmp(`เสร็จ-${name}`);
    make(key, part, video);
    const { ok, text } = proveJoin(key, part);
    if (!ok) throw new Error(`${name} ไม่ตรงที่ตั้งใจ ${text}`);
    renameSync(part, out);
    console.log(`สร้างแล้ว  encode/${name} ${(statSync(out).size / 1e6).toFixed(1)} MB · ${text}`);
  }
  const heads = ["long", "first", "second"].map((key) => headOf(joinMedia(key)));
  if (new Set(heads).size > 1) throw new Error("สามไฟล์ที่ต้องต่อกันได้ ค่าหัวของตัวเข้ารหัสไม่ตรงกัน");
} catch (e) {
  console.log(`พัง  ชุด join\n${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
