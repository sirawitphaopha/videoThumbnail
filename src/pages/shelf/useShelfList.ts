/* ท่อนท้ายของรายการบนชั้น กรองที่มาของปก กรองดาว แบ่งตามวันวางขาย · ต่อจากค้นหากับตัวกรองคลังหนังผู้ใหญ่ (useJavShelf.ts)
   แยกจาก ShelfPage.tsx ตอนไฟล์เกิน 450 บรรทัด (BUGS ข้อ 1024) */
import { useMemo, useState } from "react";
import type { JavMeta, Movie } from "../../lib/api";
import { dayOf, orderByDay } from "../../lib/shelfDays";
import { coverFrom, passStars, type CoverFilter, type StarFilter } from "./common";
import type { JavFilter } from "./JavFilterBar";

// จำไว้ระหว่างเปิดโปรแกรม สลับไปหน้าอื่นที่ถอดชั้นออกแล้วกลับมาค่าเดิม
let filterMemo: CoverFilter = "all";
let starMemo: StarFilter = "all";

/** ตัวกรองคลังหนังผู้ใหญ่ที่เปิดอยู่กี่ช่อง */
export const narrowOf = (f: JavFilter) =>
  [f.actress, f.studio, f.label, f.series, f.tag, f.year, f.favOnly, f.marks.words.length, f.state !== "all"].filter(
    Boolean,
  ).length;

type Args = {
  covered: Movie[];
  jav: Record<string, JavMeta>;
  byDay: boolean;
  /** วันเก่าก่อน */
  asc: boolean;
  /** จำนวนช่องที่กรองอยู่ */
  narrowed: number;
};

export function useShelfList({ covered, jav, byDay, asc, narrowed }: Args) {
  const [filter, setFilterNow] = useState<CoverFilter>(filterMemo);
  const setFilter = (v: CoverFilter) => {
    filterMemo = v;
    setFilterNow(v);
  };
  const [star, setStarNow] = useState<StarFilter>(starMemo);
  const setStar = (v: StarFilter) => {
    starMemo = v;
    setStarNow(v);
  };
  // กรองดาวก่อน เลขบนปุ่มกรองปกจึงตรงกับที่เห็นบนชั้น
  const starred = useMemo(
    () => (star === "all" ? covered : covered.filter((m) => passStars(m, star))),
    [covered, star],
  );
  const counts = useMemo(() => {
    const c = { all: starred.length, file: 0, linked: 0, none: 0 };
    for (const m of starred) c[coverFrom(m)]++;
    return c;
  }, [starred]);
  // แบ่งตามวันวางขาย เรียงให้เป็นช่วงวันตั้งแต่ตรงนี้ เลือกหลายเรื่องกับปุ่มทั้งคลังจึงได้ลำดับเดียวกับที่เห็น
  const list = useMemo(() => {
    const l = filter === "all" ? starred : starred.filter((m) => coverFrom(m) === filter);
    return byDay ? orderByDay(l, (m) => dayOf(jav[m.id]?.releaseDate), asc) : l;
  }, [starred, filter, byDay, jav, asc]);
  // เลิกกรองแล้วเรื่องอื่นกลับมา ปกลอยขึ้นไล่จากบนลงล่างหนึ่งรอบ (BUGS ข้อ 1026 · lib/reveal.ts)
  const [was, setWas] = useState(narrowed),
    [wave, setWave] = useState(0);
  if (was !== narrowed) {
    setWas(narrowed);
    if (narrowed < was) setWave(wave + 1);
  }
  return { filter, setFilter, star, setStar, counts, list, wave };
}
