// part-3 · ส่วนหนึ่งของ make-test-media.mjs บรรทัด 653 ถึง 921 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ชุดจับคู่รูปปก (แผนจับคู่รูปปก ขั้น 0) · หน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 0)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  OUT,
  SRC,
  copyFileSync,
  existsSync,
  ff,
  join,
  mkdirSync,
  readFileSync,
  rmSync,
  spawnSync,
  writeFileSync,
  x264,
} from "./part-1.mjs";
import { AV, MKVMERGE, SUBS, noise, small, tahoma } from "./part-2.mjs";

if (existsSync(join(SUBS, "vobsub.idx")) && existsSync(join(SUBS, "supsample.mkv"))) {
  const base = join(AV, "__ฐานซับรูป.mkv");
  if (
    ff(
      "ฐานภาพเสียง 240 วินาที",
      [...small(240), ...noise(240, 5), "-map", "0:v", "-map", "1:a", ...x264, "-c:a", "aac", "-ac", "2", base],
      { quiet: true },
    )
  ) {
    const r = spawnSync(
      MKVMERGE,
      [
        "-q",
        "-o",
        join(AV, "ซับรูป (2024).mkv"),
        base,
        "-D",
        "-A",
        "--no-chapters",
        "--language",
        "1:tha",
        "--track-name",
        "1:PGS ตัวอย่าง",
        join(SUBS, "supsample.mkv"),
        "--sync",
        "0:-130000",
        "--language",
        "0:eng",
        "--track-name",
        "0:VobSub ตัวอย่าง",
        join(SUBS, "vobsub.idx"),
      ],
      { encoding: "utf8" },
    );
    rmSync(base, { force: true });
    if (r.status === 0 || r.status === 1) console.log("สร้างแล้ว  เสียงซับ/ซับรูป (2024).mkv  ซับ PGS 2 ภาพ VobSub 46 ภาพ");
    else {
      console.log(`พัง  ซับรูป (2024).mkv\n${r.stdout}${r.stderr}`);
      process.exitCode = 1;
    }
  }
} else console.log("ข้าม  ซับรูป (2024).mkv · ยังไม่มีไฟล์ตัวอย่างใน test-media/ซับตัวอย่าง-ffmpeg (ดูแหล่งที่ test-media/README.md)");

// ---------- ชุดจับคู่รูปปก (แผนจับคู่รูปปก ขั้น 0) ----------
// แยกจาก หนัง/ เพราะตัวตรวจเดิมนับเรื่องในโฟลเดอร์นั้น และรูปข้างไฟล์หนังจะไปโผล่ในรายการรูปของหน้าใส่โปสเตอร์
// ผลที่ถูกของแต่ละไฟล์อยู่ test-media/README.md
const JM = join(OUT, "จับคู่");
const JM_MOV = join(JM, "หนัง");
const JM_IMG = join(JM, "รูป");
const JM_DL = join(JM, "รูปดาวน์โหลด");
rmSync(JM, { recursive: true, force: true });
for (const d of [JM_MOV, JM_IMG, JM_DL, join(JM_MOV, "ฝนสุดท้ายของฤดู (2019)")]) mkdirSync(d, { recursive: true });
// รูปไล่สี แต่ละรูปคนละสี ตาเห็นว่าคนละรูป · ffmpeg ทำจากตัวกำเนิด gradients
const grad = (file, size, c0, c1, dir = JM_IMG, extra = []) =>
  ff(`จับคู่/${file}`, [
    "-f",
    "lavfi",
    "-i",
    `gradients=size=${size}:c0=${c0}:c1=${c1}:x0=0:y0=0:x1=0:y1=${size.split("x")[1]}:duration=1:rate=1`,
    "-frames:v",
    "1",
    ...extra,
    join(dir, file),
  ]);
const JM_BASE = join(JM, "__ฐาน.mkv");
if (
  ff(
    "จับคู่/ฐานหนัง 2 วินาที",
    [
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=320x240:rate=12:duration=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=2",
      ...x264,
      "-c:a",
      "aac",
      JM_BASE,
    ],
    { quiet: true },
  )
) {
  for (const n of [
    "ดาวเหนือ.2023.1080p.BluRay.x265.mkv",
    "Harbor.Lights.2021.2160p.WEB-DL.mkv",
    join("ฝนสุดท้ายของฤดู (2019)", "movie.mkv"),
    "Silent.Orbit.2018.mkv",
    "เมืองในหมอก (2015).mkv",
    "Paper.Kites.2012.mkv",
    "Iron Tide (2010).mkv",
    "Iron Tide (2024).mkv",
    "Ember (2022).mkv",
    "ลมหนาว.2020.720p.WEB-DL.AAC.H264-Tigole.mkv",
    "Tidal.2021.1080p.mkv",
    "Night.Bus.2020.mkv",
  ])
    copyFileSync(JM_BASE, join(JM_MOV, n));
  ff("จับคู่/Copper.Sky.2014.mp4", [
    "-i",
    JM_BASE,
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    join(JM_MOV, "Copper.Sky.2014.mp4"),
  ]);
  // เรื่องที่มีปกในไฟล์อยู่แล้ว · จับคู่อัตโนมัติแบบเฉพาะเรื่องที่ยังไม่มีปกต้องข้าม
  grad("__ปกในไฟล์.jpg", "1000x1500", "0x2d6a4f", "0xb7e4c7", JM, ["-q:v", "3"]);
  ff("จับคู่/มีปกแล้ว (2017).mkv", [
    "-i",
    JM_BASE,
    "-map",
    "0",
    "-c",
    "copy",
    "-attach",
    join(JM, "__ปกในไฟล์.jpg"),
    "-metadata:s:t",
    "mimetype=image/jpeg",
    "-metadata:s:t",
    "filename=cover.jpg",
    join(JM_MOV, "มีปกแล้ว (2017).mkv"),
  ]);
  rmSync(join(JM, "__ปกในไฟล์.jpg"), { force: true });
  rmSync(JM_BASE, { force: true });
  // ข้างไฟล์หนัง
  grad("folder.jpg", "680x1000", "0x588157", "0xdad7cd", join(JM_MOV, "ฝนสุดท้ายของฤดู (2019)"), ["-q:v", "3"]);
  grad("Ember (2022)-poster.jpg", "1000x1500", "0x5a189a", "0xe0aaff", JM_MOV, ["-q:v", "3"]);
  writeFileSync(
    join(JM_MOV, "Night.Bus.2020.nfo"),
    "<movie><title>Night Bus</title></movie>\nhttps://www.imdb.com/title/tt7654321/\n",
  );
  // โฟลเดอร์รูป
  grad("ดาวเหนือ (2023) poster.jpg", "1000x1500", "0x1d3557", "0xa8dadc", JM_IMG, ["-q:v", "3"]);
  grad("harbor_lights_2021.png", "1000x1500", "0x006d77", "0x83c5be");
  grad("silent-orbit-backdrop.jpg", "1920x1080", "0x3c096c", "0xc77dff", JM_IMG, ["-q:v", "3"]);
  grad("เมืองหมอก.jpg", "1000x1500", "0x9d0208", "0xffba08", JM_IMG, ["-q:v", "3"]);
  grad("หมอกเมือง 2.jpg", "1000x1500", "0x6a040f", "0xfaa307", JM_IMG, ["-q:v", "3"]);
  grad("เมืองในหมอก ภาค 2.jpg", "1000x1500", "0x370617", "0xf48c06", JM_IMG, ["-q:v", "3"]);
  grad("iron-tide-2024.jpg", "1000x1500", "0x343a40", "0xced4da", JM_IMG, ["-q:v", "3"]);
  grad("iron tide.jpg", "1000x1500", "0x212529", "0xadb5bd", JM_IMG, ["-q:v", "3"]);
  grad("poster_tt7654321.jpg", "1000x1500", "0x023e8a", "0x90e0ef", JM_IMG, ["-q:v", "3"]);
  grad("ลมหนาว 2020.webp", "800x1200", "0x48cae4", "0xcaf0f8", JM_IMG, ["-c:v", "libwebp", "-quality", "85"]);
  grad("tidal_2021.jpg", "1000x1500", "0x0a9396", "0x94d2bd", JM_IMG, ["-q:v", "3"]);
  grad("tidal_alt.jpg", "1000x1500", "0x005f73", "0xe9d8a6", JM_IMG, ["-q:v", "3"]);
  grad("IMG_2031.jpg", "1200x1800", "0xbc6c25", "0xfefae0", JM_IMG, ["-q:v", "3"]);
  grad("มีปกแล้ว (2017).jpg", "1000x1500", "0xd00000", "0xffdde1", JM_IMG, ["-q:v", "3"]);
  mkdirSync(join(JM_IMG, "โฟลเดอร์ย่อย"), { recursive: true });
  grad("ไม่มีหนังเรื่องนี้.jpg", "1000x1500", "0x6c757d", "0xf8f9fa", join(JM_IMG, "โฟลเดอร์ย่อย"), ["-q:v", "3"]);
  // โฟลเดอร์ที่สอง ไว้เทสเพิ่มโฟลเดอร์ ลากจาก Explorer ลากหลายรูป และไฟล์ที่ไม่ใช่รูป
  grad("ember-poster-hd.jpg", "2000x3000", "0x7209b7", "0xf72585", JM_DL, ["-q:v", "3"]);
  grad("copper-wide.jpg", "1920x1080", "0xbb3e03", "0xee9b00", JM_DL, ["-q:v", "3"]);
  grad("copper-tall.jpg", "1000x1500", "0xae2012", "0xe9d8a6", JM_DL, ["-q:v", "3"]);
  writeFileSync(join(JM_DL, "ไม่ใช่รูป.txt"), "ไฟล์นี้ไม่ใช่รูป\n");
}

// ---------- หน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 0) ----------
// แยกโฟลเดอร์ แก้ซับ ไม่ให้ยอดเรื่องของตัวตรวจเดิมเพี้ยน · ผลที่ถูกของแต่ละไฟล์อยู่ test-media/README.md
// หนังฉากตัด 20 วินาที 5 ฉาก ฉากละ 4 วินาที (96 เฟรมที่ 24 fps) ความสว่างพื้นต่างกันทีละฉาก ตัวตรวจหาฉาก (scdet) ต้องเจอ 4 8 12 16
// keyframe บังคับที่ 0 4 8 10 12 16 · ที่ 10 วินาทีเป็น keyframe ที่ไม่ใช่จุดตัดฉาก ไว้เทสว่าเส้น keyframe กับจุดเปลี่ยนฉากจริงต่างกัน
// กล่องกลางภาพสว่างเท่า (เลขเฟรม × 8) หาร 256 เหลือเศษ ไว้เทสว่าภาพที่ดึงตรงเฟรมที่ขอ · มุมซ้ายบนเขียนเลขเฟรมให้ตาเห็น
// เสียงเป็นโทน 440 Hz เฉพาะช่วงที่มีบรรทัดซับใน full.ass ช่วงอื่นเงียบ ไว้เทสลากเวลาบนคลื่นเสียง
const SE = join(OUT, "แก้ซับ");
rmSync(SE, { recursive: true, force: true });
mkdirSync(SE, { recursive: true });
{
  const cues = [
    [0.5, 3.4],
    [4.1, 7.2],
    [8.3, 11.8],
    [12, 15.9],
    [16.1, 19.5],
  ];
  const gate = cues.map(([a, b]) => `between(t,${a},${b})`).join("+");
  const box = "between(X,280,359)*between(Y,140,219)";
  let vf = `geq=lum='if(${box},mod(N*8,256),40+36*floor(N/96)+X/32)':cb='128+24*sin(floor(N/96)*2.1)':cr='128+24*cos(floor(N/96)*1.7)'`;
  if (existsSync(tahoma))
    vf += `,drawtext=fontfile='C\\:/Windows/Fonts/tahoma.ttf':text='%{frame_num}':x=16:y=12:fontsize=30:fontcolor=white`;
  const movie = join(SE, "ฉากตัด (2025).mkv");
  ff("แก้ซับ/ฉากตัด (2025).mkv  5 ฉาก keyframe 0 4 8 10 12 16 ซับ ASS กับ SRT", [
    "-f",
    "lavfi",
    "-i",
    "color=c=black:s=640x360:r=24:d=20",
    "-f",
    "lavfi",
    "-i",
    `aevalsrc='0.4*sin(2*PI*440*t)*(${gate})':s=48000:d=20`,
    "-i",
    join(SRC, "full.ass"),
    "-i",
    join(SRC, "tags.srt"),
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:s",
    "-map",
    "3:s",
    "-vf",
    vf,
    ...x264,
    "-g",
    "9999",
    "-sc_threshold",
    "0",
    "-force_key_frames",
    "0,4,8,10,12,16",
    "-c:a",
    "aac",
    "-ac",
    "2",
    "-c:s:0",
    "ass",
    "-c:s:1",
    "srt",
    "-metadata:s:s:0",
    "language=tha",
    "-metadata:s:s:0",
    "title=ครบทุกช่อง",
    "-metadata:s:s:1",
    "language=tha",
    "-metadata:s:s:1",
    "title=แท็ก SRT",
    movie,
  ]);
  // ซับข้างหนัง · ASS ต้นฉบับ (UTF-8 ไม่มี BOM ตัวจบบรรทัดตามที่ git ดึงมา) · แบบมี BOM กับ CRLF · SRT แท็ก · SRT แบบ UTF-16 · SRT แบบ TIS-620
  const ass = readFileSync(join(SRC, "full.ass"), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const srt = readFileSync(join(SRC, "tags.srt"), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  writeFileSync(join(SE, "ฉากตัด (2025).th.ass"), ass);
  writeFileSync(join(SE, "ฉากตัด (2025).bom-crlf.th.ass"), "﻿" + ass.replace(/\n/g, "\r\n"));
  writeFileSync(join(SE, "ฉากตัด (2025).th.srt"), srt.replace(/\n/g, "\r\n"));
  writeFileSync(
    join(SE, "ฉากตัด (2025).utf16.th.srt"),
    Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(srt.replace(/\n/g, "\r\n"), "utf16le")]),
  );
  writeFileSync(
    join(SE, "ฉากตัด (2025).tis620.th.srt"),
    Buffer.from(
      [...srt.replace(/\n/g, "\r\n")].map((ch) => {
        const c = ch.codePointAt(0);
        return c < 0x80 ? c : c >= 0x0e01 && c <= 0x0e5b ? c - 0x0d60 : 0x3f;
      }),
    ),
  );
  console.log("สร้างแล้ว  แก้ซับ/ฉากตัด (2025).th.ass · .bom-crlf.th.ass · .th.srt · .utf16.th.srt · .tis620.th.srt");
  // SRT 2,000 บรรทัด ไว้เทสตารางที่วาดเฉพาะแถวที่เห็นกับความเร็ว · ทุก 50 บรรทัดมีบรรทัดเวลาซ้อน ทุก 37 บรรทัดข้อความยาวจนอ่านไม่ทัน
  const words = ["ดาว", "เหนือ", "กลับมาแล้ว", "ไปไหนมา", "ฝนตก", "รอก่อนนะ", "ขอบคุณมาก", "ไม่เป็นไร", "เดี๋ยวก่อน", "จริงเหรอ"];
  const two = (n, w = 2) => String(n).padStart(w, "0");
  const ts = (s) =>
    `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(Math.floor(s) % 60)},${two(Math.round((s % 1) * 1000) % 1000, 3)}`;
  const out = [];
  for (let i = 0; i < 2000; i++) {
    const a = i * 3.2 + 0.5 - (i % 50 === 49 ? 1.6 : 0),
      b = a + (i % 37 === 36 ? 0.6 : 2.4);
    const text =
      i % 37 === 36
        ? "บรรทัดยาวมากจนอ่านไม่ทันในเวลาที่ให้ไว้สั้นนิดเดียว"
        : `${words[i % 10]} ${words[(i * 7) % 10]}${i % 9 === 0 ? `\n${words[(i * 3) % 10]}` : ""}`;
    out.push(`${i + 1}\n${ts(a)} --> ${ts(b)}\n${text}\n`);
  }
  writeFileSync(join(SE, "ยาว 2000 บรรทัด.th.srt"), out.join("\n"));
  console.log("สร้างแล้ว  แก้ซับ/ยาว 2000 บรรทัด.th.srt");
}

export { JM, JM_MOV, JM_IMG, JM_DL, grad, JM_BASE, SE };
