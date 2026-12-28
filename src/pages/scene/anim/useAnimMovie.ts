/* เรื่องของหนังที่หน้าต่างทำภาพเคลื่อนไหวต้องรู้ (BUGS ข้อ 1113)
   ตารางเวลาเฟรมใช้ตั้งช่วงให้ตรงเฟรม · ผลอ่านไฟล์ใช้ตัดขอบ ปรับสี ฝังซับ · หน้าดูหนังเปิดเรื่องเดียวกันอยู่ใช้ตารางของหน้านั้น ไม่อ่านซ้ำ */
import { useEffect, useMemo, useState } from "react";
import { vencodeApi, vidApi, type EncodeSource, type VidTable } from "../../../lib/api";
import type { Film } from "../../../lib/scene/animSpec";
import { getWatch, watchRate } from "../../../lib/watchJob";

/** undefined กำลังอ่าน · null อ่านไม่ได้ */
type Got<T> = T | null | undefined;

const openTable = (path: string): Got<VidTable> => {
  const w = getWatch();
  return w.movie === path ? (w.table ?? undefined) : undefined;
};

function useAsked<T>(path: string, first: Got<T>, ask: (path: string) => Promise<T | null>, on = true): Got<T> {
  const [got, setGot] = useState(first);
  useEffect(() => {
    if (first || !on) return;
    let live = true;
    ask(path)
      .catch(() => null)
      .then((v) => {
        if (live) setGot(v ?? null);
      });
    return () => {
      live = false;
    };
  }, [path, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return got;
}

/** late ภาพแรกขึ้นแล้ว · รู้ขนาดหนังจากหน้าที่เปิดอยู่แล้ว รอไว้ก่อน ไม่แย่งอ่านไดรฟ์กับภาพ (BUGS ข้อ 1358) */
export function useAnimMovie(path: string, late: boolean) {
  const [open] = useState(() => openTable(path)),
    table = useAsked<VidTable>(path, open, vidApi.table),
    source = useAsked<EncodeSource>(path, undefined, vencodeApi.source, !open || late),
    fr = watchRate(table ?? null);
  const film = useMemo<Film | null>(() => {
    const fps = table?.fps || source?.video.fps;
    if (!fps) return null;
    // หนังที่ถ่ายแนวตั้งมีป้ายหมุน อยู่ในผลอ่านไฟล์เท่านั้น
    const shape = source?.video ?? (table && { width: table.w, height: table.h, sar: table.sar || "1:1", rotation: 0 });
    return shape ? { fps, shape } : null;
  }, [table, source]);
  return {
    path,
    table: table ?? null,
    fr,
    count: table?.times.length ?? 0,
    source: source ?? null,
    film,
    /** ยังอ่านอยู่ รู้ขนาดหนังก่อนจึงลองทำได้ ไม่งั้นต้องทำซ้ำสองรอบ */
    waiting: !film && (table === undefined || source === undefined),
    readingTable: table === undefined,
    readingSource: source === undefined,
  };
}
export type AnimMovie = ReturnType<typeof useAnimMovie>;
