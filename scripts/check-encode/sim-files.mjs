// ไฟล์หนังของ Rust จำลอง แทน venc_source (BUGS ข้อ 1069) · ฟังก์ชันนี้รันในหน้าเว็บ ห้ามอ้างของข้างนอก ค่าทั้งหมดอยู่ใน S
// ไฟล์เทสหกไฟล์แรกใช้ค่าที่ ffprobe อ่านได้จากไฟล์จริงใน test-media/สร้าง/encode · ไฟล์อื่นได้ค่าหนังทั่วไป ชั้นวางจำลองจึงใส่คิวได้ทุกเรื่อง
export function simFiles(S) {
  const DIR = "D:\\หนังเทส";
  const nameOf = (path) => path.split("\\").pop();
  const tag = (lang, title, isDefault = false) => ({ lang, title, default: isDefault });
  const video = (o = {}) => ({
    stream: 0,
    codec: "h264",
    profile: "High",
    width: 1920,
    height: 1080,
    sar: "1:1",
    rotation: 0,
    fps: 24,
    avgFps: 24,
    vfr: false,
    pixFmt: "yuv420p",
    bits: 8,
    chroma: "420",
    frames: 1440,
    bitrate: 28_000_000,
    fieldOrder: "progressive",
    primaries: "bt709",
    transfer: "bt709",
    matrix: "bt709",
    range: "tv",
    hdr: "",
    mastering: "",
    maxCll: "",
    dv: "",
    el: "",
    view: "",
    plus: false,
    ...o,
  });
  const audio = (stream, codec, channels, t, o = {}) => ({
    ...t,
    stream,
    codec,
    profile: "",
    channels,
    layout: { 1: "mono", 2: "stereo", 6: "5.1", 8: "7.1" }[channels],
    rate: 48000,
    bits: null,
    bitrate: null,
    duration: null,
    ...o,
  });
  const sub = (stream, codec, t, forced = false) => ({
    ...t,
    stream,
    codec,
    text: !/pgs|dvd|dvb/.test(codec),
    forced,
  });
  const HDR10 = {
    codec: "hevc",
    profile: "Main 10",
    bits: 10,
    pixFmt: "yuv420p10le",
    primaries: "bt2020",
    transfer: "smpte2084",
    matrix: "bt2020nc",
    hdr: "hdr10",
    maxCll: "1000,910",
  };
  const source = (path, o = {}) => ({
    path,
    name: nameOf(path),
    size: 221_491_542,
    duration: 60,
    start: 0,
    container: "matroska",
    video: video(),
    audio: [
      audio(1, "flac", 6, tag("jpn", "ญี่ปุ่น 5.1", true), { bits: 24, bitrate: 2_100_000 }),
      audio(2, "aac", 2, tag("tha", "พากย์ไทย"), { bitrate: 192_000 }),
    ],
    subs: [sub(3, "ass", tag("tha", "ไทย มีป้ายบนจอ", true)), sub(4, "subrip", tag("jpn", "ญี่ปุ่น"))],
    chapters: 6,
    fonts: 1,
    cover: true,
    videos: 1,
    ...o,
  });

  const LONG =
    "[Medikammer] とても長いタイトルの映画 〜永遠に続く物語の果てに〜 ภาพยนตร์ที่ชื่อยาวที่สุดในคลังหนังของบ้านนี้ The Extremely Long Movie Title That Never Ends Director's Cut Extended Edition (2024) [BDRip 3840x2160 HEVC TrueHD 7.1 Atmos].mkv";
  /** source ว่างคืออ่านไม่ได้ bad คือเหตุผล · fail คือพังตอนแปลงที่กี่เปอร์เซ็นต์ · look ผลหาขอบกับภาพสลับเส้น ไม่ใส่คือไม่มีอะไรต้องแก้ */
  S.files = {
    main: { path: `${DIR}\\เทส-1นาที-24fps.mkv` },
    hdr10: {
      path: `${DIR}\\เทส-HDR10-10วิ.mkv`,
      o: { size: 6_462_891, duration: 10, video: video({ ...HDR10, frames: 240, bitrate: 3_900_000 }) },
    },
    vertical: {
      path: `${DIR}\\เทส-แนวตั้ง-10วิ.mp4`,
      o: {
        size: 37_607_487,
        duration: 10,
        container: "mov",
        video: video({ width: 1080, height: 1920, frames: 240 }),
        audio: [audio(1, "aac", 2, tag("und", "", true), { bitrate: 192_000 })],
        subs: [],
        chapters: 0,
        fonts: 0,
        cover: false,
      },
    },
    broken: {
      path: `${DIR}\\เทส-เสียกลางทาง.mkv`,
      look: {
        crop: null,
        scan: { kind: "unknown", order: "", share: 0, text: "อ่านภาพได้ไม่พอ จึงบอกไม่ได้ว่าเป็นภาพแบบไหน" },
      },
      fail: {
        at: 62,
        problem: (name) => ({
          kind: "badsource",
          title: "ต้นฉบับเสียกลางเรื่อง",
          detail: ["ถอดภาพได้แค่ 37 จาก 60 วินาที", `ไฟล์ต้นฉบับ ${name} ไม่ถูกแตะ`],
        }),
      },
    },
    // เสียเป็นช่วงสั้น แปลงได้แต่ภาพไม่ครบ (vencode/run.rs source_notes)
    hurt: {
      path: `${DIR}\\เทส-เสียช่วงสั้น.mkv`,
      hurt: ["ต้นฉบับมีจุดเสีย 3 จุด ภาพตรงนั้นอาจแตก", "ต้นฉบับจดไว้ว่ามี 1,440 เฟรม ถอดได้ 1,427 เฟรม"],
    },
    unreadable: {
      path: `${DIR}\\เทส-อ่านไม่ได้.mkv`,
      bad: "ไฟล์นี้ไม่ใช่วิดีโอ หรือหัวไฟล์เสียจนอ่านไม่ได้",
    },
    missing: {
      path: `${DIR}\\เทส-ไฟล์หาย.mkv`,
      fail: {
        at: 0,
        problem: () => ({
          kind: "missing",
          title: "หาไฟล์ไม่เจอ",
          detail: ["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว"],
        }),
      },
    },
    long: {
      path: `${DIR}\\${LONG}`,
      o: {
        size: 78_400_000_000,
        duration: 9_840,
        video: video({ ...HDR10, width: 3840, height: 2160, fps: 23.976, avgFps: 23.976, frames: 235_920 }),
        audio: [
          audio(1, "truehd", 8, tag("jpn", "日本語 TrueHD 7.1 Atmos", true), { bits: 24, bitrate: 4_200_000 }),
          audio(2, "ac3", 6, tag("jpn", "日本語 AC-3 5.1"), { bitrate: 640_000 }),
          audio(3, "eac3", 6, tag("tha", "พากย์ไทย โรงภาพยนตร์ 5.1"), { bitrate: 768_000 }),
          audio(4, "dts", 6, tag("eng", "English DTS-HD Master Audio 5.1"), { bits: 24, bitrate: 3_100_000 }),
          audio(5, "aac", 2, tag("eng", "Director's Commentary with the Whole Production Crew and Cast"), {
            bitrate: 192_000,
          }),
        ],
        subs: [
          sub(6, "hdmv_pgs_subtitle", tag("jpn", "日本語字幕", true)),
          sub(7, "hdmv_pgs_subtitle", tag("eng", "English SDH")),
          sub(8, "subrip", tag("tha", "ไทย")),
          sub(9, "subrip", tag("tha", "ไทย เฉพาะป้าย"), true),
        ],
        chapters: 24,
        fonts: 0,
      },
    },
    /** ไม่มีแทร็กเสียงภาษาไทยหรือญี่ปุ่นเลย ใช้ลองกฎภาษา */
    english: {
      path: `${DIR}\\เทส-อังกฤษล้วน.mkv`,
      o: {
        audio: [audio(1, "dts", 6, tag("eng", "English", true), { bitrate: 1_509_000 })],
        subs: [sub(2, "subrip", tag("eng", "English", true))],
      },
    },
  };
  /** ไฟล์ของชั้น 1.3 อยู่ sim-files-picture.mjs ใช้ตัวประกอบชุดเดียวกัน */
  S.sample = { DIR, video, audio, tag };
  S.folders = {
    [`${DIR}\\โฟลเดอร์`]: ["ตอนที่ 01.mkv", "ตอนที่ 02.mkv", "ตอนที่ 03.mp4", "ตอนที่ 04.partial.mkv", "อ่านก่อน.txt"],
    [`${DIR}\\โฟลเดอร์ว่าง`]: [],
  };
  const VIDEO = /\.(mkv|mp4|m4v|mov|avi|webm|ts|m2ts|mpg|mpeg|vob|flv)$/i;

  /** รายการของไฟล์หนึ่ง หาไม่เจอในรายชื่อได้หนังทั่วไป */
  S.fileOf = (path) => Object.values(S.files).find((f) => f.path === path) ?? { path };
  S.readSource = (path) => {
    const f = S.fileOf(path);
    if (f.bad) throw f.bad;
    return source(path, f.o);
  };
  /** โฟลเดอร์แตกเป็นไฟล์วิดีโอข้างใน · ไฟล์ที่เลือกเองรับทุกนามสกุล · ไม่เอาไฟล์ .partial (queue/intake.rs) */
  S.expand = (path) =>
    (S.folders[path]?.filter((n) => VIDEO.test(n)).map((n) => `${path}\\${n}`) ?? [path]).filter(
      (p) => !/\.partial(\.[^.]+)?$/i.test(p),
    );
  S.nameOf = nameOf;
}
