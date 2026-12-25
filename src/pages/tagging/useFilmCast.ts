/* นักแสดงของเรื่องที่เปิดอยู่ จากข้อมูลหนังผู้ใหญ่ (BUGS ข้อ 1230) · name ที่เก็บลงช่วง label ที่ขึ้นจอตามแบบชื่อที่ตั้งไว้ */
import { useMemo } from "react";
import { aliasKey } from "../../lib/actressAlias";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { people } from "../../lib/tagging/cast";

export type Star = { name: string; label: string };
export function useFilmCast(movie: string | null): Star[] {
  const list = useJavMeta().map[movie ?? ""]?.actresses,
    mode = useSettings().settings?.javNameMode ?? "romaji";
  return useMemo(() => {
    const labels = new Map((list ?? []).map((a) => [actressLabel(a), actressLabel(a, mode)]));
    return people([...labels.keys()], aliasKey).map((name) => ({ name, label: labels.get(name) || name }));
  }, [list, mode]);
}
