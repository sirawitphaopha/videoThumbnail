/* คำขอให้คลังภาพผู้ใหญ่กรองท่าหรือแท็กคำนี้ (BUGS ข้อ 1232) · หน้าที่ส่งเรียก showScenesOf ตัวเดียว useMakeNav.ts พาไปหน้านั้นให้
   รูปเดียวกับ lib/galleryJump.ts รับไปแล้วล้าง ไม่กรองซ้ำตอนกลับมาหน้านี้อีก */
import { useSyncExternalStore } from "react";

let pending: string | null = null;
const subs = new Set<() => void>();
const put = (tag: string | null) => {
  pending = tag;
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
let go: (() => void) | null = null;
export const receiveGalleryTag = (f: () => void) => {
  go = f;
  return () => {
    if (go === f) go = null;
  };
};
/** ไปคลังภาพผู้ใหญ่ที่เห็นเฉพาะท่าหรือแท็กคำนี้ */
export const showScenesOf = (tag: string) => {
  put(tag);
  go?.();
};
export const useGalleryTag = () => useSyncExternalStore(sub, () => pending);
export const takeGalleryTag = () => put(null);
