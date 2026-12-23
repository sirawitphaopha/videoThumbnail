// ไฟล์เทสระบบ encode หนึ่งนาทีกับฉบับที่ทำจากไฟล์นั้น (BUGS ข้อ 1068 · แผน encode หัวข้อไฟล์เทส)
// เรียกจาก scripts/make-test-media.mjs · มีไฟล์แล้วข้าม ใส่ --force สร้างใหม่ทั้งชุด · สร้างเสร็จแต่ละไฟล์อ่านเลขเฟรมกลับมาเทียบทันที
import { spawnSync } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRun, describeRun, readFrames } from "../lib/frame-code.mjs";
import { ENCODE_DIR, ENCODE_MEDIA, encodeMedia } from "./encode-files.mjs";
import { FPS, SCENE_FRAMES, TOTAL_FRAMES, sceneGraph } from "./encode-scenes.mjs";
import { ass, chapters, srt, tags } from "./encode-text.mjs";

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), "../../src-tauri/tools");
/** ของที่ทำไม่เสร็จอยู่ในนี้ ชื่อจริงมีแต่ไฟล์ที่เสร็จแล้ว */
const TMP = join(ENCODE_DIR, ".กำลังทำ");
const tmp = (name) => join(TMP, name);
const SECONDS = TOTAL_FRAMES / FPS;
const BT709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];

function run(tool, args) {
  const r = spawnSync(join(TOOLS, `${tool}.exe`), args.map(String), {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1e9,
  });
  // mkvmerge ออก 1 เมื่อมีคำเตือน ไฟล์ยังใช้ได้
  if (r.status !== 0 && !(tool === "mkvmerge" && r.status === 1))
    throw new Error(`${tool} ${r.error?.message ?? (r.stderr || r.stdout).trim().slice(0, 1500)}`);
}
const ffmpeg = (...args) => run("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", ...args.flat()]);
const mkvmerge = (...args) => run("mkvmerge", ["--quiet", "--ui-language", "en", ...args.flat()]);

/** เสียงสังเคราะห์ แต่ละช่องคนละความถี่ มีเสียงปี๊บสั้นตรงต้นฉากทุกฉาก ฟังออกว่าเสียงเหลื่อมหรือช่องสลับ */
const tones = (hz, layout, seconds) => {
  const beep = "0.3*sin(2*PI*1000*t)*lt(mod(t,10),0.12)";
  const each = hz.map((f, i) => `0.12*sin(2*PI*${f}*t)*(0.6+0.4*sin(2*PI*${0.2 + i * 0.07}*t))+${beep}`);
  return ["-f", "lavfi", "-i", `aevalsrc=exprs='${each.join("|")}':c=${layout}:s=48000:d=${seconds}`];
};
const FLAC = ["flac", "-sample_fmt:a:0", "s32", "-bits_per_raw_sample:a:0", 24];

/** รวมไฟล์ของ ffmpeg ที่มีภาพกับเสียงสองแทร็ก เข้ากับซับสองแทร็ก ปก และฟอนต์ · options ของ mkvmerge ใช้กับไฟล์ภาพและเสียง */
function mux(part, out, { scenes, head = [], options = [] } = {}) {
  writeFileSync(tmp("ไทย.ass"), ass(scenes));
  writeFileSync(tmp("ญี่ปุ่น.srt"), srt(scenes));
  if (!existsSync(tmp("cover.jpg")))
    ffmpeg(
      "-i",
      scenes ? encodeMedia("main") : part,
      "-vf",
      "select='eq(n,984)',crop=720:940:600:140,scale=600:-2",
      "-frames:v",
      1,
      "-q:v",
      3,
      tmp("cover.jpg"),
    );
  // prettier-ignore
  const label = (id, language, name, main) => [
    "--language", `${id}:${language}`, "--track-name", `${id}:${name}`, "--default-track-flag", `${id}:${main ? "yes" : "no"}`,
  ];
  const attach = (name, type, file) => [
    "--attachment-name",
    name,
    "--attachment-mime-type",
    type,
    "--attach-file",
    file,
  ];
  mkvmerge(
    ["-o", out, "--title", "เทสระบบ encode", ...head],
    attach("cover.jpg", "image/jpeg", tmp("cover.jpg")),
    attach("tahoma.ttf", "font/ttf", "C:/Windows/Fonts/tahoma.ttf"),
    [
      label(0, "jpn", "ภาพหกฉาก", true),
      label(1, "jpn", "ญี่ปุ่น 5.1", true),
      label(2, "tha", "พากย์ไทย", false),
      options,
      part,
    ].flat(),
    [...label(0, "tha", "ไทย มีป้ายบนจอ", true), tmp("ไทย.ass")],
    [...label(0, "jpn", "ญี่ปุ่น", false), tmp("ญี่ปุ่น.srt")],
  );
}

function main(out) {
  const part = tmp("หลัก.mkv");
  writeFileSync(tmp("ภาพ.txt"), sceneGraph());
  writeFileSync(tmp("บท.txt"), chapters());
  writeFileSync(tmp("แท็ก.xml"), tags());
  ffmpeg(
    // เสียง AAC สั้นกว่าภาพนิดเดียว ปัดเป็นก้อนแล้วไม่ยาวเกินภาพ ไฟล์จะได้ยาว 60 วินาทีพอดี
    [...tones([220, 277, 330, 55, 440, 554], "5.1", SECONDS), ...tones([196, 247], "stereo", SECONDS - 0.03)],
    ["-/filter_complex", tmp("ภาพ.txt"), "-map", "[v]", "-map", "0:a", "-map", "1:a", "-frames:v", TOTAL_FRAMES],
    ["-c:v", "libx264", "-preset", "slow", "-crf", 12, "-g", SCENE_FRAMES, "-x264-params", "open-gop=0", ...BT709],
    // เฟรมหลักตรงต้นฉากทุกฉาก
    [
      "-force_key_frames",
      `expr:eq(mod(n,${SCENE_FRAMES}),0)`,
      "-c:a:0",
      ...FLAC,
      "-c:a:1",
      "aac",
      "-b:a:1",
      "192k",
      part,
    ],
  );
  mux(part, out, { head: ["--global-tags", tmp("แท็ก.xml"), "--chapter-language", "tha", "--chapters", tmp("บท.txt")] });
}

/** อ่านเฉพาะสิบวินาทีของฉากที่ i (นับจาก 0) · ตัดแบบคัดลอกไม่ได้ ffmpeg ถอยไปเฟรมหลักก่อนหน้าเมื่อมี B-frame (ลองแล้วได้ 482 เฟรมแทน 240) */
const scene = (i) => ["-ss", i * 10, "-t", 10, "-i", encodeMedia("main"), "-map_chapters", -1, "-map_metadata", -1];
/** ซับกับปกไม่ผ่าน ffmpeg · ซับที่เริ่มก่อนจุดตัดดันเวลาทั้งไฟล์ช้าไปสิบวินาที ปกกลายเป็นแทร็กภาพ (ลองแล้ว) mux ใส่ให้ใหม่ */
const TRACKS = ["-map", "0:V:0", "-map", "0:a", "-c:a:0", ...FLAC, "-c:a:1", "aac", "-b:a:1", "192k"];
const SDR = ["-c:v", "libx264", "-preset", "slow", "-crf", 12, ...BT709];

/** ฉากที่สองเป็นไฟล์สิบวินาที ใช้ทำไฟล์ที่เปลี่ยนแค่เวลา */
function retime(out, ...options) {
  const part = tmp("ฉากเร็ว.mkv");
  if (!existsSync(part)) ffmpeg(scene(1), TRACKS, SDR, part);
  mux(part, out, { scenes: [1], options });
}

/** แปลงภาพธรรมดาเป็น HDR จริง ขาวสุดของภาพเดิมกลายเป็น 1,000 nits · สุ่มเกลี่ยเศษให้ใช้ครบสิบบิต */
const toHdr = (transfer) =>
  `zscale=pin=bt709:tin=bt709:min=bt709:rin=limited:t=linear:npl=1000,format=gbrpf32le,zscale=p=bt2020:t=${transfer}:m=bt2020nc:r=limited:npl=1000:d=error_diffusion,format=yuv420p10le`;
function hdr(i, out, transfer, more) {
  const part = tmp(`${transfer}.mkv`),
    color = `colorprim=bt2020:transfer=${transfer}:colormatrix=bt2020nc:range=limited`;
  ffmpeg(
    [...scene(i), ...TRACKS, "-vf", toHdr(transfer), "-c:v", "libx265", "-preset", "medium", "-crf", 12],
    ["-x265-params", `log-level=error:repeat-headers=1:${color}:${more}`],
    ["-color_primaries", "bt2020", "-color_trc", transfer, "-colorspace", "bt2020nc", "-color_range", "tv", part],
  );
  mux(part, out, { scenes: [i] });
}

/** จอมาสเตอร์ P3 D65 1,000 nits · MaxCLL คือขาวสุดของภาพ MaxFALL 910 วัดจากเฟรมที่สว่างสุดของไฟล์นี้ */
const MASTER =
  "hdr10=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50):max-cll=1000,910";

const MAKE = {
  main,
  hdr10: (out) => hdr(5, out, "smpte2084", MASTER),
  hlg: (out) => hdr(2, out, "arib-std-b67", "atc-sei=18"),
  vertical: (out) =>
    ffmpeg(
      [...scene(1), "-map", "0:V:0", "-map", "0:a:1", "-vf", "crop=ih*9/16:ih,scale=1080:1920,setsar=1", ...SDR],
      ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out],
    ),
  // ยี่สิบสี่เฟรมคร่อมจุดตัดฉากที่ 1320 ลองค่าทีละตัวแล้วเห็นผลกับเฟรมหลักด้วย · ภาพอย่างเดียว ลองเป็นพันรอบต้องเร็ว
  short: (out) =>
    ffmpeg(
      [...scene(5), "-map", "0:V:0", "-vf", `select='between(n,108,131)',setpts=N/${FPS}/TB`],
      ["-frames:v", FPS, ...SDR, out],
    ),
  lateAudio: (out) => retime(out, "--sync", "1:500", "--sync", "2:500"),
  lateVideo: (out) => retime(out, "--sync", "0:500"),
  // แปดสิบเฟรมแรก 24 ต่อวินาที แปดสิบเฟรมถัดมา 12 แล้วจบด้วย 48
  vfr: (out) => {
    const times = [0];
    for (let n = 1; n < SCENE_FRAMES; n++) times.push(times[n - 1] + 1000 / [24, 12, 48][Math.floor((n - 1) / 80)]);
    writeFileSync(tmp("เวลา.txt"), `# timestamp format v2\n${times.map((t) => t.toFixed(3)).join("\n")}\n`);
    retime(out, "--timestamps", `0:${tmp("เวลา.txt")}`);
  },
  // ทับแปดล้านไบต์กลางไฟล์ น้อยกว่านี้ตัวถอดกลบให้จนอ่านได้ครบทุกเฟรม (ลอง 256 KB แล้ว)
  broken: (out) => {
    copyFileSync(encodeMedia("main"), out);
    const junk = Buffer.alloc(8e6);
    for (let i = 0, x = 1; i < junk.length; i++) junk[i] = (x = (x * 48271) % 0x7fffffff) & 255;
    const file = openSync(out, "r+");
    writeSync(file, junk, 0, junk.length, Math.floor(statSync(out).size / 2));
    closeSync(file);
  },
};

const force = process.argv.includes("--force");
mkdirSync(TMP, { recursive: true });
try {
  for (const [key, make] of Object.entries(MAKE)) {
    const { name, broken, ...range } = ENCODE_MEDIA[key],
      out = encodeMedia(key);
    if (existsSync(out) && !force) {
      console.log(`มีแล้ว  encode/${name}`);
      continue;
    }
    const part = tmp(`เสร็จ-${name}`);
    make(part);
    const result = checkRun(readFrames(part), range);
    // ไฟล์เสียโดยตั้งใจต้องอ่านได้ไม่ครบ อ่านครบแปลว่าทับไม่โดนภาพ
    if (result.ok === Boolean(broken)) throw new Error(`${name} เลขเฟรมไม่ตรงที่ตั้งใจ ${describeRun(result)}`);
    renameSync(part, out);
    console.log(`สร้างแล้ว  encode/${name} ${(statSync(out).size / 1e6).toFixed(1)} MB · ${describeRun(result)}`);
  }
} catch (e) {
  console.log(`พัง  ชุด encode\n${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
