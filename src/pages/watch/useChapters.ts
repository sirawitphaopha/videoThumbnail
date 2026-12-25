/* บทของหนัง (chapter) บนเส้นเวลาหน้าดูหนัง แบบแถบเลื่อนของ MPC-HC (BUGS ข้อ 175.102 "ทำแบบนี้เหมือน mpc hc" · 177.3)
   อ่านด้วยคำสั่งเดียวกับหน้าต่าง Chapter (media/chapters.rs ffprobe) ครั้งเดียวต่อเรื่อง จำไว้จนเปิดเรื่องอื่น */
import { useEffect, useState } from "react";
import { mergeApi, type Chapter } from "../../lib/api";

const memo = new Map<string, Chapter[]>();

/** บทของหนัง เวลาเริ่มเป็นวินาทีแบบ ffprobe · ยังไม่มาหรืออ่านไม่ได้คืนรายการว่าง */
export function useChapters(movie: string | null | undefined): Chapter[] {
  const [, setVer] = useState(0);
  useEffect(() => {
    if (!movie || memo.has(movie)) return;
    let live = true;
    mergeApi.chapters(movie).then(
      (c) => {
        memo.set(movie, c);
        if (live) setVer((v) => v + 1);
      },
      () => {
        memo.set(movie, []);
      },
    );
    return () => {
      live = false;
    };
  }, [movie]);
  return (movie && memo.get(movie)) || [];
}

/** ชื่อบทที่เวลา ms (บทสุดท้ายที่เริ่มไม่เกิน ms) · ไม่มีชื่อหรือก่อนบทแรกคืนว่าง */
export function chapterAt(chs: { ms: number; title: string }[], ms: number): string {
  let t = "";
  for (const c of chs) {
    if (c.ms <= ms) t = c.title;
    else break;
  }
  return t;
}
