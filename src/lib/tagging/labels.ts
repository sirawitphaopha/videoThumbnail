/* ที่ติดไว้ให้ช่วงหนึ่ง ท่า การกระทำ และเสร็จ กับวิธีติดหรือเอาออก (BUGS ข้อ 1472 1473) · ฟังก์ชันล้วน
   หน้าดูหนังกับหน้าฉากใช้ชุดเดียวกัน ของจึงขึ้นตรงกัน · ช่วงเดียวกันเทียบด้วยเลขเฟรม หมุดเสร็จเทียบด้วยเวลา */
import type { PinHow, PinWho, SavedScene, TagBody, TagPin, TagSpan } from "../api";
import { mainPose, partsOf, poseOf } from "../scene/adultTags";
import { hitText } from "./hitText";
import { addPin, dropPin, pinName } from "./pins";
import { addSpan, clearFor, dropSpan, fitSpan, patchSpan, type Clock, type Hit } from "./spans";

/** ช่วงแบบเดียวกับฉากที่จำไว้ frames รวมปลาย */
export type Where = Pick<SavedScene, "frames" | "from" | "to">;
export type Labels = { pose: TagSpan | null; acts: TagSpan[]; pins: TagPin[] };
type Tagged = Pick<TagBody, "spans" | "pins">;
export const NO_LABELS: Labels = { pose: null, acts: [], pins: [] };

const SAME_SEC = 0.1,
  near = (a: number, b: number) => Math.abs(a - b) < SAME_SEC,
  on = (s: TagSpan, w: Where) => s.frames[0] === w.frames[0] && s.frames[1] === w.frames[1],
  at = (p: TagPin, w: Where) => p.end !== null && near(p.at, w.from) && near(p.end, w.to);

export function labelsOn({ spans, pins }: Tagged, w: Where): Labels {
  const mine = spans.filter((s) => on(s, w));
  return {
    pose: mine.find((s) => s.kind === "pose") ?? null,
    acts: mine.filter((s) => s.kind === "act"),
    pins: pins.filter((p) => at(p, w)),
  };
}

/** สิ่งที่ติดไว้เป็นคำ เสร็จ ท่า การกระทำ ใช้เรียกฉากที่ยังไม่ได้ตั้งชื่อ */
export const labelWords = ({ pose, acts, pins }: Labels, say: (pose: string) => string) =>
  [...pins.map(pinName), ...(pose ? [say(pose.name)] : []), ...acts.map((a) => a.name)].join(" ");

/** แก้หนึ่งอย่าง · label ชื่อในปุ่มเลิกทำ good บอกเมื่อลงไฟล์แล้ว detail อ่านหลังแก้ · adds ติดเพิ่ม ไม่ใช่เอาออก */
export type Plan = {
  label: string;
  good: string;
  adds: boolean;
  to: (now: TagBody) => TagBody;
  detail?: () => string | null;
};
type Maker = {
  has: Labels;
  w: Where;
  cast: string[];
  newId: () => string;
  /** ชื่อท่าที่ผู้ใช้ตั้งเอง */
  say: (pose: string) => string;
};
/** ปลายสองข้างรู้เวลาอยู่แล้ว ไม่ต้องถามตารางเฟรม */
const clockOf =
  (w: Where): Clock =>
  (f) =>
    f === w.frames[0] ? w.from : w.to;
const rangeOf = (w: Where) => ({ a: w.frames[0], b: w.frames[1] + 1 });

const off = (s: TagSpan, said: string): Plan => ({
  label: `เอา ${said} ออก`,
  good: `เอา ${said} ออกแล้ว`,
  adds: false,
  to: (b) => dropSpan(b, s.id),
});
const put = ({ w, cast, newId }: Maker, kind: TagSpan["kind"], name: string, said: string): Plan => {
  let hits: Hit[] = [];
  return {
    label: `ติด ${said}`,
    good: `ติด ${said} แล้ว`,
    adds: true,
    to: (b) => {
      const got = addSpan(b, { id: newId(), kind, name, cast, r: rangeOf(w), clock: clockOf(w) }, newId);
      ({ hits } = got);
      return got.body;
    },
    detail: () => hitText(hits),
  };
};
const rename = (s: TagSpan, name: string, said: string): Plan => ({
  label: `เปลี่ยนเป็น ${said}`,
  good: `เปลี่ยนเป็น ${said} แล้ว`,
  adds: true,
  to: (b) => patchSpan(b, s.id, { name }),
});

/** ท่าเดียวต่อช่วง กดท่าเดิมเอาออก กดท่าอื่นเปลี่ยน */
export function posePlan(m: Maker, name: string): Plan {
  const { pose } = m.has;
  if (!pose) return put(m, "pose", name, m.say(name));
  return mainPose(pose.name) === name ? off(pose, m.say(pose.name)) : rename(pose, name, m.say(name));
}
/** แบบย่อยหรือชนิดของท่าที่ติดไว้ กดซ้ำเอาออก */
export function partPlan(m: Maker, part: "form" | "kind", word: string): Plan | null {
  const { pose } = m.has;
  if (!pose) return null;
  const p = partsOf(pose.name),
    next = { ...p, [part]: p[part] === word ? undefined : word },
    name = poseOf(p.main, next.form, next.kind);
  return rename(pose, name, m.say(name));
}
/** ติดได้หลายอย่าง กดซ้ำเอาออก */
export function actPlan(m: Maker, name: string): Plan {
  const old = m.has.acts.find((s) => s.name === name);
  return old ? off(old, name) : put(m, "act", name, name);
}
/** pins ที่ปักไว้แล้วตรงนั้น กดแบบเดิมเอาออก · end null คือเวลาเดียว */
export function pinPlan(
  pins: readonly TagPin[],
  pin: { who: PinWho; how: PinHow | null; at: number; frame: number; end: number | null },
  id: string,
): Plan {
  const said = pinName(pin),
    old = pins.find((p) => pinName(p) === said);
  if (old) return { label: `เอา${said}ออก`, good: `เอา${said}ออกแล้ว`, adds: false, to: (b) => dropPin(b, old.id) };
  return { label: `ปัก${said}`, good: `เก็บ${said}แล้ว`, adds: true, to: (b) => addPin(b, pin, id) };
}

/** เอาทุกอย่างที่ติดกับช่วงนี้ออก */
export const clearLabels = (b: TagBody, w: Where): TagBody => ({
  ...b,
  spans: b.spans.filter((s) => !on(s, w)),
  pins: b.pins.filter((p) => !at(p, w)),
});

/** ขอบของฉากเลื่อน ที่ติดไว้เลื่อนตาม · ไม่มีอะไรติดอยู่คืนก้อนเดิม */
export function moveLabels(b: TagBody, from: Where, to: Where, newId: () => string): TagBody {
  const { pose, acts, pins } = labelsOn(b, from);
  if (!pose && !acts.length && !pins.length) return b;
  const r = rangeOf(to),
    clock = clockOf(to),
    room = pose ? clearFor(b.spans, { r, keep: pose.id, clock, newId }).spans : b.spans,
    mine = new Set([pose, ...acts].map((s) => s?.id));
  return {
    ...b,
    spans: room
      .map((s) => (mine.has(s.id) ? { ...fitSpan(s, r, clock), from: to.from, to: to.to } : s))
      .sort((x, y) => x.frames[0] - y.frames[0] || x.frames[1] - y.frames[1]),
    pins: b.pins
      .map((p) => (pins.includes(p) ? { ...p, at: to.from, frame: to.frames[0], end: to.to } : p))
      .sort((x, y) => x.at - y.at),
  };
}
