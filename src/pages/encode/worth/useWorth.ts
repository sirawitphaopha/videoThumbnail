/* ค่ากับงานของหน้าต่างหาเรื่องที่คุ้ม (แผน encode ชั้น 4.3) · คลังเดียวต่อครั้ง สลับคลังแล้วที่ติ๊กไว้ของอีกคลังหายไปด้วย จึงใส่คิวปนกันไม่ได้
   ถามใหม่ทุกครั้งที่เปิดหรือสลับ Rust คิดจากข้อมูลที่อ่านไว้แล้ว ได้คำตอบในไม่กี่สิบมิลลิวินาที */
import { useCallback, useEffect, useState } from "react";
import type { QueueProblem } from "../../../lib/api";
import { aimApi, type Worth, type WorthRow } from "../../../lib/api/aim";
import { problemOf } from "../../../lib/encode/problem";
import { fileOf, pathKey, queuedPaths } from "../../../lib/encode/worth";
import type { EncodePg } from "../useEncodePage";

type View = { state: "load" } | { state: "done"; worth: Worth } | { state: "fail"; problem: QueueProblem };
const LOAD: View = { state: "load" };
const NONE: ReadonlySet<string> = new Set();
const NO_ROWS: WorthRow[] = [];

export function useWorth({ items, acts }: Pick<EncodePg, "items" | "acts">) {
  const [adult, setAdult] = useState(false),
    [view, setView] = useState<View>(LOAD),
    [picked, setPicked] = useState(NONE),
    [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    // โหมดพัฒนาของ React สั่งซ้ำสองรอบ รอหนึ่งจังหวะ รอบแรกถูกยกเลิกก่อนถึง Rust
    const timer = window.setTimeout(() => {
      aimApi.worth(adult).then(
        (worth) => live && setView({ state: "done", worth }),
        (e: unknown) => live && setView({ state: "fail", problem: problemOf(e, "อ่านคลังไม่ได้") }),
      );
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [adult, tries]);

  const rows = view.state === "done" ? view.worth.rows : NO_ROWS,
    queued = queuedPaths(items),
    // เรื่องที่ติ๊กไว้แล้วเข้าคิวทางอื่นระหว่างเปิดหน้าต่าง ไม่ส่งซ้ำ
    chosen = rows.filter((r) => picked.has(r.movie) && !queued.has(pathKey(r.path)));
  const tick = useCallback(
    (movie: string) =>
      setPicked((was) => {
        const next = new Set(was);
        if (!next.delete(movie)) next.add(movie);
        return next;
      }),
    [],
  );
  const restart = (to: boolean) => {
    setView(LOAD);
    setPicked(NONE);
    setAdult(to);
  };
  return {
    adult,
    view,
    rows,
    queued,
    picked,
    chosen,
    tick,
    clear: () => setPicked(NONE),
    choose: (to: boolean) => {
      if (to !== adult) restart(to);
    },
    retry: () => {
      restart(adult);
      setTries((n) => n + 1);
    },
    busy: acts.busy === "add",
    /** ใส่ไม่สำเร็จ ที่ติ๊กไว้ยังอยู่ กดใหม่ได้เลย */
    add: async () => {
      if (await acts.add(chosen.map(fileOf))) setPicked(NONE);
    },
  };
}
export type WorthPg = ReturnType<typeof useWorth>;
