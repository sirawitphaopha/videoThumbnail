/* ข้อมูลของไฟล์หนังที่ฉากอยู่ ขนาดภาพ เฟรมเรต ใช้บอกว่าจะได้ไฟล์แบบไหนก่อนกด (BUGS ข้อ 1112)
   อ่านครั้งเดียวต่อไฟล์ เปิดหน้าต่างครั้งต่อไปขึ้นทันที · อ่านไม่ได้ไม่จำ ครั้งหน้าลองใหม่ */
import { useEffect, useState } from "react";
import { vencodeApi, type EncodeSource } from "../../../lib/api";

const known = new Map<string, EncodeSource>();

/** ยังไม่มาได้ undefined · อ่านไม่ได้ได้ null */
export function useSources(paths: string[]): (path: string) => EncodeSource | null | undefined {
  const all = [...new Set(paths)],
    key = all.join("|"),
    [failed, setFailed] = useState<readonly string[]>([]),
    [, redraw] = useState(0);
  useEffect(() => {
    let live = true;
    for (const path of all) {
      if (known.has(path)) continue;
      vencodeApi.source(path).then(
        (got) => {
          known.set(path, got);
          if (live) redraw((n) => n + 1);
        },
        () => live && setFailed((l) => [...l, path]),
      );
    }
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (path) => known.get(path) ?? (failed.includes(path) ? null : undefined);
}
