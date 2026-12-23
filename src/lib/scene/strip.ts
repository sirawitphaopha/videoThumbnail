/* ตัวคิดของเส้นเวลาซูมได้ในหน้าฉาก (แผน encode ชั้น 2.2) · ฟังก์ชันล้วน ไม่แตะหน้าจอ
   ทุกอย่างนับเป็นเฟรม ปลายฉากจึงอยู่ที่ขอบเฟรมเสมอ แม้หนังเฟรมเรตแปรผัน · ช่วงเป็น [a, b) ไม่รวม b */

export type Frames = { a: number; b: number };
export type Edge = "in" | "out";

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** ซูมสุดเห็นกี่เฟรม เท่ามอคอัป */
export const NEAREST = 18;
/** ใกล้ของที่ดูดได้ไม่เกินกี่จุดบนจอ */
export const SNAP_PX = 8;

/** เลื่อนช่วงที่เห็นให้อยู่ในเรื่อง ความยาวคงเดิม */
export function inside(view: Frames, count: number): Frames {
  const span = Math.min(view.b - view.a, count),
    a = clamp(view.a, 0, count - span);
  return { a, b: a + span };
}

/** ซูมโดยให้เฟรมใต้เมาส์อยู่ที่เดิมบนจอ · times มากกว่า 1 คือเห็นกว้างขึ้น */
export function zoomAt(view: Frames, frame: number, times: number, count: number): Frames {
  const old = view.b - view.a,
    span = clamp(old * times, Math.min(NEAREST, count), count),
    share = (frame - view.a) / old,
    a = frame - share * span;
  return inside({ a, b: a + span }, count);
}

/** แถบซูม 0 เห็นทั้งเรื่อง 100 เห็นทีละเฟรม · ไล่แบบคูณ ลากช่วงไหนก็รู้สึกเท่ากัน */
export function slideOf(view: Frames, count: number): number {
  if (count <= NEAREST) return 100;
  return clamp((1 - Math.log((view.b - view.a) / NEAREST) / Math.log(count / NEAREST)) * 100, 0, 100);
}
export function spanAt(slide: number, count: number): number {
  return count <= NEAREST ? count : NEAREST * (count / NEAREST) ** (1 - clamp(slide, 0, 100) / 100);
}

/** เห็นทั้งฉากพร้อมที่ว่างสองข้าง ข้างละหนึ่งในหก */
export function around(scene: Frames, count: number): Frames {
  const span = Math.max((scene.b - scene.a) * 1.5, NEAREST),
    mid = (scene.a + scene.b) / 2;
  return inside({ a: mid - span / 2, b: mid + span / 2 }, count);
}

/** เฟรมที่ดูดเข้า ไม่มีตัวใกล้พอคืน null · targets เรียงจากน้อยไปมาก */
export function snapOf(frame: number, targets: number[], perFrame: number, near = SNAP_PX): number | null {
  let lo = 0,
    hi = targets.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (targets[mid]! < frame) lo = mid + 1;
    else hi = mid;
  }
  const best = [targets[lo - 1], targets[lo]]
    .filter((t) => t !== undefined)
    .sort((x, y) => Math.abs(x - frame) - Math.abs(y - frame))[0];
  return best !== undefined && Math.abs(best - frame) * perFrame <= near ? best : null;
}

/** ลากปลายฉาก · ปลายเริ่มเลยปลายจบไม่ได้ ฉากสั้นสุดหนึ่งเฟรม */
export function moveEdge(scene: Frames, edge: Edge, frame: number, count: number): Frames {
  const at = Math.round(frame);
  return edge === "in"
    ? { a: clamp(at, 0, scene.b - 1), b: scene.b }
    : { a: scene.a, b: clamp(at, scene.a + 1, count) };
}

export type Cell = { frame: number; left: number; width: number };
/** ช่องภาพบนแถบ เฉพาะที่เห็นบนจอ · ซูมจนหนึ่งเฟรมกว้างพอแล้วช่องละเฟรม
    ซูมไกล ช่องยึดกับเวลา ไม่ยึดกับขอบจอ เลื่อนแล้วภาพเลื่อนตามและใช้ภาพเดิมได้ */
export function cellsOf(view: Frames, count: number, width: number, cell = 96, single = 34): Cell[] {
  const span = view.b - view.a;
  if (span <= 0 || width <= 0) return [];
  const per = width / span,
    // ระยะห่างของช่องเป็นกำลังของสอง ซูมทีละนิดไม่ต้องขอภาพใหม่ทั้งแถบ
    step = per >= single ? 1 : 2 ** Math.ceil(Math.log2(cell / per)),
    out: Cell[] = [];
  for (let at = Math.floor(view.a / step) * step; at < view.b && at < count; at += step)
    if (at + step > view.a)
      out.push({ frame: Math.min(at + (step >> 1), count - 1), left: (at - view.a) * per, width: step * per });
  return out;
}
