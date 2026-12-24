/* งานลองหา crf ให้ถึงคะแนนที่ตั้ง เก็บระดับโปรแกรม (venc_find_crf · แผน encode ชั้น 4.3)
   เปลี่ยนเรื่องหรือเปลี่ยนหน้าแล้วงานเดินต่อ กลับมาเห็นผล · หาได้ทีละเรื่อง ในคิวโปรแกรมหาให้เองทุกเรื่องอยู่แล้ว */
import { useEffect, useSyncExternalStore } from "react";
import { vencodeApi, type EncodeItem } from "../api";
import { aimApi } from "../api/aim";
import { aimView, type AimRun, type AimView } from "./aim";
import { problemOf } from "./problem";
import { crfRoundsNow, dropStep, encodeQueueNow, flushEdits, holdStep } from "./queue";

/** finding เลขเรื่องที่กำลังหา */
type State = { finding: string | null; runs: Readonly<Record<string, AimRun>> };
let state: State = { finding: null, runs: {} };
const subs = new Set<() => void>();
const put = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
const note = (id: string, run: AimRun) => put({ runs: { ...state.runs, [id]: run } });
const FRESH: Omit<AimRun, "job" | "before"> = { state: "work", stopping: false, rounds: [], found: null, why: "" };

export async function findCrf({ id, job, found = null }: EncodeItem) {
  if (state.finding) return;
  put({ finding: id });
  note(id, { ...FRESH, job, before: found });
  await flushEdits();
  // ใช้ก้อนที่ Rust เก็บจริง ผลจะได้เทียบกับเรื่องในคิวตรงทุกช่อง
  const sent = encodeQueueNow()?.items.find((x) => x.id === id)?.job ?? job,
    run = { ...FRESH, job: sent, before: found };
  note(id, run);
  holdStep(id);
  const end = (last: Partial<AimRun>) => note(id, { ...run, rounds: crfRoundsNow(id), ...last });
  try {
    end({ state: "done", found: await aimApi.find(id, sent) });
  } catch (e) {
    const { kind, title, detail } = problemOf(e, "หา crf ไม่ได้");
    if (kind !== "cancelled") end({ state: "fail", why: [title, ...detail].join(" ") });
    // หยุดกลางทาง ผลเดิมของค่าเดียวกันยังใช้ได้
    else end(found ? { state: "done", found } : { state: "stop" });
  } finally {
    dropStep(id);
    put({ finding: null });
  }
}
export function stopFind() {
  const id = state.finding,
    run = id && state.runs[id];
  if (!id || !run || run.stopping) return;
  note(id, { ...run, stopping: true });
  void vencodeApi.stop(id).catch(() => {});
}

const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const useStore = () => useSyncExternalStore(sub, () => state);
/** เลขเรื่องที่กำลังหา null คือว่าง */
export const useFinding = () => useStore().finding;
/** สภาพของการหาของเรื่องนี้ */
export function useAim(item: EncodeItem): AimView {
  const run = useStore().runs[item.id],
    { id, job, found } = item;
  // ผลที่มากับคิว ทั้งที่คิวหาเองกับที่จำไว้ข้ามการเปิดโปรแกรม จำไว้ด้วย แก้ค่าแล้วจึงบอกได้ว่าผลเดิมใช้ไม่ได้แล้ว
  useEffect(() => {
    const was = state.runs[id];
    if (found && was?.state !== "work" && was?.found !== found && was?.before !== found)
      note(id, { ...FRESH, state: "done", job, found, before: null });
  }, [id, job, found]);
  return aimView(item, run);
}
