// รายชื่อไฟล์เทส Dolby Vision กับ HDR10+ (แผน encode ชั้น 5.2 · BUGS ข้อ 1169) · ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน ไฟล์นี้ไม่สร้างอะไร
// ชื่อกับค่าตรงกับเทส Rust films_for_the_live_check ใน src-tauri/src/vencode/dynamic/tests.rs แก้ที่ไหนแก้อีกที่ด้วย
// ทุกเฟรมค่าไม่ซ้ำ ความสว่างเฉลี่ยของ Dolby Vision เริ่ม 1000 ของ HDR10+ เริ่ม 100 เฟรมถัดไปบวกหนึ่ง สลับ ขาด หรือเลื่อนเฟรมเดียวก็เห็น
import { join } from "node:path";
import { ENCODE_DIR } from "./encode-files.mjs";

export const FRAMES = 240,
  FPS = 24,
  DV_FROM = 1000,
  PLUS_FROM = 100;
export const DYNAMIC_MEDIA = {
  disc: { name: "เทส-DolbyVision-แผ่น-HDR10+.mkv", dv: "7", plus: true },
  dolby8: { name: "เทส-DolbyVision-8.1.mkv", dv: "8.1", plus: false },
  dolby5: { name: "เทส-DolbyVision-5.mkv", dv: "5", plus: false },
  plus: { name: "เทส-HDR10+.mkv", dv: "", plus: true },
};
export const dynamicMedia = (key) => join(ENCODE_DIR, DYNAMIC_MEDIA[key].name);
