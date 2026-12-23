/* ถาม Rust ว่าค่าของแต่ละเรื่องขัดกันไหม ก่อนกดเริ่ม (venc_check · BUGS ข้อ 1069)
   แต่ละครั้ง Rust อ่านไฟล์ใหม่ จึงทำทีละสองเรื่อง จำผลไว้จนกว่าค่าของเรื่องนั้นเปลี่ยน และดูให้ไม่เกิน 60 เรื่อง
   เรื่องที่เกินนั้นไม่ได้ข้าม Rust ไล่ครบทุกเรื่องอีกครั้งตอนกดเริ่ม */
import { useEffect, useSyncExternalStore } from "react";
import { vencodeApi, type EncodeItem, type EncodeProblem } from "../api";

export const CHECK_MAX = 60;
const AT_ONCE = 2;
/** รอมือหยุดก่อน ลากแถบ crf ไม่ถามทุกจังหวะ */
const WAIT_MS = 350;

type Found = { key: string; list: EncodeProblem[] };
let found: Record<string, Found> = {};
let line: { id: string; key: string; item: EncodeItem }[] = [];
let busy = 0;
const subs = new Set<() => void>();

/** ชื่อไฟล์กับโฟลเดอร์ไม่มีผลกับข้อที่ขัดกัน */
const keyOf = (it: EncodeItem) => {
  const { src, spec, tracks, cut, crop, burn, zones } = it.job;
  return JSON.stringify([src, spec, tracks, cut, crop ?? null, burn ?? null, zones ?? []]);
};

function pump() {
  while (busy < AT_ONCE && line.length) {
    const next = line.shift()!;
    busy++;
    vencodeApi
      .check(next.item.job)
      .then(
        (list) => list ?? [],
        // อ่านไฟล์ไม่ได้ Rust จะบอกเหตุในแถวหรือตอนเริ่มอยู่แล้ว ไม่ขึ้นซ้ำตรงนี้
        () => [],
      )
      .then((list) => {
        found = { ...found, [next.id]: { key: next.key, list } };
        busy--;
        subs.forEach((f) => f());
        pump();
      });
  }
}

const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

export type Checks = { of: (it: EncodeItem) => EncodeProblem[] | null; left: number };
/** items เรื่องที่ยังไม่เริ่ม เรียงตามที่อยากรู้ก่อน */
export function useChecks(items: EncodeItem[]): Checks {
  const now = useSyncExternalStore(subscribe, () => found);
  const want = items.filter((it) => it.source && !it.bad).slice(0, CHECK_MAX),
    stale = want.filter((it) => now[it.id]?.key !== keyOf(it));
  const sign = stale.map((it) => it.id + keyOf(it)).join("\n");
  useEffect(() => {
    if (!sign) return;
    const t = window.setTimeout(() => {
      line = stale.map((it) => ({ id: it.id, key: keyOf(it), item: it }));
      pump();
    }, WAIT_MS);
    return () => window.clearTimeout(t);
    // sign คือเนื้อของ stale ทั้งหมด รายการชิ้นใหม่ที่เนื้อเท่าเดิมไม่ต้องถามใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign]);
  return {
    // ผลของค่าเดิมยังแสดงไว้จนได้ผลใหม่ รายการไม่กระพริบหายระหว่างลากแถบ
    of: (it) => now[it.id]?.list ?? null,
    left: stale.length,
  };
}
