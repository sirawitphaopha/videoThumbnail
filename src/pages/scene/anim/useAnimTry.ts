/* ภาพที่ลองทำไว้เล่นบนจอ (anim_try · BUGS ข้อ 1113) · ภาพที่เห็นคือไฟล์จริงเสมอ
   รอมือหยุดก่อนค่อยขอ คำตอบของค่าเก่าทิ้งเสมอ ภาพเดิมอยู่บนจอจนภาพใหม่โหลดเสร็จ จึงไม่เห็นช่องว่าง */
import { useEffect, useRef, useState } from "react";
import { thumbUrl } from "../../../lib/api";
import { animApi, type AnimSpec, type AnimTry } from "../../../lib/api/anim";

/** spec คือค่าที่ภาพนี้ทำจาก ไม่ใช่ค่าที่ตั้งอยู่ตอนนี้ · sample ขอตัวอย่างกี่วินาที · w h วัดจากไฟล์จริง */
export type Shown = { got: AnimTry; spec: AnimSpec; sample: number; src: string; w: number; h: number };
type State = {
  shown: Shown | null;
  error: string | null;
  /** ค่าที่ได้คำตอบแล้ว ไม่ตรงกับที่ตั้งอยู่คือกำลังทำ */
  done: string | null;
};
/** owner เลขของหน้าต่างที่ทำไฟล์นี้ ไฟล์อยู่จนกว่าจะสั่งทิ้งเลขนั้น */
type Past = { path: string; key: string; shown: Shown; owner: string };
/** ภาพของหน้าต่างที่เพิ่งปิด เปิดช่วงเดิมค่าเดิมอีกครั้งได้ภาพทันที (BUGS ข้อ 1356) */
let kept: Past | null = null;
/** Rust เก็บไฟล์ลองของหน้าต่างไว้เท่านี้ (KEEP ใน anim/desk.rs) กลับไปค่าที่เพิ่งดูจึงไม่ต้องทำใหม่ */
const PAST = 3;
const drop = (id: string) => void animApi.stop(id).catch(() => {});

const HOLD_MS = 260;
const EMPTY: State = { shown: null, error: null, done: null };

/** โหลดให้เสร็จก่อนสลับ */
async function loaded(src: string) {
  const im = new Image();
  im.src = src;
  await im.decode();
  return { src, w: im.naturalWidth, h: im.naturalHeight };
}

/** spec เป็น null คือยังทำไม่ได้ ไม่ขอ · sample ลองกี่วินาที */
export function useAnimTry(path: string, spec: AnimSpec | null, sample: number, id: string) {
  const [state, setState] = useState(EMPTY),
    [again, setAgain] = useState(0),
    turn = useRef(0),
    past = useRef<Past[]>([]),
    key = spec && JSON.stringify([spec, sample, again]);
  useEffect(() => {
    const mine = ++turn.current,
      live = () => turn.current === mine;
    if (!spec || !key) return;
    const put = (p: Past) => {
        if (!live()) return;
        // ล่าสุดอยู่ท้าย
        past.current = [...past.current.filter((x) => x.key !== p.key), p];
        setState({ shown: p.shown, error: null, done: key });
      },
      known = [...past.current, kept].find((p) => p?.path === path && p.key === key);
    if (known) {
      // ค่าที่กำลังทำค้างอยู่ไม่มีใครรอแล้ว คำตอบของมันทิ้งเพราะ turn เปลี่ยน
      queueMicrotask(() => put(known));
      return;
    }
    const wait = window.setTimeout(
      () =>
        void animApi
          .try(path, spec, sample, id)
          .then(async (got) => {
            const image = await loaded(thumbUrl(got.file) ?? "");
            // ไฟล์เก่าสุดถูกลบไปพร้อมกับไฟล์นี้มา
            const own = past.current.filter((p) => p.owner === id);
            if (own.length >= PAST) past.current = past.current.filter((p) => p !== own[0]);
            put({ path, key, shown: { got, spec, sample, ...image }, owner: id });
          })
          .catch((e: unknown) => {
            if (live()) setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e), done: key }));
          }),
      state.done === null ? 0 : HOLD_MS,
    );
    return () => window.clearTimeout(wait);
    // key คือเนื้อของ spec ก้อนใหม่ที่เนื้อเท่าเดิมไม่ต้องทำใหม่
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // ปิดหน้าต่างแล้วหยุดงานที่ทำค้าง คำตอบที่ตามมาไม่มีใครรับ · เก็บภาพล่าสุดไว้หนึ่งภาพ ของก่อนหน้านั้นทิ้ง
  useEffect(
    () => () => {
      turn.current++;
      const last = past.current.at(-1);
      if (last && kept && kept.owner !== last.owner) drop(kept.owner);
      if (last) kept = last;
      if (last?.owner !== id) drop(id);
    },
    [id],
  );
  const busy = !!key && state.done !== key;
  return { shown: state.shown, error: busy ? null : state.error, busy, again: () => setAgain((n) => n + 1) };
}
export type AnimTrial = ReturnType<typeof useAnimTry>;
