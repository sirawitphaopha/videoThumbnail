// ไฟล์ exe ของตัวเข้ารหัสต้นฉบับที่ Rust จำลองรู้จัก แทนดิสก์จริง (แผน encode ชั้น 3.2 · ข้อตกลง 3.2)
// ชื่อ รุ่น ขนาด และค่าที่มีเพิ่ม อ่านจาก exe จริงใน D:\dev\encoders · fail คือเพิ่มแล้วไม่ผ่านที่ขั้นไหน read 8 10 · hang ไม่ตอบ
const ROOT = "D:\\dev\\encoders",
  BAD = "D:\\ลองตัวเข้ารหัส";

/** ค่าที่ SVT-AV1-HDR มีเพิ่ม ตัดชื่อที่ต้นฉบับมีอยู่แล้วแต่ข้อมูลของโปรแกรมไม่ได้เก็บออก */
const HDR_ADDS =
  "alt-lambda-factors alt-ssim-tuning cdef-scaling complex-hvs dolby-vision-rpu enable-alt-cdef enable-qmpsnr hdr10plus-json kf-tf-strength noise noise-adaptive-filtering noise-chroma noise-chroma-from-luma noise-norm-strength noise-size sharp-tx tx-bias".split(
    " ",
  );
const exe = (codec, path, name, version, bytes, modified, more = {}) => ({
  codec,
  path: `${ROOT}\\${path}`,
  name,
  version,
  mod: false,
  adds: [],
  bytes,
  modified: Date.parse(modified),
  ...more,
});
const patmanX265 = [
  "x265 Mod by Patman",
  "4.3+22+73-1e85ca6eb",
  18_762_752,
  "2026-09-01T15:50:00Z",
  { mod: true, adds: ["aq-bias-strength", "auto-aq", "intra-rd-refine"] },
];
const bad = (file, fail, more = {}) => ({
  ...exe("x265", "", "x265", "4.1", 6_120_448, "2026-01-01T00:00:00Z"),
  path: `${BAD}\\${file}`,
  fail,
  ...more,
});

export const EXES = {
  x264: exe("x264", "x264\\x264-r3222-b35605a.exe", "x264", "0.165.3222 b35605a", 20_608_512, "2026-12-22T11:06:00Z"),
  x264mod: exe(
    "x264",
    "x264-mod-patman\\x264.exe",
    "x264 Mod by Patman",
    "0.165.3223+44-518da5b",
    12_308_992,
    "2026-08-29T00:24:00Z",
    { mod: true, adds: ["aq-bias-strength"] },
  ),
  x265: exe("x265", "x265\\ucrt64\\bin\\x265.exe", "x265", "4.4", 23_223_702, "2026-12-15T14:15:00Z"),
  x265mod: exe("x265", "x265-mod-patman\\x265.exe", ...patmanX265),
  svt: exe("svt-av1", "svt-av1\\ucrt64\\bin\\SvtAv1EncApp.exe", "SVT-AV1", "4.3.1", 166_274, "2026-12-04T11:02:00Z"),
  svtHdr: exe(
    "svt-av1",
    "svt-av1-hdr\\SvtAv1EncApp.exe",
    "SVT-AV1-HDR",
    "4.3.1-3-g5ccaa5912",
    7_665_152,
    "2026-12-21T01:04:00Z",
    { mod: true, adds: HDR_ADDS },
  ),
  aom: exe("aom", "aom\\ucrt64\\bin\\aomenc.exe", "aomenc", "3.15.3", 1_043_456, "2026-10-31T04:17:00Z"),
  rav1e: exe("rav1e", "rav1e\\rav1e.exe", "rav1e", "0.8.1", 4_675_584, "2026-12-22T11:07:00Z"),
  /** ผ่าน แต่ที่อยู่ยาวแบบที่แตกไฟล์จากหน้าโหลดตรง ๆ */
  longPath: {
    ...exe("x265", "", ...patmanX265),
    path: "D:\\เครื่องมือ\\ตัวเข้ารหัสวิดีโอที่โหลดมาจากหลายที่ ธันวาคม 2569\\x265-4.3+22+73-1e85ca6eb-.Mod-by-Patman.-x64-avx2-clang22.1.8\\x265.exe",
  },
  notEncoder: bad("notepad.exe", {
    at: "read",
    why: "notepad.exe ไม่ใช่ตัวเข้ารหัสที่โปรแกรมรู้จัก เพิ่มได้ x264 x265 SvtAv1EncApp aomenc และ rav1e",
  }),
  vvenc: bad("vvencapp.exe", {
    at: "read",
    why: "H.266 ใช้ได้เฉพาะตัวที่แนบมากับโปรแกรม ไฟล์ที่ vvencapp เขียนไม่มีเวลาของเฟรม รวมกับเสียงแล้วเฟรมหาย",
  }),
  noDll: bad("ขาดไฟล์\\x265.exe", {
    at: "read",
    why: "เปิด x265.exe ไม่ได้ เพราะขาดไฟล์ dll ที่ตัวนี้ต้องใช้ วางไฟล์ให้ครบข้าง x265.exe แล้วเพิ่มใหม่",
  }),
  only8: bad("8bit\\x265.exe", {
    at: 10,
    why: "เข้ารหัสภาพ 10 บิตไม่ได้ x265 บอกว่า Build error, internal bit depth mismatch",
  }),
  short: bad("เฟรมขาด\\x265.exe", { at: 8, why: "ลองเข้ารหัสภาพ 8 บิต 24 เฟรม ได้ออกมา 23 เฟรม จึงใช้ตัวนี้ไม่ได้" }),
  hang: bad("ค้าง\\x265.exe", null, { hang: true }),
};
/** ไม่มีไฟล์อยู่จริง ใช้ลองพิมพ์ที่อยู่ผิดหรือไฟล์หายก่อนกดเพิ่ม */
export const MISSING = `${BAD}\\หายไปแล้ว\\x265.exe`;
