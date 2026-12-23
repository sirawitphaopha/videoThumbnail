/* แบ่งของในคลังภาพเป็นก้อนละไม่กี่แถว กับความสูงของก้อน (BUGS ข้อ 1113) · ฟังก์ชันล้วน
   ก้อนไกลจอเป็นกล่องเปล่ากล่องเดียว ห้าพันภาพเหลือไม่กี่ร้อยชิ้นในหน้า สลับเมนูแล้วเบราว์เซอร์คิดสไตล์ใหม่น้อย
   🔴 ความสูงต้องตรงกับ gallery-rows.css แถบเลื่อนจึงไม่ยืดหดตอนก้อนเข้าออกจอ */
import { linesOf, type GalGroup, type GalLine } from "./galleryCalc";

/** ก้อนละกี่แถว */
const CHUNK = 3;
/** ช่องแคบสุดกับระยะห่างระหว่างช่องและระหว่างแถว */
const CELL_MIN = 190,
  GAP = 8;
/** ขอบในของช่องสองข้าง ป้ายใต้ภาพ ป้ายบรรทัดที่สอง แต่ละบรรทัดห่างกัน 3 */
const RIM = 11,
  CAP = 3 + 18,
  SUB = 3 + 16;
/** หัวกลุ่มของเรื่องสูงเท่าปก หัวกลุ่มวันที่เตี้ยกว่า รวมระยะใต้หัว · ขอบบนกับเส้นคั่นของกลุ่มถัดไป */
const HEAD_FILM = 45 + 8,
  HEAD_DAY = 30 + 8,
  RULE = 14 + 1;

export const colsOf = (width: number) => Math.max(1, Math.floor((width + GAP) / (CELL_MIN + GAP)));

/** head ก้อนแรกของกลุ่มที่มีหัว · rule มีเส้นคั่นเหนือหัว */
export type Chunk = { key: string; g: GalGroup; lines: GalLine[]; first: boolean; head: boolean; rule: boolean };
export function chunksOf(groups: GalGroup[], per: number, heads: boolean): Chunk[] {
  return groups.flatMap((g, at) => {
    const lines = linesOf(g.items, per);
    return Array.from({ length: Math.ceil(lines.length / CHUNK) }, (_, i) => ({
      key: `${g.key}|${i}`,
      g,
      lines: lines.slice(i * CHUNK, (i + 1) * CHUNK),
      first: !i,
      head: heads && !i,
      rule: at > 0 && !i,
    }));
  });
}

const lineHeight = (l: GalLine, width: number, per: number) =>
  (((width - (per - 1) * GAP) / per - RIM) * 9) / 16 + RIM + CAP + (l.tall ? SUB : 0);
/** ขอบบนของแถวที่ i ในก้อน · i เท่ากับจำนวนแถวได้ขอบบนของแถวถัดไป */
export function lineTop({ g, lines, head, rule }: Chunk, i: number, width: number, per: number): number {
  const above = (rule ? RULE : 0) + (head ? (g.m ? HEAD_FILM : HEAD_DAY) : 0);
  return lines.slice(0, i).reduce((y, l) => y + lineHeight(l, width, per) + GAP, above);
}
export const chunkHeight = (c: Chunk, width: number, per: number) => lineTop(c, c.lines.length, width, per) - GAP;
