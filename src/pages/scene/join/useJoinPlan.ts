/* ต่อตรง ๆ ได้ไหม และแต่ละฉากเริ่มเร็วขึ้นเท่าไหร่ ถาม Rust ทุกครั้งที่ฉากหรือลำดับเปลี่ยน (BUGS ข้อ 1112)
   สลับลำดับแล้วคำตอบเดิมยังอยู่บนจอจนได้ของใหม่ ตัวเลขไม่กะพริบ · เปลี่ยนชุดฉากเริ่มนับหนึ่งใหม่ */
import { useEffect, useState } from "react";
import { sceneApi, type CutPlan, type JoinPlan, type SavedScene } from "../../../lib/api";
import { whyOf } from "../make/useWork";

type Got = { key: string; set: string; plan: JoinPlan | null; cuts: Map<string, CutPlan>; failed: string | null };
const NONE: Got = { key: "", set: "", plan: null, cuts: new Map(), failed: null };

export function useJoinPlan(scenes: SavedScene[], on: boolean) {
  const [got, setGot] = useState<Got>(NONE),
    [round, setRound] = useState(0),
    /** ช่วงของฉากอยู่ในกุญแจด้วย แก้ปลายฉากแล้วคำตอบเดิมใช้ไม่ได้ */
    marks = scenes.map((s) => `${s.id}:${s.frames.join("-")}:${s.here}`),
    key = `${round}|${marks.join("|")}`,
    set = [...marks].sort().join("|"),
    ask = on && scenes.length > 1;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const ids = scenes.map((s) => s.id);
    Promise.all([sceneApi.joinPlan(ids), sceneApi.cutPlan(ids)]).then(
      ([plan, cuts]) =>
        live && setGot({ key, set, plan, cuts: new Map(ids.map((id, i) => [id, cuts[i]!])), failed: null }),
      (e: unknown) => live && setGot({ ...NONE, key, set, failed: whyOf(e) }),
    );
    return () => {
      live = false;
    };
  }, [key, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const seen = ask && got.set === set ? got : NONE;
  return {
    plan: seen.plan,
    cuts: seen.cuts,
    failed: seen.failed,
    /** คำตอบบนจอเป็นของลำดับนี้แล้ว */
    fresh: seen.key === key,
    again: () => setRound((n) => n + 1),
  };
}
