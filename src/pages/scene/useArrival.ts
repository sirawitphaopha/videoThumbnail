/* ภาพ ฉาก และช่วงที่เห็นตอนเปิดเรื่อง ตอนสั่งไปฉากหรือประโยค และตอนกลับมาหน้านี้ (BUGS ข้อ 1112)
   แยกจาก useScenePage.ts ตามตัวเฝ้าขนาดไฟล์ */
import { useEffect, useReducer, useRef, type RefObject } from "react";
import type { SavedScene } from "../../lib/api";
import { lineFrames, type LineSpan } from "../../lib/scene/lineCalc";
import { around, type Frames } from "../../lib/scene/strip";
import { getWatch } from "../../lib/watchJob";
import { framesOf, sceneNear } from "./sceneCalc";
import type { Want } from "./useSubject";
import type { Stage } from "./useStage";
import type { View } from "./useView";

type ArrivalIn = {
  active: boolean;
  path: string | null;
  items: SavedScene[];
  /** ได้คำตอบแล้วว่าเรื่องนี้มีฉากอะไร */
  listed: boolean;
  ready: boolean;
  gone: boolean;
  count: number;
  draft: Frames | null;
  stage: Stage;
  view: View;
  wantRef: RefObject<Want | null>;
  reload: () => Promise<void>;
  /** มีฉากที่เลือกอยู่ */
  chosen: boolean;
  setSel: (id: string | null) => void;
  setDraft: (r: Frames | null) => void;
  onAnim: (s: SavedScene) => void;
  /** มาเรื่องใหม่แล้ว */
  onMoved: () => void;
};
export function useArrival(p: ArrivalIn) {
  const { active, path, items, listed, ready, gone, count, draft, stage, view, wantRef, setSel, setDraft } = p,
    { frame, fr, w } = stage;
  /** เรื่องที่เลือกฉากแรกให้แล้ว */
  const begun = useRef<string | null>(null);

  const land = (at: number) => {
    stage.pause();
    void stage.land(at);
  };
  /** เปิดฉากนี้ เส้นซูมเห็นทั้งฉาก ภาพอยู่เฟรมแรก */
  const open = (s: SavedScene) => {
    setSel(s.id);
    setDraft(null);
    view.fit(framesOf(s));
    if (ready) land(s.frames[0]);
  };
  /** ฉากที่เพิ่งจำ รายชื่อยังมาไม่ถึง ใช้ช่วงของมันแทนไปก่อน เส้นเวลาจึงไม่ว่าง */
  const openKept = (s: SavedScene) => {
    open(s);
    setDraft(framesOf(s));
  };
  /** ไปช่วงนี้ ยังไม่ใช่ฉาก แต่ปรับปลายแล้วกดจำต่อได้เลย · ตรงกับฉากที่จำไว้แล้วเลือกฉากนั้น */
  const openSpan = (r: Frames) => {
    const same = items.find((s) => s.frames[0] === r.a && s.frames[1] === r.b - 1);
    if (same) return open(same);
    setSel(null);
    setDraft(r);
    view.fit(r);
    land(r.a);
  };
  /** ไปเฟรมที่ประโยคนี้ขึ้น · ตารางเฟรมยังไม่มาคืน false */
  const openLine = (line: LineSpan) => {
    if (!ready || !fr || !w.table) return false;
    openSpan(lineFrames(line, fr, w.table));
    return true;
  };

  // ไปดูหนังต่อแล้วกลับมาที่เวลาอื่น เลือกฉากที่ดูอยู่ใหม่ รวมฉากที่เพิ่งจำจากหน้านั้น
  const left = useRef<string | null>(null),
    /** ภาพกับช่วงที่เลือกค้างไว้ เปลี่ยนอย่างไหนก็เลือกฉากใหม่ */
    seen = `${frame} ${w.picked?.a} ${w.picked?.b}`,
    [, look] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!active) {
      left.current = seen;
      return;
    }
    // ฉากที่เลือกไว้ถูกลบระหว่างไม่อยู่ เลือกใหม่แม้กลับมาที่ภาพเดิม (BUGS ข้อ 1492)
    if (left.current === null || (left.current === seen && p.chosen) || draft) return;
    let live = true;
    void p.reload().then(() => {
      if (!live) return;
      begun.current = null;
      look();
    });
    return () => {
      live = false;
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // เปิดเรื่องใหม่ ไปที่สั่งมา หรือเลือกฉากที่ดูอยู่ ไม่มีเอาฉากใกล้สุด · ไม่ย้ายภาพที่ดูอยู่ เว้นแต่สั่งมา
  const of = useRef(path),
    known = listed && (ready || gone);
  // ดูทุกครั้งที่วาด ทำจริงครั้งเดียวต่อเรื่อง (begun)
  useEffect(() => {
    if (!path) begun.current = null;
    const want = wantRef.current?.path === path ? wantRef.current : null,
      asked = want?.scene ? items.find((s) => s.id === want.scene) : undefined;
    // ตารางเฟรมยังไม่มา เลือกฉากที่สั่งมาไว้ก่อน รายละเอียดขึ้นได้เลย
    if (asked && begun.current !== path && !known) setSel(asked.id);
    // เรื่องเดิมที่เปิดอยู่แล้ว สั่งไปที่อื่นมาอีกก็ต้องไป
    if (!path || !known || (begun.current === path && !want)) return;
    begun.current = path;
    if (of.current !== path) p.onMoved();
    of.current = path;
    if (want) wantRef.current = null;
    setDraft(null);
    if (asked) {
      open(asked);
      if (want?.anim && !gone) p.onAnim(asked);
      return;
    }
    if (want?.line && openLine(want.line)) return;
    // ช่วงที่เลือกค้างไว้จากหน้าดูหนังก่อน (BUGS ข้อ 1472)
    const { picked } = getWatch(),
      s = items.find((x) => x.frames[0] === picked?.a && x.frames[1] === picked.b) ?? sceneNear(items, frame);
    setSel(s?.id ?? null);
    if (!s) return view.all();
    const seen = around(framesOf(s), count),
      pad = (seen.b - seen.a) / 12;
    view.set({ a: Math.min(seen.a, frame - pad), b: Math.max(seen.b, frame + pad) });
  });

  return { open, openKept, openLine };
}
