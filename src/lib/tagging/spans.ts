/* ช่วงของท่ากับการกระทำบนเวลา (BUGS ข้อ 1230 · แผนขั้น 4 ข้อ 1.33 1.65 1.80 1.85) · ฟังก์ชันล้วน
   นับเป็นเฟรม [a, b) แบบเดียวกับเส้นเวลา · ท่าไม่ซ้อนกันเลย ช่วงใหม่ชนะช่วงเดิม · การกระทำซ้อนอะไรก็ได้ */
import type { TagBody, TagSpan } from "../api";
import { moveEdge, type Edge, type Frames } from "../scene/strip";

/** วินาทีในไฟล์ของขอบเฟรมนี้ */
export type Clock = (frame: number) => number;
type Spans = readonly TagSpan[];

export const framesIn = (s: Pick<TagSpan, "frames">): Frames => ({ a: s.frames[0], b: s.frames[1] + 1 });
export const sameFrames = (x: Frames, y: Frames) => x.a === y.a && x.b === y.b;
const inTime = (a: TagSpan, b: TagSpan) => a.frames[0] - b.frames[0] || a.frames[1] - b.frames[1];

/** ช่วงเดิมที่ขอบใหม่ · ขอบที่ไม่ได้ขยับใช้เวลาเดิม ไม่ปัดเศษซ้ำ */
export function fitSpan(s: TagSpan, r: Frames, clock: Clock): TagSpan {
  const was = framesIn(s);
  if (sameFrames(was, r)) return s;
  return {
    ...s,
    from: r.a === was.a ? s.from : clock(r.a),
    to: r.b === was.b ? s.to : clock(r.b),
    frames: [r.a, r.b - 1],
  };
}

/** ท่าที่อยู่ติดกันทางซ้ายกับทางขวาของช่วงนี้ */
function besides(spans: Spans, id: string): { before?: TagSpan; after?: TagSpan } {
  const poses = spans.filter((s) => s.kind === "pose").sort(inTime),
    i = poses.findIndex((s) => s.id === id);
  if (i < 0) return {};
  return { ...(poses[i - 1] && { before: poses[i - 1] }), ...(poses[i + 1] && { after: poses[i + 1] }) };
}

/** ท่าที่ใช้รอยต่อเดียวกับขอบนี้ ลากแล้วขยับด้วยกัน */
export function partnerOf(spans: Spans, id: string, edge: Edge): TagSpan | null {
  const { before, after } = besides(spans, id),
    me = spans.find((s) => s.id === id);
  if (!me) return null;
  if (edge === "in") return before && before.frames[1] + 1 === me.frames[0] ? before : null;
  return after && after.frames[0] === me.frames[1] + 1 ? after : null;
}

/** ขอบนี้ไปได้ตั้งแต่เฟรมไหนถึงเฟรมไหน · ชนท่าข้าง ๆ แล้วหยุด รอยต่อที่ใช้ร่วมกันไปได้จนท่าข้าง ๆ เหลือหนึ่งเฟรม */
export function wallsOf(spans: Spans, id: string, edge: Edge, count: number): [number, number] {
  const me = spans.find((s) => s.id === id);
  if (!me) return [0, count];
  const { a, b } = framesIn(me),
    { before, after } = besides(spans, id),
    mate = partnerOf(spans, id, edge);
  if (edge === "in") return [mate ? mate.frames[0] + 1 : before ? before.frames[1] + 1 : 0, b - 1];
  return [a + 1, mate ? mate.frames[1] : after ? after.frames[0] : count];
}

/** ช่วงหลังลากขอบไปที่เฟรมนี้ ไม่เลยกำแพง */
export function dragEdge(
  r: Frames,
  edge: Edge,
  at: number,
  [lo, hi]: readonly [number, number],
  count: number,
): Frames {
  return moveEdge(r, edge, Math.min(Math.max(at, lo), hi), count);
}

type Move = {
  id: string;
  to: Frames;
  clock: Clock;
  count: number;
  /** รอยต่อขยับด้วยกันทั้งสองท่า · ปุ่มเริ่มกับจบส่ง false ท่าข้าง ๆ อยู่ที่เดิม */
  joint?: boolean;
};
/** ขยับขอบของช่วงที่มีอยู่ คืนก้อนเดิมถ้าไม่ได้ขยับ */
export function moveSpan(spans: TagSpan[], { id, to, clock, count, joint = true }: Move): TagSpan[] {
  const me = spans.find((s) => s.id === id);
  if (!me) return spans;
  let r = framesIn(me);
  const mates = new Map<string, Frames>();
  for (const edge of ["in", "out"] as const) {
    const at = edge === "in" ? to.a : to.b,
      now = edge === "in" ? r.a : r.b;
    if (at === now) continue;
    const mate = partnerOf(spans, id, edge),
      walls = wallsOf(spans, id, edge, count),
      // ไม่ขยับท่าข้าง ๆ รอยต่อจึงเป็นกำแพงด้วย ถอยเข้าในช่วงตัวเองได้ทางเดียว
      held: [number, number] = joint || !mate ? walls : edge === "in" ? [r.a, walls[1]] : [walls[0], r.b];
    r = dragEdge(r, edge, at, held, count);
    if (joint && mate) {
      const m = framesIn(mate);
      mates.set(mate.id, edge === "in" ? { a: m.a, b: r.a } : { a: r.b, b: m.b });
    }
  }
  if (sameFrames(r, framesIn(me))) return spans;
  return spans.map((s) => {
    const next = s.id === id ? r : mates.get(s.id);
    return next ? fitSpan(s, next, clock) : s;
  });
}

/** cut สั้นลง · split ถูกคั่นกลางเป็นสองช่วง · gone ถูกทับทั้งช่วง */
export type Hit = { name: string; how: "cut" | "split" | "gone" };
type Win = { r: Frames; keep?: string; clock: Clock; newId: () => string };
/** ท่าใหม่ชนะ ตัดท่าเดิมที่ทับออก · keep ช่วงที่ไม่ตัด */
export function clearFor(spans: TagSpan[], { r, keep, clock, newId }: Win): { spans: TagSpan[]; hits: Hit[] } {
  const hits: Hit[] = [],
    out = spans.flatMap((s) => {
      const { a, b } = framesIn(s);
      if (s.kind !== "pose" || s.id === keep || b <= r.a || a >= r.b) return [s];
      const left = a < r.a && fitSpan(s, { a, b: r.a }, clock),
        right = b > r.b && fitSpan(s, { a: r.b, b }, clock);
      hits.push({ name: s.name, how: left && right ? "split" : left || right ? "cut" : "gone" });
      if (left && right) return [left, { ...right, id: newId() }];
      return left ? [left] : right ? [right] : [];
    });
  return hits.length ? { spans: out, hits } : { spans, hits };
}

type Fresh = Pick<TagSpan, "kind" | "name" | "cast"> & { id: string; r: Frames; clock: Clock };
const born = ({ id, kind, name, cast, r, clock }: Fresh): TagSpan => ({
  id,
  kind,
  name,
  from: clock(r.a),
  to: clock(r.b),
  frames: [r.a, r.b - 1],
  liked: false,
  cast,
});
/** ใส่ช่วงใหม่ ท่าที่ทับถูกตัดในก้อนเดียวกัน เลิกทำครั้งเดียวคืนครบ */
export function addSpan(body: TagBody, fresh: Fresh, newId: () => string): { body: TagBody; hits: Hit[] } {
  const { spans, hits } =
    fresh.kind === "pose"
      ? clearFor(body.spans, { r: fresh.r, clock: fresh.clock, newId })
      : { spans: body.spans, hits: [] };
  return { body: { ...body, spans: [...spans, born(fresh)].sort(inTime) }, hits };
}

export function patchSpan(
  body: TagBody,
  id: string,
  patch: Partial<Pick<TagSpan, "name" | "liked" | "cast">>,
): TagBody {
  const me = body.spans.find((s) => s.id === id);
  if (!me || Object.entries(patch).every(([k, v]) => me[k as keyof typeof patch] === v)) return body;
  return { ...body, spans: body.spans.map((s) => (s === me ? { ...s, ...patch } : s)) };
}
export function dropSpan(body: TagBody, id: string): TagBody {
  const spans = body.spans.filter((s) => s.id !== id);
  return spans.length === body.spans.length ? body : { ...body, spans };
}

/** ช่วงก่อนหน้าหรือถัดไปในชนิดเดียวกัน · ไม่ได้เลือกช่วงไหน นับจากเฟรมที่เห็น */
export function stepSpan(spans: Spans, now: TagSpan | null, frame: number, dir: 1 | -1): TagSpan | null {
  const list = spans.filter((s) => s.kind === (now?.kind ?? "pose")).sort(inTime);
  if (now) return list[list.findIndex((s) => s.id === now.id) + dir] ?? null;
  return (dir > 0 ? list.find((s) => s.frames[0] > frame) : list.filter((s) => s.frames[1] < frame).at(-1)) ?? null;
}

type Mark = { range: Frames | null; fixed: boolean; edge: Edge; frame: number; count: number; far: number };
/** ปุ่มเริ่มกับจบใช้เฟรมที่เห็นเป็นขอบ · fixed ช่วงที่ติดไว้แล้ว แก้ได้เฉพาะตอนเฟรมอยู่ในช่วง นอกช่วงคือเริ่มช่วงใหม่
    far อีกปลายของช่วงใหม่ รอกดอีกปุ่ม */
export function markAt({ range, fixed, edge, frame, count, far }: Mark): { fresh: boolean; r: Frames } {
  const at = edge === "in" ? frame : frame + 1,
    inside = range && (fixed ? frame >= range.a && frame < range.b : edge === "in" ? at < range.b : at > range.a);
  if (range && inside) return { fresh: false, r: moveEdge(range, edge, at, count) };
  const other = Math.min(Math.max(far, 0), count);
  return {
    fresh: true,
    r: edge === "in" ? { a: at, b: Math.max(other, at + 1) } : { a: Math.min(other, at - 1), b: at },
  };
}

/** ติดท่าไปแล้วกี่ส่วนของเรื่อง 0 ถึง 1 กับจำนวนช่วง */
export function progressOf(spans: Spans, length: number): { share: number; poses: number; acts: number } {
  const poses = spans.filter((s) => s.kind === "pose"),
    long = poses.reduce((n, s) => n + s.to - s.from, 0);
  return { share: length > 0 ? Math.min(1, long / length) : 0, poses: poses.length, acts: spans.length - poses.length };
}

/** แนวของการกระทำที่ซ้อนกัน แนวละแถว เกิน most แนวใช้แนวสุดท้ายร่วมกัน */
export function lanesOf(acts: Spans, most: number): { lane: Map<string, number>; deep: number } {
  const ends: number[] = [],
    lane = new Map<string, number>();
  for (const s of [...acts].sort(inTime)) {
    const free = ends.findIndex((end) => end < s.frames[0]),
      n = Math.min(free < 0 ? ends.length : free, most - 1);
    ends[n] = Math.max(ends[n] ?? -1, s.frames[1]);
    lane.set(s.id, n);
  }
  return { lane, deep: ends.length };
}
