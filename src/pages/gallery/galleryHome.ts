/* ชิ้นไหนอยู่คลังภาพไหน หนังปกติหรือผู้ใหญ่ (BUGS ข้อ 1113 · แผน encode ชั้น 2.4) · ฟังก์ชันล้วน
   เรื่องที่อยู่บนชั้นใช้ตัวตัดสินเดียวกับชั้นวาง lib/adultScope.ts สองคลังรวมกันจึงเท่าของเดิมเสมอ */
import { scopeOf, type Scope, type ScopeRules } from "../../lib/adultScope";
import type { Movie, SavedScene } from "../../lib/api";
import { isQuiet, pinOf } from "../../lib/poses/asScene";
import type { GalMovie, GalScene } from "./galleryCalc";

/** หาเรื่องบนชั้นจากเลขเรื่องหรือที่อยู่ไฟล์ */
export type Shelf = { id: Map<string, Movie>; path: Map<string, Movie> };
export const shelfOf = (movies: Movie[]): Shelf => ({
  id: new Map(movies.map((m) => [m.id, m])),
  path: new Map(movies.map((m) => [m.path, m])),
});
const movieOf = (s: SavedScene, shelf: Shelf) =>
  (s.movie ? shelf.id.get(s.movie) : undefined) ?? shelf.path.get(s.file.path);

/** ฉากที่เรื่องไม่อยู่บนชั้นแล้ว ดูทั้งโฟลเดอร์กับที่จดไว้ตอนจำ ข้อไหนบอกว่าผู้ใหญ่ก็เป็นผู้ใหญ่ ห้ามหลุดไปคลังปกติ */
export function sceneScope(s: SavedScene, m: Movie | undefined, rules: ScopeRules): Scope {
  if (m) return scopeOf(m, rules);
  return s.adult ? "adult" : scopeOf({ id: s.movie ?? "", path: s.file.path, root: "" }, rules);
}

function sceneItem(s: SavedScene, m: Movie | undefined): GalScene {
  const film: GalMovie = m ?? { path: s.file.path, name: s.title, missing: !s.here },
    pin = pinOf(s);
  return {
    key: `scene|${s.id}`,
    kind: "scene",
    m: film,
    scene: s,
    liked: s.liked,
    at: s.made || null,
    ...(isQuiet(s) && { quiet: true }),
    ...(pin && { pin }),
  };
}

/** ฉากที่ไม่เปลี่ยนใช้ชิ้นเดิม ช่องของมันไม่ต้องวาดใหม่ */
const kept = new WeakMap<SavedScene, { m: Movie | undefined; it: GalScene }>();
export function scenesAt(home: Scope, scenes: SavedScene[], shelf: Shelf, rules: ScopeRules): GalScene[] {
  return scenes.flatMap((s) => {
    const m = movieOf(s, shelf);
    if (sceneScope(s, m, rules) !== home) return [];
    let k = kept.get(s);
    if (!k || k.m !== m) kept.set(s, (k = { m, it: sceneItem(s, m) }));
    return [k.it];
  });
}
