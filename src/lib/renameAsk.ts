/* หน้าต่างชื่อหนังซ้ำกับหน้าต่างเปลี่ยนชื่อหนัง ของหน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170.5 ① · ROADMAP 28.31.1)
   หน้าไหนก็เรียก askClash หรือ askRename ได้ หน้าต่างตัวเดียวอยู่ App.tsx (components/RenameAsk.tsx)
   หนังที่เปิดใน mpv ของหน้าดูหนัง ปิดไฟล์ก่อนเปลี่ยนชื่อ (ไฟล์ที่เปิดอยู่ Windows ไม่ให้เปลี่ยนชื่อ) แล้วเปิดใหม่ที่เวลาเดิมด้วยชื่อใหม่ */
import { useSyncExternalStore } from "react";

export type RenameAsk = { kind: "clash" | "rename"; movie: string; others: string[] } | null;

let st: RenameAsk = null;
const subs = new Set<() => void>();
const set = (v: RenameAsk) => {
  st = v;
  subs.forEach((f) => f());
};
export const useRenameAsk = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => st,
  );
export const closeRenameAsk = () => set(null);

/** บันทึกไม่ได้เพราะชื่อหนังชนกับเรื่องอื่น · others ที่อยู่ของเรื่องที่ชน */
export const askClash = (movie: string, others: string[]) => set({ kind: "clash", movie, others });
/** คลิกขวาเปลี่ยนชื่อหนัง */
export const askRename = (movie: string) => set({ kind: "rename", movie, others: [] });

// ทางลัดให้ตัวตรวจ check-framegrab เฉพาะรุ่นทดสอบ
if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __renameAsk: () => st });
