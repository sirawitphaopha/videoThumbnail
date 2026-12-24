// ไฟล์ตัวอย่างของ Rust จำลองหน้าเทียบเฟรม ครบทุกแบบที่หน้าจอต้องรับได้ (แผน encode ชั้น 4.1) · ชื่อเรียกเป็นชื่อช่อง ใช้กับ files ของ openCompare
//   truth เวลาจริงที่ต้องบวกให้ตรงกับต้นฉบับ · offset กับ sure คือที่ cmp_open ตอบตอนเปิดครั้งแรก ไม่เท่ากันแปลว่ายังไม่ได้จับคู่
//   shown ขนาดภาพที่ได้หลังปรับให้เท่าต้นฉบับ ไม่ใส่คือเท่าต้นฉบับ · coarse หยาบกี่จุด ให้ภาพขยายจุดต่างมีของให้เห็น
const DIR = "D:\\หนัง",
  OUT = "D:\\Medikammer Encode";
/** วินาทีของเรื่องต้นฉบับ */
export const SECONDS = 1440;

// prettier-ignore
const facts = (codec, width, height, fps, bits, hdr, kbps, line, seconds = SECONDS) => ({
  codec, width, height, fps, bits, hdr, kbps, line, size: Math.round((kbps * 1000 * seconds) / 8),
});
const LINE = {
  x265: "x265 crf 20 preset slow 10 บิต",
  av1: "SVT-AV1 crf 28 preset 4 10 บิต",
};

export const FILES = {
  main: {
    path: `${DIR}\\ดาวเหนือ (2023).mkv`,
    id: "m0",
    label: "ดาวเหนือ (2023)",
    kind: "original",
    sure: "known",
    coarse: 1,
    facts: facts("HEVC", 1920, 1080, 24, 10, "", 18_400, ""),
  },
  x265: {
    path: `${OUT}\\ดาวเหนือ (2023) x265.mkv`,
    label: "ดาวเหนือ (2023) x265",
    kind: "encoded",
    sure: "known",
    coarse: 6,
    facts: facts("HEVC", 1920, 1080, 24, 10, "", 4_200, LINE.x265),
  },
  /** เล็กกว่าต้นฉบับ ภาพถูกขยาย */
  small: {
    path: `${OUT}\\ดาวเหนือ (2023) 720p.mkv`,
    label: "ดาวเหนือ (2023) 720p",
    kind: "encoded",
    sure: "known",
    coarse: 12,
    facts: facts("AV1", 1280, 720, 24, 10, "", 1_450, LINE.av1),
  },
  /** ของเจ้าอื่น หัวเรื่องสั้นไป 37 เฟรม ยังไม่ได้จับคู่ */
  web: {
    path: `${DIR}\\โหลดมา\\ดาวเหนือ 2023 WEB-DL 1080p H.264 AAC 2.0 สำเนาจากเว็บที่ชื่อยาวมาก とても長い名前.mkv`,
    label: "ดาวเหนือ 2023 WEB-DL 1080p H.264 AAC 2.0 สำเนาจากเว็บที่ชื่อยาวมาก とても長い名前",
    kind: "other",
    sure: "none",
    truth: 37 / 24,
    coarse: 16,
    facts: facts("AVC", 1920, 1080, 24, 8, "", 6_100, "", SECONDS - 37 / 24),
  },
  /** เฟรมเรตคนละค่า เลขเฟรมจึงไม่ตรงกับต้นฉบับ */
  tv: {
    path: `${DIR}\\โหลดมา\\ดาวเหนือ อัดจากทีวี.ts`,
    label: "ดาวเหนือ อัดจากทีวี",
    kind: "other",
    sure: "none",
    truth: -12.5,
    coarse: 20,
    facts: facts("MPEG-2", 1920, 1080, 30000 / 1001, 8, "", 12_000, ""),
  },
  /** ฉากที่ตัดในโปรแกรม มีแค่ช่วง 600 ถึง 640 วินาทีของต้นฉบับ */
  cut: {
    path: `${OUT}\\ดาวเหนือ (2023) ฉากดาวตก.mkv`,
    label: "ฉากดาวตก",
    kind: "cut",
    sure: "known",
    truth: 600,
    offset: 600,
    seconds: 40,
    coarse: 6,
    facts: facts("HEVC", 1920, 1080, 24, 10, "", 5_000, LINE.x265, 40),
  },
  /** ตัดขอบดำบนล่างออก กว้างเท่าเดิมแต่เตี้ยกว่า */
  crop: {
    path: `${OUT}\\ดาวเหนือ (2023) ตัดขอบดำ.mkv`,
    label: "ดาวเหนือ (2023) ตัดขอบดำ",
    kind: "encoded",
    sure: "known",
    shown: { width: 1920, height: 800 },
    coarse: 6,
    facts: facts("HEVC", 1920, 800, 24, 10, "", 3_900, LINE.x265),
  },
  hdr: {
    path: `${DIR}\\ดาวเหนือ (2023) UHD.mkv`,
    label: "ดาวเหนือ (2023) UHD",
    kind: "original",
    sure: "none",
    truth: 0,
    coarse: 1,
    facts: facts("HEVC", 3840, 2160, 24, 10, "HDR10", 52_000, ""),
  },
  /** ป้ายเป็น HDR แต่ภาพข้างในเป็นช่วงธรรมดา */
  fakehdr: {
    path: `${DIR}\\โหลดมา\\ดาวเหนือ (2023) HDR.mkv`,
    label: "ดาวเหนือ (2023) HDR",
    kind: "other",
    sure: "none",
    truth: 0,
    fake: true,
    coarse: 10,
    facts: facts("HEVC", 1920, 1080, 24, 10, "HDR10", 7_800, ""),
  },
  /** คนละเรื่อง จับคู่ยังไงก็ไม่เจอ */
  stranger: {
    path: `${DIR}\\Harbor Lights (2021).mkv`,
    id: "m1",
    label: "Harbor Lights (2021)",
    kind: "other",
    sure: "none",
    never: true,
    coarse: 4,
    facts: facts("AVC", 1920, 1080, 24, 8, "", 9_000, ""),
  },
  /** เปิดไม่ได้ cmp_open ข้ามแล้วบอกใน notes */
  broken: { path: `${DIR}\\โหลดมา\\ไฟล์เสีย.mkv`, broken: "ไฟล์เสีย อ่านส่วนหัวไม่ได้" },
};
export const pathOf = (key) => FILES[key]?.path ?? key;
