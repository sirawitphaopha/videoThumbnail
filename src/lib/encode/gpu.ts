/* ตัวการ์ดจอที่ใช้ได้ในเครื่องนี้ (venc_gpu · BUGS ข้อ 1075 · รายงานข้อ 4.1) · Rust ลองเข้ารหัสจริงครั้งแรกครั้งเดียวแล้วจำไว้
   ยังไม่รู้ผลต่างจากใช้ไม่ได้ ระหว่างลองจึงเลือกได้ตามปกติ */
import { useSyncExternalStore } from "react";
import { vencodeApi, type EncodeGpu } from "../api";

type State = { list: EncodeGpu[] | null; busy: boolean; error: string | null };
let state: State = { list: null, busy: false, error: null };
const subs = new Set<() => void>();
const put = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};

export async function tryGpu(again: boolean) {
  if (state.busy) return;
  put({ busy: true, error: null });
  try {
    put({ list: (await vencodeApi.gpu(again)) ?? [] });
  } catch (e) {
    put({ error: String(e) });
  } finally {
    put({ busy: false });
  }
}

const sub = (cb: () => void) => {
  subs.add(cb);
  if (!state.list && !state.error) void tryGpu(false);
  return () => {
    subs.delete(cb);
  };
};
export const useGpu = () => useSyncExternalStore(sub, () => state);
/** ใช้ไม่ได้เพราะอะไร null คือใช้ได้หรือยังไม่รู้ */
export const gpuWhy = (list: EncodeGpu[] | null, id: string): string | null => {
  const g = list?.find((x) => x.id === id);
  return g && !g.ok ? g.why || "เครื่องนี้ใช้ตัวนี้ไม่ได้" : null;
};
