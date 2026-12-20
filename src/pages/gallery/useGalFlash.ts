/* เลื่อนไปหาภาพในคลังภาพแล้วกะพริบบอก · แยกจาก GalleryPage.tsx */
import { useEffect, useState } from "react";

/** view เปลี่ยนเมื่อรายการที่เห็นเปลี่ยน ภาพที่ยังไม่ขึ้นจอได้หาใหม่อีกรอบ · ตอบตัวสั่งกะพริบด้วยรหัสภาพ */
export function useGalFlash(view: string) {
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const el = document.querySelector<HTMLElement>(`[data-gal-cell="${CSS.escape(flash)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.setAttribute("data-gal-flash", "1");
    const t = window.setTimeout(() => {
      el.removeAttribute("data-gal-flash");
      setFlash(null);
    }, 2400);
    return () => {
      window.clearTimeout(t);
      el.removeAttribute("data-gal-flash");
    };
  }, [flash, view]);
  return setFlash;
}
