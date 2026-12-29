/* คิดขนาดรูปของชั้นสันกล่องที่จะบันทึก (BUGS ข้อ 1399) ตัวคิดล้วน ไม่เกี่ยวกับหน้าจอ
   เลือกทรงรูปแล้วจัดกล่องใหม่ให้ทั้งชั้นพอดีกรอบ ทุกเรื่องอยู่ในรูป ไม่ตัดไม่ยืด */
import { arrange, type Layout } from "./dvdLayout";
import { roomOf, shelfHeight, type ShelfLook } from "./shelfRoom";

export type Shape = "screen" | "wide" | "square" | "tall";
/** กว้างหารสูง · เหมือนบนจอไม่มีสัดส่วนตายตัว สูงตามจำนวนแถว */
const RATIO: Record<Exclude<Shape, "screen">, number> = { wide: 16 / 9, square: 1, tall: 9 / 16 };
export const SHAPES: { id: Shape; label: string }[] = [
  { id: "wide", label: "แนวนอน 16:9" },
  { id: "tall", label: "แนวตั้ง 9:16" },
  { id: "square", label: "จัตุรัส" },
  { id: "screen", label: "เหมือนบนจอ" },
];
/** ด้านยาวของรูปเป็นจุด · ทรงเหมือนบนจอใช้เป็นความกว้าง */
export const SIZES: { px: number; label: string }[] = [
  { px: 1920, label: "Full HD" },
  { px: 2560, label: "2K" },
  { px: 3840, label: "4K" },
  { px: 7680, label: "8K" },
];
/** ผืนวาดกับตัวเขียนไฟล์ WebP รับด้านยาวได้เท่านี้ · รวมทั้งรูปเกินนี้หน่วยความจำไม่พอในเครื่องแรม 8 GB */
export const SIDE_MAX = 16383,
  AREA_MAX = 80e6,
  SIDE_MIN = 480;

/** room ความยาวที่วางกล่องได้ · wide tall ขนาดทั้งชั้นรวมเสา หน่วยเซนติเมตร */
export type Frame = { lay: Layout; room: number; wide: number; tall: number };

/** จัดกล่องให้พอดีทรงรูป · screenWide ความกว้างของชั้นบนจอตอนนี้เป็นเซนติเมตร */
export function frame(labels: readonly string[], look: ShelfLook, shape: Shape, screenWide: number): Frame {
  const at = (wide: number) => {
    const room = roomOf(wide, look);
    return { room, wide, lay: arrange(labels, room) };
  };
  if (shape === "screen") {
    const f = at(screenWide);
    return { ...f, tall: shelfHeight(f.lay.rows) };
  }
  // แถวน้อยสุดที่ใส่ครบ กล่องจะได้ใหญ่สุด
  for (let rows = 1; ; rows++) {
    const tall = shelfHeight(rows),
      f = at(tall * RATIO[shape]);
    if (f.lay.rows <= rows) return { ...f, tall, lay: { ...f.lay, rows } };
  }
}

/** ขนาดรูปจริงเป็นจุด */
export function pixels({ wide, tall }: Pick<Frame, "wide" | "tall">, shape: Shape, side: number) {
  const k = side / (shape === "screen" ? wide : Math.max(wide, tall));
  return { w: Math.round(wide * k), h: Math.round(tall * k) };
}

/** เหตุผลที่บันทึกขนาดนี้ไม่ได้ · ได้คืนข้อความว่าง */
export function tooBig({ w, h }: { w: number; h: number }): string {
  if (Math.min(w, h) < 1 || Math.max(w, h) < SIDE_MIN) return `ด้านยาวต้องไม่ต่ำกว่า ${SIDE_MIN} จุด`;
  if (Math.max(w, h) > SIDE_MAX) return `ด้านยาวเกิน ${SIDE_MAX.toLocaleString("en-US")} จุด เลือกขนาดเล็กลง`;
  return w * h > AREA_MAX ? "รูปใหญ่เกินที่เครื่องวาดไหว เลือกขนาดเล็กลง" : "";
}
