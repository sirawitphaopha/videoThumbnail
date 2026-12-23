/* ปุ่มลองคาดขนาด ทำทีละเรื่องตามลำดับ (venc_estimate · BUGS ข้อ 1069 รายงานข้อ 18.5.5)
   ต้องเข้ารหัสจริงสี่ช่วง ใช้เวลาหลายวินาทีต่อเรื่อง จึงทำเมื่อกดเท่านั้น และหยุดได้ · เปลี่ยนหน้าแล้วทำต่อ */
import { useSyncExternalStore } from "react";
import { vencodeApi, type EncodeEstimate, type EncodeItem } from "../api";
import { dropStep, flushEdits, holdStep } from "./queue";
import { sameSpec } from "./presets";

type Trying = {
  /** เรื่องที่กำลังลอง */
  now: string | null;
  at: number;
  all: number;
  stopping: boolean;
};
type State = { trying: Trying | null; got: Record<string, { job: EncodeItem["job"]; est: EncodeEstimate }> };
let state: State = { trying: null, got: {} };
const subs = new Set<() => void>();
const put = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};

/** ผลที่ยังตรงกับค่าตอนนี้ · Rust ใส่ผลไว้ในคิวแล้วใช้ของคิว */
export const estimateOf = (it: EncodeItem, got: State["got"]): EncodeEstimate | null => {
  if (it.estimate) return it.estimate;
  const g = got[it.id];
  return g && sameSpec(g.job, it.job) ? g.est : null;
};
export const useEstimates = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => state,
  );

const cancelled = (e: unknown) => !!e && typeof e === "object" && (e as { kind?: string }).kind === "cancelled";

const stopAsked = () => !!state.trying?.stopping;

/** คืนเรื่องที่ลองไม่สำเร็จพร้อมเหตุ เรื่องที่เหลือลองต่อ */
export async function tryEstimates(items: EncodeItem[]): Promise<{ item: EncodeItem; error: unknown }[]> {
  if (state.trying || !items.length) return [];
  const failed: { item: EncodeItem; error: unknown }[] = [];
  put({ trying: { now: null, at: 0, all: items.length, stopping: false } });
  await flushEdits();
  for (const [i, item] of items.entries()) {
    if (stopAsked()) break;
    put({ trying: { now: item.id, at: i + 1, all: items.length, stopping: false } });
    holdStep(item.id);
    try {
      const est = await vencodeApi.estimate(item.id, item.job);
      if (est) put({ got: { ...state.got, [item.id]: { job: item.job, est } } });
    } catch (error) {
      if (cancelled(error)) break;
      failed.push({ item, error });
    } finally {
      dropStep(item.id);
    }
  }
  put({ trying: null });
  return failed;
}
export function stopEstimates() {
  const t = state.trying;
  if (!t || t.stopping) return;
  put({ trying: { ...t, stopping: true } });
  if (t.now) void vencodeApi.stop(t.now).catch(() => {});
}
