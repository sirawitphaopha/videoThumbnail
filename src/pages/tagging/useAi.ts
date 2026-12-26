/* คำแนะนำของ AI ที่ยังรอให้กดของเรื่องที่เปิดอยู่ (BUGS ข้อ 1231) · แผงบนแถบชื่อกับเส้นเวลาใช้ก้อนเดียวกัน */
import { useMemo } from "react";
import type { FilmTags } from "../../lib/api";
import { gradeOf, openHints, openMarks } from "../../lib/tagging/hints";
import { useFilmHints } from "../../lib/tagging/hintStore";
import type { OpenFilm } from "./useDock";

export function useAi({ path, movie }: OpenFilm, on: boolean, tags: FilmTags | null) {
  const { hints, broken, asked, settle } = useFilmHints(path, movie, on),
    spans = tags?.spans,
    pins = tags?.pins,
    // ยังไม่รู้ว่าติดอะไรไว้แล้ว ไม่ขึ้นคำแนะนำที่อาจซ้ำ
    list = useMemo(() => (spans ? openHints(hints, spans) : []), [hints, spans]),
    marks = useMemo(() => (pins ? openMarks(hints, pins) : []), [hints, pins]);
  return useMemo(
    () => ({ hints, broken, asked, settle, list, marks, good: list.filter((h) => gradeOf(h) === "good") }),
    [hints, broken, asked, settle, list, marks],
  );
}
export type Ai = ReturnType<typeof useAi>;
