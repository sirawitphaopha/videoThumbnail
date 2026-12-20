/* เลขจุดกำกับเส้นบนผืนครอป ขอบสัน ขอบกรอบซ้ายขวา และขอบบนล่างเมื่อไม่เต็มรูป (BUGS ข้อ 815)
   วางเหนือรูปในที่ว่างสีดำ ไม่มีที่ว่างก็วางในรูปบนพื้นทึบ ไม่จมหายนอกผืน */
import type { Frame, Size, View } from "./pixelStage";

const H = 20;
const PAD = 6;
/** เส้นสันที่ห่างจากขอบกรอบบนจอไม่ถึงเท่านี้ ใช้เลขของกรอบแทน ไม่เขียนซ้อน */
const APART = 12;

type Side = "left" | "right";

/** เครื่องเขียนป้าย จำที่ที่เขียนไปแล้ว ป้ายใหม่ทับของเดิมเลื่อนลงหนึ่งแถว */
function pen(ctx: CanvasRenderingContext2D, w: number) {
  const used: { l: number; r: number; y: number }[] = [];
  /** side คือป้ายอยู่ข้างไหนของเส้น */
  return (text: string, x: number, y0: number, side: Side, color: string) => {
    const tw = Math.ceil(ctx.measureText(text).width) + PAD * 2;
    const l = Math.max(2, Math.min(w - tw - 2, side === "left" ? x - tw : x)),
      r = l + tw;
    let y = y0;
    while (used.some((u) => l < u.r + 2 && r > u.l - 2 && Math.abs(u.y - y) < H)) y += H + 2;
    used.push({ l, r, y });
    ctx.fillStyle = "rgba(13,10,12,.86)";
    ctx.fillRect(l, y, tw, H);
    ctx.fillStyle = color;
    ctx.fillText(text, l + PAD, y + H / 2 + 0.5);
  };
}

export function drawLabels(
  ctx: CanvasRenderingContext2D,
  box: Size,
  n: Size,
  f: Frame,
  v: View,
  marks: number[],
  colors: { mark: string; frame: string },
) {
  const at = (px: number) => v.ox + px * v.s;
  const y = Math.max(2, Math.min(box.h - H - 2, v.oy - H - 4));
  ctx.save();
  ctx.font = '600 13px "Noto Sans Thai Looped", "Noto Sans Thai", sans-serif';
  ctx.textBaseline = "middle";
  const seen = (px: number) => at(px) >= -1 && at(px) <= box.w + 1;
  const tag = pen(ctx, box.w);
  // เลขของกรอบก่อน อยู่แถวบนเสมอ
  if (seen(f.left)) tag(String(f.left), at(f.left), y, "right", colors.frame);
  if (seen(f.right)) tag(String(f.right), at(f.right), y, "left", colors.frame);
  marks.forEach((m, i) => {
    const px = Math.round(m * n.w);
    if (!seen(px) || [f.left, f.right].some((e) => Math.abs(at(e) - at(px)) < APART)) return;
    tag(String(px), at(px), y, i ? "right" : "left", colors.mark);
  });
  // ความกว้างสัน อยู่นอกรูประหว่างเลขขอบสองข้าง สันแคบกว่าข้อความขึ้นไปอีกแถว · ภาพเต็มช่องไม่มีที่นอกรูป ลงมาใต้เลข (BUGS ข้อ 879.7)
  if (marks.length === 2) {
    const [a, b] = marks.map((m) => Math.round(m * n.w)),
      text = `สันกว้าง ${b - a} จุด`,
      wide = Math.ceil(ctx.measureText(text).width) + PAD * 2,
      up = y - H - 2;
    const row = at(b) - at(a) >= wide + 4 || up < 2 ? y : up;
    if (seen(a) && seen(b)) tag(text, (at(a) + at(b) - wide) / 2, row, "right", colors.mark);
  }
  const x = Math.max(2, at(f.left) + 10);
  if (f.top > 0) tag(`บน ${f.top}`, x, v.oy + f.top * v.s + 6, "right", colors.frame);
  if (f.bottom < n.h) tag(`ล่าง ${f.bottom}`, x, v.oy + f.bottom * v.s - H - 6, "right", colors.frame);
  ctx.restore();
}
