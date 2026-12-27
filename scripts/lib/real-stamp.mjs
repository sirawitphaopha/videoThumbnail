// จดว่าลองในโปรแกรมจริงครั้งล่าสุดเมื่อไหร่ ตัวบังคับ hooks/real-screen-guard.mjs อ่าน (BUGS ข้อ 1261)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = process.env.MS_REAL_STAMP ?? join(import.meta.dirname, "../../node_modules/.cache/real-screen");

/** name คือ any ต่อโปรแกรมจริงแล้ว หรือชื่อชุดตรวจที่ผ่านครบ */
export function stampReal(name, at = Date.now()) {
  try {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, name), String(at));
  } catch {
    /* จดไม่ได้ ตัวบังคับเตือนซ้ำ ไม่พังตัวตรวจ */
  }
}
export function realAt(name) {
  try {
    return Number(readFileSync(join(DIR, name), "utf8")) || 0;
  } catch {
    return 0;
  }
}
