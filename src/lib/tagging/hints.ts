/* ช่วงที่ AI แนะนำ ฟังก์ชันล้วน (BUGS ข้อ 1231 · แผนขั้น 6) · เป็นแค่คำแนะนำ ไม่นับที่ไหนจนกว่าจะกดรับ
   ของผู้ใช้มาก่อนเสมอ รับแล้วใส่เฉพาะส่วนที่ยังไม่มีท่า (แผนใหญ่ข้อ 1.78) */
import type { FilmHints, HintMark, HintSpan, TagBody, TagPin, TagSpan } from "../api";
import type { Frames } from "../scene/strip";
import { addSpan, framesIn } from "./spans";

/** ค่อนข้างแน่ พอเชื่อได้ เดา · unsure ท่าแรกของซีนที่ไม่ได้ยินคำว่าใส่ใกล้ ๆ */
export type HintGrade = "good" | "fair" | "guess";
export const GRADE: Record<HintGrade, string> = { good: "ค่อนข้างแน่", fair: "พอเชื่อได้", guess: "เดา" };
/** สองเรื่องที่มีเฉลย ต่ำกว่า 0.4 ผิดเกินครึ่ง เกินกว่านั้นถูกราวเก้าในสิบ (src-tauri/src/filmtag/hint/spans.rs CLEAR) */
export const gradeOf = ({ sure, unsure }: Pick<HintSpan, "sure" | "unsure">): HintGrade =>
  unsure || sure < 0.4 ? "guess" : sure < 0.7 ? "fair" : "good";

/** เลขของช่วงที่ได้จากการกดรับ · เลิกทำแล้วช่วงหายไป คำแนะนำจึงกลับมาเอง */
export const takenId = (hint: string) => `ai-${hint}`;

/** ติดไว้แล้วเกินส่วนนี้ของช่วง ไม่ต้องแนะนำซ้ำ */
const TOLD = 0.6;
/** ช่วงที่ยังรอให้กด · ช่วงที่ผู้ใช้ติดไว้แล้วเกือบทั้งช่วงไม่ขึ้น ท่าเทียบกับท่า การกระทำเทียบกับการกระทำเดียวกัน */
export function openHints(hints: FilmHints | null, mine: readonly TagSpan[]): HintSpan[] {
  const gone = new Set(hints?.gone),
    taken = new Set(mine.map((s) => s.id));
  const left = (hints?.spans ?? []).filter((h) => {
    if (gone.has(h.id) || taken.has(takenId(h.id))) return false;
    const same = mine.filter((s) => s.kind === h.kind && (h.kind === "pose" || s.name === h.name)),
      told = same.reduce((n, s) => n + Math.max(0, Math.min(s.to, h.to) - Math.max(s.from, h.from)), 0);
    return told < (h.to - h.from) * TOLD;
  });
  return left.sort((x, y) => x.from - y.from);
}

/** ที่ว่างในช่วงนี้ที่ยังไม่มีท่า ยาวสุดก่อน · การกระทำซ้อนท่าได้ ได้ทั้งช่วง */
export function roomFor(kind: HintSpan["kind"], r: Frames, mine: readonly TagSpan[], least: number): Frames | null {
  if (kind === "act") return r;
  const taken = mine
    .filter((s) => s.kind === "pose")
    .map(framesIn)
    .sort((x, y) => x.a - y.a);
  let at = r.a,
    best: Frames | null = null;
  for (const t of [...taken, { a: r.b, b: r.b }]) {
    const b = Math.min(t.a, r.b);
    if (b - at >= least && b - at > (best ? best.b - best.a : 0)) best = { a: at, b };
    at = Math.max(at, t.b);
  }
  return best;
}

/** ช่วงว่างสั้นกว่านี้ไม่รับ เฟรม */
const LEAST = 24;
type Take = { frameAt: (sec: number) => number; clock: (frame: number) => number; cast: string[] };
/** รับคำแนะนำทั้งชุด ช่วงที่ผู้ใช้ติดไว้แล้วอยู่ครบทุกเฟรม */
export function takeHints(body: TagBody, list: readonly HintSpan[], { frameAt, clock, cast }: Take): TagBody {
  return list.reduce((now, { id: hint, kind, name, from, to }) => {
    const id = takenId(hint),
      r = roomFor(kind, { a: frameAt(from), b: frameAt(to) }, now.spans, LEAST);
    if (!r || now.spans.some((s) => s.id === id)) return now;
    return addSpan(now, { id, kind, name, cast, r, clock }, () => crypto.randomUUID()).body;
  }, body);
}

export const HEARD: Record<HintMark["kind"], string> = { in: "ใส่", out: "ปล่อย", climax: "อิคุ" };
/** มีหมุดฉากเสร็จใกล้กว่านี้แล้ว คำว่าปล่อยกับอิคุไม่ต้องบอกอีก วินาที */
const PINNED = 30;
export function openMarks(hints: FilmHints | null, pins: readonly TagPin[]): HintMark[] {
  const gone = new Set(hints?.gone);
  return (hints?.marks ?? []).filter(
    (m) => !gone.has(m.id) && (m.kind === "in" || !pins.some((p) => Math.abs(p.at - m.at) < PINNED)),
  );
}
