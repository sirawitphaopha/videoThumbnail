/* ชุดไอคอนที่ใช้ทั้งโปรแกรม (BUGS ข้อ 608 พี่กันสั่ง "เปลี่ยนทุก icon เป็นของ lucid เเต่อันเ่าไม่ลบนะ เก็บไว้ เเต่ให้ในปุ่มตั้งค่ามันเปิดเลือกได้ เเต่ตั้งต้นเอาของลูซิด")
   lucide = ไอคอนจาก Lucide (ตั้งต้น) · classic = ชุดเดิมที่วาดเองในโปรแกรม เก็บไว้ครบไม่ลบ
   จำในเครื่องแบบเดียวกับฟอนต์ชื่อโปรแกรม (ms.iconSet · nameFont.ts) ไอคอนทุกตัวอ่านค่านี้ทันทีโดยไม่ต้องส่งต่อผ่านทุกหน้า */
import { useSyncExternalStore } from "react";

export type IconSet = "lucide" | "classic";
const KEY = "ms.iconSet";
let current: IconSet = (() => {
  try {
    return localStorage.getItem(KEY) === "classic" ? "classic" : "lucide";
  } catch {
    return "lucide";
  }
})();
const subs = new Set<() => void>();

export function setIconSet(s: IconSet | undefined | null) {
  const next: IconSet = s === "classic" ? "classic" : "lucide";
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* จำไม่ได้ ใช้ได้รอบนี้ */
  }
  subs.forEach((f) => f());
}

export function useIconSet(): IconSet {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => current,
  );
}
