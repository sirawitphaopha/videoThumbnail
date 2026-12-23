/* ภาพที่ลองทำไว้เล่นบนจอ (anim_try · BUGS ข้อ 1113) · ภาพที่เห็นคือไฟล์จริงเสมอ
   รอมือหยุดก่อนค่อยขอ คำตอบของค่าเก่าทิ้งเสมอ ภาพเดิมอยู่บนจอจนภาพใหม่โหลดเสร็จ จึงไม่เห็นช่องว่าง */
import { useEffect, useRef, useState } from "react";
import { thumbUrl } from "../../../lib/api";
import { animApi, type AnimSpec, type AnimTry } from "../../../lib/api/anim";

/** spec คือค่าที่ภาพนี้ทำจาก ไม่ใช่ค่าที่ตั้งอยู่ตอนนี้ · w h วัดจากไฟล์จริง */
export type Shown = { got: AnimTry; spec: AnimSpec; src: string; w: number; h: number };
type State = {
  shown: Shown | null;
  error: string | null;
  /** ค่าที่ได้คำตอบแล้ว ไม่ตรงกับที่ตั้งอยู่คือกำลังทำ */
  done: string | null;
};
const HOLD_MS = 260;
const EMPTY: State = { shown: null, error: null, done: null };

/** โหลดให้เสร็จก่อนสลับ */
async function loaded(src: string) {
  const im = new Image();
  im.src = src;
  await im.decode();
  return { src, w: im.naturalWidth, h: im.naturalHeight };
}

/** spec เป็น null คือยังทำไม่ได้ ไม่ขอ */
export function useAnimTry(path: string, spec: AnimSpec | null, id: string) {
  const [state, setState] = useState(EMPTY),
    [again, setAgain] = useState(0),
    turn = useRef(0),
    key = spec && JSON.stringify([spec, again]);
  useEffect(() => {
    const mine = ++turn.current,
      live = () => turn.current === mine;
    if (!spec) return;
    const wait = window.setTimeout(
      () =>
        void animApi
          .try(path, spec, id)
          .then(async (got) => {
            const image = await loaded(thumbUrl(got.file) ?? "");
            if (live()) setState({ shown: { got, spec, ...image }, error: null, done: key });
          })
          .catch((e: unknown) => {
            if (live()) setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e), done: key }));
          }),
      state.done === null ? 0 : HOLD_MS,
    );
    return () => window.clearTimeout(wait);
    // key คือเนื้อของ spec ก้อนใหม่ที่เนื้อเท่าเดิมไม่ต้องทำใหม่
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // ปิดหน้าต่างแล้วหยุดงานที่ทำค้าง คำตอบที่ตามมาไม่มีใครรับ
  useEffect(
    () => () => {
      turn.current++;
      void animApi.stop(id).catch(() => {});
    },
    [id],
  );
  const busy = !!key && state.done !== key;
  return { shown: state.shown, error: busy ? null : state.error, busy, again: () => setAgain((n) => n + 1) };
}
export type AnimTrial = ReturnType<typeof useAnimTry>;
