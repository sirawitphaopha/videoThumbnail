/* ชิ้นประกอบของเมนูคลิกขวา ชนิดข้อมูล เครื่องหมายท้ายข้อ ตัวจำตำแหน่งที่คลิก คัดลอกข้อความ (แยกจาก CtxMenu.tsx BUGS ข้อ 866) */
import { useState, type ReactNode } from "react";
import { Check as LuCheck, ChevronRight as LuChevronRight } from "lucide-react";
import { Swap } from "./icons";

export type CtxItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** เหตุผลที่กดไม่ได้ · null หรือไม่ส่ง = กดได้ */
  why?: string | null;
  run?: () => void;
  /** ข้อที่เลือกอยู่ ขึ้นเครื่องหมายถูกท้ายข้อ (เมนูย่อยเลือกแทร็ก BUGS ข้อ 175.90) */
  on?: boolean;
  /** ข้อความสั้นท้ายข้อ ชิดขวาตรงแนวกันทุกข้อ เช่นจำนวนเรื่อง (BUGS ข้อ 178.23) */
  hint?: string;
  /** ป้ายมีกรอบหน้าข้อความท้ายข้อ เช่นนามสกุลไฟล์ (BUGS ข้อ 179.10) */
  tag?: string;
  /** ป้ายเล็กหน้าชื่อ แบบป้าย PNG แต่วางซ้ายสุด เช่น จับคู่ (BUGS ข้อ 272) */
  lead?: string;
  /** ข้อย่อย กดข้อนี้แล้วกาง */
  sub?: CtxItem[];
  /** แถวให้ดาวห้าดวง */
  stars?: { value: number; onRate: (n: number) => void };
};

/** ถูกท้ายข้อที่เลือกอยู่ */
export const MmCheck = () => (
  <Swap
    L={LuCheck}
    c={
      <svg
        className="mm-on"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="เลือกอยู่"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    }
  />
);
/** ลูกศรท้ายข้อที่มีเมนูย่อย */
export const MmMore = () => (
  <Swap
    L={LuChevronRight}
    c={
      <svg
        className="mm-more"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    }
  />
);

/** คัดลอกข้อความ · ตัวตรวจในโหมดพัฒนาเก็บลง __shelfClipOut ไม่แตะคลิปบอร์ดของคนที่ใช้คอม */
export async function copyText(text: string) {
  const w = window as unknown as { __shelfClipOut?: string[] };
  if (import.meta.env.DEV && w.__shelfClipOut) {
    w.__shelfClipOut.push(text);
    return;
  }
  await navigator.clipboard.writeText(text);
}

/** สถานะเมนูที่เปิดอยู่ · open(x, y, ค่าเฉพาะของเมนู) */
export function useCtx<T>() {
  const [at, setAt] = useState<{ x: number; y: number; v: T } | null>(null);
  return {
    at,
    open: (e: { clientX: number; clientY: number; preventDefault: () => void }, v: T) => {
      e.preventDefault();
      setAt({ x: e.clientX, y: e.clientY, v });
    },
    close: () => setAt(null),
  };
}
