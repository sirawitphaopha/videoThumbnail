// part-2 · ส่วนหนึ่งของ make-test-media.mjs บรรทัด 327 ถึง 652 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เสียงและซับ (แผนเสียงและซับ ขั้น 0)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  D,
  FP,
  MOV,
  OUT,
  SRC,
  closeSync,
  copyFileSync,
  cover,
  existsSync,
  ff,
  join,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  root,
  spawnSync,
  statSync,
  tone,
  truncateSync,
  vid,
  writeFileSync,
  writeSync,
  x264,
} from "./part-1.mjs";

ff("Old Disc (2001).vob", [
  ...vid(D, "720x480"),
  ...tone(D),
  "-c:v",
  "mpeg2video",
  "-q:v",
  "4",
  "-c:a",
  "ac3",
  "-f",
  "vob",
  join(MOV, "Old Disc (2001).vob"),
]);
ff("Clip (2015).flv", [...vid(D), ...tone(D), ...x264, "-c:a", "aac", "-f", "flv", join(MOV, "Clip (2015).flv")]);
ff("Vorbis Test (2010).mkv  เสียง Vorbis (ลองแล้ว ffmpeg 9 ใส่ลง MP4 ได้)", [
  ...vid(D),
  ...tone(D),
  ...x264,
  "-c:a",
  "libvorbis",
  join(MOV, "Vorbis Test (2010).mkv"),
]);
ff("HEVC Test (2020).mkv", [
  ...vid(D),
  ...tone(D),
  "-c:v",
  "libx265",
  "-preset",
  "ultrafast",
  "-x265-params",
  "log-level=error",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  join(MOV, "HEVC Test (2020).mkv"),
]);
ff("ไฟล์ผิดชนิด.wmv", [...vid(D), ...tone(D), "-c:v", "wmv2", "-c:a", "wmav2", join(OUT, "ไฟล์ผิดชนิด.wmv")]);

// ไฟล์ที่มีเสียงชนิดที่ MP4 ใส่ไม่ได้ ไว้เทสข้อความเตือนตอนส่งออก MP4 (ผลตรวจขั้น 0 สเปกข้อ 17)
// เสียง WMA ใน MKV · แล้วลองส่งออก MP4 แบบไม่แปลงจริง ต้องพัง ถ้าไม่พังแปลว่าไฟล์นี้ใช้เทสไม่ได้
const wma = join(MOV, "Windows Audio (2012).mkv");
if (
  ff("Windows Audio (2012).mkv  เสียง WMA ที่ MP4 ใส่ไม่ได้", [
    ...vid(D),
    ...tone(D),
    ...x264,
    "-c:a",
    "wmav2",
    "-b:a",
    "128k",
    wma,
  ])
) {
  const probe = join(MOV, "__ลองส่งออก.mp4");
  const ok = ff("ลองส่งออก MP4", ["-i", wma, "-map", "0", "-c", "copy", "-f", "mp4", probe], { quiet: true });
  rmSync(probe, { force: true });
  if (ok) {
    console.log("พัง  ffmpeg ยอมใส่ WMA ลง MP4 ไฟล์นี้ใช้เทสข้อความเตือนไม่ได้");
    process.exitCode = 1;
  } else console.log("  ลองแล้ว ส่งออก MP4 แบบไม่แปลงพังจริง ใช้เทสข้อความเตือนได้");
}

// ไฟล์เสียกลางเรื่อง · ยาว 60 วินาที แล้วเขียนทับไบต์มั่ว 256 KB ที่ตำแหน่งกึ่งกลางไฟล์
// ก่อนทำเสีย อ่านตำแหน่งไบต์กับเวลาของทุกแพ็กเก็ตจากไฟล์ดี แล้วจดว่าช่วงที่ทำเสียตรงกับวินาทีไหนจริง
// ลงไฟล์ .json ข้าง ๆ ไว้ให้เทสขั้น 6 เทียบ "ห่างไม่เกิน 5 วินาที" กับค่าจริง ไม่ใช่ค่าเดา (ผลตรวจขั้น 0 สเปกข้อ 19)
const LONG = 60;
const bad = join(MOV, "เสียกลางเรื่อง (2022).mkv");
if (ff("เสียกลางเรื่อง (2022).mkv", [...vid(LONG), ...tone(LONG), ...x264, "-c:a", "aac", bad])) {
  const size = statSync(bad).size;
  const JUNK = 256 * 1024;
  const at = Math.floor(size / 2);
  const p = spawnSync(
    FP,
    ["-v", "error", "-show_entries", "packet=stream_index,pts_time,pos,size", "-of", "csv=p=0", bad],
    { encoding: "utf8" },
  );
  const hit = p.stdout
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(","))
    .map(([s, t, sz, pos]) => ({ stream: +s, time: +t, pos: +pos, size: +sz }))
    .filter((k) => k.pos + k.size > at && k.pos < at + JUNK);
  const junk = Buffer.alloc(JUNK);
  let seed = 12345;
  for (let i = 0; i < junk.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    junk[i] = seed & 0xff;
  }
  const fd = openSync(bad, "r+");
  writeSync(fd, junk, 0, junk.length, at);
  closeSync(fd);
  const times = hit.map((k) => k.time).filter(Number.isFinite);
  const info = {
    คำอธิบาย: "ช่วงไบต์ที่ make-test-media.mjs เขียนทับด้วยไบต์มั่ว และเวลาในเรื่องที่ตรงกับช่วงนั้น อ่านจากไฟล์ก่อนทำเสีย",
    ตำแหน่งไบต์: at,
    ยาวไบต์: JUNK,
    ขนาดไฟล์: size,
    วินาทีเริ่ม: Math.min(...times),
    วินาทีจบ: Math.max(...times),
    เสียที่ภาพ: hit.some((k) => k.stream === 0),
    เสียที่เสียง: hit.some((k) => k.stream === 1),
  };
  writeFileSync(bad.replace(/\.mkv$/, ".json"), JSON.stringify(info, null, 2) + "\n", "utf8");
  console.log(
    `  เขียนทับไบต์มั่ว 256 KB ที่ตำแหน่ง ${at.toLocaleString()} จาก ${size.toLocaleString()} ไบต์ = วินาที ${info.วินาทีเริ่ม.toFixed(2)} ถึง ${info.วินาทีจบ.toFixed(2)} (จดใน .json)`,
  );
}

// ไฟล์ขาดท้าย · ยาว 60 วินาที แล้วตัดเหลือ 70%
const cut = join(MOV, "ขาดท้าย (2022).mkv");
if (ff("ขาดท้าย (2022).mkv", [...vid(LONG), ...tone(LONG), ...x264, "-c:a", "aac", cut])) {
  const size = statSync(cut).size;
  truncateSync(cut, Math.floor(size * 0.7));
  console.log(`  ตัดเหลือ ${Math.floor(size * 0.7).toLocaleString()} จาก ${size.toLocaleString()} ไบต์`);
}

// ---------- เสียงและซับ (แผนเสียงและซับ ขั้น 0) ----------
// อยู่โฟลเดอร์ เสียงซับ แยกจาก หนัง เพราะตัวตรวจเดิมนับเรื่องในโฟลเดอร์หนัง เพิ่มไฟล์ตรงนั้นแล้วยอดเพี้ยน
// เสียงทดสอบเป็นเสียงซ่าชมพูที่ seed ตายตัวคูณซองความดังที่ไม่ซ้ำ หาค่าเลื่อนด้วย cross-correlation ได้จริง
// (เสียงโทนเดียวซ้ำทุกคาบ หาค่าเลื่อนไม่ได้)
const AV = join(OUT, "เสียงซับ");
mkdirSync(AV, { recursive: true });
const MKVMERGE = join(root, "src-tauri", "tools", "mkvmerge.exe");
const AVD = 60;
const noise = (d, seed = 7) => [
  "-f",
  "lavfi",
  "-i",
  `anoisesrc=color=pink:seed=${seed}:amplitude=0.5:duration=${d}:sample_rate=48000,volume='0.15+0.85*abs(sin(2*PI*t*0.37))*abs(sin(2*PI*t*1.31+1))':eval=frame`,
];
const small = (d) => ["-f", "lavfi", "-i", `testsrc2=size=854x480:rate=24:duration=${d}`];
const star = join(AV, "ดาวตก (2024).mkv");
ff("เสียงซับ/ดาวตก (2024).mkv  ภาพ 1 เสียงอังกฤษ 1 ยาว 60 วินาที", [
  ...small(AVD),
  ...noise(AVD),
  "-map",
  "0:v",
  "-map",
  "1:a",
  ...x264,
  "-c:a",
  "aac",
  "-b:a",
  "160k",
  "-ac",
  "2",
  "-metadata:s:a:0",
  "language=eng",
  "-metadata:s:a:0",
  "title=English",
  star,
]);
// พากย์ไทยที่โหลดแยก AC-3 5.1 · เนื้อเสียงช้ากว่าหนัง 120 ms (มีหัวเกิน 120 ms) ตามแบบชื่อไฟล์ของ eac3to
// DELAY -120ms = ต้องเลื่อนเสียงไปก่อน 120 ms · ใส่ด้วย mkvmerge --sync 0:-120 แล้วต้องตรงกับหนัง
const ch51 = "pan=5.1|FL=0.7*c0|FR=0.7*c0|FC=c0|LFE=0.2*c0|BL=0.4*c0|BR=0.4*c0";
ff("เสียงซับ/ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3  เลื่อนจริง 120 ms", [
  ...noise(AVD),
  "-af",
  `adelay=120:all=1,${ch51}`,
  "-c:a",
  "ac3",
  "-b:a",
  "384k",
  join(AV, "ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3"),
]);
// เสียงจากแผ่นยุโรป 25 fps ที่เร็วกว่าหนัง 23.976 fps (เร็วขึ้น 4.27% เสียงสูงขึ้น) ไว้เทสตัวจับเสียงเหลื่อมเพิ่ม
ff("เสียงซับ/ดาวตก (2024) PAL 25fps.ac3  เร็ว 25/23.976", [
  ...noise(AVD),
  "-af",
  `asetrate=${(48000 * 25) / 23.976},aresample=48000`,
  "-ac",
  "2",
  "-c:a",
  "ac3",
  "-b:a",
  "192k",
  join(AV, "ดาวตก (2024) PAL 25fps.ac3"),
]);
// ซับแยก SRT ASS VTT และ SRT ที่เข้ารหัส TIS-620 (ไฟล์ซับไทยเก่าที่เจอบ่อย)
copyFileSync(join(SRC, "th.srt"), join(AV, "ดาวตก (2024).th.srt"));
copyFileSync(join(SRC, "en.ass"), join(AV, "ดาวตก (2024).en.ass"));
console.log("สร้างแล้ว  เสียงซับ/ดาวตก (2024).th.srt · .en.ass  (สำเนาจาก test-media/src)");
ff("เสียงซับ/ดาวตก (2024).en.vtt", ["-i", join(SRC, "en.ass"), "-c:s", "webvtt", join(AV, "ดาวตก (2024).en.vtt")]);
{
  const text = readFileSync(join(SRC, "th.srt"), "utf8").replace(/^\uFEFF/, "");
  const bytes = Buffer.from(
    [...text].map((ch) => {
      const c = ch.codePointAt(0);
      if (c < 0x80) return c;
      if (c >= 0x0e01 && c <= 0x0e5b) return c - 0x0d60; // ช่วงอักษรไทยของ TIS-620 คือ 0xA1 ถึง 0xFB
      return 0x3f;
    }),
  );
  writeFileSync(join(AV, "ดาวตก (2024).tis620.th.srt"), bytes);
  console.log("สร้างแล้ว  เสียงซับ/ดาวตก (2024).tis620.th.srt  เข้ารหัส TIS-620");
}
// เพลงไว้เทสหน้ากราฟเสียง โหมดแปลงเป็นคิว ข้อมูลเพลง ปก · FLAC 96 kHz 24 บิต มีแท็กและปก
const music = (d) => [
  "-f",
  "lavfi",
  "-i",
  `sine=frequency=220:sample_rate=96000:duration=${d}`,
  "-f",
  "lavfi",
  "-i",
  `sine=frequency=277.18:sample_rate=96000:duration=${d}`,
  "-f",
  "lavfi",
  "-i",
  `anoisesrc=color=pink:seed=3:amplitude=0.08:duration=${d}:sample_rate=96000`,
];
const tags = (title) => [
  "-metadata",
  `title=${title}`,
  "-metadata",
  "artist=วงทดสอบ",
  "-metadata",
  "album=อัลบั้มทดสอบ",
  "-metadata",
  "date=2024",
  "-metadata",
  "track=3",
];
const mix = [
  "-filter_complex",
  "[0:a][1:a][2:a]amerge=inputs=3,pan=stereo|c0=0.4*c0+0.2*c1+c2|c1=0.2*c0+0.4*c1+c2[a]",
  "-map",
  "[a]",
];
ff("เสียงซับ/เพลงทดสอบ 96k.flac  96 kHz 24 บิต แท็ก ปก", [
  ...music(30),
  "-i",
  cover,
  ...mix,
  "-map",
  "3:v",
  "-c:v",
  "copy",
  "-disposition:v",
  "attached_pic",
  "-c:a",
  "flac",
  "-sample_fmt",
  "s32",
  "-ar",
  "96000",
  ...tags("เพลงทดสอบ 96k"),
  join(AV, "เพลงทดสอบ 96k.flac"),
]);
ff("เสียงซับ/เพลงทดสอบ.mp3  แท็ก ปก", [
  ...music(30),
  "-i",
  cover,
  ...mix,
  "-map",
  "3:v",
  "-c:v",
  "copy",
  "-disposition:v",
  "attached_pic",
  "-c:a",
  "libmp3lame",
  "-q:a",
  "2",
  "-ar",
  "44100",
  "-id3v2_version",
  "3",
  ...tags("เพลงทดสอบ MP3"),
  join(AV, "เพลงทดสอบ.mp3"),
]);
ff("เสียงซับ/เพลงทดสอบ.opus", [
  ...music(30),
  ...mix,
  "-c:a",
  "libopus",
  "-b:a",
  "128k",
  "-ar",
  "48000",
  ...tags("เพลงทดสอบ Opus"),
  join(AV, "เพลงทดสอบ.opus"),
]);
ff("เสียงซับ/เพลงทดสอบ.wav  16 บิต 44.1 kHz", [
  ...music(30),
  ...mix,
  "-c:a",
  "pcm_s16le",
  "-ar",
  "44100",
  join(AV, "เพลงทดสอบ.wav"),
]);
// MKV มีฟอนต์แนบกับซับ ASS ไว้เทสว่ารวมแล้วฟอนต์ยังอยู่ · ฟอนต์ Tahoma ของ Windows (ไม่ขึ้น git)
const tahoma = join(process.env.WINDIR ?? "C:\\Windows", "Fonts", "tahoma.ttf");
if (existsSync(tahoma)) {
  ff("เสียงซับ/ฟอนต์แนบ (2024).mkv  ซับ ASS กับฟอนต์แนบ", [
    ...small(D),
    ...noise(D, 11),
    "-i",
    join(SRC, "en.ass"),
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:s",
    ...x264,
    "-c:a",
    "aac",
    "-ac",
    "2",
    "-c:s",
    "ass",
    "-attach",
    tahoma,
    "-metadata:s:t",
    "mimetype=application/x-truetype-font",
    "-metadata:s:t",
    "filename=tahoma.ttf",
    join(AV, "ฟอนต์แนบ (2024).mkv"),
  ]);
} else console.log(`ข้าม  ฟอนต์แนบ (2024).mkv · ไม่มี ${tahoma}`);
// MKV มีซับรูป PGS (บลูเรย์) กับ VobSub (DVD) จากไฟล์ตัวอย่างทางการของ FFmpeg (test-media/ซับตัวอย่าง-ffmpeg ไม่ขึ้น git · แหล่งอยู่ test-media/README.md)
// ffmpeg ทำซับรูปจากตัวหนังสือเองไม่ได้ จึงใช้ไฟล์ตัวอย่าง · VobSub ตัวอย่างเริ่มวินาทีที่ 132 เลื่อนมาเริ่มราววินาทีที่ 2.5
const SUBS = join(root, "test-media", "ซับตัวอย่าง-ffmpeg");

export { wma, LONG, bad, cut, AV, MKVMERGE, AVD, noise, small, star, ch51, music, tags, mix, tahoma, SUBS };
