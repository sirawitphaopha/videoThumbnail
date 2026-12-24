// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-score.mjs แดงจริง (แผน encode ชั้น 4.3) · ไม่แตะไฟล์จริง
// พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css (check-lab/hurt.mjs) จึงใช้ได้ทั้งหน้าจริงและหน้าตัวแทน
import { proveRed } from "../check-encode/red-mirror.mjs";
import { FIND_CASES } from "./red-find.mjs";
import { SET_CASES } from "./red-set.mjs";

export const CASES = [...SET_CASES, ...FIND_CASES];
export const redAll = () => proveRed("scripts/check-encode-score.mjs", CASES);
