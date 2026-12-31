/* หมุดฉากเสร็จ (BUGS ข้อ 1230 · แผนขั้น 4 ข้อ 1.64 1.72 1.81 1.87) · ฟังก์ชันล้วน เวลาเป็นวินาทีในไฟล์
   หมุดคือเวลาเดียว หรือทั้งช่วงถ้ามีจุดจบ (ข้อ 1372) ตอนดูเริ่มก่อนหมุดสามสิบวินาที จบตรงที่ตั้งไว้ ยังไม่ตั้งจบหลังหมุดไม่นาน */
import type { PinHow, PinWho, TagBody, TagPin } from "../api";

/** ดูก่อนถึงหมุดเท่านี้ (BUGS ข้อ 1466) · LEAD ใน src-tauri/src/filmtag/body.rs ยอมรับจุดจบถอยได้ถึง 60 ของที่ตั้งไว้ก่อนเปลี่ยนจึงไม่หาย */
export const LEAD_SEC = 30;
/** จบหลังหมุดเท่านี้ถ้ายังไม่ตั้งจุดจบ (แคลร์ตั้ง) */
export const TAIL_SEC = 15;
/** หมุดชนิดเดียวกันใกล้กว่านี้คือกดซ้ำ */
const SAME_SEC = 2;

export const PIN_WHO: { value: PinWho; name: string; means: string }[] = [
  { value: "male", name: "ผู้ชาย", means: "ผู้ชายเสร็จ เลือกได้ว่าเสร็จที่ไหน" },
  { value: "female", name: "ผู้หญิง", means: "ผู้หญิงเสร็จ" },
  { value: "swallow", name: "กลืนน้ำ", means: "ตอนกลืนน้ำ" },
];
export const PIN_HOW: { value: PinHow; name: string }[] = [
  { value: "inside", name: "ข้างใน" },
  { value: "face", name: "หน้า" },
  { value: "mouth", name: "ปาก" },
  { value: "body", name: "ตัว" },
  { value: "many", name: "หลายคน" },
];

/** ผู้ชายเสร็จหน้า · ไม่มีคำว่าที่ (BUGS ข้อ 1477) */
export function pinName({ who, how }: Pick<TagPin, "who" | "how">): string {
  if (who === "swallow") return "กลืนน้ำ";
  if (who === "female") return "ผู้หญิงเสร็จ";
  const at = PIN_HOW.find((h) => h.value === how);
  return !at ? "ผู้ชายเสร็จ" : at.value === "many" ? "ผู้ชายเสร็จหลายคน" : `ผู้ชายเสร็จ${at.name}`;
}

/** ช่วงที่เล่นตอนดูหมุดนี้ */
export function pinRange({ at, end }: Pick<TagPin, "at" | "end">, length: number): { from: number; to: number } {
  const last = length > 0 ? length : Infinity;
  // จุดจบที่ตั้งไว้นานแล้วอาจอยู่ก่อนหมุด นับถอยจากจุดที่มาก่อน
  return { from: Math.max(0, Math.min(at, end ?? at) - LEAD_SEC), to: Math.min(last, end ?? at + TAIL_SEC) };
}

export type NewPin = Pick<TagPin, "who" | "how" | "at" | "frame"> & {
  /** ปักทั้งช่วง ช่วงจบตรงนี้ */
  end?: number | null;
};
/** กดซ้ำที่เดิมไม่ได้หมุดซ้อน คืนก้อนเดิม · กดซ้ำด้วยช่วง หมุดเดิมกลายเป็นช่วงนั้น */
export function addPin(body: TagBody, { end = null, ...pin }: NewPin, id: string): TagBody {
  const twice = body.pins.find((p) => p.who === pin.who && p.how === pin.how && Math.abs(p.at - pin.at) < SAME_SEC);
  if (twice) return end === null ? body : patchPin(body, twice.id, { at: pin.at, frame: pin.frame, end });
  const pins = [...body.pins, { ...pin, how: pin.who === "male" ? pin.how : null, id, end, liked: false }];
  return { ...body, pins: pins.sort((a, b) => a.at - b.at) };
}

export const patchPin = (body: TagBody, id: string, patch: Partial<Omit<TagPin, "id">>): TagBody => ({
  ...body,
  pins: body.pins.map((p) => (p.id === id ? { ...p, ...patch } : p)).sort((a, b) => a.at - b.at),
});
export const dropPin = (body: TagBody, id: string): TagBody => ({
  ...body,
  pins: body.pins.filter((p) => p.id !== id),
});

/** ตั้งจุดจบที่เวลานี้ไม่ได้เพราะอะไร */
export function endWhy(pin: Pick<TagPin, "at">, t: number): string | null {
  return t > Math.max(0, pin.at - LEAD_SEC) + 1 ? null : "จุดจบต้องอยู่หลังจุดที่เริ่มดู";
}
