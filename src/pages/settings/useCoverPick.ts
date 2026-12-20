/* เลือกหลายเรื่องในหน้าตรวจทานปกก่อนดึงปกใหม่ (BUGS ข้อ 783 783.1)
   ต้องเปิดโหมดเลือกก่อน การ์ดจึงกดเลือกได้ · เปลี่ยนตัวกรองหรือคำค้นแล้วเรื่องที่เลือกไว้ยังอยู่ · ปิดโหมดแล้วล้างที่เลือก */
import { useState } from "react";
import type { CoverRec } from "../../lib/api";

export type CoverPick = ReturnType<typeof useCoverPick>;

/** recs ทุกเรื่องในทะเบียน · shown เรื่องที่ตัวกรองกับช่องค้นหาแสดงอยู่ */
export function useCoverPick(recs: CoverRec[], shown: CoverRec[]) {
  const [on, setOn] = useState(false);
  const [codes, setCodes] = useState<ReadonlySet<string>>(new Set());
  const picked = recs.filter((r) => codes.has(r.code));
  const all = shown.length > 0 && shown.every((r) => codes.has(r.code));
  const flip = (list: CoverRec[], on: boolean) =>
    setCodes((prev) => {
      const next = new Set(prev);
      for (const r of list) {
        if (on) next.add(r.code);
        else next.delete(r.code);
      }
      return next;
    });
  return {
    picked,
    all,
    has: (r: CoverRec) => codes.has(r.code),
    toggle: (r: CoverRec) => flip([r], !codes.has(r.code)),
    toggleShown: () => flip(shown, !all),
    on,
    open: () => setOn(true),
    close: () => {
      setOn(false);
      setCodes(new Set());
    },
  };
}
