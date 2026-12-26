/* ภาพเฟรมหนึ่งของหนัง ใช้เป็นหน้าปกของช่วงท่า การ์ดท่า และเส้นเวลา (BUGS ข้อ 1232) · ทำเมื่อเห็นบนจอ ทีละสองภาพ
   ช่วงมีหลักหมื่นและลากแก้ได้ตลอด จึงไม่เก็บลงดิสก์ จำไว้แค่ที่เพิ่งดู · อ่านไฟล์หนังอย่างเดียว */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { vidApi } from "../api";

export type Face = { path: string; at: number };
const HIGH = 216,
  LANES = 2,
  KEEP = 500;
const keyOf = ({ path, at }: Face) => `${path}|${Math.round(at * 1000)}`;

const got = new Map<string, string | null>(),
  queue: Face[] = [],
  subs = new Set<() => void>();
let busy = 0;

async function shoot(f: Face) {
  try {
    const [url] = await vidApi.frames(f.path, Math.max(0, f.at - 0.0005), 1, HIGH);
    got.set(keyOf(f), url ?? null);
  } catch {
    // ถอดไม่ได้ขึ้นไอคอนแทน เปิดโปรแกรมใหม่จึงลองอีก
    got.set(keyOf(f), null);
  }
  for (const k of got.keys()) {
    if (got.size <= KEEP) break;
    got.delete(k);
  }
}
function pump() {
  while (busy < LANES && queue.length) {
    const f = queue.shift()!;
    if (got.has(keyOf(f))) continue;
    busy++;
    void shoot(f).finally(() => {
      busy--;
      subs.forEach((s) => s());
      pump();
    });
  }
}
const drop = (key: string) => {
  const i = queue.findIndex((f) => keyOf(f) === key);
  if (i >= 0) queue.splice(i, 1);
};

const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** url ภาพ · null ถอดไม่ได้หรือไม่มีให้ถอด · undefined กำลังทำ · ref ผูกกับกล่องภาพ เลื่อนพ้นจอก่อนถึงคิวแล้วไม่ทำ */
export function useFace(face: Face | null) {
  const key = face ? keyOf(face) : "",
    url = useSyncExternalStore(sub, () => (key ? got.get(key) : null)),
    ref = useRef<HTMLSpanElement>(null),
    [path, at] = [face?.path, face?.at];
  useEffect(() => {
    const el = ref.current;
    if (!el || path === undefined || at === undefined || got.has(key)) return;
    const io = new IntersectionObserver(
      ([e]) => {
        drop(key);
        if (!e?.isIntersecting) return;
        queue.push({ path, at });
        pump();
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      drop(key);
    };
  }, [key, path, at]);
  return { ref, url };
}

/** ภาพที่โหลดไม่ขึ้นนับเป็นไม่มีภาพ */
export function useShown(url: string | null | undefined) {
  const [bad, setBad] = useState<string | null>(null);
  return { url: url === bad ? null : url, onError: () => setBad(url ?? null) };
}
