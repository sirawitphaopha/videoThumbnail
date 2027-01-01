/* จอเล่นกับเส้นเวลาใต้แผนที่ภาพ (BUGS ข้อ 1229) · ยืมตัวเล่นของหน้าดูหนังผ่าน useStage แบบเดียวกับหน้าฉาก
   คืนก้อนหน้าตาเดียวกับที่ชิ้นของหน้าฉากรับ (scene/linePg.ts) · ช่วงที่เลือกอยู่ useMarks.ts งานแก้อยู่ useTagEdit.ts (BUGS ข้อ 1230) */
import { useEffect, useMemo, useRef } from "react";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import { poseColor } from "../../lib/tagging/poseColors";
import { changeHere, refitSpans } from "../../lib/tagging/refit";
import type { Spot } from "../../lib/tagging/spot";
import type { TagBody } from "../../lib/api";
import { fileSec, firstMs, watchOpen } from "../../lib/watchJob";
import type { PlayPg, StagePg, WholePg } from "../scene/linePg";
import { has } from "../scene/sceneCalc";
import { useStage } from "../scene/useStage";
import { useFollow, useView } from "../scene/useView";
import { getSpeed, setSpeed } from "../watch/speed";
import type { Marks } from "./useMarks";
import { usePlayRange } from "./usePlayRange";
import type { Saves } from "./useSaves";
import { useTagEdit } from "./useTagEdit";

/** หนังที่เปิดในหน้านี้ movie เลขเรื่องบนชั้น */
export type OpenFilm = { path: string; movie: string | null; title: string };

/** เปิดจอเล่นแล้วเส้นเวลาเห็นกว้างเท่านี้ ภาพรวมทั้งเรื่องดูจากแผนที่ */
const NEAR_SEC = 300;

type DockIn = {
  film: OpenFilm;
  active: boolean;
  spot: Spot;
  marks: Marks;
  saves: Saves;
  /** แก้แท็กไม่ได้เพราะอะไร */
  locked: string | null;
  /** นักแสดงของเรื่อง */
  cast: readonly string[];
};
/** ช่วงกับงานแก้ในเลขเฟรมของไฟล์ที่เปิด · at null คือยังไม่มีตารางเฟรม */
function useHere(marks: Marks, saves: Saves, at: ((t: number) => number) | null) {
  const here = useMemo<Marks>(() => {
      const spans = at ? refitSpans(marks.spans, at) : marks.spans;
      if (spans === marks.spans) return marks;
      const cur = marks.cur && (spans.find((s) => s.id === marks.cur?.id) ?? null);
      return { ...marks, spans, cur };
    }, [marks, at]),
    change = useMemo<Saves>(
      () =>
        at
          ? {
              ...saves,
              change: (label: string, f: (now: TagBody) => TagBody) =>
                saves.change(label, (now) => changeHere(now, at, f)),
            }
          : saves,
      [saves, at],
    );
  return [here, change] as const;
}

export function useDock({ film, active, spot, marks: kept, saves: keep, locked, cast }: DockIn) {
  const stage = useStage(active),
    { w, fr, frame } = stage,
    ready = !!fr && stage.count > 0 && w.movie === film.path,
    // ตารางเฟรมยังไม่มา ใช้จำนวนคร่าว ๆ ไปก่อน
    count = Math.max(1, ready ? stage.count : Math.round((stage.durMs / 1000) * 24)),
    view = useView(count),
    ver = useSceneSt().ver,
    // oxlint-disable-next-line react/exhaustive-deps -- ver เปลี่ยนเมื่อหาจุดเปลี่ยนภาพแบบละเอียดเสร็จ
    cuts = useMemo(() => scenesOf(w.table).list, [w.table, ver]),
    begun = useRef(false);
  useFollow(view, frame, stage.aim !== null);

  /** เส้นเวลาเห็น sec วินาทีรอบเฟรมนี้ */
  const around = (at: number, sec: number) => {
    const half = (sec / 2) * (fr?.value ?? 24);
    view.set({ a: at - half, b: at + half });
  };
  useEffect(() => {
    if (!ready || begun.current) return;
    begun.current = true;
    around(frame, NEAR_SEC);
  });
  const sec = ready && fr ? fileSec(w.table, fr.timeAt(frame)) : w.posMs / 1000;
  // เผื่อครึ่งมิลลิวินาที เวลาในไฟล์กับเวลาในตารางเฟรมปัดเศษไม่เท่ากัน ช่องที่กดต้องเป็นช่องที่ขึ้น
  useEffect(() => spot.set(sec + 0.0015), [spot, sec]);
  useEffect(() => () => spot.set(null), [spot]);

  /** เฟรมที่เริ่มตรงเวลานี้หรือหลังจากนั้นไม่นาน */
  const at = useMemo(
      () =>
        ready && fr
          ? (t: number) => Math.max(0, Math.min(stage.count - 1, fr.frameAt(Math.floor(firstMs(w.table, t)), "start")))
          : null,
      [ready, fr, stage.count, w.table],
    ),
    frameAt = at ?? (() => 0),
    [marks, saves] = useHere(kept, keep, at),
    edit = useTagEdit({ stage, ready, count, view, marks, saves, locked, film: cast }),
    play = usePlayRange(stage, edit.range, active);
  // ลากมาจากแผนที่เป็นเวลา ตารางเฟรมมาแล้วจึงรู้ขอบเฟรม แล้วพาไปดูช่วงนั้น
  const { drafts, draft: held, fitDraft } = marks,
    draft = drafts.find((d) => !d.r);
  useEffect(() => {
    if (!draft || !ready || !fr) return;
    const a = frameAt(draft.from),
      whole = draft.to >= fileSec(w.table, fr.timeAt(count)) - 0.05,
      r = { a, b: whole ? count : Math.max(a + 1, frameAt(draft.to)) };
    fitDraft(draft.id, { from: draft.from, to: draft.to, r });
    if (draft !== held) return;
    view.fit(r);
    void stage.land(a);
  });

  /** ไปเวลานี้ เล่นอยู่ก็เล่นต่อจากตรงนั้น */
  const goTo = (t: number) => {
    if (!ready || !fr) return watchOpen(film.path, film.movie, t * 1000, false, true);
    const at = frameAt(t);
    if (!has(view.now(), at)) view.centre(at);
    void stage.land(at);
  };

  // ออกจากหน้าหรือปิดจอเล่น หน้าดูหนังได้ความเร็วเดิมของมัน ไม่ค้างที่ 16 เท่าหรือเงียบ
  useEffect(() => {
    if (!active) return;
    const was = getSpeed();
    return () => {
      if (getSpeed() !== was) setSpeed(was);
    };
  }, [active]);

  const subject = useMemo(() => ({ movie: film.movie, path: film.path, title: film.title }), [film]),
    { cur, spans } = marks,
    items = useMemo(
      () => spans.filter((s) => s.kind === "pose").map((s) => ({ ...s, tint: poseColor(s.name) })),
      [spans],
    ),
    mine = useMemo(() => cur && { id: cur.id, cover: null }, [cur]),
    pg: WholePg & StagePg & PlayPg = {
      active,
      stage,
      subject,
      gone: false,
      ready,
      count,
      view,
      cuts,
      items,
      cur: mine,
      range: edit.range,
      draft: cur ? null : edit.range,
      setRange: edit.acts.setRange,
      open: (s) => {
        const span = spans.find((x) => x.id === s.id);
        if (span) edit.acts.show(span);
      },
      toggle: stage.toggle,
      playing: w.playing,
      row: { cover: null },
    };
  return { pg, goTo, around: (sec: number) => around(frame, sec), edit, play, frameAt, marks, saves };
}
