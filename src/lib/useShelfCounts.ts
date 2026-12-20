/* ตัวเลขท้ายเมนูซ้าย และเรื่องไหนอยู่คลังไหน · แยกจาก App.tsx ตอนจัดบรรทัด (BUGS ข้อ 872) */
import { useMemo } from "react";
import { favPeople } from "./actressAlias";
import { scopeOf } from "./adultScope";
import { useHome } from "./homeOf";
import { useJavMeta } from "./javMeta";
import { useSettings } from "./settings";
import { kindOf } from "./status";

export function useShelfCounts(reminder: number) {
  const { settings } = useSettings();
  const { movies, rules, homeOf } = useHome();
  const jav = useJavMeta();
  const adultCount = useMemo(
    () => (rules.hasAdult ? movies.filter((m) => scopeOf(m, rules) === "adult").length : 0),
    [movies, rules],
  );
  const recentCount = useMemo(
    () => (rules.hasAdult ? movies.filter((m) => scopeOf(m, rules) === "adult" && !!jav.map[m.id]).length : 0),
    [movies, rules, jav.map],
  );
  // คนเดียวหลายชื่อนับเป็นคนเดียว (BUGS ข้อ 395)
  const actressCount = favPeople(settings?.javFavActresses);
  const regularCount = movies.length - adultCount;
  const checkCount = useMemo(
    () =>
      movies.filter((m) => {
        const k = kindOf(m, reminder);
        return k === "warn" || k === "bad";
      }).length,
    [movies, reminder],
  );
  return { adultCount, recentCount, regularCount, actressCount, checkCount, homeOf };
}
