/* ส่งหนังกับรูปมาหน้าใส่โปสเตอร์จากหน้าอื่น แล้วกลับหน้าเดิมได้ทุกทาง (BUGS ข้อ 268 872)
   เดิมมีปุ่มกลับเฉพาะตอนมาจากหน้าดูหนัง กดห่อเป็น MKV หรือรวมเข้าไฟล์จากแผงรายละเอียดแล้วไม่มีทางกลับ */
import { useRef, useState } from "react";
import type { Page } from "../../components/Sidebar";
import { BACK } from "../../lib/backLabel";
import type { PosterStart } from "./PosterPage";

export function usePosterNav(page: Page, setPage: (p: Page) => void) {
  /** หนังกับรูปที่รอหน้าใส่โปสเตอร์หยิบไป หยิบแล้วล้าง */
  const [sent, setSent] = useState<{ path: string; image: PosterStart | null } | null>(null);
  /** หน้าที่ส่งมา ปุ่มกลับพาไปหน้านี้ */
  const [from, setFrom] = useState<Page | null>(null);
  /** ออกไปหาเฟรมอยู่ จำหน้าที่ส่งมาไว้ */
  const away = useRef<{ from: Page | null } | null>(null);
  const label = from && BACK[from];
  const open = (path: string, image: PosterStart | null = null) => {
    setSent({ path, image });
    // ไปหาเฟรมจากหน้านี้แล้วส่งเฟรมกลับมา ปุ่มกลับยังพาไปหน้าแรกที่มา ไม่วนกลับหน้าเฟรม (BUGS ข้อ 887.4)
    if (page === "framegrab" && away.current) setFrom(away.current.from);
    else if (page !== "poster") setFrom(page);
    away.current = null;
    setPage("poster");
  };
  const back = () => {
    if (!from) return;
    setFrom(null);
    setPage(from);
  };
  return {
    open,
    /** กำลังจะไปหน้าเฟรมจากหน้านี้ */
    leave: () => {
      away.current = { from };
    },
    /** เข้าหน้านี้จากเมนูเอง ไม่มีหน้าให้กลับ */
    forget: () => {
      away.current = null;
      setFrom(null);
    },
    props: {
      back: label ? { label, run: back } : null,
      initialPath: sent?.path ?? null,
      initialImage: sent?.image ?? null,
      onConsumed: () => setSent(null),
    },
  };
}
