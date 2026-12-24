/* ถาม Rust ทีละเรื่องในคิว เช่นค่าขัดกันไหม แบ่งท่อนได้ไหม (BUGS ข้อ 1069 · แผน encode ชั้น 5.1)
   แต่ละครั้ง Rust อ่านไฟล์ใหม่ จึงทำทีละสองเรื่อง จำคำตอบไว้จนกว่าค่าของเรื่องนั้นเปลี่ยน และดูให้ไม่เกิน 60 เรื่อง
   เรื่องที่เกินนั้นไม่ได้ข้าม Rust ไล่ครบทุกเรื่องอีกครั้งตอนกดเริ่ม */
import { useEffect, useSyncExternalStore } from "react";
import type { EncodeItem, EncodeJob } from "../api";

export const ASK_MAX = 60;
const AT_ONCE = 2;
/** รอมือหยุดก่อน ลากแถบ crf ไม่ถามทุกจังหวะ */
const WAIT_MS = 350;

export type Answers<T> = {
  /** undefined คือยังไม่ได้คำตอบ */
  of: (it: EncodeItem) => T | undefined;
  left: number;
};

/** ask ต้องไม่ล้ม ถามไม่สำเร็จให้คืนค่าที่แปลว่าไม่รู้ */
export function itemAsker<T>(ask: (job: EncodeJob) => Promise<T>) {
  let found: Record<string, { key: string; got: T }> = {};
  let line: { id: string; key: string; job: EncodeJob }[] = [];
  let busy = 0;
  const subs = new Set<() => void>();
  const subscribe = (cb: () => void) => {
    subs.add(cb);
    return () => {
      subs.delete(cb);
    };
  };

  function pump() {
    while (busy < AT_ONCE && line.length) {
      const { id, key, job } = line.shift()!;
      busy++;
      void ask(job).then((got) => {
        found = { ...found, [id]: { key, got } };
        busy--;
        subs.forEach((f) => f());
        pump();
      });
    }
  }

  /** items เรียงตามที่อยากรู้ก่อน · keyOf คือทุกอย่างที่เปลี่ยนแล้วคำตอบเปลี่ยน */
  function useAnswers(items: EncodeItem[], keyOf: (it: EncodeItem) => string): Answers<T> {
    const now = useSyncExternalStore(subscribe, () => found);
    const want = items.filter((it) => it.source && !it.bad).slice(0, ASK_MAX),
      stale = want.filter((it) => now[it.id]?.key !== keyOf(it));
    const sign = stale.map((it) => it.id + keyOf(it)).join("\n");
    useEffect(() => {
      if (!sign) return;
      const t = window.setTimeout(() => {
        line = stale.map((it) => ({ id: it.id, key: keyOf(it), job: it.job }));
        pump();
      }, WAIT_MS);
      return () => window.clearTimeout(t);
      // sign คือเนื้อของ stale ทั้งหมด รายการชิ้นใหม่ที่เนื้อเท่าเดิมไม่ต้องถามใหม่
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sign]);
    return {
      // คำตอบของค่าเดิมยังแสดงไว้จนได้คำตอบใหม่ รายการไม่กระพริบหายระหว่างลากแถบ
      of: (it) => now[it.id]?.got,
      left: stale.length,
    };
  }
  /** คำตอบของเรื่องเดียวที่มีคนถามไว้แล้ว เรื่องอื่นเปลี่ยนไม่วาดใหม่ */
  const useAnswer = (id: string) => useSyncExternalStore(subscribe, () => found[id]?.got);
  return { useAnswers, useAnswer };
}
