// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-exe.mjs แดงจริง (แผน encode ชั้น 3.2) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css ไม่ผูกกับข้อความในโค้ด จึงใช้ได้ทั้งหน้าจริงและหน้าตัวแทน แม้หน้าจอเปลี่ยนโครง
// run({ S, around, inner }) รันหลังตัวจำลองพร้อม around[คำสั่ง](args, ส่งต่อ) ครอบคำสั่งที่หน้าจอส่ง คำตอบที่ถูกยังอยู่ในตัวจำลอง (kit.mjs breakPage)
import { proveRed } from "../check-encode/red-mirror.mjs";
import { LIST_CASES } from "./red-list.mjs";
import { USE_CASES } from "./red-use.mjs";

export const CASES = [...LIST_CASES, ...USE_CASES];
export const redAll = () => proveRed("scripts/check-encode-exe.mjs", CASES);
