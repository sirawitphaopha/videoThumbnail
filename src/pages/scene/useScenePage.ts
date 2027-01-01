/* ค่ากับงานของหน้าฉากทั้งหน้า ฉากที่เลือก ช่วงที่กำลังแก้ ไปฉาก เล่น จำฉากใหม่ (BUGS ข้อ 1112)
   ช่วงที่แก้มีสองแบบ ช่วงของฉากที่เลือก แก้แล้วบันทึกเอง · ช่วงใหม่ (draft) ที่ยังไม่ได้จำ
   คำสั่งของหน้าอยู่ท้ายไฟล์ useSceneAsk หน้าต่างถาม rangeActs แก้ช่วง sceneActs ลบ เล่น ส่งไปแตกเฟรม (รวมกลับจากสามไฟล์ BUGS ข้อ 1288.1) */
import { useEffect, useMemo, useState } from "react";
import { useToast } from "../../components/Toasts";
import type { LineHit, SavedScene, SceneList } from "../../lib/api";
import { isTagged } from "../../lib/poses/asScene";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import { forget, remember } from "../../lib/scene/history";
import { dropList, saveList } from "../../lib/scene/lists";
import { clock1 } from "../../lib/scene/scale";
import { moveEdge, type Edge, type Frames } from "../../lib/scene/strip";
import { moveLabels, type Plan, type Where } from "../../lib/tagging/labels";
import { firstMs, getWatch } from "../../lib/watchJob";
import type { GrabReq } from "../../lib/grabJob";
import { useRangeTags } from "../tagging/useRangeTags";
import { useAnimReq } from "./anim/useAnimReq";
import type { SideTab } from "./find/SideTabs";
import { lineScene } from "./find/lineScene";
import { useTagPlay } from "./find/useTagPlay";
import { useSideJoins } from "./join/useJoinList";
import { framesOf, guessCount, has, sceneNear, timesOf } from "./sceneCalc";
import type { SceneReq } from "./ScenePage";
import { useArrival } from "./useArrival";
import { useScenes, type SceneSet } from "./useScenes";
import { useBrief } from "./useBrief";
import { useSide } from "./useSide";
import { useSceneLoop, useStage, type Stage } from "./useStage";
import { useSubject, type Subject } from "./useSubject";
import { useFollow, useView } from "./useView";

const REMOVED_MS = 7_000;
/** กดเริ่มฉากหรือจบฉากนอกฉากที่เลือก ได้ช่วงใหม่ยาวเท่านี้ไว้ก่อน แล้วค่อยตั้งอีกปลาย */
const NEW_MS = 5_000;
const NONE: SavedScene[] = [];
/** ของที่เพิ่งลบ ฉากหรือรายการ */
export type RemovedNote = { key: string; text: string };

export function useScenePage(
  active: boolean,
  req: SceneReq | null,
  onConsumed: () => void,
  onGrab: (r: GrabReq) => void,
) {
  const toast = useToast();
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
    labels = useRangeTags(path ?? "", movieId),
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
      chosen: !!cur,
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
    moveTags: (from, to) => labels.edit("เลื่อนที่ติดไว้ตามฉาก", (b) => moveLabels(b, from, to, () => crypto.randomUUID())),
  });
  /** ติดหรือเอาออกจากเมนูกลาง ปุ่มเลิกทำของหน้านี้ย้อนได้ */
  const tag = async (p: Plan) => {
    const r = await labels.edit(p.label, p.to);
    if (r.end === "failed" || r.end === "stale")
      return toast({
        kind: "bad",
        title: "บันทึกไม่ได้ คืนค่าเดิมให้แล้ว",
        detail: r.end === "failed" ? String(r.why) : "ถูกแก้จากหน้าอื่นไปแล้ว กดใหม่อีกครั้งได้เลย",
        key: "scene-save",
      });
    if (r.end === "ok") remember({ label: p.label, back: labels.undoLast });
    set.done(p.good);
  };
  const { drop, toggle, split } = sceneActs({
    stage,
    set,
    subject,
    movieId,
    items,
    sel,
    range,
    loop,
    setSel,
    setRemoved,
    untick: join.untick,
    open,
    onGrab,
  });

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
    labels,
    tag,
    drop,
    removed,
    split,
    toggle,
    playing: w.playing && !gone,
  };
}
export type ScenePg = ReturnType<typeof useScenePage>;

/** หน้าต่างตัดฉาก ถามก่อนลบฉากที่มีไฟล์ และลบรายการที่บันทึกไว้ */
function useSceneAsk(items: SavedScene[], pause: () => void, onRemoved: (note: RemovedNote | null) => void) {
  const toast = useToast(),
    [cut, setCut] = useState<string | null>(null),
    [ask, setAsk] = useState<string | null>(null),
    of = (id: string | null) => items.find((s) => s.id === id) ?? null;
  return {
    /** ฉากที่เปิดหน้าต่างตัดอยู่ ตัดเสร็จแล้วได้รายชื่อไฟล์ใหม่ด้วย */
    cutting: of(cut),
    openCut: (s: SavedScene) => {
      pause();
      setCut(s.id);
    },
    closeCut: () => setCut(null),
    asking: of(ask),
    askRemove: (s: SavedScene) => setAsk(s.id),
    closeAsk: () => setAsk(null),
    removeList: async (l: SceneList) => {
      try {
        const gone = await dropList(l.id),
          back = async () => {
            await saveList(gone);
            onRemoved(null);
          };
        remember({ label: "ลบรายการ", back });
        onRemoved({ key: l.id, text: `ลบรายการ ${l.name} แล้ว` });
      } catch (e) {
        toast({ kind: "bad", title: "ลบรายการไม่ได้", detail: String(e), key: "scene-list" });
      }
    },
  };
}

type RangeIn = {
  stage: Stage;
  set: SceneSet;
  subject: Subject | null;
  movieId: string | null;
  /** ฉากที่เลือก แก้แล้วบันทึกเอง · ไม่มีคือช่วงใหม่ที่ยังไม่ได้จำ */
  cur: SavedScene | null;
  range: Frames | null;
  ready: boolean;
  count: number;
  setSel: (id: string | null) => void;
  setDraft: (r: Frames | null) => void;
  /** ท่า การกระทำ และเสร็จของฉากเลื่อนตามขอบฉาก */
  moveTags: (from: Where, to: Where) => Promise<unknown>;
};
/** แก้ช่วงบนเส้นเวลา ตั้งปลายจากเฟรมที่เห็น จำเป็นฉากใหม่ · ไม่มี hook เรียกตอนวาดได้ */
function rangeActs({ stage, set, subject, movieId, cur, range, ready, count, setSel, setDraft, moveTags }: RangeIn) {
  const { fr, frame, w } = stage;
  /** ใช้ช่วงนี้ ฉากที่เลือกบันทึกเลย ช่วงใหม่รอกดจำ */
  const setRange = (r: Frames, label: string) => {
    if (!cur) setDraft(r);
    else if (fr && (r.a !== cur.frames[0] || r.b !== cur.frames[1] + 1)) {
      const to = timesOf(r, fr, w.table);
      void set.change(cur, to, label, { go: () => moveTags(cur, to), back: () => moveTags(to, cur) });
    }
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
  return { setRange, mark, keep };
}

type SceneIn = {
  stage: Stage;
  set: SceneSet;
  subject: Subject | null;
  movieId: string | null;
  items: SavedScene[];
  /** เลขของฉากที่เลือก */
  sel: string | null;
  range: Frames | null;
  loop: boolean;
  setSel: (id: string | null) => void;
  setRemoved: (n: RemovedNote | null) => void;
  /** เอาออกจากรายการที่ติ๊กไว้รวม */
  untick: (id: string) => void;
  open: (s: SavedScene) => void;
  onGrab: (r: GrabReq) => void;
};
/** ลบฉาก เล่นหรือหยุด ส่งฉากไปแตกเฟรม · ไม่มี hook เรียกตอนวาดได้ */
function sceneActs(p: SceneIn) {
  const { stage, set, subject, movieId, items, sel, range, loop, setSel, setRemoved, untick, open, onGrab } = p,
    { w, frame } = stage;
  /** ลบแล้วไปฉากถัดไป ลบหลายฉากติดกันได้โดยไม่ต้องเลือกใหม่ · trash ส่งไฟล์ที่ตัดไว้ลงถังขยะด้วย */
  const drop = async (s: SavedScene, trash = false) => {
    const i = items.indexOf(s),
      next = items[i + 1] ?? items[i - 1];
    const back = () => {
      setSel(s.id);
      setRemoved(null);
    };
    const binned = await set.remove(s, back, trash);
    if (binned === null) return;
    const files = binned ? ` ส่ง ${binned} ไฟล์ลงถังขยะ` : "";
    setRemoved({ key: s.id, text: `ลบฉากที่ ${clock1(firstMs(w.table, s.from))} แล้ว${files}` });
    untick(s.id);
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
  return { drop, toggle, split };
}
