/* แก้ช่วงบนเส้นเวลา ตั้งปลายจากเฟรมที่เห็น จำเป็นฉากใหม่ (BUGS ข้อ 1112) · แยกจาก useScenePage.ts ตามตัวเฝ้าขนาดไฟล์
   ไม่มี hook เรียกตอนวาดได้ แบบเดียวกับ watchActions.ts */
import type { SavedScene } from "../../lib/api";
import { moveEdge, type Edge, type Frames } from "../../lib/scene/strip";
import { has, timesOf } from "./sceneCalc";
import type { Subject } from "./useSubject";
import type { SceneSet } from "./useScenes";
import type { Stage } from "./useStage";

/** กดเริ่มฉากหรือจบฉากนอกฉากที่เลือก ได้ช่วงใหม่ยาวเท่านี้ไว้ก่อน แล้วค่อยตั้งอีกปลาย */
const NEW_MS = 5_000;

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
};
export function rangeActs({ stage, set, subject, movieId, cur, range, ready, count, setSel, setDraft }: RangeIn) {
  const { fr, frame, w } = stage;
  /** ใช้ช่วงนี้ ฉากที่เลือกบันทึกเลย ช่วงใหม่รอกดจำ */
  const setRange = (r: Frames, label: string) => {
    if (!cur) setDraft(r);
    else if (fr && (r.a !== cur.frames[0] || r.b !== cur.frames[1] + 1))
      void set.change(cur, timesOf(r, fr, w.table), label);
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
