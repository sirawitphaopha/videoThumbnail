// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-worth.mjs แดงจริง (แผน encode ชั้น 4.3) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css (check-lab/hurt.mjs) จึงใช้ได้ทั้งหน้าจริงและหน้าตัวแทน
import { proveRed } from "../check-encode/red-mirror.mjs";
import { ADD_CASES } from "./red-add.mjs";
import { LIST_CASES } from "./red-list.mjs";

export const CASES = [...LIST_CASES, ...ADD_CASES];
export const redAll = () => proveRed("scripts/check-encode-worth.mjs", CASES);
