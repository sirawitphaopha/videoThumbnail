/* ถามก่อนบันทึกเฟรมของหนัง HDR หรือ 10 บิต (BUGS ข้อ 170.5 ④ · ROADMAP 28.31.4 28.31.5)
   พี่กันเคาะ บันทึกเป็น HDR ระบบถามว่าเปลี่ยนเป็น HEIC ไหม ไม่เปลี่ยนก็บันทึกได้แต่เป็นภาพธรรมดา 8 บิต · เปลี่ยนแค่หนังเรื่องนั้น จำคำตอบไว้ตามเรื่อง
   หน้าไหนก็เรียก planRich ได้ หน้าต่างตัวเดียวอยู่ App.tsx (components/HdrAsk.tsx) อ่านค่าตั้งกับจำคำตอบในค่าตั้ง frameImg.hdrPick */
import { useSyncExternalStore } from "react";
import { grabApi, type ColorInfo } from "./api";

export type RichPlan = { format?: string; hdr: boolean };
export type HdrReq = { key: string; name: string; color: ColorInfo; done: (p: RichPlan | null) => void } | null;

let st: HdrReq = null;
const subs = new Set<() => void>();
const set = (v: HdrReq) => {
  st = v;
  subs.forEach((f) => f());
};
export const useHdrReq = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => st,
  );
export const finishHdr = (p: RichPlan | null) => {
  const r = st;
  set(null);
  r?.done(p);
};

const colors = new Map<string, Promise<ColorInfo | null>>();
/** ข้อมูลสีของหนัง จำไว้จนปิดโปรแกรม · อ่านไม่ได้นับเป็นหนังธรรมดา */
export const colorOf = (movie: string) => {
  let p = colors.get(movie);
  if (!p) {
    p = grabApi.color(movie).catch(() => null);
    colors.set(movie, p);
  }
  return p;
};

/** กุญแจของคำตอบที่จำไว้ เลขเรื่องบนชั้นวาง หรือที่อยู่ตัวเล็ก */
export const hdrKey = (movie: string, id: string | null) => id ?? movie.toLowerCase();

/** ตัดสินจากชนิดไฟล์ที่ตั้งกับคำตอบที่จำไว้ · ask = ต้องขึ้นหน้าต่างถาม */
export function richDecide(
  color: ColorInfo | null,
  format: string,
  pick: "heic" | "sdr" | undefined,
  png16 = true,
): RichPlan | "ask" {
  if (!color || (!color.hdr && !color.deep)) return { hdr: false };
  if (format === "heic") return { hdr: true };
  // ตั้งเป็น PNG และเปิด PNG 16 บิต เก็บสีเต็มได้โดยไม่ต้องเปลี่ยนชนิด ไม่ต้องถาม (AUDIT-2026-12-12 ข้อ 84 · BUGS ข้อ 482.9)
  if (format === "png" && png16) return { hdr: true };
  if (pick === "heic") return { format: "heic", hdr: true };
  if (pick === "sdr") return { hdr: false };
  return "ask";
}

/** แผนบันทึกของหนังเรื่องนี้ · หนังธรรมดาได้ทันที · หนัง HDR ที่ยังไม่เคยตอบ ขึ้นหน้าต่างถาม · ปิดหน้าต่างได้ null (ไม่บันทึก) */
export function planRich(movie: string, id: string | null): Promise<RichPlan | null> {
  return colorOf(movie).then((color) => {
    if (!color || (!color.hdr && !color.deep)) return { hdr: false };
    return new Promise<RichPlan | null>((done) => {
      st?.done(null);
      set({ key: hdrKey(movie, id), name: movie.split(/[\\/]/).pop() ?? movie, color, done });
    });
  });
}

// ทางลัดให้ตัวตรวจ check-framegrab-names เฉพาะรุ่นทดสอบ
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, { __hdrLib: { richDecide }, __hdrReq: () => st });
