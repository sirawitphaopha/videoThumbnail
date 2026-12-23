/* แว่นขยายตรงเส้นขอบที่กำลังลาก เห็นจุดภาพของต้นฉบับทีละจุดว่าเส้นตกบนขอบดำหรือกินภาพ (BUGS ข้อ 1074)
   วาดจากภาพก่อนที่อยู่บนจออยู่แล้ว ไม่ต้องถอดภาพใหม่ · กรอบเหลี่ยมตามกฎภาพทุกที่มุมเหลี่ยม */
import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { SIDE_NAME, type Side } from "../../../lib/encode/filters";
import type { Layout } from "../../../lib/encode/picture";

/** ด้านของแว่นเป็นจุดของจอ กับหนึ่งจุดภาพขยายเป็นกี่จุด */
const SIZE = 152,
  ZOOM = 8,
  GAP = 26;

type Props = {
  before: RefObject<HTMLImageElement | null>;
  side: Side;
  value: number;
  full: Layout["full"];
  /** ตำแหน่งตามแนวเส้น เป็นจุดภาพของต้นฉบับ */
  along: number;
  /** จุดที่จับบนช่องภาพ */
  at: { x: number; y: number };
};

export default function Loupe({ before, side, value, full, along, at }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const upright = side === "left" || side === "right",
    line = side === "right" ? full.w - value : side === "bottom" ? full.h - value : value,
    x = upright ? line : along,
    y = upright ? along : line;
  useLayoutEffect(() => {
    const cv = canvas.current,
      g = cv?.getContext("2d"),
      im = before.current;
    if (!cv || !g || !im?.naturalWidth) return;
    const dpr = window.devicePixelRatio || 1,
      w = SIZE / (ZOOM * full.sar),
      h = SIZE / ZOOM;
    cv.width = cv.height = Math.round(SIZE * dpr);
    g.imageSmoothingEnabled = false;
    // นอกภาพเป็นลายทแยง ไม่ให้สับสนกับขอบดำ
    g.fillStyle = "dimgray";
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(im, x - w / 2, y - h / 2, w, h, 0, 0, cv.width, cv.height);
    const mid = cv.width / 2;
    g.fillStyle = "rgb(0 0 0 / 0.45)";
    if (upright) g.fillRect(side === "left" ? 0 : mid, 0, mid, cv.height);
    else g.fillRect(0, side === "top" ? 0 : mid, cv.width, mid);
  });
  const place = {
    "--lx": `${at.x}px`,
    "--ly": `${at.y}px`,
    "--gap": `${GAP}px`,
    "--size": `${SIZE}px`,
  } as CSSProperties;
  return (
    <div className={"pic-loupe " + side} style={place} aria-hidden="true" data-pic-loupe>
      <canvas ref={canvas} />
      <i />
      <b>
        {SIDE_NAME[side]} {value}
      </b>
    </div>
  );
}
