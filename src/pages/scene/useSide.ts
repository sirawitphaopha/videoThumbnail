/* เรื่องที่เปิดอยู่อยู่คลังไหน ทั่วไปหรือผู้ใหญ่ และฉากไหนอยู่คลังเดียวกัน (BUGS ข้อ 1112 1145)
   ทุกอย่างในหน้าฉากที่พูดถึงเรื่องอื่น เมนูเปิดเรื่องอื่น แท็ก บทพูด รายการเล่นต่อกัน ผ่านตัวนี้ ชื่อกับภาพของสองคลังจึงไม่ปนกัน
   ใช้ตัวตัดสินเดียวกับคลังภาพ ยังไม่ได้เปิดเรื่องไหนคือคลังทั่วไป */
import { useMemo, useState } from "react";
import { scopeOf } from "../../lib/adultScope";
import type { SavedScene } from "../../lib/api";
import { useHome } from "../../lib/homeOf";
import { useLibrary } from "../../lib/library";
import { scenesAt, shelfOf } from "../gallery/galleryHome";
import type { Subject } from "./useSubject";

export type Side = {
  adult: boolean;
  /** ยังอ่านคลังหนังไม่เสร็จ เรื่องที่ติดป้ายเองอยู่คลังไหนยังไม่รู้ ห้ามแสดงของเรื่องอื่น */
  sure: boolean;
  mine: (list: SavedScene[]) => SavedScene[];
};
/** items ฉากของเรื่องที่เปิดอยู่ ยังมาไม่ถึงเป็น null */
export function useSide(subject: Subject | null, items: SavedScene[] | null): Side {
  const { movies, rules } = useHome(),
    { loaded } = useLibrary(),
    { path = "", movie = null } = subject ?? {},
    shelf = useMemo(() => shelfOf(movies), [movies]),
    m = (movie && shelf.id.get(movie)) || shelf.path.get(path),
    noted = items?.some((s) => s.adult),
    [was, setWas] = useState(false),
    adult = m
      ? scopeOf(m, rules) === "adult"
      : !!path &&
        // เล่นข้ามเรื่องอยู่ ฉากของเรื่องใหม่ยังมาไม่ถึง ถือว่าคลังเดิมไปก่อน ไม่งั้นแผงรวมหายแวบแล้วเลิกเล่น
        ((noted ?? was) || scopeOf({ id: movie ?? "", path, root: "" }, rules) === "adult");
  if (adult !== was) setWas(adult);
  return useMemo(() => {
    const mine = (list: SavedScene[]) =>
      loaded ? scenesAt(adult ? "adult" : "regular", list, shelf, rules).map((x) => x.scene) : [];
    return { adult, sure: loaded, mine };
  }, [adult, loaded, shelf, rules]);
}
