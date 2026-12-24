/* ภาพของหนังตรงวินาทีหนึ่ง ขอเมื่อแถวเข้าใกล้จอ ทีละสองภาพ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) */
import { useEffect, useRef, useState } from "react";
import { dupApi, thumbUrl } from "../../../lib/api";

export type Shot = { url: string | null; why: string };
const got = new Map<string, Shot>(),
  line: (() => Promise<void>)[] = [];
let busy = 0;

function pump() {
  while (busy < 2 && line.length) {
    busy++;
    void line.shift()!().finally(() => {
      busy--;
      pump();
    });
  }
}

export function useShot(path: string, at: number, stamp: number) {
  const key = `${path}|${stamp}|${at.toFixed(2)}`,
    ref = useRef<HTMLDivElement>(null),
    [seen, setSeen] = useState<{ key: string; shot: Shot } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || got.has(key)) return;
    let live = true;
    const ask = async () => {
      // เลื่อนผ่านไปแล้วระหว่างรอคิว ไม่ต้องทำ
      if (!live) return;
      const shot = await dupApi.shot(path, at).then(
        (file) => ({ url: thumbUrl(file), why: "" }),
        (e) => ({ url: null, why: String(e) }),
      );
      got.set(key, shot);
      if (live) setSeen({ key, shot });
    };
    const eye = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        eye.disconnect();
        line.push(ask);
        pump();
      },
      { rootMargin: "300px" },
    );
    eye.observe(el);
    return () => {
      live = false;
      eye.disconnect();
    };
  }, [key, path, at]);
  return { ref, shot: got.get(key) ?? (seen?.key === key ? seen.shot : null) };
}
