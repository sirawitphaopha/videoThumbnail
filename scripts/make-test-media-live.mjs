// สร้างไฟล์ทดสอบที่ตัวตรวจในโปรแกรมจริง (check-*-real.mjs) ใช้ ลง D:\dev\tmp (BUGS ข้อ 818.7)
// ใช้: node scripts/make-test-media.mjs ก่อนหนึ่งครั้ง แล้ว node scripts/make-test-media-live.mjs [--force]
// ไฟล์ที่มีอยู่แล้วข้าม ใส่ --force สร้างทับ · ทั้งชุดราว 2 GB · แถวอธิบายแต่ละไฟล์อยู่ docs/TEST-MEDIA-BLUEPRINT.md
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOOLS = join(ROOT, "src-tauri", "tools");
const MADE = join(ROOT, "test-media", "สร้าง");
const OUT = "D:\\dev\\tmp";
const force = process.argv.includes("--force");
let bad = 0;

/** รันเครื่องมือที่แนบมากับโปรแกรม ไม่สำเร็จคืนข้อความผิดพลาด */
const tool = (exe, args) => {
  const r = spawnSync(join(TOOLS, `${exe}.exe`), args, { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 });
  // mkvmerge ตอบ 1 เมื่อมีแค่คำเตือน ไฟล์ใช้ได้
  const ok = r.status === 0 || (exe === "mkvmerge" && r.status === 1);
  return ok ? "" : (r.error?.message ?? (r.stderr || r.stdout || `รหัส ${r.status}`)).trim().slice(-400);
};
const ff = (...args) =>
  tool("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-threads", "6", ...args]);

/** สร้างหนึ่งไฟล์ เขียนลงชื่อชั่วคราวก่อน สำเร็จแล้วค่อยเปลี่ยนชื่อ ไฟล์ครึ่งทางไม่ค้าง */
const make = (folder, name, build) => {
  const dir = join(OUT, folder);
  const file = join(dir, name);
  if (existsSync(file) && !force) return file;
  mkdirSync(dir, { recursive: true });
  const part = join(dir, `_ทำอยู่-${name}`);
  const err = build(part);
  if (err || !existsSync(part)) {
    bad++;
    rmSync(part, { force: true });
    console.log(`พัง  ${folder}/${name}\n${err}`);
    return file;
  }
  rmSync(file, { force: true });
  renameSync(part, file);
  console.log(`สร้างแล้ว  ${folder}/${name}  ${(statSync(file).size / 1048576).toFixed(1)} MB`);
  return file;
};

const lavfi = (graph) => ["-f", "lavfi", "-i", graph];
const pink = (sec, rate = 48000, seed = 7) =>
  lavfi(`anoisesrc=color=pink:sample_rate=${rate}:amplitude=0.25:duration=${sec}:seed=${seed}`);
const x264 = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"];
const aac = ["-c:a", "aac", "-b:a", "128k"];

// ---------- หนังแบบพิเศษ · หน้าเฟรม ใส่โปสเตอร์ จับคู่ปก ตรวจไฟล์ ----------
const SPECIAL = "ชั้นเทสเฟรมพิเศษ";
make(SPECIAL, "หนัง 60 เฟรม (2025).mkv", (o) =>
  ff(
    ...lavfi("testsrc2=s=1920x1080:r=60:d=12,noise=alls=8:allf=t"),
    ...pink(12),
    ...x264,
    "-crf",
    "24",
    "-g",
    "120",
    ...aac,
    "-shortest",
    o,
  ),
);
make(SPECIAL, "หนัง 4K (2025).mkv", (o) =>
  ff(
    ...lavfi("testsrc2=s=3840x2160:r=24:d=12,noise=alls=8:allf=t"),
    ...pink(12),
    ...x264,
    "-b:v",
    "150M",
    "-maxrate",
    "160M",
    "-bufsize",
    "160M",
    "-g",
    "48",
    ...aac,
    "-shortest",
    o,
  ),
);
const dvd = (sar) => (o) =>
  ff(
    ...lavfi(`testsrc2=s=720x480:r=30000/1001:d=12,setsar=${sar}`),
    ...pink(12),
    ...x264,
    "-g",
    "60",
    ...aac,
    "-shortest",
    o,
  );
make(SPECIAL, "DVD จอกว้าง (2025).mkv", dvd("32/27"));
make(SPECIAL, "DVD สี่ต่อสาม (2025).mkv", dvd("8/9"));
// 20 นาที เปลี่ยนสีทุก 20 วินาที ได้ 60 ฉาก · สีสลับมืดสว่างให้ตัวหาฉากเห็นชัด
const longMovie = make(SPECIAL, "หนังยาว (2025).mkv", (o) =>
  ff(
    ...lavfi(
      "color=c=black:s=640x360:r=24:d=1200,geq=lum='40+170*mod(floor(T/20),2)':cb='128+90*sin(floor(T/20))':cr='128+90*cos(floor(T/20)*2)'",
    ),
    ...pink(1200),
    ...x264,
    "-g",
    "240",
    ...aac,
    "-shortest",
    o,
  ),
);
// HDR จริงทั้งสองแบบ แปลงแสงจาก BT.709 ด้วย zscale ให้สีตรงกับป้ายในไฟล์
const hdr =
  (trc, extra = "") =>
  (o) =>
    ff(
      ...lavfi("testsrc2=s=1280x720:r=24:d=6"),
      ...pink(6),
      "-vf",
      `setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709,zscale=tin=bt709:min=bt709:pin=bt709:t=${trc}:m=2020_ncl:p=2020:npl=203,format=yuv420p10le`,
      "-c:v",
      "libx265",
      "-preset",
      "ultrafast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p10le",
      "-x265-params",
      `log-level=error:repeat-headers=1:colorprim=bt2020:transfer=${trc}:colormatrix=bt2020nc${extra}`,
      "-color_primaries",
      "bt2020",
      "-color_trc",
      trc,
      "-colorspace",
      "bt2020nc",
      ...aac,
      "-shortest",
      o,
    );
const hlg = make(SPECIAL, "หนัง HLG (2025).mkv", hdr("arib-std-b67"));
make("ชั้นเทสHDR", "arib-std-b67.mkv", (o) => void copyFileSync(hlg, o));
make(
  "ชั้นเทสHDR",
  "smpte2084.mkv",
  hdr(
    "smpte2084",
    ":hdr10=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50):max-cll=1000,400",
  ),
);

// ---------- หน้ากราฟเสียง ----------
const GRAPH = "ชั้นเทสกราฟ";
make(GRAPH, "สเตอริโอ.flac", (o) =>
  ff(
    ...pink(60),
    ...pink(60, 48000, 9),
    "-filter_complex",
    "[0][1]amerge=inputs=2,aformat=channel_layouts=stereo",
    "-c:a",
    "flac",
    o,
  ),
);
make(GRAPH, "โมโน.flac", (o) => ff(...pink(60), "-ac", "1", "-c:a", "flac", o));
// เสียงหึ่งไฟบ้านอยู่ช่องกลางช่องเดียว ตัวตรวจต้องเจอแม้ไม่ใช่ช่องแรก
make(GRAPH, "หึ่ง 5.1.flac", (o) => {
  const hum = "0.08*sin(2*PI*50*t)+0.05*sin(2*PI*100*t)";
  const noise = [1, 2, 3, 4, 5, 6].flatMap((s) =>
    lavfi(`anoisesrc=color=pink:sample_rate=48000:amplitude=0.02:duration=60:seed=${s}`),
  );
  const graph = `[2][6]amix=inputs=2:normalize=0[c];[0][1][c][3][4][5]amerge=inputs=6,pan=5.1|c0=c0|c1=c1|c2=c2|c3=c3|c4=c4|c5=c5`;
  return ff(...noise, ...lavfi(`aevalsrc=${hum}:s=48000:d=60`), "-filter_complex", graph, "-c:a", "flac", o);
});
make("ชั้นเทสแรม", "เสียง 7.1.flac", (o) => {
  const noise = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) => pink(600, 48000, s));
  return ff(
    ...noise,
    "-filter_complex",
    "amerge=inputs=8,pan=7.1|c0=c0|c1=c1|c2=c2|c3=c3|c4=c4|c5=c5|c6=c6|c7=c7",
    "-sample_fmt",
    "s32",
    "-c:a",
    "flac",
    o,
  );
});
make("ชั้นเทสไฟล์ค้าง", "เพลงยาว.wav", (o) => ff(...pink(2400), "-ac", "2", "-c:a", "pcm_s16le", o));

// ---------- ไฟล์เสียงที่เคยผ่าน MP3 หรืออัปแซมเปิล · ป้ายเตือนของหน้ากราฟ ----------
const FAKE = "ชั้นตรวจ6";
const mp3 = make(FAKE, "mp3tmp.mp3", (o) =>
  ff(...pink(20, 44100), "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", o),
);
make(FAKE, "ตัดแบบ mp3.flac", (o) => ff("-i", mp3, "-c:a", "flac", o));
make(FAKE, "อัปแซมเปิล 96k.flac", (o) =>
  ff(...pink(20, 44100), "-ac", "2", "-ar", "96000", "-sample_fmt", "s32", "-c:a", "flac", o),
);

// ---------- ลายเซ็นตัวเข้ารหัสเสียง ----------
// qaac ต้องมี CoreAudioToolbox ของ Apple (ลง iTunes) ไม่มีก็ข้าม ไม่นับว่าพัง
const ENC = "ชั้นเทสตัวเข้ารหัส";
const wav = make(ENC, "ต้นทาง.wav", (o) => ff(...pink(8, 44100), "-ac", "2", "-c:a", "pcm_s16le", o));
const flacOk = make(ENC, "md5 มี.flac", (o) => tool("flac", ["-5", "-s", "-f", "-o", o, wav]));
// STREAMINFO เริ่มที่ไบต์ 8 ยาว 34 ไบต์ MD5 คือ 16 ไบต์ท้าย
const MD5_AT = 8 + 18;
make(ENC, "md5 ไม่มี.flac", (o) => {
  const b = readFileSync(flacOk);
  b.fill(0, MD5_AT, MD5_AT + 16);
  writeFileSync(o, b);
  return "";
});
make(ENC, "md5 เสีย.flac", (o) => {
  const b = readFileSync(flacOk);
  b[MD5_AT] ^= 0xff;
  writeFileSync(o, b);
  return "";
});
make(ENC, "lame V0.mp3", (o) => tool("lame", ["--quiet", "-V", "0", wav, o]));
make(ENC, "lame 320.mp3", (o) => tool("lame", ["--quiet", "-b", "320", wav, o]));
const apple = !tool("qaac64", ["--check"]);
if (apple) make(ENC, "qaac tvbr.m4a", (o) => tool("qaac64", ["--silent", "--tvbr", "91", "-o", o, wav]));
else console.log("ข้าม  qaac tvbr.m4a เครื่องนี้ไม่มี CoreAudioToolbox ของ Apple");
make(ENC, "ffmpeg aac.m4a", (o) => ff("-i", wav, "-c:a", "aac", "-b:a", "192k", o));
make(ENC, "refalac alac.m4a", (o) => tool("refalac64", ["--silent", "-o", o, wav]));

// ---------- ซับรูปในหนังยาว · แยกเสียงจาก MP4 ยาว ----------
const SUP = join(MADE, "ocr", "th.sup");
const subMovie = make("ชั้นเทสซับรูปยาว", "ซับรูปยาว (2025).mkv", (o) =>
  tool("mkvmerge", ["-q", "-o", o, longMovie, "--language", "0:tha", "--track-name", "0:ไทย", SUP]),
);
make("ชั้นเทสซับรูปยาว", "ซับทีวี (2025).ts", (o) =>
  ff(
    "-i",
    subMovie,
    "-t",
    "120",
    "-map",
    "0:v",
    "-map",
    "0:a",
    "-map",
    "0:s",
    "-c:v",
    "copy",
    "-c:a",
    "copy",
    "-c:s",
    "dvbsub",
    "-metadata:s:s:0",
    "language=tha",
    "-f",
    "mpegts",
    o,
  ),
);
make("ชั้นเทสแยกแทร็ก", "หนังยาว.mp4", (o) => ff("-i", longMovie, "-map", "0:v", "-map", "0:a", "-c", "copy", o));

console.log(bad ? `พัง ${bad} ไฟล์` : "สร้างครบทุกไฟล์");
process.exit(bad ? 1 : 0);
