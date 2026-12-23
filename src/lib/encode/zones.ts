/* ช่วงเวลาที่ตั้งคุณภาพแยก (BUGS ข้อ 1075 · รายงานข้อ 8.1.1) · ในหน้าต่างเก็บเป็นข้อความที่พิมพ์ ถูกทุกแถวแล้วจึงเป็นวินาทีส่งเข้างาน */
import type { EncodeZone } from "../api";

export type ZoneDraft = { id: number; from: string; to: string; mode: EncodeZone["mode"]; value: string };

/** นาที:วินาที.มิลลิวินาที นาทีเกินหกสิบได้ · มีชั่วโมงนำหน้าก็อ่านได้ */
export function readClock(text: string): number | null {
  const m = /^(?:(\d+):)?(\d+):([0-5]?\d(?:\.\d{1,3})?)$/.exec(text.trim());
  if (!m) return null;
  const [, h, min, sec] = m;
  if (h !== undefined && Number(min) > 59) return null;
  return +(Number(h ?? 0) * 3600 + Number(min) * 60 + Number(sec)).toFixed(3);
}
export function clockText(seconds: number): string {
  const ms = Math.round(Math.max(0, seconds) * 1000),
    min = Math.floor(ms / 60000);
  return `${String(min).padStart(2, "0")}:${((ms % 60000) / 1000).toFixed(3).padStart(6, "0")}`;
}

export const draftZones = (zones: EncodeZone[] | undefined): ZoneDraft[] =>
  (zones ?? []).map((z, id) => ({
    id,
    from: clockText(z.from),
    to: clockText(z.to),
    mode: z.mode,
    value: String(z.value),
  }));
export const zonesOf = (list: ZoneDraft[]): EncodeZone[] =>
  list.map((z) => ({ from: readClock(z.from) ?? 0, to: readClock(z.to) ?? 0, mode: z.mode, value: Number(z.value) }));

/** ช่วงใหม่ ใช้บิตครึ่งหนึ่ง · ช่วงแรกเป็นสิบเปอร์เซ็นต์ท้ายเรื่องซึ่งมักเป็นเครดิต ช่วงต่อไปลงที่ว่างที่กว้างที่สุด ไม่เหลือที่ว่างได้ null */
export function nextZone(list: ZoneDraft[], duration: number): ZoneDraft | null {
  const taken = list
    .map((z) => [readClock(z.from) ?? 0, readClock(z.to) ?? 0] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let gap: readonly [number, number] = [0, 0],
    at = 0;
  for (const [a, b] of [...taken, [duration, duration] as const]) {
    if (a - at > gap[1] - gap[0]) gap = [at, a];
    at = Math.max(at, b);
  }
  if (gap[1] - gap[0] < 0.001) return null;
  return {
    id: Math.max(-1, ...list.map((z) => z.id)) + 1,
    from: clockText(list.length ? gap[0] : duration * 0.9),
    to: clockText(gap[1]),
    mode: "bitrate",
    value: "0.5",
  };
}

/** QP เป็นเลขชุดเดียวกับ crf ทั้ง 8 และ 10 บิต ทศนิยม x264 ไม่ยอมเริ่ม ตรงกับ problems_zones.rs */
const RANGE = { qp: { min: 0, max: 51 }, bitrate: { min: 0.01, max: 100 } };
/** แถวนี้ใช้ไม่ได้เพราะอะไร ชี้ช่องที่ต้องแก้ด้วย */
export function zoneWrong(
  list: ZoneDraft[],
  at: number,
  duration: number,
): { part: "from" | "to" | "value"; text: string } | null {
  const z = list[at];
  if (!z) return null;
  const from = readClock(z.from),
    to = readClock(z.to),
    value = Number(z.value),
    { min, max } = RANGE[z.mode];
  if (from === null) return { part: "from", text: "ใส่เวลาแบบ นาที:วินาที เช่น 01:30.500" };
  if (to === null) return { part: "to", text: "ใส่เวลาแบบ นาที:วินาที เช่น 01:30.500" };
  if (to <= from) return { part: "to", text: "เวลาจบต้องอยู่หลังเวลาเริ่ม" };
  // เวลาที่แสดงปัดเป็นมิลลิวินาที เท่ากับจบเรื่องพอดีต้องไม่นับว่าเกิน
  if (to > duration + 0.001) return { part: "to", text: `เรื่องนี้จบที่ ${clockText(duration)}` };
  if (z.value.trim() === "" || Number.isNaN(value) || value < min || value > max)
    return { part: "value", text: `รับตั้งแต่ ${min} ถึง ${max}` };
  if (z.mode === "qp" && !Number.isInteger(value)) return { part: "value", text: "ใส่ได้เฉพาะเลขจำนวนเต็ม" };
  const hit = list.findIndex((o, i) => {
    const [a, b] = [readClock(o.from), readClock(o.to)];
    return i < at && a !== null && b !== null && a < to && b > from;
  });
  return hit < 0 ? null : { part: "from", text: `ทับกับช่วงที่ ${hit + 1}` };
}
