/* ลากไฟล์หรือโฟลเดอร์จาก Explorer มาวางในหน้า encode (BUGS ข้อ 1069) · หน้าที่ซ่อนอยู่ไม่รับ */
import { useEffect, useRef, useState } from "react";
import { inApp } from "../../lib/api";
import { usePageActiveRef } from "../../lib/pageActive";

/** คืนว่ากำลังลากอยู่เหนือหน้านี้ไหม */
export function useFileDrop(take: (paths: string[]) => void): boolean {
  const [over, setOver] = useState(false);
  const active = usePageActiveRef();
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    void import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent(({ payload: p }) => {
          // โหมดพัฒนาติดตัวฟังสองรอบ ตัวแรกยังถอดไม่เสร็จก็ไม่รับแล้ว
          if (!live || !active.current) return;
          setOver(p.type === "enter" || p.type === "over");
          if (p.type === "drop" && p.paths.length) latest.current(p.paths);
        }),
      )
      .then((u) => {
        if (live) off = u;
        else u();
      });
    return () => {
      live = false;
      off?.();
    };
  }, [active]);
  return over;
}
