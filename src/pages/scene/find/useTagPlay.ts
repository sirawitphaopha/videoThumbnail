/* เล่นทุกฉากของแท็กต่อกันข้ามเรื่อง ใช้ตัวเล่นต่อกันของแผงรวม (BUGS ข้อ 1112 · รายงานข้อ 14.17.3)
   จดลำดับไว้ตั้งแต่กดเล่น ฉากหนึ่งเล่นครั้งเดียว สุ่มกลางทางจัดเฉพาะที่ยังไม่ได้เล่น
   เล่นครบหรือกดหยุดแล้วตัวเล่นกลับเรื่องเดิมเวลาเดิมและหยุดอยู่ · เปิดอย่างอื่นเองระหว่างเล่น ไม่ดึงกลับ */
import { useRef, useState } from "react";
import { useToast } from "../../../components/Toasts";
import type { SavedScene } from "../../../lib/api";
import { safeName } from "../../../lib/scene/animSpec";
import { seamsOf } from "../../../lib/scene/joinCalc";
import { saveList } from "../../../lib/scene/lists";
import { inOrder, mixed, reorder, type SceneTagGroup } from "../../../lib/scene/tagCalc";
import { getWatch, watchOpen } from "../../../lib/watchJob";
import { usePlayRow } from "../join/usePlayRow";
import type { Stage } from "../useStage";

const POLL_MS = 50,
  /** เปิดเรื่องเดิมช้าสุดเท่านี้ */
  OPEN_MS = 20_000;
const sleep = (ms: number) => new Promise((go) => setTimeout(go, ms));

/** restore คืนฉากที่เลือกกับช่วงที่เห็น */
type Home = { path: string; id: string | null; ms: number; restore: () => void };
type Run = {
  of: Pick<SceneTagGroup, "kind" | "name">;
  list: SavedScene[];
  /** หาหนังไม่เจอ ข้ามไปกี่ฉาก */
  lost: number;
  home: Home | null;
  /** เก็บลำดับนี้เป็นรายการแล้วหรือยัง */
  kept: "no" | "busy" | "yes";
};
export type TagRun = Omit<Run, "home"> & {
  /** ฉากที่เล่นอยู่กับลำดับของมัน นับจากหนึ่ง */
  now: SavedScene;
  at: number;
};

type PlayIn = {
  stage: Stage;
  active: boolean;
  /** ฉากในแผงรวม ใช้เมื่อไม่ได้เล่นตามแท็ก */
  joined: SavedScene[];
  onEnter: (s: SavedScene) => void;
  /** จำสิ่งที่เห็นอยู่ คืนตัวที่เรียกแล้วกลับไปเหมือนเดิม */
  bookmark: () => () => void;
};
export function useTagPlay({ stage, active, joined, onEnter, bookmark }: PlayIn) {
  const toast = useToast(),
    [run, setRun] = useState<Run | null>(null),
    [shuffle, setShuffle] = useState(false),
    turn = useRef(0),
    live = useRef(stage);
  // oxlint-disable-next-line react/refs -- อ่านในตัวรอเท่านั้น
  live.current = stage;

  /** ตัวเล่นอาจกำลังเปิดเรื่องของฉากถัดไปแบบเล่นเลยอยู่ เปิดเสร็จแล้วต้องหยุดให้ */
  const goHome = async ({ path, id, ms, restore }: Home) => {
    const my = ++turn.current;
    watchOpen(path, id, ms, false, !ms);
    restore();
    for (const end = Date.now() + OPEN_MS; Date.now() < end;) {
      await sleep(POLL_MS);
      if (my !== turn.current) return;
      if (getWatch().playing) return live.current.pause();
      if (live.current.ready) return;
    }
  };
  const row = usePlayRow(stage, active, run?.list ?? joined, onEnter, (why) => {
      if (!run) return;
      setRun(null);
      if (why === "end" && run.home) void goHome(run.home);
    }),
    at = run ? run.list.findIndex((s) => s.id === row.now) : -1,
    now = run?.list[at];

  const start = ({ kind, name, scenes }: SceneTagGroup) => {
    const here = scenes.filter((s) => s.here),
      list = shuffle ? mixed(here) : inOrder(here),
      { movie: path, id, posMs: ms } = getWatch();
    if (!list.length) return;
    turn.current++;
    setRun({
      of: { kind, name },
      list,
      lost: scenes.length - here.length,
      // เปลี่ยนแท็กระหว่างเล่น ที่เดิมคือก่อนกดเล่นครั้งแรก
      home: run ? run.home : path ? { path, id, ms, restore: bookmark() } : null,
      kept: "no",
    });
    row.play(list[0]);
  };
  const save = async () => {
    if (!run) return;
    const { list, of } = run,
      name = safeName(`${of.kind === "heart" ? "หัวใจ" : of.name} ${list.length} ฉาก`),
      mark = (kept: Run["kept"]) => setRun((r) => (r?.list === list ? { ...r, kept } : r));
    mark("busy");
    try {
      await saveList({ id: "", name, made: 0, scenes: list.map((s) => s.id), joins: seamsOf([], list.length) });
      mark("yes");
    } catch (e) {
      mark("no");
      toast({ kind: "bad", title: "เก็บรายการไม่ได้", detail: String(e), key: "scene-list" });
    }
  };

  return {
    row,
    tags: {
      run: run && now ? { ...run, now, at: at + 1 } : null,
      shuffle,
      setShuffle: (v: boolean) => {
        setShuffle(v);
        if (run) setRun({ ...run, list: reorder(run.list, row.now, v), kept: "no" });
      },
      start,
      /** ฉากสุดท้ายแล้วข้ามคือจบ */
      skip: () => (run?.list[at + 1] ? row.play(run.list[at + 1]) : row.stop()),
      stop: row.stop,
      save,
    },
  };
}
export type TagPlay = ReturnType<typeof useTagPlay>["tags"];
