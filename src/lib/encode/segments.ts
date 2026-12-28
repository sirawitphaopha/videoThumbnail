/* แบ่งท่อน เรื่องไหนจะแบ่ง เพราะอะไรถึงไม่แบ่ง และคำที่ขึ้นบนจอ (แผน encode ชั้น 5.1)
   แบ่งได้ไหมให้ Rust ตอบ หน้าจอไม่เดาเองจากค่าที่ตั้ง */
import type { EncodeItem, EncodeJob } from "../api";
import { segmentApi, type SegmentMode, type SegmentPlan, type SegmentRow, type SegmentsKept } from "../api/segments";
import { ASK_MAX, itemAsker } from "./askItems";

export const modeOf = (job: EncodeJob): SegmentMode => job.segments ?? "auto";

/** mode คือวิธีที่ถามไป เปลี่ยนวิธีแล้วคำตอบเดิมใช้บอกไม่ได้ · plan ว่างคือถามไม่สำเร็จ */
type Told = { mode: SegmentMode; plan: SegmentPlan | null };
const asker = itemAsker<Told>((job) => {
  const mode = modeOf(job);
  return segmentApi.plan(job).then(
    (plan) => ({ mode, plan }),
    () => ({ mode, plan: null }),
  );
});
/** เวลาที่คาดกับท่อนที่เก็บไว้เปลี่ยน คำตอบของแบบอัตโนมัติเปลี่ยนตาม · ทำพร้อมกันหลายเรื่อง แต่ละเรื่องทำพร้อมกันได้น้อยท่อนลง */
const keyOf = (it: EncodeItem, jobs: number) => {
  const { src, spec, cut, crop, burn, zones } = it.job;
  return JSON.stringify([modeOf(it.job), it.estimate?.seconds, !!it.segments, jobs, src, spec, cut, crop, burn, zones]);
};

export type Tell = (it: EncodeItem) => Told | undefined;
const current = (it: EncodeItem, told: Told | undefined) => (told?.mode === modeOf(it.job) ? told : undefined);
export const useSegmentPlans = (items: EncodeItem[], jobs: number): Tell => {
  const { of } = asker.useAnswers(items, (it) => keyOf(it, jobs));
  return (it) => current(it, of(it));
};
/** คำตอบของแถวเดียวในคิว */
export const useSegmentPlan = (it: EncodeItem): SegmentPlan | null => current(it, asker.useAnswer(it.id))?.plan ?? null;

export type SegmentLine = { kind: "on" | "off" | "cannot" | "unknown"; text: string };
export type SegmentView = {
  /** วิธีที่ทุกเรื่องตั้งไว้ตรงกัน ไม่ตรงกันคือ null */
  mode: SegmentMode | null;
  /** เปิดไม่ได้เลยสักเรื่องเพราะอะไร */
  block: string | null;
  /** null คือยังรอคำตอบ */
  lines: SegmentLine[] | null;
  /** มีเรื่องที่จะแบ่ง ไฟล์จึงอาจใหญ่ขึ้นเล็กน้อย */
  grows: boolean;
};

const ONCE = "หยุดแล้วต้องเริ่มใหม่ตั้งแต่ต้น";
function lineOf({ mode, plan }: Told): SegmentLine {
  if (!plan) return { kind: "unknown", text: "เช็กไม่ได้ว่าแบ่งท่อนได้ไหม โปรแกรมดูให้อีกครั้งตอนเริ่ม" };
  if (!plan.can) return { kind: "cannot", text: plan.why };
  if (plan.on) {
    const how = plan.together > 1 ? `พร้อมกัน ${plan.together} ท่อน` : "ทีละท่อน";
    return { kind: "on", text: `เรื่องนี้จะแบ่งท่อน ทำ${how} หยุดแล้วทำต่อได้` };
  }
  return { kind: "off", text: mode === "off" ? `ทำรวดเดียวทั้งเรื่อง ${ONCE}` : plan.why };
}

/** เหตุที่ไม่แบ่ง เหตุเดียวกันรวมเป็นบรรทัดเดียว */
function reasons(told: Told[]): SegmentLine[] {
  const all = new Map<string, { line: SegmentLine; n: number }>();
  for (const t of told) {
    const line = lineOf(t);
    if (line.kind === "on" || (line.kind === "off" && t.mode === "off")) continue;
    all.set(line.text, { line, n: (all.get(line.text)?.n ?? 0) + 1 });
  }
  return [...all.values()].map(({ line, n }) => ({ ...line, text: `${n} เรื่อง ${line.text}` }));
}

export function segmentView(items: EncodeItem[], tell: Tell): SegmentView {
  const [first] = items,
    mode = first && items.every((x) => modeOf(x.job) === modeOf(first.job)) ? modeOf(first.job) : null,
    asked = items.slice(0, ASK_MAX),
    told = asked.flatMap((x) => tell(x) ?? []);
  if (!first || told.length < asked.length) return { mode, block: null, lines: null, grows: false };
  const will = told.filter((t) => t.plan?.can && t.plan.on).length,
    stuck = told.every((t) => t.plan && !t.plan.can);
  if (items.length === 1) {
    const line = lineOf(told[0]!);
    return { mode, block: stuck ? line.text : null, lines: [line], grows: will > 0 };
  }
  const head: SegmentLine = will
    ? { kind: "on", text: `จะแบ่งท่อน ${will} จาก ${told.length} เรื่อง` }
    : { kind: "off", text: mode === "off" ? `ทำรวดเดียวทุกเรื่อง ${ONCE}` : "ไม่มีเรื่องที่จะแบ่งท่อน" };
  const rest: SegmentLine[] =
    items.length > ASK_MAX ? [{ kind: "unknown", text: `ดูให้ ${ASK_MAX} เรื่องแรก ที่เหลือโปรแกรมดูให้ตอนเริ่ม` }] : [];
  return {
    mode,
    block: stuck ? "เรื่องที่เลือกแบ่งท่อนไม่ได้ทุกเรื่อง" : null,
    lines: [head, ...reasons(told), ...rest],
    grows: will > 0,
  };
}

/* ---------- ท่อนที่เก็บไว้ทำต่อ ---------- */
/** ท่อนที่เก็บไว้ ทำต่อได้หรือไม่ได้แล้ว · กำลังทำอยู่ดูจากแถบ เสร็จแล้วไม่เหลือ */
export const keptOf = (it: EncodeItem): SegmentsKept | null =>
  it.segments && it.state !== "work" && it.state !== "done" && (it.segments.done || it.segments.bytes)
    ? it.segments
    : null;

/** กดเริ่มแล้วทำต่อจากท่อนที่เหลือ */
export const goesOn = (it: EncodeItem): boolean => !!keptOf(it) && !keptOf(it)?.stale;
/** ที่ที่ท่อนทุกชุดของเรื่องนี้ใช้อยู่ */
export const heldBytes = ({ bytes, old }: SegmentsKept): number => bytes + (old ?? 0);

export function keptText({ done, total, next, stale }: SegmentsKept): string {
  if (stale) return `ทำต่อไม่ได้ เพราะ${stale}`;
  if (done >= total) return `เสร็จครบ ${total} ท่อนแล้ว เหลือรวมเป็นไฟล์`;
  // ไม่รู้ว่าท่อนไหนยังไม่เสร็จ บอกจำนวนที่เหลือ ไม่เดาจากจำนวนที่เสร็จ ทำพร้อมกันแล้วท่อนหลังเสร็จก่อนได้
  return `เสร็จแล้ว ${done} จาก ${total} ท่อน ${next ? `ทำต่อจากท่อนที่ ${next}` : `ทำต่ออีก ${total - done} ท่อน`}`;
}

/* ---------- แถบของเรื่องที่กำลังทำ ---------- */
const GAP = 2,
  /** แคบกว่านี้ตาแยกไม่ออกว่าเป็นช่อง */
  CELL_MIN = 4;
/** ช่องกว้างพอให้เห็นทุกช่องไหม ไม่พอรวมเป็นแถบเดียว ตัวเลขข้างล่างบอกแทน */
export const cellsFit = (width: number, count: number) => (width - GAP * (count - 1)) / count >= CELL_MIN;

export const countOf = (rows: SegmentRow[], state: SegmentRow["state"]) => rows.filter((r) => r.state === state).length;

const STATE: Record<SegmentRow["state"], (r: SegmentRow) => string> = {
  wait: () => "รอ",
  run: ({ at, frames }) => `กำลังทำ ${Math.floor((at / Math.max(1, frames)) * 100)}%`,
  done: () => "เสร็จแล้ว",
  bad: () => "ไม่สำเร็จ",
};
export const cellTitle = (r: SegmentRow, i: number) => `ท่อนที่ ${i + 1} ${STATE[r.state](r)}`;
