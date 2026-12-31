/* หนังเรื่องถัดไป (BUGS ข้อ 1264) · คลังหนังผู้ใหญ่เรียงตามรหัสทั้งคลัง ลำดับเดียวกับชั้นที่เรียงตามรหัส ชื่อเว็บหน้าชื่อไฟล์ไม่มีผล (ข้อ 1457)
   เรื่องอื่นเรียงตามชื่อแบบ Explorer ในโฟลเดอร์เดียวกัน */
import { useEffect, useMemo, useState } from "react";
import { scopeOf } from "../../lib/adultScope";
import { convertApi, type Movie } from "../../lib/api";
import { MOVIE_EXT } from "../../lib/api/files";
import { useHome } from "../../lib/homeOf";
import { useKnownCodes } from "../../lib/javGuess";
import { useJavMeta } from "../../lib/javMeta";
import { sortByCode } from "../shelf/studioSort";

/** name ชื่อที่บอกบนปุ่ม รหัสหนังหรือชื่อไฟล์ */
export type NextFilm = { path: string; name: string };

const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")));
const nameOf = (path: string) => path.slice(folderOf(path).length + 1);
/** เลขในชื่อเรียงตามค่า ตอนที่ 2 มาก่อนตอนที่ 10 */
const byName = new Intl.Collator("th", { numeric: true, sensitivity: "base" }).compare;

/** ชื่อไม่รวมนามสกุล ไม่งั้นจุดของนามสกุลทำให้ หนัง 2 มาก่อน หนัง */
const stem = (path: string) => nameOf(path).replace(/\.[^.]*$/, "");

/** files อาจมีของในโฟลเดอร์ย่อยปนมา ไม่นับ · เรื่องสุดท้ายหรือหาตัวเองไม่เจอคืน null */
export function nextOf(files: string[], movie: string): string | null {
  const home = folderOf(movie).toLowerCase(),
    here = files
      .filter((f) => folderOf(f).toLowerCase() === home)
      .sort((a, b) => byName(stem(a), stem(b)) || byName(nameOf(a), nameOf(b))),
    at = here.findIndex((f) => f.toLowerCase() === movie.toLowerCase());
  return (at >= 0 && here[at + 1]) || null;
}

const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** เรื่องต่อไปตามรหัส · undefined เรื่องนี้ไม่มีรหัส ต้องหาทางอื่น · null รหัสสุดท้ายของคลัง */
export function nextByCode(
  films: readonly Movie[],
  codeOf: (m: Movie) => string,
  movie: string,
): NextFilm | null | undefined {
  const known = sortByCode(
      films.filter((m) => codeOf(m)),
      codeOf,
      true,
    ),
    at = known.findIndex((m) => samePath(m.path, movie)),
    next = known[at + 1];
  if (at < 0) return undefined;
  return next ? { path: next.path, name: codeOf(next) } : null;
}

/** ทุกเรื่องในคลังหนังผู้ใหญ่ */
function useAdultFilms(): Movie[] {
  const { movies, rules } = useHome();
  return useMemo(() => (rules.hasAdult ? movies.filter((m) => scopeOf(m, rules) === "adult") : []), [movies, rules]);
}

/** undefined ยังหาไม่เสร็จ · null ไม่มีเรื่องถัดไป */
export function useNextFile(movie: string | null): NextFilm | null | undefined {
  const films = useAdultFilms(),
    { map: jav } = useJavMeta();
  const adult = useMemo(() => !!movie && films.some((m) => samePath(m.path, movie)), [films, movie]);
  const codeOf = useKnownCodes(films, jav, adult);
  const byCode = useMemo(
    () => (adult && movie && codeOf ? nextByCode(films, codeOf, movie) : undefined),
    [adult, movie, films, codeOf],
  );
  // เรื่องที่แกะรหัสไม่ได้ ใช้ลำดับในโฟลเดอร์แทน
  const inFolder = useNextInFolder(movie);
  if (adult && !codeOf) return undefined;
  if (byCode !== undefined) return byCode;
  return typeof inFolder === "string" ? { path: inFolder, name: nameOf(inFolder) } : inFolder;
}

function useNextInFolder(movie: string | null): string | null | undefined {
  const [found, setFound] = useState<{ movie: string; next: string | null } | null>(null);
  useEffect(() => {
    if (!movie) return;
    let live = true;
    convertApi.expand([folderOf(movie)], MOVIE_EXT).then(
      (files) => live && setFound({ movie, next: nextOf(files, movie) }),
      () => live && setFound({ movie, next: null }),
    );
    return () => {
      live = false;
    };
  }, [movie]);
  return found?.movie === movie ? found?.next : undefined;
}
