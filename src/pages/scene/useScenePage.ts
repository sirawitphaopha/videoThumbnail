/* ค่ากับงานของหน้าฉากทั้งหน้า ฉากที่เลือก ช่วงที่กำลังแก้ ไปฉาก เล่น จำฉากใหม่ (BUGS ข้อ 1112)
   ช่วงที่แก้มีสองแบบ ช่วงของฉากที่เลือก แก้แล้วบันทึกเอง · ช่วงใหม่ (draft) ที่ยังไม่ได้จำ */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { SavedScene } from "../../lib/api";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import { forget } from "../../lib/scene/history";
import { around, moveEdge, type Edge, type Frames } from "../../lib/scene/strip";
import type { GrabReq } from "../../lib/grabJob";
import { useAnimReq } from "./anim/useAnimReq";
import { framesOf, guessCount, has, sceneNear, timesOf } from "./sceneCalc";
import type { SceneReq } from "./ScenePage";
import { useScenes } from "./useScenes";
import { useBrief } from "./useBrief";
import { useSceneLoop, useStage } from "./useStage";
import { useSubject } from "./useSubject";
import { useFollow, useView } from "./useView";

/** กดเริ่มฉากหรือจบฉากนอกฉากที่เลือก ได้ช่วงใหม่ยาวเท่านี้ไว้ก่อน แล้วค่อยตั้งอีกปลาย */
const NEW_MS = 5_000;
const REMOVED_MS = 7_000;
const NONE: SavedScene[] = [];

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
    gone = which.lost || (!!items.length && items.every((s) => !s.here)),
    // หาหนังไม่เจอ คืนตัวเล่นไปก่อน ไม่งั้นภาพของเรื่องก่อนค้างทับหน้านี้
    stage = useStage(active && !!subject && !gone),
    [sel, setSel] = useState<string | null>(null),
    [draft, setDraft] = useState<Frames | null>(null),
    [loop, setLoop] = useState(true),
    /** เลือกไว้รวม เรียงตามลำดับที่กด */
    [ticked, setTicked] = useState<string[]>([]),
    /** ฉากที่เพิ่งลบ แถบเลิกทำขึ้นครู่หนึ่ง */
    [removed, setRemoved] = useBrief<SavedScene>(REMOVED_MS),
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
    cutsVer = useSceneSt().ver,
    // oxlint-disable-next-line react/exhaustive-deps -- cutsVer เปลี่ยนเมื่อหาจุดเปลี่ยนฉากแบบละเอียดเสร็จ
    cuts = useMemo(() => scenesOf(w.table).list, [w.table, cutsVer]);
  useSceneLoop(stage, range, loop && active);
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
      setTicked([]);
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

  /** ใช้ช่วงนี้ ฉากที่เลือกบันทึกเลย ช่วงใหม่รอกดจำ */
  const setRange = (r: Frames, label: string) => {
    if (!cur) setDraft(r);
    else if (fr && (r.a !== cur.frames[0] || r.b !== cur.frames[1] + 1))
      void set.change(cur, timesOf(r, fr, w.table), label);
  };
  /** ใช้เฟรมที่เห็นเป็นปลาย · อยู่นอกฉากที่เลือกคือเริ่มช่วงใหม่ ไม่ไปแก้ฉากเดิมจนเหลือเฟรมเดียว */
  const mark = (edge: Edge) => {
    if (!fr || !ready) return;
    const at = edge === "in" ? frame : frame + 1;
    // ช่วงใหม่ตั้งปลายไหนก่อนก็ได้ จึงขยายออกได้ · ฉากที่จำแล้วขยายด้วยการลากปลายเท่านั้น
    if (range && (cur ? has(range, frame) : edge === "in" ? at < range.b : at > range.a)) {
      setRange(moveEdge(range, edge, at, count), edge === "in" ? "ตั้งจุดเริ่มฉาก" : "ตั้งจุดจบฉาก");
      return;
    }
    const ms = fr.timeAt(at),
      far = Math.min(Math.max(fr.frameAt(edge === "in" ? ms + NEW_MS : ms - NEW_MS), 0), count);
    setSel(null);
    setDraft(edge === "in" ? { a: at, b: Math.max(far, at + 1) } : { a: Math.min(far, at - 1), b: at });
  };
  const keep = async () => {
    if (!range || !fr || !subject) return;
    const got = await set.add({ path: subject.path, movie: movieId, ...timesOf(range, fr, w.table) });
    if (got) setSel(got.id);
  };
  /** ลบแล้วไปฉากถัดไป ลบหลายฉากติดกันได้โดยไม่ต้องเลือกใหม่ */
  const drop = async (s: SavedScene) => {
    const i = items.indexOf(s),
      next = items[i + 1] ?? items[i - 1];
    const back = () => {
      setSel(s.id);
      setRemoved(null);
    };
    if (!(await set.remove(s, back))) return;
    setRemoved(s);
    setTicked((l) => l.filter((id) => id !== s.id));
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
  const tick = (id: string) => setTicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  return {
    ...which,
    ...making,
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
    ticked,
    tick,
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
