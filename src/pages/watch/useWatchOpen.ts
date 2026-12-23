/* เปิดไฟล์หนังในหน้าดูหนัง เลือกไฟล์ หรือลากมาวางจาก Explorer แยกจาก WatchPage.tsx (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173) */
import { useEffect, useLayoutEffect, useRef } from "react";
import { inApp, pickFile, type Movie } from "../../lib/api";
import { usePageActiveRef } from "../../lib/pageActive";
import { watchOpen } from "../../lib/watchJob";

export function useWatchOpen(movies: Movie[]) {
  const activeRef = usePageActiveRef();
  // เลือกหนังในหน้านี้ (เปิดล่าสุด จากชั้นวาง ลากไฟล์มาวาง เลือกไฟล์) เล่นทันที ไม่ต้องกดเล่นซ้ำ (BUGS ข้อ 695)
  const open = (path: string, id: string | null) => {
    watchOpen(path, id ?? movies.find((m) => m.path.toLowerCase() === path.toLowerCase())?.id ?? null, 0, true);
  };
  const pick = async () => {
    const path = await pickFile("movie");
    if (path) open(path, null);
  };
  const latest = useRef(open);
  useLayoutEffect(() => {
    latest.current = open;
  });
  // ลากไฟล์จาก Explorer มาวาง เฉพาะตอนหน้านี้เปิดอยู่
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (activeRef.current && e.payload.type === "drop" && e.payload.paths[0])
            latest.current(e.payload.paths[0], null);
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { open, pick: () => void pick() };
}
