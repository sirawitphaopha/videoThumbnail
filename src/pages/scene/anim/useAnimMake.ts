/* ทำไฟล์จริง ความคืบหน้า หยุด และผลที่ได้ (anim_make · BUGS ข้อ 1113) · หยุดเองไม่ใช่ข้อผิดพลาด */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { animApi, type AnimMade, type AnimSpec } from "../../../lib/api/anim";

type State =
  | { at: "idle" }
  | { at: "making"; done: number; stopping: boolean }
  | { at: "made"; made: AnimMade }
  | { at: "failed"; why: string };
const IDLE: State = { at: "idle" };

export function useAnimMake(path: string, id: string) {
  const [state, setState] = useState<State>(IDLE),
    stopped = useRef(false);
  useEffect(() => {
    const off = listen<{ id: string; done: number }>("anim-progress", ({ payload }) => {
      if (payload.id === id) setState((s) => (s.at === "making" ? { ...s, done: payload.done } : s));
    });
    return () => {
      // ปิดหน้าต่างกลางทาง ไม่ทิ้งงานไว้เบื้องหลังโดยไม่มีที่ให้ดู
      stopped.current = true;
      void animApi.stop(id).catch(() => {});
      void off.then((f) => f());
    };
  }, [id]);

  const make = async (spec: AnimSpec, name: string) => {
    if (state.at === "making") return;
    stopped.current = false;
    setState({ at: "making", done: 0, stopping: false });
    try {
      setState({ at: "made", made: await animApi.make(path, spec, name, id) });
    } catch (e) {
      setState(stopped.current ? IDLE : { at: "failed", why: e instanceof Error ? e.message : String(e) });
    }
  };
  const stop = () => {
    if (state.at !== "making" || state.stopping) return;
    stopped.current = true;
    setState({ ...state, stopping: true });
    void animApi.stop(id).catch(() => {});
  };
  /** แก้ค่าแล้ว ผลรอบก่อนไม่ใช่ของค่านี้ */
  const forget = () => setState((s) => (s.at === "making" ? s : IDLE));
  return { state, making: state.at === "making", make, stop, forget };
}
export type AnimMaking = ReturnType<typeof useAnimMake>;
