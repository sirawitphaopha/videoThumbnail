/* หน้าฉากแสดงเรื่องไหน (BUGS ข้อ 1112) · เรื่องที่ดูอยู่ ไม่มีก็เรื่องที่จำฉากล่าสุด ไม่มีฉากเลยเป็น null
   เปิดผ่านที่เก็บของหน้าดูหนัง ตัวเล่นมีตัวเดียวและทั้งสองหน้าอยู่เรื่องเดียวกันเสมอ
   เรื่องที่หาไฟล์ไม่เจอเปิดในตัวเล่นไม่ได้ จำไว้ที่หน้านี้เอง (lost) */
import { useEffect, useRef, useState } from "react";
import type { SavedScene } from "../../lib/api";
import { useSavedScenes } from "../../lib/savedScenes";
import { useWatchSt, watchOpen } from "../../lib/watchJob";
import type { SceneReq } from "./ScenePage";

export type Subject = { movie: string | null; path: string; title: string };
const stem = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, "");
const subjectOf = (s: SavedScene): Subject => ({
  movie: s.movie,
  path: s.file.path,
  title: s.title || stem(s.file.path),
});

export function useSubject(active: boolean, req: SceneReq | null, onConsumed: () => void) {
  const w = useWatchSt(),
    [lost, setLost] = useState<{ subject: Subject; over: string | null } | null>(null),
    // เปิดหนังเรื่องอื่นในหน้าดูหนังแล้ว เลิกแสดงเรื่องที่หาไม่เจอ
    shownLost = lost && lost.over === w.movie ? lost.subject : null,
    idle = active && !w.movie && !req && !shownLost,
    all = useSavedScenes(idle ? {} : null),
    newest: SavedScene | null = (idle && all.items?.[0]) || null,
    /** ฉากที่ให้เลือกไว้ตอนเปิดเรื่องเสร็จ anim เปิดหน้าต่างทำภาพเคลื่อนไหวต่อด้วย
     * จำเรื่องไว้คู่กัน เรื่องก่อนยังอยู่บนจออีกครู่หนึ่ง ต้องไม่ใช่เรื่องนั้นที่รับไป (BUGS ข้อ 1140) */
    wantRef = useRef<{ path: string; scene: string; anim: boolean } | null>(null);

  /** เปิดเรื่องของฉากนี้แล้วเลือกฉากนี้ */
  const go = (s: SavedScene) => {
    wantRef.current = { path: s.file.path, scene: s.id, anim: false };
    if (s.here) {
      setLost(null);
      watchOpen(s.file.path, s.movie, s.from * 1000);
    } else setLost({ subject: subjectOf(s), over: w.movie });
  };
  useEffect(() => {
    if (!active || !req) return;
    wantRef.current = req.scene ? { path: req.path, scene: req.scene, anim: !!req.anim } : null;
    // oxlint-disable-next-line react/set-state-in-effect -- รับคำสั่งจากหน้าอื่นครั้งเดียว
    setLost(null);
    watchOpen(req.path, req.id ?? null);
    onConsumed();
  }, [active, req, onConsumed]);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- เปิดเรื่องล่าสุดให้ครั้งเดียวเมื่อรายการมาถึง
    if (newest) go(newest);
  }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    subject: shownLost ?? (w.movie ? { movie: w.id, path: w.movie, title: stem(w.movie) } : null),
    wantRef,
    lost: !!shownLost,
    go,
    /** ยังไม่รู้ว่าจะแสดงเรื่องไหน */
    asking: idle && (!!newest || (!all.items && !all.failed)),
    failed: idle ? all.failed : null,
    broken: idle ? all.broken : null,
    again: all.reload,
  };
}
