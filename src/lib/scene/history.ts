/* เลิกทำของหน้าฉาก ย้อนได้หลายขั้น (BUGS ข้อ 1112) · อยู่ระดับไฟล์ ไปหน้าอื่นแล้วกลับมายังย้อนได้ */
import { useSyncExternalStore } from "react";

/** label บอกว่าย้อนอะไร · back ทำไม่สำเร็จแล้วขั้นนั้นยังอยู่ กดใหม่ได้ */
export type Step = { label: string; back: () => Promise<unknown> };

const LIMIT = 60;
let steps: readonly Step[] = [],
  busy = false;
const subs = new Set<() => void>();
const put = (next: readonly Step[]) => {
  steps = next;
  subs.forEach((f) => f());
};

export const remember = (s: Step) => put([...steps, s].slice(-LIMIT));

/** เปลี่ยนเรื่องแล้วลืมทุกขั้น ไม่ย้อนไปแก้ฉากของเรื่องที่ไม่ได้อยู่บนจอ */
export const forget = () => {
  if (steps.length) put([]);
};

/** ย้อนขั้นล่าสุด คืนขั้นที่ย้อน · ไม่มีอะไรให้ย้อนหรือกำลังย้อนอยู่คืน null */
export async function undoLast(): Promise<Step | null> {
  const last = steps.at(-1);
  if (!last || busy) return null;
  busy = true;
  try {
    await last.back();
    put(steps.filter((s) => s !== last));
    return last;
  } finally {
    busy = false;
  }
}

const now = () => steps;
export const useSteps = () =>
  useSyncExternalStore((f) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  }, now);
