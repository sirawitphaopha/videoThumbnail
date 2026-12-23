/* แถบฉากที่จำไว้บนเส้นเวลาของหน้าดูหนัง (แผน encode ชั้น 2.1) · ฟังก์ชันล้วน ไม่แตะหน้าจอ
   ฉากสั้นบนหนังยาวเหลือไม่ถึงจุดเดียว จึงขยายให้กว้างพอกดได้ · ฉากซ้อนเวลากันแยกเป็นสองแนว */

/** ช่วงของฉากเป็นวินาที จบแบบไม่รวมปลาย */
export type Stretch = { id: string; from: number; to: number };
export type Bar = { id: string; lane: 0 | 1; left: number; width: number };

/** แคบกว่านี้กดไม่โดน */
export const BAR_MIN = 6;

/** ตำแหน่งแถบเป็นจุดบนจอ เรียงตามเวลา · มากกว่าสองฉากซ้อนกันตรงเดียว ฉากที่สามลงแนวที่ว่างก่อน */
export function barsOf(scenes: Stretch[], seconds: number, width: number, min = BAR_MIN): Bar[] {
  if (seconds <= 0 || width <= 0) return [];
  const px = (t: number) => (Math.min(Math.max(t, 0), seconds) / seconds) * width,
    ends: [number, number] = [-Infinity, -Infinity];
  return [...scenes]
    .sort((a, b) => a.from - b.from || a.to - b.to)
    .map((s) => {
      const wide = Math.min(Math.max(px(s.to) - px(s.from), min), width),
        // ฉากท้ายเรื่องที่ขยายแล้วต้องไม่เลยขอบขวา
        left = Math.min(px(s.from), width - wide),
        lane = ends[0] <= left ? 0 : ends[1] <= left ? 1 : ends[0] <= ends[1] ? 0 : 1;
      ends[lane] = Math.max(ends[lane], left + wide);
      return { id: s.id, lane, left, width: wide };
    });
}
