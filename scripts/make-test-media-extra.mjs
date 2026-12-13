// สร้างไฟล์ทดสอบเพิ่มเติมที่พิมพ์เขียวยังไม่มี (docs/TEST-MEDIA-BLUEPRINT.md หัวข้อ ชุดเพิ่มเติม)
// ใช้: node scripts/heavy-guard.mjs -- node scripts/make-test-media-extra.mjs (รันหลัง make-test-media.mjs)
// ผลอยู่ test-media/สร้าง/เพิ่มเติม/ แยกจากโฟลเดอร์หนัง ไม่ให้ยอดชั้นวางของตัวตรวจเดิมเพี้ยน · ไม่ขึ้น git
// เขียน 13 ธ.ค. 2569 บนเครื่องบ้าน เตรียมไฟล์ให้ข้อที่ยังรอลองบนคอม (docs/PLAN-2026-12-13-เทสเต็มเครื่องบ้าน.md)
// 🔴 ใช้ -y ได้เพราะเป็นไฟล์ทดสอบที่สร้างใหม่ได้ · ในโปรแกรมห้ามใช้ -y (TECH-REVIEW ข้อ 3)
import { spawnSync } from "node:child_process";
import { mkdirSync, copyFileSync, openSync, writeSync, closeSync, statSync, truncateSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FF = join(root, "src-tauri", "tools", "ffmpeg.exe");
const SRC = join(root, "test-media", "src");
const GEN = join(root, "test-media", "สร้าง");
const OUT = join(GEN, "เพิ่มเติม");
const seed = join(GEN, "หนัง", "Vorbis Test (2010).mkv");
const thSup = join(GEN, "ocr", "th.sup");
const th480 = join(GEN, "ocr", "th-480.sub");
const TAHOMA = "C\\:/Windows/Fonts/tahoma.ttf";
for (const [f, how] of [[FF, "รัน scripts/fetch-tools.ps1 ก่อน"], [seed, "รัน scripts/make-test-media.mjs ก่อน"]]) {
  if (!existsSync(f)) { console.log(`ไม่มี ${f} · ${how}`); process.exit(1); }
}
const D = n => { const p = join(OUT, n); mkdirSync(p, { recursive: true }); return p; };

function ff(name, args) {
  const r = spawnSync(FF, ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", ...args], { encoding: "utf8" });
  if (r.status !== 0) { console.log(`พัง  ${name}\n${r.error?.message ?? r.stderr}`); process.exitCode = 1; return false; }
  console.log(`สร้างแล้ว  ${name}`);
  return true;
}
// เขียนไบต์มั่วที่ seed ตายตัวทับกลางไฟล์ แบบ "เสียกลางเรื่อง" ของสคริปต์หลัก
function smash(file, at, len) {
  const buf = Buffer.alloc(len);
  let x = 2463534242;
  for (let i = 0; i < len; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; buf[i] = x & 255; }
  const fd = openSync(file, "r+"); writeSync(fd, buf, 0, len, at); closeSync(fd);
}

// ① ภาพ HDR · ข้อ 444.2 458.4 482.9 (หน้าเลือกช่วง ตัวดูรูปเต็มจอ ชนิดสี บันทึกเฟรม PNG 16 บิต)
{
  const d = D("ภาพ");
  const hdr = ["-c:v", "libx265", "-pix_fmt", "yuv420p10le", "-preset", "fast", "-crf", "28",
    "-x265-params", "log-level=error:hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50):max-cll=1000,400",
    "-color_primaries", "bt2020", "-color_trc", "smpte2084", "-colorspace", "bt2020nc"];
  ff("เพิ่มเติม/ภาพ/HDR (2025).mkv", ["-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=24:duration=6", ...hdr, join(d, "HDR (2025).mkv")]);
  // MP4 HDR มีปกแนบ · ข้อ 458.4 (ต้องอ่านชนิดสีจากแทร็กหนัง ไม่ใช่รูปปก)
  //   🔴 ffmpeg เขียนปกของ MP4 เป็น covr แล้วตอนอ่านกลับปกอยู่ท้ายแทร็กหนังเสมอ ทำไฟล์ที่ปกมาก่อนแทร็กภาพด้วย ffmpeg ไม่ได้ (ลอง 13 ธ.ค. 2569)
  //   ไฟล์นี้จึงลองได้แค่ว่าปกไม่ทำให้อ่านชนิดสีผิด · แบบปกมาก่อนจริงต้องใช้ไฟล์จากโปรแกรมอื่น
  const cov = join(d, "ปก.jpg");
  if (ff("เพิ่มเติม/ภาพ/ปก.jpg", ["-f", "lavfi", "-i", "testsrc2=size=400x600", "-frames:v", "1", cov])) {
    ff("เพิ่มเติม/ภาพ/HDR มีปก (2025).mp4", ["-i", cov, "-i", join(d, "HDR (2025).mkv"),
      "-map", "0:v", "-map", "1:v", "-c:v:0", "mjpeg", "-disposition:v:0", "attached_pic", "-c:v:1", "copy", "-tag:v:1", "hvc1", join(d, "HDR มีปก (2025).mp4")]);
  }
  // หนัง HD ไม่ติดป้ายชนิดสี · ข้อ 444.3
  ff("เพิ่มเติม/ภาพ/HD ไม่มีป้ายสี (2025).mkv", ["-f", "lavfi", "-i", "smptehdbars=size=1920x1080:rate=24:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", join(d, "HD ไม่มีป้ายสี (2025).mkv")]);
  // DVD ภาพแคบ 720x480 SAR 32:27 · ข้อ 444.2
  ff("เพิ่มเติม/ภาพ/DVD 16x9 (2001).mkv", ["-f", "lavfi", "-i", "testsrc2=size=720x480:rate=30000/1001:duration=4", "-vf", "setsar=32/27", "-c:v", "mpeg2video", "-q:v", "4", join(d, "DVD 16x9 (2001).mkv")]);
}

// ② ตรวจละเอียด TS · ข้อ 436.4 449.1 458.2
{
  const d = D("ตรวจไฟล์");
  const base = ["-f", "lavfi", "-i", "testsrc2=size=640x360:rate=25:duration=60", "-f", "lavfi", "-i", "sine=frequency=440:duration=60",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"];
  const ofs = join(d, "TS เริ่มวินาทีที่ 600 เสียนาทีครึ่ง (2025).ts");
  if (ff("เพิ่มเติม/ตรวจไฟล์/TS เริ่มวินาทีที่ 600 เสียนาทีครึ่ง (2025).ts", [...base, "-output_ts_offset", "600", ofs])) {
    smash(ofs, Math.floor(statSync(ofs).size / 2), 256 * 1024);
    writeFileSync(ofs.replace(/\.ts$/, ".json"), JSON.stringify({ start_offset_sec: 600, damaged_near_sec_from_start: 30, note: "ไบต์มั่ว 256 KB กลางไฟล์ · นาทีที่เสียต้องบอกราววินาทีที่ 30 ของเรื่อง ไม่ใช่ 630" }, null, 2));
  }
  const cut = join(d, "TS ตัดกลางแพ็กเก็ต (2025).ts");
  if (ff("เพิ่มเติม/ตรวจไฟล์/TS ตัดกลางแพ็กเก็ต (2025).ts", [...base, cut])) {
    const n = Math.floor(statSync(cut).size * 0.6 / 188) * 188 + 97;
    truncateSync(cut, n);
  }
  const m2 = join(d, "M2TS เริ่มวินาทีที่ 600 (2025).m2ts");
  if (ff("เพิ่มเติม/ตรวจไฟล์/M2TS เริ่มวินาทีที่ 600 (2025).m2ts", [...base, "-mpegts_m2ts_mode", "1", "-output_ts_offset", "600", "-f", "mpegts", m2])) {
    smash(m2, Math.floor(statSync(m2).size / 2), 256 * 1024);
  }
}

// ③ เสียง · ข้อ 453.2 (ต้นทาง 32 บิต) 458.1 (นามสกุลตอนแยก)
{
  const d = D("เสียง");
  ff("เพิ่มเติม/เสียง/32 บิต int.wav", ["-f", "lavfi", "-i", "sine=frequency=1000:sample_rate=48000:duration=10", "-c:a", "pcm_s32le", join(d, "32 บิต int.wav")]);
  ff("เพิ่มเติม/เสียง/32 บิต float.wav", ["-f", "lavfi", "-i", "sine=frequency=1000:sample_rate=48000:duration=10", "-c:a", "pcm_f32le", join(d, "32 บิต float.wav")]);
  ff("เพิ่มเติม/เสียง/เสียงหลายชนิด (2025).mkv", ["-f", "lavfi", "-i", "testsrc2=size=640x360:rate=25:duration=10",
    "-f", "lavfi", "-i", "sine=frequency=300:duration=10", "-f", "lavfi", "-i", "sine=frequency=500:duration=10", "-f", "lavfi", "-i", "sine=frequency=700:duration=10",
    "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3:a", "-c:v", "libx264", "-pix_fmt", "yuv420p",
    "-c:a:0", "mp2", "-c:a:1", "wavpack", "-c:a:2", "alac",
    "-metadata:s:a:0", "title=MP2", "-metadata:s:a:1", "title=WavPack", "-metadata:s:a:2", "title=ALAC", join(d, "เสียงหลายชนิด (2025).mkv")]);
}

// ④ ซับ · ข้อ 453.3 (ธง forced หูหนวก เสียงบรรยาย ตอนทำ MP4) 447.2 (ฝังฟอนต์ตัวหนาตัวเอียง) 444.4 (PNG พื้นทึบสองบรรทัด)
{
  const d = D("ซับ");
  ff("เพิ่มเติม/ซับ/ธงซับ (2025).mkv", ["-f", "lavfi", "-i", "testsrc2=size=640x360:rate=25:duration=20", "-f", "lavfi", "-i", "sine=frequency=440:duration=20",
    "-f", "lavfi", "-i", "sine=frequency=660:duration=20", "-i", join(SRC, "th.srt"), "-i", join(SRC, "th.srt"),
    "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3:s", "-map", "4:s", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-c:s", "srt",
    "-disposition:a:1", "visual_impaired", "-metadata:s:a:1", "title=เสียงบรรยายภาพ",
    "-disposition:s:0", "forced", "-metadata:s:s:0", "language=tha", "-metadata:s:s:0", "title=forced",
    "-disposition:s:1", "hearing_impaired", "-metadata:s:s:1", "language=tha", "-metadata:s:s:1", "title=หูหนวก", join(d, "ธงซับ (2025).mkv")]);
  const ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Tahoma,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,20,20,40,1\nStyle: หนา,Tahoma,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,2,0,2,20,20,40,1\nStyle: เอียง,Tahoma,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,-1,0,0,100,100,0,0,1,2,0,2,20,20,40,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,ตัวปกติ Regular\nDialogue: 0,0:00:05.00,0:00:08.00,หนา,,0,0,0,,ตัวหนาจากสไตล์ Bold\nDialogue: 0,0:00:09.00,0:00:12.00,เอียง,,0,0,0,,ตัวเอียงจากสไตล์ Italic\nDialogue: 0,0:00:13.00,0:00:16.00,Default,,0,0,0,,{\\b1\\i1}หนาและเอียงจากแท็ก{\\b0\\i0} ปกติ\n`;
  writeFileSync(join(d, "ฟอนต์หนาเอียง (2025).th.ass"), "﻿" + ass);
  console.log("สร้างแล้ว  เพิ่มเติม/ซับ/ฟอนต์หนาเอียง (2025).th.ass");
  ff("เพิ่มเติม/ซับ/ฟอนต์หนาเอียง (2025).mkv", ["-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=25:duration=18", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(d, "ฟอนต์หนาเอียง (2025).mkv")]);
  ff("เพิ่มเติม/ซับ/พื้นทึบสองบรรทัด.png", ["-f", "lavfi", "-i", "color=c=black:size=1280x160", "-frames:v", "1",
    "-vf", `drawtext=fontfile='${TAHOMA}':text='บรรทัดแรก ทดสอบ OCR':fontcolor=white:fontsize=44:x=(w-tw)/2:y=20:text_shaping=1,drawtext=fontfile='${TAHOMA}':text='บรรทัดที่สอง น้ำ ทำ':fontcolor=white:fontsize=44:x=(w-tw)/2:y=90:text_shaping=1`,
    join(d, "พื้นทึบสองบรรทัด.png")]);
  // ซับ DVB ใน MPEG-TS · ข้อ 458.1 (นามสกุลตอนแยก) AUDIT ข้อ 94 (ตัวดูซับรูป)
  //   แปลงจากซับรูป PGS ของ เสียงซับ/ซับรูป (2024).mkv · ffmpeg แปลงซับข้อความเป็น DVB ไม่ได้ แต่แปลงซับรูปเป็นซับรูปได้
  //   ใส่ MPEG-TS ไม่ใส่ MKV เพราะ DVB ใน MKV ที่ ffmpeg ทำ mkvmerge ข้ามแทร็ก (หมายเหตุใน check-audit-misc-real.mjs)
  const pgsMovie = join(GEN, "เสียงซับ", "ซับรูป (2024).mkv");
  if (existsSync(pgsMovie)) {
    ff("เพิ่มเติม/ซับ/ซับทีวี DVB (2025).ts", ["-i", pgsMovie, "-map", "0:v:0", "-map", "0:a:0", "-map", "0:2", "-c:v", "copy", "-c:a", "copy",
      "-c:s", "dvbsub", "-metadata:s:s:0", "language=tha", "-f", "mpegts", join(d, "ซับทีวี DVB (2025).ts")]);
  } else { console.log("ข้าม  เพิ่มเติม/ซับ/ซับทีวี DVB (2025).ts ไม่มี เสียงซับ/ซับรูป (2024).mkv (ต้องมีซับตัวอย่างของ FFmpeg)"); }
  // ผิดรูปแบบที่ตัวอ่านต้องไม่ล้ม (พิมพ์เขียวหัวข้อ ไฟล์ที่ยังไม่มี · รายงาน Gemini ข้อ 9 กับข้อ 4)
  writeFileSync(join(d, "ผิดรูป.ttml"), `<?xml version="1.0" encoding="utf-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml"><body><div>\n<p begin="00:00:01.000" end="00:00:02.000">ปกติ</p>\n<p begin="00:00:03.000" end="00:00:04.000"\n<p begin="00:00:05.000" end="00:00:06.000">หลังแท็กเสีย</p>\n</div></body></tt>\n`);
  writeFileSync(join(d, "ไม่มี BOM.utf16le.srt"), Buffer.from("1\r\n00:00:01,000 --> 00:00:03,000\r\nซับ UTF-16LE ไม่มี BOM\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nบรรทัดที่สอง\r\n", "utf16le"));
  writeFileSync(join(d, "พจนานุกรมเก่า_user.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<words>\n  <word>don't</word>\n  <word>"quoted"</word>\n  <word>ปกติ</word>\n</words>\n`);
  console.log("สร้างแล้ว  เพิ่มเติม/ซับ/ผิดรูป.ttml · ไม่มี BOM.utf16le.srt · พจนานุกรมเก่า_user.xml");
}

// ⑤ OCR ซับภาพเสีย · พิมพ์เขียวหัวข้อ ไฟล์ที่ยังไม่มี (ข้อ 326.4 · รายงาน Gemini ข้อ 18)
{
  const d = D("ocr");
  if (existsSync(thSup)) {
    const cut = join(d, "ขาดท้าย.sup");
    copyFileSync(thSup, cut);
    truncateSync(cut, Math.floor(statSync(cut).size * 0.55));
    console.log("สร้างแล้ว  เพิ่มเติม/ocr/ขาดท้าย.sup");
  } else { console.log("ข้าม  เพิ่มเติม/ocr/ขาดท้าย.sup ไม่มี ocr/th.sup (ต้องมี SeConv)"); }
  if (existsSync(th480)) { copyFileSync(th480, join(d, "ไม่มี idx.sub")); console.log("สร้างแล้ว  เพิ่มเติม/ocr/ไม่มี idx.sub"); }
  else { console.log("ข้าม  เพิ่มเติม/ocr/ไม่มี idx.sub ไม่มี ocr/th-480.sub (ต้องมี BDSup2Sub++)"); }
}

// ⑥ แยกหลายแทร็กรอบเดียว · ข้อ 482.7 (หนัง 3 นาที เสียง 4 ซับ 4)
{
  const d = D("แยกไฟล์");
  const a = [], m = [];
  for (let i = 0; i < 4; i++) { a.push("-f", "lavfi", "-i", `sine=frequency=${300 + i * 150}:duration=180`); m.push("-map", `${i + 1}:a`); }
  for (let i = 0; i < 4; i++) { a.push("-i", join(SRC, i % 2 ? "en.ass" : "th.srt")); m.push("-map", `${i + 5}:s`); }
  ff("เพิ่มเติม/แยกไฟล์/หลายแทร็ก (2025).mkv", ["-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=24:duration=180", ...a, "-map", "0:v", ...m,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", join(d, "หลายแทร็ก (2025).mkv")]);
}

// ⑦ คลังหนังผู้ใหญ่ สองแผ่น · ข้อ 444.1 (ปกจับคู่ได้ทั้งสองแผ่น) 447.1 (ป้าย -UC เลขแผ่นไม่หายตอนเปลี่ยนชื่อ) · ไม่มีเนื้อหาผู้ใหญ่จริง
{
  const d = join(GEN, "คลังหนังผู้ใหญ่", "สองแผ่น");
  mkdirSync(d, { recursive: true });
  for (const n of ["ABC-123-CD1", "ABC-123-CD2", "IPZZ-942-UC-CD1", "IPZZ-942-UC-CD2", "SSIS-001-C-4K"]) copyFileSync(seed, join(d, `${n}.mkv`));
  console.log("สร้างแล้ว  คลังหนังผู้ใหญ่/สองแผ่น 5 เรื่อง");
}

console.log(process.exitCode ? "\nมีไฟล์ที่สร้างไม่สำเร็จ" : "\nสร้างครบทุกไฟล์");
