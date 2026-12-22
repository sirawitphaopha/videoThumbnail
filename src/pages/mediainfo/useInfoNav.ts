/* หน้าข้อมูลไฟล์ของหนังในคลัง เปิดเรื่องไหนอยู่ ขึ้นในหน้าไหน ปุ่มกลับพาไปหน้าไหน · แยกจาก App.tsx (BUGS ข้อ 1038.3) */
import { useState } from "react";
import type { Page } from "../../components/Sidebar";
import { useLibrary } from "../../lib/library";
import { withCover } from "../shelf/ShelfGrid";

export function useInfoNav(setPage: (p: Page) => void) {
  const { movies } = useLibrary();
  const [id, setId] = useState<string | null>(null);
  /** ขึ้นในคลังของเรื่องนั้นเอง หนังผู้ใหญ่ไม่ไปโผล่ในชั้นวางปกติ · from หน้าที่กดมา ปุ่มกลับพาไปหน้านั้น
      เดิมขึ้นในหน้าชั้นวางเสมอ กด MediaInfo จากคลังหนังผู้ใหญ่ ดึงล่าสุด หรือตรวจไฟล์ แล้วเหมือนไม่มีอะไรเกิดขึ้น (BUGS ข้อ 718.1) */
  const [where, setWhere] = useState<{ at: "shelf" | "adult"; from: Page }>({ at: "shelf", from: "shelf" });
  // ผ่าน withCover แบบชั้นวาง ปกที่จับคู่ไว้ขึ้นในหน้า MediaInfo ด้วย (BUGS ข้อ 259 เดิมส่งข้อมูลจากคลังตรง ช่อง thumb ว่าง)
  const raw = id ? (movies.find((m) => m.id === id) ?? null) : null;
  return {
    ...where,
    movie: raw ? withCover(raw, "tall") : null,
    close: () => setId(null),
    open: (movieId: string, at: "shelf" | "adult", from: Page) => {
      setId(movieId);
      setWhere({ at, from });
      setPage(at);
    },
  };
}
