/* เปิดหน้าดูหนังจากหน้าอื่น แล้วปิดหนังกลับหน้าที่เปิดมา (ย้ายจาก App.tsx ตอนแบ่งไฟล์ BUGS ข้อ 944.9)
   เปิดจากชั้นวาง ปิดหนังแล้วกลับชั้นวาง (BUGS ข้อ 278 พี่กันสั่ง "เราเปิดดูจากชั้นหนัง พอปิดเเล้วมันต้องกลับไปชั้นหนัง")
   กลับหน้าที่เปิดหนังมา เช่นคลังหนังผู้ใหญ่ ไม่ใช่ชั้นวางปกติเสมอ (BUGS ข้อ 651) */
import { useRef } from "react";
import type { Page } from "../../components/Sidebar";
import { watchOpen } from "../../lib/watchJob";

export function useWatchNav(page: Page, setPage: (p: Page) => void) {
  const fromShelf = useRef(false);
  const fromPage = useRef<Page>("shelf");
  const open = (path: string, id: string | null, ms = 0, play = false, shelf = false, fromStart = false) => {
    fromShelf.current = shelf;
    fromPage.current = page;
    // ไปหน้าก่อนแล้วค่อยเปิด มาจากหน้าติดแท็กจะได้ไม่ไปเปิดในที่ของหน้านั้น (BUGS ข้อ 1474)
    setPage("watch");
    watchOpen(path, id, ms, play, fromStart);
  };
  const closed = () => {
    if (!fromShelf.current) return;
    fromShelf.current = false;
    setPage(fromPage.current);
  };
  return { open, closed };
}
