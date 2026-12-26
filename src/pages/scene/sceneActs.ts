/* ลบฉาก เล่นหรือหยุด ส่งฉากไปแตกเฟรม (BUGS ข้อ 1112) · แยกจาก useScenePage.ts ตามตัวเฝ้าขนาดไฟล์
   ไม่มี hook เรียกตอนวาดได้ แบบเดียวกับ rangeActs.ts */
import type { SavedScene } from "../../lib/api";
import type { GrabReq } from "../../lib/grabJob";
import { clock1 } from "../../lib/scene/scale";
import type { Frames } from "../../lib/scene/strip";
import { firstMs } from "../../lib/watchJob";
import { has } from "./sceneCalc";
import type { RemovedNote } from "./useScenePage";
import type { SceneSet } from "./useScenes";
import type { Stage } from "./useStage";
import type { Subject } from "./useSubject";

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
export function sceneActs(p: SceneIn) {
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
    if (!(await set.remove(s, back, trash))) return;
    const files = trash ? ` ส่ง ${s.files?.length ?? 0} ไฟล์ลงถังขยะ` : "";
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
