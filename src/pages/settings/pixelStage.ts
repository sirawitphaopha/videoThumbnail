/* การคำนวณและการวาดของตัวครอประดับจุดภาพ ไม่มีสถานะ · ใช้ร่วมกันสองที่ หน้าครอปละเอียดกับหน้าต่างตั้งค่าปก (BUGS ข้อ 741 · เดิมอยู่ใน AdultCropEditor.tsx) */
import { drawLabels } from "./pixelLabels";
import type { Pic } from "./pixelTurn";

export type Edge = "left" | "right" | "top" | "bottom";
/** จุดที่เมาส์อยู่ทำอะไรได้ ลากขอบ ย้ายกรอบ หรือเลื่อนภาพ */
export type Mode = Edge | "move" | "pan";
/** ขนาดที่ซูมกับมุมซ้ายบนของภาพบนผืนวาด */
export type View = { s: number; ox: number; oy: number };
export type Size = { w: number; h: number };
/** กรอบครอปเป็นจุดภาพของรูปจริง */
export type Frame = { left: number; right: number; top: number; bottom: number };
/** กรอบเป็นสัดส่วน 0 ถึง 1 ของรูป แบบที่เก็บในโปรแกรม */
export type Part = { x: number; w: number; y?: number; h?: number };

/** เมาส์ห่างขอบไม่เกินเท่านี้นับว่าจับขอบ */
const TOL = 9;
/** กรอบเล็กสุดกี่จุด */
export const MIN = 1;

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const sameFrame = (a: Frame, b: Frame) =>
  a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;

export function frameOf(n: Size, p: Part): Frame {
  const y = p.y ?? 0,
    h = p.h ?? 1;
  return {
    left: clamp(Math.round(p.x * n.w), 0, n.w - MIN),
    right: clamp(Math.round((p.x + p.w) * n.w), 1, n.w),
    top: clamp(Math.round(y * n.h), 0, n.h - MIN),
    bottom: clamp(Math.round((y + h) * n.h), 1, n.h),
  };
}
export function partOf(n: Size, f: Frame): Required<Part> {
  return { x: f.left / n.w, w: (f.right - f.left) / n.w, y: f.top / n.h, h: (f.bottom - f.top) / n.h };
}

/** ขยับขอบหนึ่งขอบกี่จุด ไม่ข้ามขอบตรงข้ามและไม่พ้นรูป */
export function nudge(f: Frame, e: Edge, d: number, n: Size): Frame {
  if (e === "left") return { ...f, left: clamp(f.left + d, 0, f.right - MIN) };
  if (e === "right") return { ...f, right: clamp(f.right + d, f.left + MIN, n.w) };
  if (e === "top") return { ...f, top: clamp(f.top + d, 0, f.bottom - MIN) };
  return { ...f, bottom: clamp(f.bottom + d, f.top + MIN, n.h) };
}
/** ลากจากกรอบตอนเริ่มไปกี่จุด */
export function dragged(f: Frame, mode: Edge | "move", dx: number, dy: number, n: Size): Frame {
  if (mode !== "move") return nudge(f, mode, Math.round(mode === "left" || mode === "right" ? dx : dy), n);
  const w = f.right - f.left,
    h = f.bottom - f.top;
  const left = clamp(Math.round(f.left + dx), 0, n.w - w),
    top = clamp(Math.round(f.top + dy), 0, n.h - h);
  return { left, right: left + w, top, bottom: top + h };
}

/** ภาพเต็มพื้นที่ กรอบครอปอยู่กลาง ส่วนเกินล้นขอบ (cover) หรือเห็นทั้งภาพ มีขอบให้จับจุดจับได้ (contain) */
export function homeView(box: Size, n: Size, f: Frame, fit: "cover" | "contain"): View {
  if (fit === "contain") {
    // เว้นบนล่างข้างละ 26 ให้เลขกำกับเส้นอยู่นอกรูป (BUGS ข้อ 815)
    const s = Math.min((box.w - 20) / n.w, (box.h - 52) / n.h);
    return { s, ox: (box.w - n.w * s) / 2, oy: (box.h - n.h * s) / 2 };
  }
  const s = Math.max(box.w / n.w, box.h / n.h);
  const ox = clamp(box.w / 2 - ((f.left + f.right) / 2) * s, box.w - n.w * s, 0);
  const oy = clamp(box.h / 2 - ((f.top + f.bottom) / 2) * s, box.h - n.h * s, 0);
  return { s, ox, oy };
}
/** เลื่อนภาพไปหาขอบที่เลือก ไม่เปลี่ยนระดับซูม (BUGS ข้อ 662.16) */
export function edgeView(box: Size, v: View, f: Frame, e: Edge): View {
  const ex = e === "left" ? f.left : e === "right" ? f.right : (f.left + f.right) / 2;
  const ey = e === "top" ? f.top : e === "bottom" ? f.bottom : (f.top + f.bottom) / 2;
  return { s: v.s, ox: box.w / 2 - ex * v.s, oy: box.h / 2 - ey * v.s };
}
export function zoomView(v: View, cx: number, cy: number, factor: number): View {
  const s = clamp(v.s * factor, 0.05, 64);
  return { s, ox: cx - ((cx - v.ox) / v.s) * s, oy: cy - ((cy - v.oy) / v.s) * s };
}

/** เมาส์อยู่ตรงไหนของกรอบ (จุดบนผืนวาด) */
export function hitAt(f: Frame, v: View, px: number, py: number): Mode {
  const lx = v.ox + f.left * v.s,
    rx = v.ox + f.right * v.s,
    ty = v.oy + f.top * v.s,
    by = v.oy + f.bottom * v.s;
  const inside = px > lx && px < rx && py > ty && py < by;
  const near: { k: Edge; d: number }[] = [];
  if ((!inside || rx - lx > TOL * 3) && py >= ty - TOL && py <= by + TOL)
    near.push({ k: "left", d: Math.abs(px - lx) }, { k: "right", d: Math.abs(px - rx) });
  if ((!inside || by - ty > TOL * 3) && px >= lx - TOL && px <= rx + TOL)
    near.push({ k: "top", d: Math.abs(py - ty) }, { k: "bottom", d: Math.abs(py - by) });
  const best = near.filter((c) => c.d <= TOL).sort((a, b) => a.d - b.d)[0];
  return best ? best.k : inside ? "move" : "pan";
}

/** วาดภาพ ตารางจุดภาพตอนซูมตั้งแต่ 8 เท่า ส่วนนอกกรอบมืดลง กรอบกับจุดจับ */
export function drawStage(
  cv: HTMLCanvasElement,
  pic: Pic,
  n: Size,
  f: Frame,
  edge: Edge,
  v: View,
  /** เส้นตั้งที่ตัวช่วยหาสันเจอ สัดส่วนของความกว้างรูป */ marks: number[],
) {
  const { left, right, top, bottom } = f;
  const dpr = window.devicePixelRatio || 1;
  const W = cv.width / dpr,
    H = cv.height / dpr;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#0d0a0c";
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = v.s < 2;
  ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.ox, dpr * v.oy);
  ctx.drawImage(pic, 0, 0, n.w, n.h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ix = v.ox,
    iy = v.oy,
    iw = n.w * v.s,
    ih = n.h * v.s;
  if (v.s >= 8) {
    const x0 = Math.max(0, Math.floor((0 - v.ox) / v.s)),
      x1 = Math.min(n.w, Math.ceil((W - v.ox) / v.s));
    const y0 = Math.max(0, Math.floor((0 - v.oy) / v.s)),
      y1 = Math.min(n.h, Math.ceil((H - v.oy) / v.s));
    ctx.beginPath();
    for (let x = x0; x <= x1; x++) {
      const sx = v.ox + x * v.s;
      ctx.moveTo(sx, Math.max(iy, 0));
      ctx.lineTo(sx, Math.min(iy + ih, H));
    }
    for (let y = y0; y <= y1; y++) {
      const sy = v.oy + y * v.s;
      ctx.moveTo(Math.max(ix, 0), sy);
      ctx.lineTo(Math.min(ix + iw, W), sy);
    }
    ctx.strokeStyle = "rgba(0,0,0,.2)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const lx = v.ox + left * v.s,
    rx = v.ox + right * v.s,
    ty = v.oy + top * v.s,
    by = v.oy + bottom * v.s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.rect(lx, ty, rx - lx, by - ty);
  ctx.fillStyle = "rgba(0,0,0,.52)";
  ctx.fill("evenodd");
  ctx.restore();
  // เส้นประขอบสัน สองสีซ้อนกัน เห็นทั้งบนปกสว่างและมืด (BUGS ข้อ 787.2)
  ctx.lineWidth = 1.5;
  for (const m of marks) {
    const x = v.ox + Math.round(m * n.w) * v.s;
    for (const [color, skip] of [
      ["#111", 0],
      ["#4fe3d0", 6],
    ] as const) {
      ctx.beginPath();
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = skip;
      ctx.moveTo(x, iy);
      ctx.lineTo(x, iy + ih);
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  const css = getComputedStyle(cv);
  const accent = css.getPropertyValue("--accent").trim() || "#ff5fa2";
  const ink = css.getPropertyValue("--accent-ink").trim() || "#a52960";
  // วาดกรอบเยื้องเข้าในภาพเล็กน้อยและจุดจับไม่ให้โดนขอบพื้นที่ตัด กรอบจึงเห็นเป็นสี่เหลี่ยมครบสี่ด้านเสมอ (BUGS ข้อ 662.25)
  const pad = 1.5;
  const blx = lx + pad,
    brx = rx - pad,
    bty = ty + pad,
    bby = by - pad;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(blx, bty, Math.max(0, brx - blx), Math.max(0, bby - bty));
  const markEdge = () => {
    ctx.beginPath();
    if (edge === "left") {
      ctx.moveTo(blx, bty);
      ctx.lineTo(blx, bby);
    } else if (edge === "right") {
      ctx.moveTo(brx, bty);
      ctx.lineTo(brx, bby);
    } else if (edge === "top") {
      ctx.moveTo(blx, bty);
      ctx.lineTo(brx, bty);
    } else {
      ctx.moveTo(blx, bby);
      ctx.lineTo(brx, bby);
    }
  };
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  markEdge();
  ctx.stroke();
  for (const [k, x0, y0] of [
    ["left", blx, (bty + bby) / 2],
    ["right", brx, (bty + bby) / 2],
    ["top", (blx + brx) / 2, bty],
    ["bottom", (blx + brx) / 2, bby],
  ] as [Edge, number, number][]) {
    const x = clamp(x0, 10, W - 10),
      y = clamp(y0, 10, H - 10);
    ctx.beginPath();
    ctx.arc(x, y, edge === k ? 8.5 : 7, 0, Math.PI * 2);
    ctx.fillStyle = edge === k ? accent : "#fff";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawLabels(ctx, { w: W, h: H }, n, f, v, marks, { mark: "#7ff0e2", frame: "#ffc2da" });
}
/** ปกที่จะได้ ขนาดจุดภาพจริง · quick ระหว่างเส้นกำลังวิ่ง วาดสูงไม่เกินเท่านี้ เฟรมไม่สะดุด */
export function drawResult(cv: HTMLCanvasElement, pic: Pic, f: Frame, quick = Infinity) {
  const w = Math.max(1, f.right - f.left),
    h = Math.max(1, f.bottom - f.top),
    k = Math.min(1, quick / h);
  cv.width = Math.max(1, Math.round(w * k));
  cv.height = Math.max(1, Math.round(h * k));
  cv.getContext("2d")?.drawImage(pic, f.left, f.top, w, h, 0, 0, cv.width, cv.height);
}
