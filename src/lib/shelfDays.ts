/* คลังหนังผู้ใหญ่แบ่งเป็นช่วงตามวันวางขาย แบบแกลเลอรีรูปในมือถือ (BUGS ข้อ 1024)
   เปิดปิดได้จากแถบตัวกรองกับหน้าตั้งค่า ค่าเดียวกัน เก็บในเครื่องแบบเดียวกับค่าตั้งมุมมองอื่นของจอ (longName.ts) */
import { useSyncExternalStore } from "react";
import { MONTHS } from "./format";

const KEY = "jav-by-day";
const subs = new Set<() => void>();
/** ตั้งต้นเปิด */
let on = localStorage.getItem(KEY) !== "0";

export function setByDay(v: boolean) {
  on = v;
  localStorage.setItem(KEY, v ? "1" : "0");
  subs.forEach((f) => f());
}
export const useByDay = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => on,
  );

/** วันที่แบบ 2021-12-07 · เว็บบอกไม่ครบวันถือว่าไม่มี */
export const dayOf = (date: string | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(date ?? "")?.[0] ?? "";

/** เรียงเป็นช่วงวัน ใหม่ไปเก่า (asc เก่าไปใหม่) ไม่มีวันอยู่ท้ายเสมอ · ในวันเดียวกันคงลำดับเดิมที่ผู้ใช้เลือกเรียงไว้ */
export function orderByDay<T>(list: T[], day: (x: T) => string, asc: boolean): T[] {
  return list
    .map((x) => ({ x, d: day(x) }))
    .sort((a, b) => {
      if (a.d === b.d) return 0;
      if (!a.d || !b.d) return a.d ? -1 : 1;
      return asc === a.d < b.d ? -1 : 1;
    })
    .map(({ x }) => x);
}

export type DayGroup<T> = { day: string; items: T[] };
/** ตัดรายการที่เรียงวันแล้วเป็นช่วง */
export function splitDays<T>(list: T[], day: (x: T) => string): DayGroup<T>[] {
  const out: DayGroup<T>[] = [];
  for (const x of list) {
    const d = day(x),
      last = out.at(-1);
    if (last?.day === d) last.items.push(x);
    else out.push({ day: d, items: [x] });
  }
  return out;
}

const WEEK = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const DAY_MS = 86_400_000;
/** หัวข้อของวัน เช่น อังคาร 7 ธ.ค. 2021 · ปีเป็น ค.ศ. ตรงกับวันวางขายในแผงรายละเอียดและตัวกรองปี */
export function dayLabel(day: string, now = new Date()): string {
  if (!day) return "ยังไม่มีวันวางขาย";
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number),
    at = Date.UTC(y, m - 1, d),
    ago = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - at) / DAY_MS);
  if (ago === 0) return "วันนี้";
  if (ago === 1) return "เมื่อวานนี้";
  return `${WEEK[new Date(at).getUTCDay()]} ${d} ${MONTHS[m - 1]} ${y}`;
}
/** เดือนกับปีของวัน เช่น ธ.ค. 2021 */
export const monthLabel = (day: string) => (day ? `${MONTHS[+day.slice(5, 7) - 1]} ${day.slice(0, 4)}` : "ไม่มีวัน");
