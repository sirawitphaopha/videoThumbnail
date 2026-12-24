/* งานตัดหรือรวมที่กำลังทำ ความคืบหน้า หยุด และผล (scene_cut scene_join · BUGS ข้อ 1112) · หยุดเองไม่ใช่ข้อผิดพลาด
   Rust คืน null คือส่งเข้าคิว encode แล้ว ไฟล์ยังไม่มีตอนนี้ */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { sceneApi } from "../../../lib/api";

export type WorkState<T> =
  | { at: "idle" }
  | { at: "busy"; done: number; stopping: boolean }
  | { at: "made"; got: T }
  | { at: "queued" }
  | { at: "failed"; why: string };
const IDLE = { at: "idle" } as const;
export const whyOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** id ของฉากที่ตัด · null คือกำลังรวม */
export function useWork<T>(id: string | null) {
  const [state, setState] = useState<WorkState<T>>(IDLE),
    running = useRef(false),
    stopped = useRef(false);
  useEffect(() => {
    const off = listen<{ id: string | null; done: number }>("scene-progress", ({ payload }) => {
      if (payload.id === id) setState((s) => (s.at === "busy" ? { ...s, done: payload.done } : s));
    });
    return () => {
      // ปิดหน้าต่างกลางทาง ไม่ทิ้งงานไว้เบื้องหลังโดยไม่มีที่ให้ดู
      stopped.current = true;
      if (running.current) void sceneApi.stop().catch(() => {});
      void off.then((f) => f());
    };
  }, [id]);

  const run = async (work: () => Promise<T | null>) => {
    if (running.current) return;
    running.current = true;
    stopped.current = false;
    setState({ at: "busy", done: 0, stopping: false });
    try {
      const got = await work();
      setState(got === null ? { at: "queued" } : { at: "made", got });
    } catch (e) {
      setState(stopped.current ? IDLE : { at: "failed", why: whyOf(e) });
    } finally {
      running.current = false;
    }
  };
  const stop = () => {
    if (state.at !== "busy" || state.stopping) return;
    stopped.current = true;
    setState({ ...state, stopping: true });
    void sceneApi.stop().catch(() => {});
  };
  /** แก้ค่าแล้ว ผลรอบก่อนไม่ใช่ของค่านี้ */
  const forget = () => setState((s) => (s.at === "busy" ? s : IDLE));
  return { state, busy: state.at === "busy", run, stop, forget };
}
export type Work<T> = ReturnType<typeof useWork<T>>;
