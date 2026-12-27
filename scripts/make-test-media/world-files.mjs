// รายชื่อไฟล์เทสแบบที่เจอในโลกจริง (BUGS ข้อ 1267 · AUDIT encode ข้อเสนอ 110) · ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน ไฟล์นี้ไม่สร้างอะไร
// เทส Rust src-tauri/src/vencode/world_tests.rs แปลงทุกไฟล์ที่ชื่อขึ้นต้นว่า โลกจริง- เพิ่มไฟล์แล้วโดนเทสเอง
import { join } from "node:path";
import { ENCODE_DIR } from "./encode-files.mjs";

/** from ถึง to เลขเฟรมบนภาพ มีเฉพาะไฟล์ที่ทำจากไฟล์เทส 1 นาที · pix รูปแบบภาพที่ต้องได้ */
export const WORLD_MEDIA = {
  openGop: { name: "โลกจริง-H264-open-gop.mkv", from: 240, to: 479, pix: "yuv420p" },
  flac4k: { name: "โลกจริง-FLAC-ก้อน4096.mkv", from: 0, to: 239, pix: "yuv420p", block: 4096 },
  flac8k: { name: "โลกจริง-FLAC-ก้อน8192.mkv", from: 240, to: 479, pix: "yuv420p", block: 8192 },
  still: { name: "โลกจริง-ภาพนิ่ง-10บิต.mkv", pix: "yuv420p10le" },
  rgb: { name: "โลกจริง-RGB-อัดหน้าจอ.mkv", from: 720, to: 959, pix: "gbrp" },
  wmv: { name: "โลกจริง-WMV-ไม่มีเสียง.wmv", from: 720, to: 959, pix: "yuv420p" },
  tape: { name: "โลกจริง-เทป-DV-411.avi", pix: "yuv411p" },
  held: { name: "โลกจริง-ซับค้างสองนาที.mkv", pix: "yuv420p" },
  silent: { name: "โลกจริง-เสียงที่สองเงียบ.mkv", from: 960, to: 1199, pix: "yuv420p" },
};
export const worldMedia = (key) => join(ENCODE_DIR, WORLD_MEDIA[key].name);
