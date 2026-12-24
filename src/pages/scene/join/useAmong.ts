/* ฉากของรหัสที่เลือกไว้ รวมฉากของเรื่องอื่น (BUGS ข้อ 1112) · ได้ชิ้นเดิมจนกว่าฉากหรือลำดับเปลี่ยนจริง
   ถามฉากของทุกเรื่องเฉพาะตอนต้องใช้ · items ฉากของเรื่องที่เปิดอยู่ มีค่าที่เพิ่งแก้แล้ว */
import { useMemo } from "react";
import type { SavedScene } from "../../../lib/api";
import { useSavedScenes } from "../../../lib/savedScenes";
import { among } from "../../../lib/scene/joinCalc";

const WHOLE = {};
export function useAmong(ids: string[], items: SavedScene[], on: boolean) {
  const all = useSavedScenes(on ? WHOLE : null).items,
    scenes = useMemo(() => among(ids, all, items), [ids, all, items]);
  return { scenes, /** ฉากของเรื่องอื่นยังมาไม่ครบ */ waiting: on && !all && scenes.length < ids.length };
}
