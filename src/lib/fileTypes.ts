/* ชนิดไฟล์ที่โปรแกรมรองรับ สำหรับหัวข้อชนิดไฟล์ในหน้าตั้งค่า (BUGS ข้อ 127)
   พี่กันสั่ง 15 พ.ย. 2569 "เธอสร้างหน้าตั้งค่าตัวนึงหน่อย เขียนชนิดไฟล์ทั้งหมดที่โปรแกรมเรารองรับ เเล้วรายละเอียดคร่าวๆ เพราะเราจำไม่ได้"
   รายการนามสกุลนำเข้าจากที่เดียวกับที่หน้าต่าง ๆ ใช้จริง (api.ts) ไม่พิมพ์ซ้ำ จะได้ไม่คลาดกับของจริง
   รายการฝั่ง Rust ที่ต้องตรงกัน cargo test ตรวจ (latest.rs file_types_match_frontend) */
import { ADD_EXT, AUDIO_EXT, ENCODE_OUT_EXT, FONT_EXT, IMAGE_EXT, KEYFRAME_EXT, MOVIE_EXT, SUB_EXT } from "./api";

export type FtRow = { name: string; exts: string[]; what: string; data: string };
export type FtGroup = { key: string; title: string; rows: FtRow[] };

/** ซับข้อความที่แก้ได้ตรง ๆ · ซับภาพ · ที่เหลือใน SUB_EXT เป็นซับข้อความแบบอื่นที่แปลงก่อนเปิด (sub เป็นได้ทั้ง VobSub และ MicroDVD) */
const SUB_TEXT = ["srt", "ass", "ssa", "vtt"];
const SUB_IMAGE = ["sup", "idx", "sub"];
const SUB_OTHER = SUB_EXT.filter((e) => !SUB_TEXT.includes(e) && !SUB_IMAGE.includes(e));
const ADD_AUDIO = ADD_EXT.filter((e) => !SUB_EXT.includes(e) && e !== "mks");

/** กดป้ายนามสกุลแล้วกางกล่องบอกว่านามสกุลนั้นคืออะไร (พี่กันสั่ง 15 พ.ย. 2569 "ตอนเอาเมาส์ไปกด มันจะขึ้น popup คล้ายๆดรอปดาวขึ้นมา ว่านามสกุลนี้ คืออะไรยังไง")
    t ชื่อเต็ม · ความหมายกับที่ใช้ในโปรแกรมนี้อยู่ทะเบียนหมายเหตุ src/lib/tips/lib.json รหัส fileTypes.EXT_INFO.<นามสกุล> (BUGS ข้อ 490) · ทุกนามสกุลในตารางข้างล่างต้องมีที่นี่ ตัวตรวจ check-settings นับ */
export const EXT_INFO: Record<string, { t: string }> = {
  mkv: { t: "Matroska" },
  mp4: { t: "MPEG-4 Part 14" },
  m4v: { t: "MPEG-4 Video" },
  mov: { t: "QuickTime Movie" },
  avi: { t: "Audio Video Interleave" },
  webm: { t: "WebM" },
  ts: { t: "MPEG Transport Stream" },
  m2ts: { t: "BDAV MPEG-2 Transport Stream" },
  mpg: { t: "MPEG Program Stream" },
  mpeg: { t: "MPEG Program Stream" },
  vob: { t: "DVD Video Object" },
  flv: { t: "Flash Video" },
  wmv: { t: "Windows Media Video" },
  iso: { t: "อิมเมจแผ่น" },
  mp3: { t: "MPEG-1 Audio Layer III" },
  flac: { t: "Free Lossless Audio Codec" },
  wav: { t: "Waveform Audio" },
  w64: { t: "Sony Wave64" },
  m4a: { t: "MPEG-4 Audio" },
  aac: { t: "Advanced Audio Coding" },
  ac3: { t: "Dolby Digital" },
  eac3: { t: "Dolby Digital Plus" },
  ec3: { t: "Dolby Digital Plus" },
  dts: { t: "DTS" },
  dtshd: { t: "DTS-HD Master Audio" },
  thd: { t: "Dolby TrueHD" },
  truehd: { t: "Dolby TrueHD" },
  mlp: { t: "Meridian Lossless Packing" },
  mp2: { t: "MPEG-1 Audio Layer II" },
  ogg: { t: "Ogg" },
  oga: { t: "Ogg Audio" },
  opus: { t: "Opus" },
  mka: { t: "Matroska Audio" },
  wma: { t: "Windows Media Audio" },
  wv: { t: "WavPack" },
  ape: { t: "Monkey's Audio" },
  tak: { t: "Tom's lossless Audio Kompressor" },
  tta: { t: "True Audio" },
  jpg: { t: "JPEG" },
  jpeg: { t: "JPEG" },
  png: { t: "Portable Network Graphics" },
  webp: { t: "WebP" },
  bmp: { t: "Bitmap" },
  tif: { t: "TIFF" },
  tiff: { t: "TIFF" },
  heic: { t: "HEIF ที่บีบด้วย HEVC" },
  heif: { t: "High Efficiency Image File" },
  srt: { t: "SubRip" },
  ass: { t: "Advanced SubStation Alpha" },
  ssa: { t: "SubStation Alpha" },
  vtt: { t: "WebVTT" },
  smi: { t: "SAMI" },
  sami: { t: "SAMI" },
  lrc: { t: "Lyrics" },
  rt: { t: "RealText" },
  jss: { t: "JACOsub" },
  aqt: { t: "AQTitle" },
  pjs: { t: "Phoenix Japanimation Society" },
  mpl: { t: "MPL2" },
  sbv: { t: "SubViewer" },
  ttml: { t: "Timed Text Markup Language" },
  dfxp: { t: "Distribution Format Exchange Profile" },
  scc: { t: "Scenarist Closed Captions" },
  sup: { t: "PGS หรือ HD DVD" },
  idx: { t: "VobSub index" },
  sub: { t: "VobSub หรือ MicroDVD" },
  xml: { t: "Extensible Markup Language" },
  cue: { t: "CUE sheet" },
  ttf: { t: "TrueType Font" },
  otf: { t: "OpenType Font" },
  ttc: { t: "TrueType Collection" },
  otc: { t: "OpenType Collection" },
  txt: { t: "ไฟล์ข้อความ" },
  pass: { t: "XviD 2-pass stats" },
  stats: { t: "x264 2-pass stats" },
  log: { t: "x264 หรือ DivX 2-pass log" },
  sha256: { t: "SHA-256" },
  exe: { t: "โปรแกรมของ Windows" },
};

export const FILE_TYPES: FtGroup[] = [
  {
    key: "video",
    title: "วิดีโอ",
    rows: [
      {
        name: "ไฟล์หนังที่เปิดได้",
        exts: MOVIE_EXT,
        data: "movie",
        what: "ชั้นวางแสดงไฟล์ชนิดนี้ และเปิดได้ทุกหน้าที่รับไฟล์หนัง ทั้งใส่โปสเตอร์ เสียงและซับ ซับไตเติล กราฟเสียง บิตเรต และ MediaInfo ส่วน WMV ดูและแปลงได้ แต่ต้องแปลงเป็น MKV หรือ MP4 ก่อนใส่โปสเตอร์หรือรวมเสียงกับซับ",
      },
      {
        name: "ไฟล์หนังที่ทำออกมา",
        exts: ["mkv", "mp4"],
        data: "movie-out",
        what: "ใส่โปสเตอร์หรือรวมไฟล์แล้วได้ MKV หรือ MP4 ตามที่เลือก โดย MKV เก็บปก ซับ และฟอนต์ได้ครบกว่า",
      },
      {
        name: "ยังเปิดไม่ได้",
        exts: ["iso"],
        data: "movie-no",
        what: "อิมเมจแผ่น ISO ต้องแตกไฟล์หนังออกมาก่อน",
      },
    ],
  },
  {
    key: "audio",
    title: "เสียง",
    rows: [
      {
        name: "ไฟล์เสียงที่เปิดได้",
        exts: AUDIO_EXT,
        data: "audio",
        what: "หน้ากราฟเสียง คิวแปลงเสียง และ MediaInfo เปิดได้ ส่วนไฟล์หนังก็เปิดได้โดยใช้แทร็กเสียงในหนัง",
      },
      {
        name: "ไฟล์เสียงที่ใส่เข้าหนังได้",
        exts: ADD_AUDIO,
        data: "audio-add",
        what: "หน้าเสียงและซับเพิ่มเป็นแทร็กเสียงใหม่ของหนังได้ และแปลงชนิดเสียงไปพร้อมกันได้",
      },
      {
        name: "ไฟล์ที่ได้จากการแปลงเสียง",
        exts: ENCODE_OUT_EXT,
        data: "audio-out",
        what: "M4A เป็นได้ทั้ง AAC และ ALAC ส่วน APE กับ TAK ใช้ได้เฉพาะหน้าแปลงเสียง เพราะใส่ในหนังไม่ได้",
      },
      {
        name: "เสียงของบรรทัดซับ",
        exts: ["wav"],
        data: "audio-wav",
        what: "หน้าแก้ซับบันทึกเสียงช่วงของบรรทัดที่เลือกเป็นไฟล์ WAV ได้",
      },
    ],
  },
  {
    key: "image",
    title: "รูป",
    rows: [
      {
        name: "รูปโปสเตอร์",
        exts: IMAGE_EXT,
        data: "image",
        what: "หน้าใส่โปสเตอร์ จับคู่ปก และช่องปกของหน้าเสียงและซับรับได้ โดยรูปที่ไม่ใช่ JPG หรือ PNG โปรแกรมแปลงก่อนแนบ",
      },
      {
        name: "รูปกราฟที่บันทึก",
        exts: ["png", "jpg", "webp", "heic", "tif"],
        data: "image-graph",
        what: "หน้ากราฟเสียงบันทึกรูปกราฟเป็นชนิดเหล่านี้ได้ ตามที่ตั้งในหัวข้อกราฟเสียง",
      },
    ],
  },
  {
    key: "subtitle",
    title: "ซับ",
    rows: [
      {
        name: "ซับข้อความที่แก้ได้ตรง ๆ",
        exts: SUB_TEXT,
        data: "sub-text",
        what: "หน้าซับไตเติลเปิดแก้ได้ทุกช่อง แล้วบันทึกเป็น SRT หรือ ASS",
      },
      {
        name: "ซับข้อความแบบอื่น",
        exts: SUB_OTHER,
        data: "sub-other",
        what: "เปิดแล้วโปรแกรมแปลงเป็น ASS หรือ SRT ให้ก่อนแก้ ถ้าจะใส่ในหนังต้องบันทึกเป็น SRT หรือ ASS ก่อน",
      },
      {
        name: "ซับภาพ",
        exts: SUB_IMAGE,
        data: "sub-image",
        what: "ดูได้ในตัวดูซับรูปภาพ ใส่ในหนังได้ และแปลงเป็นซับภาพชนิดอื่นได้ โดย VobSub ใช้ไฟล์ .idx คู่กับ .sub",
      },
      {
        name: "ซับภาพที่ส่งออกได้",
        exts: ["sup", "idx", "xml"],
        data: "sub-out",
        what: "ส่งออกซับข้อความเป็น PGS (.sup) และแปลงซับภาพเป็น PGS, VobSub หรือ BDN XML ที่มาพร้อมภาพ PNG",
      },
    ],
  },
  {
    key: "other",
    title: "อื่น ๆ",
    rows: [
      { name: "ฟอนต์", exts: FONT_EXT, data: "font", what: "ฝังไปกับซับ ASS ตอนรวมไฟล์ และลากมาเพิ่มเองได้ในหน้าเสียงและซับ" },
      {
        name: "ไฟล์ keyframe",
        exts: KEYFRAME_EXT,
        data: "keyframe",
        what: "หน้าแก้ซับเปิดไฟล์ keyframe ได้หลายแบบตาม Aegisub แล้วบันทึกเป็น .txt",
      },
      {
        name: "chapter",
        exts: ["xml"],
        data: "chapter",
        what: "แยก chapter ออกจากหนังเป็นไฟล์ XML ได้ในวิธีแยกไฟล์ของหน้าเสียงและซับ",
      },
      // ไฟล์ที่แยกแบบ gMKVExtractGUI (BUGS ข้อ 130 · extract.rs out_name_with)
      {
        name: "ที่แยกจากไฟล์ MKV",
        exts: ["xml", "txt", "cue"],
        data: "mkv-extra",
        what: "แท็กเป็น XML ส่วน Chapter แบบ OGM กับเวลาของแต่ละเฟรมเป็น TXT และ CUE sheet",
      },
      {
        name: "ค่า hash",
        exts: ["sha256"],
        data: "hash",
        what: "หน้า MediaInfo บันทึกค่า SHA-256 ไว้ข้างไฟล์หนัง ไว้ตรวจทีหลังว่าไฟล์เปลี่ยนไหม",
      },
      { name: "โปรแกรมเล่นหนัง", exts: ["exe"], data: "player", what: "เลือกโปรแกรมเล่นหนังเองได้ในหัวข้อเปิดเล่นหนัง" },
    ],
  },
];
