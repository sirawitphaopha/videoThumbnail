/* ค่ากับงานของหน้าฉากทั้งหน้า ฉากที่เลือก ช่วงที่กำลังแก้ ไปฉาก เล่น จำฉากใหม่ (BUGS ข้อ 1112)
   ช่วงที่แก้มีสองแบบ ช่วงของฉากที่เลือก แก้แล้วบันทึกเอง · ช่วงใหม่ (draft) ที่ยังไม่ได้จำ */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { SavedScene } from "../../lib/api";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import { forget } from "../../lib/scene/history";
import { clock1 } from "../../lib/scene/scale";
import { around, type Frames } from "../../lib/scene/strip";
import { firstMs } from "../../lib/watchJob";
import type { GrabReq } from "../../lib/grabJob";
import { useAnimReq } from "./anim/useAnimReq";
import { useJoinList } from "./join/useJoinList";
import { usePlayRow } from "./join/usePlayRow";
import { rangeActs } from "./rangeActs";
import { framesOf, guessCount, has, sceneNear } from "./sceneCalc";
import type { SceneReq } from "./ScenePage";
import { useScenes } from "./useScenes";
import { useBrief } from "./useBrief";
import { useSceneAsk } from "./useSceneAsk";
import { useSide } from "./useSide";
import { useSceneLoop, useStage } from "./useStage";
import { useSubject } from "./useSubject";
import { useFollow, useView } from "./useView";

const REMOVED_MS = 7_000;
const NONE: SavedScene[] = [];
/** ของที่เพิ่งลบ ฉากหรือรายการ */
export type RemovedNote = { key: string; text: string };

export function useScenePage(
  active: boolean,
  req: SceneReq | null,
  onConsumed: () => void,
  onGrab: (r: GrabReq) => void,
) {
  const which = useSubject(active, req, onConsumed),
    { subject, wantRef } = which,
    set = useScenes(subject && { movie: subject.movie, path: subject.path }),
    items = set.items ?? NONE,
    side = useSide(subject, items),
    gone = which.lost || (!!items.length && items.every((s) => !s.here)),
    // หาหนังไม่เจอ คืนตัวเล่นไปก่อน ไม่งั้นภาพของเรื่องก่อนค้างทับหน้านี้
    stage = useStage(active && !!subject && !gone),
    [sel, setSel] = useState<string | null>(null),
    [draft, setDraft] = useState<Frames | null>(null),
    [loop, setLoop] = useState(true),
    /** แถบเลิกทำขึ้นครู่หนึ่ง */
    [removed, setRemoved] = useBrief<RemovedNote>(REMOVED_MS),
    { w, fr, frame } = stage,
    /** ตารางเฟรมมาแล้ว แก้ช่วงได้ตรงเฟรม */
    ready = !!fr && stage.count > 0 && !gone,
    count = Math.max(1, ready ? stage.count : guessCount(items, items[0]?.file.duration ?? stage.durMs / 1000)),
    view = useView(count),
    cur = items.find((s) => s.id === sel) ?? null,
    range = cur ? framesOf(cur) : draft,
    // เลือกหนังจากไฟล์ไม่ได้บอกเลขเรื่อง หาจากชั้นด้วยที่อยู่
    movieId = subject?.movie ?? stage.movieRec?.id ?? null,
    making = useAnimReq(subject, movieId, stage.pause),
    ask = useSceneAsk(items, stage.pause, setRemoved),
    join = useJoinList(items),
    row = usePlayRow(stage, active, join.open ? join.scenes.filter((s) => s.here) : NONE, (s) => {
      setSel(s.id);
      setDraft(null);
      view.fit(framesOf(s));
    }),
    cutsVer = useSceneSt().ver,
    // oxlint-disable-next-line react/exhaustive-deps -- cutsVer เปลี่ยนเมื่อหาจุดเปลี่ยนฉากแบบละเอียดเสร็จ
    cuts = useMemo(() => scenesOf(w.table).list, [w.table, cutsVer]);
  // เล่นต่อกันอยู่ ไม่วนฉากเดิม
  useSceneLoop(stage, range, loop && active && !row.now);
  useFollow(view, frame, stage.aim !== null);
  /** เรื่องที่เลือกฉากแรกให้แล้ว */
  const begun = useRef<string | null>(null);

  /** เปิดฉากนี้ เส้นซูมเห็นทั้งฉาก ภาพอยู่เฟรมแรก */
  const open = (s: SavedScene) => {
    setSel(s.id);
    setDraft(null);
    view.fit(framesOf(s));
    if (!ready) return;
    stage.pause();
    void stage.land(s.frames[0]);
  };

  // ไปดูหนังต่อแล้วกลับมาที่เวลาอื่น เลือกฉากที่ดูอยู่ใหม่ รวมฉากที่เพิ่งจำจากหน้านั้น
  const left = useRef<number | null>(null),
    [, look] = useReducer((n: number) => n + 1, 0),
    { reload } = set;
  useEffect(() => {
    if (!active) {
      left.current = frame;
      return;
    }
    if (left.current === null || left.current === frame || draft) return;
    let live = true;
    void reload().then(() => {
      if (!live) return;
      begun.current = null;
      look();
    });
    return () => {
      live = false;
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // เปิดเรื่องใหม่ เลือกฉากที่สั่งมา หรือฉากที่ดูอยู่ ไม่มีเอาฉากใกล้สุด · ไม่ย้ายภาพที่ดูอยู่ เว้นแต่สั่งฉากมา
  const path = subject?.path ?? null,
    of = useRef(path),
    known = !!set.items && (ready || gone);
  // ดูทุกครั้งที่วาด ทำจริงครั้งเดียวต่อเรื่อง (begun)
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!path) begun.current = null;
    const want = wantRef.current?.path === path ? wantRef.current : null;
    // ตารางเฟรมยังไม่มา เลือกฉากที่สั่งมาไว้ก่อน รายละเอียดขึ้นได้เลย
    if (want && begun.current !== path && !known && items.some((s) => s.id === want.scene)) setSel(want.scene);
    // เรื่องเดิมที่เปิดอยู่แล้ว สั่งฉากอื่นมาอีกก็ต้องไปฉากนั้น
    if (!path || !known || (begun.current === path && !want)) return;
    begun.current = path;
    if (of.current !== path) {
      setRemoved(null);
      forget();
    }
    of.current = path;
    const asked = want && items.find((s) => s.id === want.scene);
    if (want) wantRef.current = null;
    setDraft(null);
    if (asked) {
      open(asked);
      if (want.anim && !gone) making.openAnim(asked);
      return;
    }
    const s = sceneNear(items, frame);
    setSel(s?.id ?? null);
    if (!s) return view.all();
    const seen = around(framesOf(s), count),
      pad = (seen.b - seen.a) / 12;
    view.set({ a: Math.min(seen.a, frame - pad), b: Math.max(seen.b, frame + pad) });
  });

  const { setRange, mark, keep } = rangeActs({
    stage,
    set,
    subject,
    movieId,
    cur,
    range,
    ready,
    count,
    setSel,
    setDraft,
  });
  /** ลบแล้วไปฉากถัดไป ลบหลายฉากติดกันได้โดยไม่ต้องเลือกใหม่ · trash ส่งไฟล์ที่ตัดไว้ลงถังขยะด้วย */
  const drop = async (s: SavedScene, trash = false) => {
    const i = items.indexOf(s),
      next = items[i + 1] ?? items[i - 1];
    const back = () => {
      setSel(s.id);
      setRemoved(null);
    };
    if (!(await set.remove(s, back, trash))) return;
    const files = trash ? ` ส่ง ${s.files?.length ?? 0} ไฟล์ลงถังขยะ` : "";
    setRemoved({ key: s.id, text: `ลบฉากที่ ${clock1(firstMs(w.table, s.from))} แล้ว${files}` });
    join.untick(s.id);
    if (sel !== s.id) return;
    if (next) open(next);
    else setSel(null);
  };
  const toggle = () => {
    // วนฉากอยู่แล้วหยุดที่เฟรมสุดท้าย เล่นอีกครั้งเริ่มจากต้นฉาก
    if (!w.playing && loop && range && has(range, frame) && frame === range.b - 1 && range.b - range.a > 1)
      stage.seekFrame(range.a);
    stage.toggle();
  };
  /** ส่งทั้งฉากไปแตกเฟรม ไม่ถามช่วงซ้ำ */
  const split = (s: SavedScene) => {
    if (!subject) return;
    stage.pause();
    onGrab({ movie: subject.path, id: movieId, range: { a: s.frames[0], b: s.frames[1] }, ask: false });
  };

  return {
    ...which,
    ...making,
    ...ask,
    join,
    row,
    side,
    active,
    stage,
    set,
    items,
    gone,
    ready,
    count,
    view,
    cuts,
    cur,
    range,
    draft: cur ? null : draft,
    loop,
    setLoop,
    open,
    /** ทิ้งช่วงใหม่ กลับไปฉากที่ใกล้สุด */
    clear: () => {
      setDraft(null);
      setSel(sceneNear(items, frame)?.id ?? null);
    },
    setRange,
    mark,
    keep,
    drop,
    removed,
    split,
    toggle,
    playing: w.playing && !gone,
  };
}
export type ScenePg = ReturnType<typeof useScenePage>;
