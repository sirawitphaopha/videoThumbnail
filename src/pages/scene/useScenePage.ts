/* ค่ากับงานของหน้าฉากทั้งหน้า ฉากที่เลือก ช่วงที่กำลังแก้ ไปฉาก เล่น จำฉากใหม่ (BUGS ข้อ 1112)
   ช่วงที่แก้มีสองแบบ ช่วงของฉากที่เลือก แก้แล้วบันทึกเอง · ช่วงใหม่ (draft) ที่ยังไม่ได้จำ */
import { useEffect, useMemo, useState } from "react";
import type { LineHit, SavedScene, SceneList } from "../../lib/api";
import { isTagged } from "../../lib/poses/asScene";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import { forget } from "../../lib/scene/history";
import { clock1 } from "../../lib/scene/scale";
import type { Frames } from "../../lib/scene/strip";
import { firstMs, getWatch } from "../../lib/watchJob";
import type { GrabReq } from "../../lib/grabJob";
import { useAnimReq } from "./anim/useAnimReq";
import type { SideTab } from "./find/SideTabs";
import { lineScene } from "./find/lineScene";
import { useTagPlay } from "./find/useTagPlay";
import { useSideJoins } from "./join/useJoinList";
import { rangeActs } from "./rangeActs";
import { framesOf, guessCount, has, sceneNear } from "./sceneCalc";
import type { SceneReq } from "./ScenePage";
import { useArrival } from "./useArrival";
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
    path = subject?.path ?? null,
    set = useScenes(subject && { movie: subject.movie, path: subject.path }),
    items = set.items ?? NONE,
    side = useSide(subject, set.items),
    [tab, setTab] = useState<SideTab>("scenes"),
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
    join = useSideJoins(items, side.adult),
    { row, tags } = useTagPlay({
      stage,
      active,
      joined: join.open ? join.scenes.filter((s) => s.here) : NONE,
      onEnter: (s) => {
        setSel(s.id);
        // ช่วงจากหน้าติดแท็กไม่มีในรายชื่อฉากของหน้านี้ ขึ้นเป็นช่วงบนแถบแทน
        setDraft(isTagged(s) ? framesOf(s) : null);
        view.fit(framesOf(s));
      },
      bookmark: () => {
        const seen = view.now();
        return () => {
          setSel(sel);
          setDraft(draft);
          view.set(seen);
        };
      },
    }),
    cutsVer = useSceneSt().ver,
    // oxlint-disable-next-line react/exhaustive-deps -- cutsVer เปลี่ยนเมื่อหาจุดเปลี่ยนฉากแบบละเอียดเสร็จ
    cuts = useMemo(() => scenesOf(w.table).list, [w.table, cutsVer]);
  // เล่นต่อกันอยู่ ไม่วนฉากเดิม
  useSceneLoop(stage, range, loop && active && !row.now);
  useFollow(view, frame, stage.aim !== null);
  const arrival = useArrival({
      active,
      path,
      items,
      listed: !!set.items,
      ready,
      gone,
      count,
      draft,
      stage,
      view,
      wantRef,
      reload: set.reload,
      setSel,
      setDraft,
      onAnim: making.openAnim,
      onMoved: () => {
        setRemoved(null);
        forget();
      },
    }),
    /** เปิดเองแล้วเลิกเล่นต่อกัน ไม่งั้นตัวเล่นพาไปฉากถัดไปต่อ */
    open = (s: SavedScene) => {
      row.leave();
      arrival.open(s);
    };
  useEffect(() => {
    if (!active || !req?.play) return;
    // oxlint-disable-next-line react/set-state-in-effect -- รับคำสั่งจากหน้าอื่นครั้งเดียว
    setTab("tags");
    tags.start(req.play);
    onConsumed();
  }, [active, req]); // eslint-disable-line react-hooks/exhaustive-deps
  const goLine = (h: LineHit) => {
    row.leave();
    if (h.path !== path || !arrival.openLine(h)) which.goLine(h);
  };
  /** ฉากที่ตั้งจากประโยคนี้ไว้ ไปตั้งชื่อกับติดแท็กต่อ */
  const showLine = (h: LineHit, scene: string) => {
    row.leave();
    which.goLine(h, scene);
    setTab("scenes");
  };
  /** ตั้งประโยคเป็นฉาก ของเรื่องที่เปิดอยู่ไปดูฉากนั้นเลย ของเรื่องอื่นอยู่ที่เดิม · อ่านไฟล์หนังไม่ได้โยนเหตุผลออกมา */
  const keepLine = async (h: LineHit, snap: boolean) => {
    const got = await set.add(await lineScene(h, snap, h.path === path ? w.table : null));
    if (got && getWatch().movie === h.path) {
      row.leave();
      arrival.openKept(got);
    }
    return got;
  };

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
    go: (s: SavedScene) => {
      row.leave();
      which.go(s);
    },
    side,
    tab,
    setTab,
    join,
    /** เปิดแผงรวม กำลังเล่นตามแท็กอยู่หยุดก่อน ตัวเล่นมีตัวเดียว */
    openJoin: (l: SceneList | null) => {
      if (tags.run) tags.stop();
      join.show(l);
    },
    row,
    tags,
    goLine,
    showLine,
    keepLine,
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
