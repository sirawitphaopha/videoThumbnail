/* วัดคะแนนทั้งไฟล์ เก็บระดับโปรแกรม (cmp_score · แผน encode ชั้น 4.2)
   วัดทั้งเรื่องใช้หลายนาที เปลี่ยนหน้าหรือปิดแผงแล้วงานเดินต่อ กลับมาเห็นผล · วัดได้ทีละงาน สองงานพร้อมกันช้าลงทั้งคู่ */
import { useSyncExternalStore } from "react";
import { labApi, type ScoreAsk, type ScoreRun } from "../api/lab";
import { hearJob, newJobId, type JobStep } from "./labJob";
import { problemOf } from "./problem";

/** คู่ที่จะวัดกับแบบวัด */
export type Pair = Omit<ScoreAsk, "id">;
type Busy = { key: string; id: string; step: JobStep | null; stopping: boolean };
type State = { busy: Busy | null; got: ReadonlyMap<string, ScoreRun>; whys: ReadonlyMap<string, string> };

/** จำผลไว้กี่คู่ หนึ่งคู่มีได้สองพันจุด */
const KEEP = 40;
/** ระยะที่จับคู่เปลี่ยนไปหนึ่งเฟรม คะแนนเป็นคนละเรื่อง ต้องวัดใหม่ */
const keyOf = ({ a, b, kind, offset }: Pair) => [a, b, kind, offset?.toFixed(3) ?? ""].join("|");

let state: State = { busy: null, got: new Map(), whys: new Map() };
const subs = new Set<() => void>();
const put = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
const without = <T>(map: ReadonlyMap<string, T>, key: string) => new Map([...map].filter(([k]) => k !== key));
const withNew = <T>(map: ReadonlyMap<string, T>, key: string, value: T) =>
  new Map([...without(map, key), [key, value] as const].slice(-KEEP));

export async function measure(pair: Pair) {
  if (state.busy) return;
  const key = keyOf(pair),
    id = newJobId("score");
  put({ busy: { key, id, step: null, stopping: false }, whys: without(state.whys, key) });
  const off = await hearJob(id, { step: (step) => state.busy?.id === id && put({ busy: { ...state.busy, step } }) });
  try {
    const run = await labApi.score({ ...pair, id });
    // วัดไม่ได้ทั้งไฟล์ Rust ตอบเป็นเหตุผลแทนเลข
    put(run.mean === null ? { whys: withNew(state.whys, key, run.why) } : { got: withNew(state.got, key, run) });
  } catch (e) {
    const { kind, title, detail } = problemOf(e, "วัดคะแนนไม่ได้");
    if (kind !== "cancelled") put({ whys: withNew(state.whys, key, [title, ...detail].join(" ")) });
  } finally {
    off();
    put({ busy: null });
  }
}
export function stopMeasure() {
  const { busy } = state;
  if (!busy || busy.stopping) return;
  put({ busy: { ...busy, stopping: true } });
  void labApi.stop(busy.id).catch(() => {});
}

const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** งานกับผลของคู่นี้ · other คือกำลังวัดคู่อื่นอยู่ */
export function useMeasure(pair: Pair | null) {
  const { busy, got, whys } = useSyncExternalStore(sub, () => state),
    key = pair && keyOf(pair),
    mine = !!busy && busy.key === key;
  return {
    busy: mine ? busy : null,
    other: !!busy && !mine,
    run: (key && got.get(key)) || null,
    why: (key && whys.get(key)) || "",
  };
}
