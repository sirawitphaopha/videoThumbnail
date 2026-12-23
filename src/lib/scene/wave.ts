/* คลื่นเสียงของช่วงที่เห็นบนเส้นซูม (BUGS ข้อ 1112) · ฟังก์ชันล้วน
   เก็บหลายชิ้นหลายความละเอียด ซูมหรือเลื่อนแล้ววาดจากชิ้นที่มีก่อน ชิ้นละเอียดตามมาแทน เส้นจึงไม่ว่างระหว่างรอ */

/** ช่วงเวลาในไฟล์เป็นวินาที · peaks กระจายเท่ากันทั้งช่วง 0 ถึง 1
    old อ่านมาไม่ครบช่วงและอ่านต่อถึงแล้ว วาดไปก่อนได้แต่ต้องขอใหม่ */
export type Piece = { from: number; to: number; peaks: number[]; done: boolean; old?: boolean };

const density = (p: Piece) => p.peaks.length / (p.to - p.from);

/** ขอเผื่อข้างละครึ่งจอ เลื่อนนิดเดียวไม่ต้องขอใหม่ */
export function askFor(from: number, to: number, bars: number, length: number) {
  const half = (to - from) / 2,
    a = Math.max(0, from - half),
    b = Math.min(length, to + half);
  return { from: a, to: b, points: Math.round((bars * (b - a)) / (to - from)) };
}

/** มีชิ้นที่คลุมทั้งช่วงและละเอียดพอแล้ว */
export const enough = (pieces: Piece[], from: number, to: number, bars: number) =>
  pieces.some((p) => !p.old && p.from <= from + 1e-6 && p.to >= to - 1e-6 && density(p) >= (bars / (to - from)) * 0.6);

/** ความดังของแต่ละแท่ง ดังสุดในช่วงของแท่งนั้น จากชิ้นที่ละเอียดสุดที่คลุมถึง · null ยังไม่มีข้อมูล */
export function barsAt(pieces: Piece[], from: number, to: number, bars: number): (number | null)[] {
  // ชิ้นที่อ่านไม่ครบมีศูนย์ปลอมอยู่ท้ายช่วง ใช้เมื่อไม่มีชิ้นอื่น
  const fine = [...pieces].sort((x, y) => Number(y.done) - Number(x.done) || density(y) - density(x)),
    wide = (to - from) / bars;
  return Array.from({ length: bars }, (_, i) => {
    const t0 = from + i * wide,
      mid = t0 + wide / 2,
      p = fine.find((x) => x.from <= mid && x.to >= mid);
    if (!p) return null;
    const a = Math.max(0, Math.floor((t0 - p.from) * density(p))),
      b = Math.min(p.peaks.length, Math.max(a + 1, Math.ceil((t0 + wide - p.from) * density(p))));
    return Math.max(0, ...p.peaks.slice(a, b));
  });
}
