// รายชื่อไฟล์เทสระบบ encode ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน (BUGS ข้อ 1068 1074) · ไฟล์นี้ไม่สร้างอะไร นำเข้าได้เฉย ๆ
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ENCODE_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../test-media/สร้าง/encode");

/**
 * from ถึง to คือเลขเฟรมบนภาพ รวมเฟรมสุดท้าย · broken ถอดได้ไม่ครบโดยตั้งใจ
 * border ขอบดำที่ใส่ไว้ crop บอกตัวอ่านเลขเฟรมว่าภาพเดิมสูง 1080 อยู่ตรงไหน · fields ลำดับเฟรมในแต่ละครึ่งภาพ (encode-proof.mjs FIELDS)
 */
export const ENCODE_MEDIA = {
  main: { name: "เทส-1นาที-24fps.mkv", from: 0, to: 1439 },
  hdr10: { name: "เทส-HDR10-10วิ.mkv", from: 1200, to: 1439 },
  hlg: { name: "เทส-HLG-10วิ.mkv", from: 480, to: 719 },
  vertical: { name: "เทส-แนวตั้ง-10วิ.mp4", from: 240, to: 479 },
  short: { name: "เทส-24เฟรม.mkv", from: 1308, to: 1331 },
  lateAudio: { name: "เทส-เสียงช้า-0.5วิ.mkv", from: 240, to: 479 },
  lateVideo: { name: "เทส-ภาพช้า-0.5วิ.mkv", from: 240, to: 479 },
  vfr: { name: "เทส-เฟรมเรตแปรผัน.mkv", from: 240, to: 479 },
  broken: { name: "เทส-เสียกลางทาง.mkv", from: 0, to: 1439, broken: true },
  edges: {
    name: "เทส-ขอบดำ.mkv",
    from: 0,
    to: 1439,
    border: { top: 138, bottom: 134, left: 6, right: 10 },
    crop: { w: 1904, h: 1080, x: 6, y: 138 },
  },
  interlaced: { name: "เทส-สลับเส้น-29.97i.mkv", from: 0, to: 1439, fields: "video" },
  film: { name: "เทส-ฟิล์ม-29.97i.mkv", from: 0, to: 1439, fields: "film" },
  mixed: { name: "เทส-ปนกัน-29.97i.mkv", from: 0, to: 1439, fields: "mixed" },
};

export const encodeMedia = (key) => join(ENCODE_DIR, ENCODE_MEDIA[key].name);
