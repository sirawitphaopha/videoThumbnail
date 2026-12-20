/* ส่งหนังมาแตกเฟรมจากหน้าอื่น แล้วมีปุ่มกลับหน้าที่ส่งมา (BUGS ข้อ 888.1) */
import { useState } from "react";
import type { Page } from "../../components/Sidebar";
import { BACK } from "../../lib/backLabel";
import { requestGrab, type GrabReq } from "../../lib/grabJob";

export function useGrabNav(page: Page, setPage: (p: Page) => void) {
  const [from, setFrom] = useState<Page | null>(null);
  const label = from && BACK[from];
  return {
    open: (r: GrabReq) => {
      requestGrab(r);
      if (page !== "framegrab") setFrom(page);
      setPage("framegrab");
    },
    /** เข้าหน้านี้จากเมนูเอง ไม่มีหน้าให้กลับ */
    forget: () => setFrom(null),
    /** มาหาปกจากหน้าใส่โปสเตอร์ ปุ่มใช้ภาพนี้เป็นปกเป็นปุ่มหลัก */
    forCover: from === "poster",
    back:
      from && label
        ? {
            label,
            run: () => {
              setFrom(null);
              setPage(from);
            },
          }
        : null,
  };
}
