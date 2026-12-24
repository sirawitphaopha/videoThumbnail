/* ตัวคิดของการหาฉากจากบทพูด (BUGS ข้อ 1112 แผน encode ชั้น 2.6) · ฟังก์ชันล้วน ไม่แตะหน้าจอ
   เวลาเป็นเฟรมใช้ตารางเฟรมของหนังเรื่องนั้นเสมอ ไม่คูณเฟรมเรตเอง */
import type { LineHit, VidTable } from "../api";
import { englishToThai, thaiToEnglish } from "../thaiSearch";
import type { Framerate } from "../vidFrames";
import { firstMs } from "../watchJob";
import type { Frames } from "./strip";

export type LineSpan = Pick<LineHit, "from" | "to">;

/** คำเดียวกันถ้าพิมพ์อีกแป้น ใช้ตอนค้นคำที่พิมพ์แล้วไม่เจอ · ไม่มีตัวที่แปลงได้เป็น null */
export function otherKeys(q: string): string | null {
  const alt = /[฀-๿]/.test(q) ? thaiToEnglish(q) : /[a-z]/i.test(q) ? englishToThai(q) : q;
  return alt === q ? null : alt;
}

/** เฟรมที่เห็นระหว่างประโยคอยู่บนจอ เริ่มที่เฟรมที่เห็นตอนประโยคขึ้น จบก่อนเฟรมแรกที่ประโยคหายไปแล้ว */
export function lineFrames({ from, to }: LineSpan, fr: Framerate, table: VidTable): Frames {
  const count = table.times.length,
    end = Math.round(firstMs(table, to)),
    last = fr.frameAt(end),
    a = Math.min(Math.max(fr.frameAt(firstMs(table, from)), 0), count - 1),
    b = fr.timeAt(last) >= end ? last : last + 1;
  return { a, b: Math.min(Math.max(b, a + 1), count) };
}

/** ขยายออกไปถึงจุดเปลี่ยนฉากสองข้าง ไม่หดเข้า · เลยจุดสุดท้ายแล้วถึงต้นหรือท้ายเรื่อง */
export const widen = ({ a, b }: Frames, cuts: number[], count: number): Frames => ({
  a: cuts.filter((c) => c <= a).at(-1) ?? 0,
  b: cuts.find((c) => c >= b) ?? count,
});

/** ประโยคเดียวกันในดัชนี ใช้จำว่าตั้งเป็นฉากไว้แล้ว */
export const lineKey = (h: LineHit) => `${h.path}|${h.file ?? h.track}|${h.from}|${h.to}`;
