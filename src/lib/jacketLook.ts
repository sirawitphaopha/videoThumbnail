/* ผลหาสันของรูปที่ดูแล้วในรอบนี้ เปิดหน้าครอปแล้วขึ้นทันทีตั้งแต่เฟรมแรก (BUGS ข้อ 878)
   ฝั่ง Rust จำลงไฟล์ให้ด้วย (jacket_memo.rs) ที่นี่แค่กันไม่ให้ต้องรอคำตอบหนึ่งจังหวะ */
import { javApi, type JacketHelp } from "./api";

const known = new Map<string, JacketHelp>();
const keyOf = (path: string, has: boolean | null) => `${has}|${path}`;

export const peekLook = (path: string, has: boolean | null) => known.get(keyOf(path, has));

/** fresh คือคนกดให้หาใหม่ ไม่ใช้ผลที่จำไว้ (BUGS ข้อ 884) */
export async function askLook(path: string, has: boolean | null, fresh = false) {
  const help = await javApi.jacketHelp(path, has, fresh);
  known.set(keyOf(path, has), help);
  return help;
}
