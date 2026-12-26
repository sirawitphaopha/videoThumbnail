/* เรื่องไหนมีท่า การกระทำ หรือฉากเสร็จแบบไหนบ้าง ใช้กรองชั้นหนังผู้ใหญ่ (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.7 1.10 1.30)
   นับทั้งที่ติดในหน้าติดแท็กและฉากที่จำเอง · แบบย่อยนับเป็นท่าหลัก */
import { useMemo } from "react";
import type { Movie, SavedScene, TaggedFilm } from "../api";
import { useTaggedFilms } from "../filmTags";
import { useSavedScenes } from "../savedScenes";
import { mainPose } from "../scene/adultTags";
import { scenesOfFilm } from "./asScene";

/** all ต้องมีครบทุกคำ ไม่งั้นมีสักคำก็พอ */
export type WordPick = { words: string[]; all: boolean };
type WordKind = "pose" | "tag";
/** ของเรื่องหนึ่ง คำกับชนิดของมัน */
type Words = Map<string, WordKind>;
export type FilmWords = { id: Map<string, Words>; path: Map<string, Words> };

export function filmWords(films: TaggedFilm[], scenes: SavedScene[]): FilmWords {
  const out: FilmWords = { id: new Map(), path: new Map() };
  for (const s of [...films.flatMap(scenesOfFilm), ...scenes]) {
    if (!s.adult) continue;
    const path = s.file.path.toLowerCase(),
      had = (s.movie && out.id.get(s.movie)) || out.path.get(path) || (new Map() as Words);
    for (const p of s.poses) had.set(mainPose(p), "pose");
    for (const t of s.tags) if (!had.has(t)) had.set(t, "tag");
    out.path.set(path, had);
    if (s.movie) out.id.set(s.movie, had);
  }
  return out;
}
export const wordsOf = (all: FilmWords, m: Pick<Movie, "id" | "path">): Words | undefined =>
  all.id.get(m.id) ?? all.path.get(m.path.toLowerCase());

export function passWords(have: Words | undefined, { words, all }: WordPick): boolean {
  if (!words.length) return true;
  if (!have) return false;
  return all ? words.every((w) => have.has(w)) : words.some((w) => have.has(w));
}

/** คำที่มีในเรื่องเหล่านี้ แต่ละคำกี่เรื่อง มากก่อน */
export function wordCounts(all: FilmWords, movies: Pick<Movie, "id" | "path">[]) {
  const n = new Map<string, { word: string; kind: WordKind; films: number }>();
  for (const m of movies)
    for (const [word, kind] of wordsOf(all, m) ?? []) {
      const one = n.get(word) ?? { word, kind, films: 0 };
      one.films++;
      n.set(word, one);
    }
  const list = [...n.values()].sort((a, b) => b.films - a.films || a.word.localeCompare(b.word, "th"));
  return { poses: list.filter((x) => x.kind === "pose"), tags: list.filter((x) => x.kind === "tag") };
}

const EVERY = {},
  NONE: never[] = [];
/** null คือยังอ่านไม่เสร็จ */
export function useFilmWords(on: boolean): { words: FilmWords | null; failed: unknown } {
  const { films, failed } = useTaggedFilms(),
    { items, broken, failed: noScenes } = useSavedScenes(EVERY),
    known = !!(items || broken || noScenes),
    words = useMemo(() => (on && films && known ? filmWords(films, items ?? NONE) : null), [on, films, known, items]);
  return { words, failed: films ? null : failed };
}
