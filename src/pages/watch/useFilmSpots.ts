/* ทุกอย่างที่เก็บไว้ของเรื่องที่เปิดอยู่ ฉาก ท่า และเสร็จ รวมช่วงเดียวกันเป็นหนึ่ง (BUGS ข้อ 1469 1470)
   useSceneJump ปุ่มไปฉากถัดไปกับก่อนหน้า ไปทีละช่วงที่เก็บไว้ · ยังไม่ได้เก็บอะไร ไปตามจุดที่ภาพในหนังเปลี่ยน */
import { useMemo } from "react";
import type { SavedScene } from "../../lib/api";
import { useFilmTags } from "../../lib/filmTags";
import { usePoseBook } from "../../lib/poses/poseBook";
import { scenesOf, sceneStep } from "../../lib/sceneJob";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec, firstMs, pickRange, setWatch, type WatchSt } from "../../lib/watchJob";
import { groupsOf, spotsOf, stepGroup } from "./quickCalc";
import type { SceneKeep } from "./useSceneKeep";
import type { WatchCtx } from "./useWatch";

const NONE: SavedScene[] = [],
  /** เผื่อเศษมิลลิวินาทีตรงรอยต่อเฟรม */
  SLIP_MS = 2;

/** เลือกช่วงบนเส้นเวลาค้างไว้ (BUGS ข้อ 1467) · จุดเวลาเดียวไม่มีช่วงให้เลือก เลิกเลือกช่วงเดิม */
export function pickMs(fr: Framerate | null, from: number, to?: number) {
  if (fr && to !== undefined && to > from) pickRange({ a: fr.frameAt(from + SLIP_MS), b: fr.frameAt(to - SLIP_MS) });
  else setWatch({ picked: null });
}

export function useFilmSpots(w: Pick<WatchSt, "movie" | "id">, scenes: SavedScene[] | null) {
  const { tags } = useFilmTags(w.movie ?? "", w.id),
    { label } = usePoseBook();
  return useMemo(() => {
    const spots = spotsOf({ scenes: scenes ?? NONE, spans: tags?.spans ?? [], pins: tags?.pins ?? [] }, label);
    return { spots, groups: groupsOf(spots) };
  }, [tags, scenes, label]);
}

export function useSceneJump(
  pg: WatchCtx,
  scenes: SavedScene[] | null,
  { say, hush }: Pick<SceneKeep, "say" | "hush">,
) {
  const { w, fr, frame } = pg,
    { groups } = useFilmSpots(w, scenes);
  const jump = (dir: 1 | -1) => {
    if (!w.table || !fr) return;
    if (!groups.length) {
      const n = sceneStep(scenesOf(w.table).list, frame, dir);
      if (n !== null) pg.seekFrame(n);
      return;
    }
    const to = stepGroup(groups, fileSec(w.table, fr.timeAt(frame)), dir);
    if (!to) return say({ kind: "info", text: dir > 0 ? "ไม่มีฉากที่เก็บไว้ถัดจากนี้แล้ว" : "ไม่มีฉากที่เก็บไว้ก่อนหน้านี้แล้ว" });
    const [from, end] = [firstMs(w.table, to.from), firstMs(w.table, to.to)];
    hush();
    pickMs(fr, from, end);
    pg.seekMs(from);
  };
  return { jump, saved: groups.length };
}
