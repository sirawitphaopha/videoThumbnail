/* ค้นหา ตัวกรอง และตัวเรียงของชั้นวาง รวมของคลังหนังผู้ใหญ่ (ค้นชื่อนักแสดง รหัส ค่าย แท็ก · กรองนักแสดง ค่าย แท็ก ปี สถานะข้อมูล)
   แยกจาก ShelfPage.tsx ตอนก้อน ShelfPage ยาวเกิน 200 บรรทัด (BUGS ข้อ 471.6)
   เพิ่ม 471.6 เรียงตามวันออก กรองตามปี วันออกไม่ขึ้นบนการ์ดชั้นวาง อยู่ในแผงรายละเอียดคำว่า วางขาย (พี่กันสั่ง "ให้เรียงตามวันออกได้ กรองตามปีได้ เเต่ไม่อยุ่บนการ์ดบนชั้น เเต่ตอนกดดูรายละเอียดมันจะไปอยู่ตรงนี้") */
import { useMemo } from "react";
import type { JavMeta, Movie } from "../../lib/api";
import { actressLabel, isFavActress } from "../../lib/javMeta";
import { searchByName } from "../../lib/thaiSearch";
import { sortMovies, sortByRelease } from "./common";
import { withCover } from "./ShelfGrid";
import { sortByCode, sortByStudio } from "./studioSort";
import { sortByFetched } from "./todoSort";
import { useSame } from "../../lib/useSame";
import { useTodoSort } from "./useTodoSort";
import { useShelfCodes } from "../../lib/javGuess";
import { soundMatch } from "../../lib/phonetic";
import { canonName } from "../../lib/actressAlias";
import { useActressProfiles } from "../../lib/actressProfiles";
import { webReading } from "../../lib/webReading";
import { isSample } from "./javSample";
import type { JavFilter } from "./JavFilterBar";
import { passWords, useFilmWords, wordsOf } from "../../lib/poses/filmWords";
import { studioKey, studioWords } from "../../lib/studioNames";
import { shownTags } from "../../lib/tagGroups";

type Args = {
  inScope: Movie[];
  query: string;
  adult: boolean;
  jav: Record<string, JavMeta>;
  javFilter: JavFilter;
  javNameMode: "romaji" | "kanji" | "both";
  javFavs: string[];
  /** ค่าตั้งแท็ก ใช้เป็นตัวบอกให้กรองใหม่เมื่อแก้แท็ก */
  javTags?: unknown;
  sort: string;
  /** เลขเปลี่ยนคือกดเรียงใหม่หรือกลับเข้าหน้านี้ */
  turn: number;
  reminder: number;
  orient: "tall" | "wide";
};

/** ผ่านตัวกรองคลังหนังผู้ใหญ่ไหม · ปีเทียบสี่ตัวแรกของวันออก (เว็บส่งแบบ 2024-05-17) เรื่องที่ไม่มีวันออกไม่ผ่านตอนเลือกปี */
export function passJav(
  m: Movie,
  x: JavMeta | undefined,
  f: JavFilter,
  mode: Args["javNameMode"],
  favs: string[],
): boolean {
  if (f.state === "has" && !x) return false;
  // ตัวอย่างหนังไม่นับว่ารอดึงข้อมูล (BUGS ข้อ 1397.6)
  if (f.state === "none" && (x || isSample(m))) return false;
  if (f.state === "sample" && !isSample(m)) return false;
  if (f.actress && !(x?.actresses ?? []).some((a) => actressLabel(a, mode) === f.actress)) return false;
  if (f.favOnly && !(x?.actresses ?? []).some((a) => isFavActress(favs, actressLabel(a, mode)))) return false;
  // ค่ายเทียบแบบไม่สนตัวพิมพ์ (BUGS ข้อ 424) และไม่สนว่าเว็บเขียนภาษาไหน (BUGS ข้อ 1386)
  if (f.studio && studioKey(x?.studio ?? "") !== studioKey(f.studio)) return false;
  // ป้ายกับซีรีส์เทียบแบบไม่สนตัวพิมพ์เหมือนค่าย (BUGS ข้อ 584.143)
  if (f.label && (x?.label ?? "").trim().toLowerCase() !== f.label.toLowerCase()) return false;
  if (f.series && (x?.series ?? "").trim().toLowerCase() !== f.series.toLowerCase()) return false;
  // แท็กเทียบด้วยชื่อกลุ่มที่รวมไว้ รวมแท็กที่ใส่เอง ไม่นับที่ซ่อน (BUGS ข้อ 584.145)
  if (f.tag && !shownTags(x?.tags, x?.code).includes(f.tag)) return false;
  if (f.year && !(x?.releaseDate ?? "").startsWith(f.year)) return false;
  return true;
}

export function useJavShelf({
  inScope,
  query,
  adult,
  jav,
  javFilter,
  javNameMode,
  javFavs,
  javTags,
  sort,
  turn,
  reminder,
  orient,
}: Args) {
  const profiles = useActressProfiles();
  const found = useMemo(() => {
    const r = searchByName(inScope, query, (m) => {
      if (!adult) return m.name;
      const x = jav[m.id];
      if (!x) return m.name;
      return [
        m.name,
        x.code,
        x.titleOrig,
        x.titleEn,
        studioWords(x.studio),
        x.label,
        x.series,
        ...x.actresses.map((a) => `${a.name} ${a.romaji} ${a.kunrei ?? ""} ${a.kanji}`),
        ...shownTags(x.tags, x.code),
      ]
        .filter(Boolean)
        .join(" ");
    });
    if (!adult || !query.trim()) return r;
    // ชื่อนักแสดงที่ตรงตามเสียง (Satoh กับ Sato · Shimizu กับ Simizu · สลับนามสกุลกับชื่อ) ต่อท้ายผลเดิม พิมพ์ผิดนิดหน่อยไว้ท้ายสุด (BUGS ข้อ 522)
    const have = new Set(r.items);
    const scored = inScope
      .filter((m) => !have.has(m))
      .map((m) => ({
        m,
        s: Math.max(
          0,
          ...(jav[m.id]?.actresses ?? []).flatMap((a) => {
            const n = a.romaji || a.name;
            return [soundMatch(query, n), soundMatch(query, webReading(n, profiles[canonName(n).trim()]))];
          }),
        ),
      }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    return scored.length ? { ...r, items: [...r.items, ...scored.map((x) => x.m)] } : r;
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- javTags ไม่ได้อ่านตรง ๆ แต่ shownTags ใช้ค่าตั้งแท็กชุดนี้ เปลี่ยนแล้วต้องคิดใหม่
  }, [inScope, query, adult, jav, javTags, profiles]);
  const javFiltered = useMemo(
    () => (adult ? found.items.filter((m) => passJav(m, jav[m.id], javFilter, javNameMode, javFavs)) : found.items),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- passJav ใช้ค่าตั้งแท็กเหมือนกัน
    [adult, found.items, jav, javFilter, javNameMode, javFavs, javTags],
  );
  const { marks } = javFilter,
    { words } = useFilmWords(adult && marks.words.length > 0),
    // แท็กยังอ่านไม่เสร็จ ยังไม่กรอง ชั้นไม่ว่างวาบ
    marked = useMemo(
      () =>
        words && marks.words.length ? javFiltered.filter((m) => passWords(wordsOf(words, m), marks)) : javFiltered,
      [javFiltered, words, marks],
    );
  const todo = useTodoSort(adult ? sort : "", turn, inScope, jav),
    byCode = adult && (sort === "name-asc" || sort === "name-desc"),
    codeOf = useShelfCodes(inScope, jav, byCode);
  const next = useMemo(() => {
    // เรียงตามวันออกใช้ได้เฉพาะคลังหนังผู้ใหญ่ ชั้นวางปกติไม่มีวันออก กลับไปเรียงตามชื่อแบบเดิม
    const sorted =
      adult && (sort === "release" || sort === "release-asc")
        ? sortByRelease(marked, (m) => jav[m.id]?.releaseDate ?? "", sort === "release-asc")
        : adult && sort === "studio"
          ? sortByStudio(marked, inScope, jav)
          : adult && sort === "fetched"
            ? sortByFetched(marked, jav)
            : todo
              ? todo(marked)
              : byCode
                ? sortByCode(marked, codeOf, sort === "name-asc")
                : sortMovies(marked, sort, reminder);
    return sorted.map((m) => withCover(m, orient));
  }, [marked, sort, reminder, orient, adult, jav, inScope, byCode, codeOf, todo]);
  // จัดใหม่แล้วลำดับเท่าเดิม ใช้รายการเดิม ชั้นไม่ต้องวาดใหม่
  return { found, covered: useSame(next) };
}
