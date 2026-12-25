/* ผืนภาพของกราฟเสียง ความละเอียดสูง วาดใหม่เมื่อขนาดเปลี่ยน และรูปสำหรับบันทึก (แยกจาก draw.tsx BUGS ข้อ 1196) เนื้อโค้ดเดิม */
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

export type HiCanvas = HTMLCanvasElement & {
  __draw?: (g: CanvasRenderingContext2D, w: number, h: number, r: number) => void;
};
export const screenK = () => window.devicePixelRatio || 1;
/** ผ้าใบของรูปที่บันทึก เก็บภาพในแรมตั้งแต่แรก (willReadFrequently) ไม่ใช้การ์ดจอ ตอนแปลงเป็น PNG ไม่ต้องดึงภาพทั้งรูปจากการ์ดจอกลับมาเข้าแรมอีกก้อน
    (BUGS ข้อ 174.12 · วัดในโปรเซสสะอาด รูป 8,192 × 6,430 จุด ผ้าใบการ์ดจอกับผ้าใบที่สองใส่หัวรูปแล้ว toDataURL แรมเพิ่ม 1,241 MB
     ผ้าใบในแรมทั้งสองผืนกับ toBlob เพิ่ม 424 MB ผ้าใบในแรมผืนเดียวกับ toBlob เพิ่ม 224 MB เท่าตัวผ้าใบ) */
export function exportCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d", { willReadFrequently: true });
  return c;
}
/** วาดกราฟใหม่บนผ้าใบใหม่ที่ k เท่าของขนาดบนจอ ตัวหนังสือกับเส้นคม ไม่ใช่ขยายภาพ
    แถบรูปคลื่นกับความถี่ (data-rawdraw) ไม่มีตัวหนังสือ วาดเต็มพิกเซลจริงตรง ๆ ได้รายละเอียดครบทุกคอลัมน์ */
export function hiCopy(cv: HiCanvas, k: number): HTMLCanvasElement {
  const cw = cv.clientWidth,
    ch = cv.clientHeight,
    out = exportCanvas(Math.max(1, Math.round(cw * k)), Math.max(1, Math.round(ch * k)));
  const g = out.getContext("2d");
  if (!g) return out;
  if (!cv.__draw) {
    g.drawImage(cv, 0, 0, out.width, out.height);
    return out;
  }
  if (cv.dataset.rawdraw !== undefined) cv.__draw(g, out.width, out.height, 1);
  else {
    g.setTransform(k, 0, 0, k, 0, 0);
    cv.__draw(g, cw, ch, k);
  }
  return out;
}

/** บอกหน้าว่ามุมมองที่เปิดอยู่วาดรูปสำหรับบันทึกยังไง · ปุ่มบันทึกเรียก exportRef ตอนกด */
export function useExport(exportRef: RefObject<ExportDraw>, make: ExportDraw) {
  useLayoutEffect(() => {
    exportRef.current = make;
  });
}
/** รูปสำหรับบันทึก กว้าง outW จุด · 0 = ความละเอียดของจอ */
export type ExportDraw = (outW: number) => HTMLCanvasElement | null;
/** แบบเดียวกันของกราฟที่มีผ้าใบเดียว คัดลอกจากผ้าใบบนจอ */
export function useCanvasExport(exportRef: RefObject<ExportDraw>, ref: RefObject<HTMLCanvasElement | null>) {
  useExport(exportRef, (outW) =>
    ref.current ? hiCopy(ref.current, outW ? outW / ref.current.clientWidth : screenK()) : null,
  );
}
export function useCanvas(
  draw: (g: CanvasRenderingContext2D, w: number, h: number, r: number) => void,
  deps: unknown[],
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ref.current) (ref.current as HiCanvas).__draw = draw;
  });
  const [w, setW] = useState(0);
  const [cssH, setCssH] = useState(0);
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const read = () => {
      setW(cv.clientWidth);
      setCssH(cv.clientHeight);
    };
    const ro = new ResizeObserver(read);
    ro.observe(cv);
    read();
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv || !w) return;
    const r = window.devicePixelRatio || 1,
      h = cv.clientHeight;
    cv.width = Math.round(w * r);
    cv.height = Math.round(h * r);
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(r, 0, 0, r, 0, 0);
    draw(g, w, h, r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, cssH, ...deps]);
  return ref;
}
