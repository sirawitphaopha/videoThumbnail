/* หาของในหน้าจอเฉพาะส่วนที่เห็น ข้ามหน้าที่ซ่อนอยู่ทั้งหน้า (BUGS ข้อ 693.2)
   หน้าที่เคยเปิดถูกเก็บไว้ทุกหน้า รวมกันหมื่นกว่าชิ้น ตัวที่กวาดทั้งหน้าจอทุกครั้งที่มีอะไรเปลี่ยนจึงช้าตามจำนวนหน้าที่เปิดไว้ */
import { useLayoutEffect } from "react";

/** ส่วนที่ปิดอยู่ตอนนี้ หน้าที่ซ่อน กับหัวข้อตั้งค่าที่ไม่ได้เปิด · แต่ละส่วนลงชื่อเอง ไม่ต้องค้นทั้งหน้าจอ */
const off = new Set<HTMLElement>();
/** ส่วนนี้เปิดหรือปิดอยู่ · เพิ่งเปิดแล้วเรียกตัวที่ข้ามส่วนปิดไว้ให้กลับมาดู */
export function usePark(ref: React.RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      queueMicrotask(pageShown);
      return;
    } // หลังทุกส่วนลงชื่อครบ ก่อนจอวาด
    off.add(el);
    return () => {
      off.delete(el);
    };
  }, [ref, open]);
}

/** อยู่ในส่วนที่ปิดอยู่ไหม */
export function isParked(e: Element): boolean {
  if (off.size) for (let p: Element | null = e; p; p = p.parentElement) if (off.has(p as HTMLElement)) return true;
  return false;
}

/** รากของส่วนที่เห็น ไล่จาก body ลงไปตามทางที่มีส่วนปิดอยู่ แล้วเก็บกิ่งที่เหลือ · ไม่มีส่วนปิดได้ทั้ง body */
function liveRoots(): { roots: Element[]; path: Iterable<Element> } {
  const path = new Set<Element>();
  for (const e of off)
    for (let p = e.parentElement; p && !path.has(p) && !off.has(p); p = p.parentElement) {
      path.add(p);
      if (p === document.body) break;
    }
  if (!path.size) return { roots: [document.body], path: [] };
  // ทางที่ขึ้นไปชนส่วนปิดอีกชั้น (หัวข้อตั้งค่าในหน้าตั้งค่าที่ซ่อน) ไม่ถึง body ตัดทิ้ง
  const roots: Element[] = [];
  const walk = (p: Element) => {
    for (const ch of Array.from(p.children)) {
      if (off.has(ch as HTMLElement)) continue;
      if (path.has(ch)) {
        live.push(ch);
        walk(ch);
      } else roots.push(ch);
    }
  };
  const live: Element[] = [document.body];
  walk(document.body);
  return { roots, path: live };
}

export function liveAll<T extends Element = HTMLElement>(sel: string): T[] {
  const { roots, path } = liveRoots(),
    out: T[] = [];
  for (const p of path) if (p.matches(sel)) out.push(p as T);
  for (const r of roots) {
    if (r.matches(sel)) out.push(r as T);
    out.push(...Array.from(r.querySelectorAll<T>(sel)));
  }
  return out;
}

/** หน้าหนึ่งเพิ่งขึ้นจอ ตัวที่ข้ามหน้าซ่อนไว้ต้องกลับมาดูหน้านั้น */
const shown = new Set<() => void>();
export const onPageShown = (f: () => void) => {
  shown.add(f);
  return () => {
    shown.delete(f);
  };
};
export const pageShown = () => shown.forEach((f) => f());
