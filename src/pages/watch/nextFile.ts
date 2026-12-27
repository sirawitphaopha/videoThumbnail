/* หนังเรื่องถัดไปในโฟลเดอร์เดียวกัน เรียงตามชื่อแบบ Explorer (BUGS ข้อ 1264) */
import { useEffect, useState } from "react";
import { convertApi } from "../../lib/api";
import { MOVIE_EXT } from "../../lib/api/files";

const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")));
export const nameOf = (path: string) => path.slice(folderOf(path).length + 1);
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

/** undefined ยังอ่านโฟลเดอร์ไม่เสร็จ · null ไม่มีเรื่องถัดไป */
export function useNextFile(movie: string | null): string | null | undefined {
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
