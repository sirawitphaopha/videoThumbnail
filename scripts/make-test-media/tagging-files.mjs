// หนังเทสของหน้าติดแท็กฉาก ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน (BUGS ข้อ 1229) · ไฟล์นี้ไม่สร้างอะไร นำเข้าได้เฉย ๆ
// ห้องคนละสี ไม่มีภาพคน รหัสในชื่อไฟล์ทำให้โปรแกรมจัดเป็นหนังผู้ใหญ่
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const TAGGING_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../test-media/สร้าง/แท็กฉาก");
export const FPS = 24;
/** ห้องยาวเป็นวินาที · black จอดำสองวินาทีคั่นก่อนเข้าห้องนี้ */
export const TAGGING_MEDIA = {
  long: {
    name: "TAGT-001 สองชั่วโมง.mkv",
    rooms: [
      { color: "0xC88C96", long: 900 },
      { color: "0x5A78C8", long: 1200, black: true },
      { color: "0xC8B464", long: 1500 },
      { color: "0x64A078", long: 1200, black: true },
      { color: "0xB478B4", long: 1500, black: true },
      { color: "0x8CB4BE", long: 900 },
    ],
  },
  short: {
    name: "TAGT-002 สิบสองนาที.mkv",
    rooms: [
      { color: "0xC88C96", long: 360 },
      { color: "0x5A78C8", long: 360, black: true },
    ],
  },
};
export const BLACK = 2;
export const taggingMedia = (key) => join(TAGGING_DIR, TAGGING_MEDIA[key].name);
export const lengthOf = (key) => TAGGING_MEDIA[key].rooms.reduce((n, r) => n + r.long, 0);
/** วินาทีที่เปลี่ยนห้องทุกจุด */
export const cutsOf = (key) => {
  let at = 0;
  return TAGGING_MEDIA[key].rooms.map((r) => ((at += r.long), at - r.long)).slice(1);
};
