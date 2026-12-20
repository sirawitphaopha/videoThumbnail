/* จังหวะเปิด คีย์ลัด และป้ายวิธีใช้ที่หายเองของตัวดูรูปเต็มจอ */
import { useEffect } from "react";
import { isKey } from "../../lib/keymap";
import type { ViewerState } from "./useViewerState";
import type { ViewerProps } from "./viewerBase";
import type { ViewerZoom } from "./viewerZoom";

export function useViewerKeys(
  { setOpen, setSettled, setHintVisible, scale }: ViewerState,
  { zoomTo, fit }: ViewerZoom,
  { hasPrev, hasNext, onPrev, onNext }: ViewerProps,
) {
  // ── เปิด (จังหวะขยาย) + วัดขนาดไฟล์ ──
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    const t = setTimeout(() => setSettled(true), 450);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── คีย์ลัด (ผูกใหม่เมื่อ scale เปลี่ยน เพื่อใช้ค่าล่าสุด) ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // คีย์มาจากทะเบียนกลาง keymap.ts ตั้งใหม่ได้ในหน้าตั้งค่า (BUGS ข้อ 162.3)
      if (isKey(e, "viewer.zoom-in")) zoomTo(scale * 1.25);
      else if (isKey(e, "viewer.zoom-out")) zoomTo(scale * 0.8);
      else if (isKey(e, "viewer.fit")) fit();
      else if (isKey(e, "viewer.prev") && hasPrev && onPrev) onPrev();
      else if (isKey(e, "viewer.next") && hasNext && onNext) onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, hasPrev, hasNext]);

  // ป้ายบอกวิธีใช้ → จางหายเองใน 4 วินาที
  useEffect(() => {
    const t = setTimeout(() => setHintVisible(false), 4000);
    return () => clearTimeout(t);
  }, [setHintVisible]);
}
