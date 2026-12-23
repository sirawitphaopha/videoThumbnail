/* ช่วงที่เส้นซูมแสดง (BUGS ข้อ 1112) · สูตรอยู่ lib/scene/strip.ts
   เก็บนอกสถานะของหน้า ซูมหรือเลื่อนแล้ววาดใหม่เฉพาะเส้นกับแถวซูม ไม่วาดรายชื่อห้าร้อยฉากกับภาพใหญ่ตาม */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { around, inside, NEAREST, slideOf, spanAt, zoomAt, type Frames } from "../../lib/scene/strip";

function makeView() {
  let count = 1,
    now: Frames = { a: 0, b: 1 },
    /** ยังไม่ได้ซูม เห็นทั้งเรื่องแม้จำนวนเฟรมเพิ่งรู้ทีหลัง */
    whole = true;
  const subs = new Set<() => void>();
  const put = (v: Frames) => {
    const next = inside(v, count);
    if (next.a === now.a && next.b === now.b) return;
    now = next;
    subs.forEach((f) => f());
  };
  const move = (next: (v: Frames) => Frames) => {
    whole = false;
    put(next(now));
  };
  return {
    now: () => now,
    slide: () => slideOf(now, count),
    subscribe(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    resize(n: number) {
      count = n;
      put(whole ? { a: 0, b: n } : now);
    },
    set: (v: Frames) => move(() => v),
    /** times มากกว่า 1 คือเห็นกว้างขึ้น เฟรมที่ให้มาอยู่ที่เดิมบนจอ */
    zoom: (frame: number, times: number) => move((v) => zoomAt(v, frame, times, count)),
    /** share สัดส่วนของที่เห็นบนจอ 1 คือเลื่อนไปทั้งจอ */
    pan: (share: number) =>
      move((v) => {
        const by = share * (v.b - v.a);
        return { a: v.a + by, b: v.b + by };
      }),
    centre: (frame: number) => move((v) => ({ a: frame - (v.b - v.a) / 2, b: frame + (v.b - v.a) / 2 })),
    all() {
      whole = true;
      put({ a: 0, b: count });
    },
    fit: (r: Frames) => move(() => around(r, count)),
    single: (frame: number) => move(() => ({ a: frame - NEAREST / 2, b: frame + NEAREST / 2 })),
    slideTo: (value: number, frame: number) =>
      move((v) => {
        const at = frame >= v.a && frame <= v.b ? frame : (v.a + v.b) / 2;
        return zoomAt(v, at, spanAt(value, count) / (v.b - v.a), count);
      }),
  };
}
export type View = ReturnType<typeof makeView>;

export function useView(count: number): View {
  const [view] = useState(makeView);
  useLayoutEffect(() => view.resize(count), [view, count]);
  return view;
}
/** ช่วงที่เห็นตอนนี้ วาดใหม่เมื่อซูมหรือเลื่อน */
export const useViewNow = (view: View) => useSyncExternalStore(view.subscribe, view.now);

/** เล่นหรือเดินเฟรมจนเส้นตำแหน่งพ้นขอบ เส้นซูมเลื่อนตาม · ผู้ใช้เลื่อนหนีไปดูที่อื่นอยู่ หรือลากอยู่ ไม่ดึงกลับ */
export function useFollow(view: View, frame: number, held: boolean) {
  const seen = useRef(frame);
  useEffect(() => {
    const { a, b } = view.now(),
      was = seen.current;
    seen.current = frame;
    if (was === frame || held || !(was >= a && was < b) || (frame >= a && frame < b)) return;
    const wide = b - a,
      from = frame >= b ? frame - wide * 0.1 : frame - wide * 0.9;
    view.set({ a: from, b: from + wide });
  });
}
