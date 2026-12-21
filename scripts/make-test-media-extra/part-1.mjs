// part-1 · ส่วนหนึ่งของ make-test-media-extra.mjs บรรทัด 1 ถึง 278 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  copyFileSync,
  openSync,
  writeSync,
  closeSync,
  statSync,
  truncateSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(
  dirname(fileURLToPath(new globalThis.URL("../make-test-media-extra.mjs", import.meta.url).href)),
  "..",
);
const FF = join(root, "src-tauri", "tools", "ffmpeg.exe");
const SRC = join(root, "test-media", "src");
const GEN = join(root, "test-media", "สร้าง");
const OUT = join(GEN, "เพิ่มเติม");
const seed = join(GEN, "หนัง", "Vorbis Test (2010).mkv");
const thSup = join(GEN, "ocr", "th.sup");
const th480 = join(GEN, "ocr", "th-480.sub");
const TAHOMA = "C\\:/Windows/Fonts/tahoma.ttf";
for (const [f, how] of [
  [FF, "รัน scripts/fetch-tools.ps1 ก่อน"],
  [seed, "รัน scripts/make-test-media.mjs ก่อน"],
]) {
  if (!existsSync(f)) {
    console.log(`ไม่มี ${f} · ${how}`);
    process.exit(1);
  }
}
const D = (n) => {
  const p = join(OUT, n);
  mkdirSync(p, { recursive: true });
  return p;
};

function ff(name, args) {
  const r = spawnSync(FF, ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    console.log(`พัง  ${name}\n${r.error?.message ?? r.stderr}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`สร้างแล้ว  ${name}`);
  return true;
}
// เขียนไบต์มั่วที่ seed ตายตัวทับกลางไฟล์ แบบ "เสียกลางเรื่อง" ของสคริปต์หลัก
function smash(file, at, len) {
  const buf = Buffer.alloc(len);
  let x = 2463534242;
  for (let i = 0; i < len; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    buf[i] = x & 255;
  }
  const fd = openSync(file, "r+");
  writeSync(fd, buf, 0, len, at);
  closeSync(fd);
}

// ① ภาพ HDR · ข้อ 444.2 458.4 482.9 (หน้าเลือกช่วง ตัวดูรูปเต็มจอ ชนิดสี บันทึกเฟรม PNG 16 บิต)
{
  const d = D("ภาพ");
  const hdr = [
    "-c:v",
    "libx265",
    "-pix_fmt",
    "yuv420p10le",
    "-preset",
    "fast",
    "-crf",
    "28",
    "-x265-params",
    "log-level=error:hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50):max-cll=1000,400",
    "-color_primaries",
    "bt2020",
    "-color_trc",
    "smpte2084",
    "-colorspace",
    "bt2020nc",
  ];
  ff("เพิ่มเติม/ภาพ/HDR (2025).mkv", [
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1280x720:rate=24:duration=6",
    ...hdr,
    join(d, "HDR (2025).mkv"),
  ]);
  // MP4 HDR มีปกแนบ · ข้อ 458.4 (ต้องอ่านชนิดสีจากแทร็กหนัง ไม่ใช่รูปปก)
  //   🔴 ffmpeg เขียนปกของ MP4 เป็น covr แล้วตอนอ่านกลับปกอยู่ท้ายแทร็กหนังเสมอ ทำไฟล์ที่ปกมาก่อนแทร็กภาพด้วย ffmpeg ไม่ได้ (ลอง 13 ธ.ค. 2569)
  //   ไฟล์นี้จึงลองได้แค่ว่าปกไม่ทำให้อ่านชนิดสีผิด · แบบปกมาก่อนจริงต้องใช้ไฟล์จากโปรแกรมอื่น
  const cov = join(d, "ปก.jpg");
  if (ff("เพิ่มเติม/ภาพ/ปก.jpg", ["-f", "lavfi", "-i", "testsrc2=size=400x600", "-frames:v", "1", cov])) {
    ff("เพิ่มเติม/ภาพ/HDR มีปก (2025).mp4", [
      "-i",
      cov,
      "-i",
      join(d, "HDR (2025).mkv"),
      "-map",
      "0:v",
      "-map",
      "1:v",
      "-c:v:0",
      "mjpeg",
      "-disposition:v:0",
      "attached_pic",
      "-c:v:1",
      "copy",
      "-tag:v:1",
      "hvc1",
      join(d, "HDR มีปก (2025).mp4"),
    ]);
  }
  // หนัง HD ไม่ติดป้ายชนิดสี · ข้อ 444.3
  ff("เพิ่มเติม/ภาพ/HD ไม่มีป้ายสี (2025).mkv", [
    "-f",
    "lavfi",
    "-i",
    "smptehdbars=size=1920x1080:rate=24:duration=4",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "23",
    join(d, "HD ไม่มีป้ายสี (2025).mkv"),
  ]);
  // DVD ภาพแคบ 720x480 SAR 32:27 · ข้อ 444.2
  ff("เพิ่มเติม/ภาพ/DVD 16x9 (2001).mkv", [
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=720x480:rate=30000/1001:duration=4",
    "-vf",
    "setsar=32/27",
    "-c:v",
    "mpeg2video",
    "-q:v",
    "4",
    join(d, "DVD 16x9 (2001).mkv"),
  ]);
}

// ② ตรวจละเอียด TS · ข้อ 436.4 449.1 458.2
{
  const d = D("ตรวจไฟล์");
  const base = [
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=640x360:rate=25:duration=60",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=60",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
  ];
  const ofs = join(d, "TS เริ่มวินาทีที่ 600 เสียนาทีครึ่ง (2025).ts");
  if (ff("เพิ่มเติม/ตรวจไฟล์/TS เริ่มวินาทีที่ 600 เสียนาทีครึ่ง (2025).ts", [...base, "-output_ts_offset", "600", ofs])) {
    smash(ofs, Math.floor(statSync(ofs).size / 2), 256 * 1024);
    writeFileSync(
      ofs.replace(/\.ts$/, ".json"),
      JSON.stringify(
        {
          start_offset_sec: 600,
          damaged_near_sec_from_start: 30,
          note: "ไบต์มั่ว 256 KB กลางไฟล์ · นาทีที่เสียต้องบอกราววินาทีที่ 30 ของเรื่อง ไม่ใช่ 630",
        },
        null,
        2,
      ),
    );
  }
  const cut = join(d, "TS ตัดกลางแพ็กเก็ต (2025).ts");
  if (ff("เพิ่มเติม/ตรวจไฟล์/TS ตัดกลางแพ็กเก็ต (2025).ts", [...base, cut])) {
    const n = Math.floor((statSync(cut).size * 0.6) / 188) * 188 + 97;
    truncateSync(cut, n);
  }
  const m2 = join(d, "M2TS เริ่มวินาทีที่ 600 (2025).m2ts");
  if (
    ff("เพิ่มเติม/ตรวจไฟล์/M2TS เริ่มวินาทีที่ 600 (2025).m2ts", [
      ...base,
      "-mpegts_m2ts_mode",
      "1",
      "-output_ts_offset",
      "600",
      "-f",
      "mpegts",
      m2,
    ])
  ) {
    smash(m2, Math.floor(statSync(m2).size / 2), 256 * 1024);
  }
}

// ③ เสียง · ข้อ 453.2 (ต้นทาง 32 บิต) 458.1 (นามสกุลตอนแยก)
{
  const d = D("เสียง");
  ff("เพิ่มเติม/เสียง/32 บิต int.wav", [
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=1000:sample_rate=48000:duration=10",
    "-c:a",
    "pcm_s32le",
    join(d, "32 บิต int.wav"),
  ]);
  ff("เพิ่มเติม/เสียง/32 บิต float.wav", [
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=1000:sample_rate=48000:duration=10",
    "-c:a",
    "pcm_f32le",
    join(d, "32 บิต float.wav"),
  ]);
  ff("เพิ่มเติม/เสียง/เสียงหลายชนิด (2025).mkv", [
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=640x360:rate=25:duration=10",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=300:duration=10",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=500:duration=10",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=700:duration=10",
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:a",
    "-map",
    "3:a",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a:0",
    "mp2",
    "-c:a:1",
    "wavpack",
    "-c:a:2",
    "alac",
    "-metadata:s:a:0",
    "title=MP2",
    "-metadata:s:a:1",
    "title=WavPack",
    "-metadata:s:a:2",
    "title=ALAC",
    join(d, "เสียงหลายชนิด (2025).mkv"),
  ]);
}

export {
  spawnSync,
  mkdirSync,
  copyFileSync,
  openSync,
  writeSync,
  closeSync,
  statSync,
  truncateSync,
  existsSync,
  readFileSync,
  writeFileSync,
  join,
  dirname,
  fileURLToPath,
  root,
  FF,
  SRC,
  GEN,
  OUT,
  seed,
  thSup,
  th480,
  TAHOMA,
  D,
  ff,
  smash,
};
