/* เส้นขอบสี่ด้านบนภาพ ลากได้ กดลูกศรขยับทีละจุดภาพ Shift ทีละสิบ พร้อมแว่นขยายตรงเส้น (BUGS ข้อ 1074 · รายงานข้อ 18.2.4)
   ระยะเมาส์หารด้วยขนาดที่วาดจริงบนจอ ได้จุดภาพของต้นฉบับเสมอ ไม่ว่าหน้าต่าง ระดับซูม หรือการขยายจอของ Windows เป็นเท่าไหร่ */
import { useRef, useState, type RefObject } from "react";
import { needsEven, SIDE_NAME, SIDES, type Side } from "../../../lib/encode/filters";
import { NO_EDGES } from "../../../lib/encode/filtersOff";
import type { Box } from "../../../lib/encode/picture";
import Loupe from "./Loupe";
import type { Pic } from "./usePicture";
import { LEAST } from "./usePicture";

type Props = {
  pic: Pic;
  /** ส่วนที่เหลือหลังตัด เป็นจุดของจอในช่องภาพ */
  box: Box;
  /** จุดของจอต่อหนึ่งหน่วยของภาพ */
  scale: number;
  before: RefObject<HTMLImageElement | null>;
};
/** ลูกศรที่ดันเส้นเข้าหากลางภาพ คือตัดเพิ่ม */
const INWARD: Record<Side, string> = { top: "ArrowDown", bottom: "ArrowUp", left: "ArrowRight", right: "ArrowLeft" };
const OUTWARD: Record<Side, string> = { top: "ArrowUp", bottom: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
const upright = (s: Side) => s === "left" || s === "right";

export default function CropLines({ pic, box, scale, before }: Props) {
  const { draft, setCrop, layout, cropChroma } = pic,
    crop = draft.crop ?? NO_EDGES;
  /** เส้นที่กำลังจับกับจุดที่ชี้บนช่องภาพ ว่างคือไม่ได้เลือกเส้นไหน */
  const [held, setHeld] = useState<{ side: Side; x: number; y: number } | null>(null);
  const from = useRef<{ x: number; y: number; value: number } | null>(null);
  if (!layout) return null;
  const { full } = layout;

  const most = (s: Side) =>
    (upright(s) ? full.w - crop.left - crop.right : full.h - crop.top - crop.bottom) - LEAST + crop[s];
  const put = (s: Side, v: number) => {
    const next = Math.min(Math.max(most(s), crop[s]), Math.max(0, v));
    if (next !== crop[s]) setCrop({ [s]: next });
  };
  /** กลางเส้น ใช้ตอนเลือกด้วยแป้นพิมพ์ */
  const middle = (s: Side) => ({
    x: s === "left" ? box.x : s === "right" ? box.x + box.w : box.x + box.w / 2,
    y: s === "top" ? box.y : s === "bottom" ? box.y + box.h : box.y + box.h / 2,
  });
  const inStage = (e: React.PointerEvent) => {
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const move = (s: Side, e: React.PointerEvent) => {
    const start = from.current;
    if (!start) return;
    const across = upright(s) ? (e.clientX - start.x) / (scale * full.sar) : (e.clientY - start.y) / scale,
      raw = start.value + (s === "top" || s === "left" ? across : -across);
    // ลากแล้วลงที่เลขที่ใช้ได้เสมอ อยากได้เลขอื่นพิมพ์หรือกดลูกศร
    put(s, needsEven(s, cropChroma) ? Math.round(raw / 2) * 2 : Math.round(raw));
    setHeld({ side: s, ...inStage(e) });
  };
  return (
    <>
      {SIDES.map((s) => (
        <span
          key={s}
          className={`pic-line ${s}` + (held?.side === s ? " on" : "")}
          role="slider"
          tabIndex={0}
          aria-label={`ขอบ${SIDE_NAME[s]} ลากหรือกดลูกศร`}
          aria-orientation={upright(s) ? "horizontal" : "vertical"}
          aria-valuemin={0}
          aria-valuemax={most(s)}
          aria-valuenow={crop[s]}
          aria-valuetext={`${crop[s]} จุดภาพ`}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.focus();
            from.current = { x: e.clientX, y: e.clientY, value: crop[s] };
            setHeld({ side: s, ...inStage(e) });
          }}
          onPointerMove={(e) => move(s, e)}
          onPointerUp={() => {
            from.current = null;
          }}
          onPointerCancel={() => {
            from.current = null;
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          onFocus={() => setHeld((h) => (h?.side === s ? h : { side: s, ...middle(s) }))}
          onBlur={() => setHeld(null)}
          onKeyDown={(e) => {
            const way = e.key === INWARD[s] ? 1 : e.key === OUTWARD[s] ? -1 : 0;
            if (!way) return;
            e.preventDefault();
            put(s, crop[s] + way * (e.shiftKey ? 10 : 1));
          }}
          data-pic-line={s}
        />
      ))}
      {held && (
        <Loupe
          before={before}
          side={held.side}
          value={crop[held.side]}
          full={full}
          along={
            upright(held.side) ? (held.y - box.y) / scale + crop.top : (held.x - box.x) / (scale * full.sar) + crop.left
          }
          at={upright(held.side) ? { x: middle(held.side).x, y: held.y } : { x: held.x, y: middle(held.side).y }}
        />
      )}
    </>
  );
}
