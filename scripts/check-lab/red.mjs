// แบบที่ทำพังเพื่อพิสูจน์ว่า check-lab.mjs แดงจริง (แผน encode ชั้น 4.2) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css ไม่ผูกกับข้อความในโค้ด จึงใช้ได้ทั้งหน้าจริงและหน้าตัวแทน (hurt.mjs)
// ชุดสุดท้ายพังที่โค้ดของหน้าจริง หน้าตัวแทนไม่มีโค้ดนั้นจึงไม่รัน
import { proveRed } from "../check-encode/red-mirror.mjs";
import { PATH_CASES } from "./red-paths.mjs";
import { ROOM_CASES } from "./red-room.mjs";
import { SCORE_CASES } from "./red-score.mjs";
import { USE_CASES } from "./red-use.mjs";

const standIn = process.env.LAB_STAND_IN === "1";
export const CASES = [...ROOM_CASES, ...USE_CASES, ...SCORE_CASES, ...(standIn ? [] : PATH_CASES)];
export const redAll = () => proveRed("scripts/check-lab.mjs", CASES);
