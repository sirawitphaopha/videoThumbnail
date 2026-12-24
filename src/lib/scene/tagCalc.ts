/* ฉากของแต่ละแท็ก ท่า และหัวใจ กับลำดับที่เล่นต่อกัน (BUGS ข้อ 1112 แผน encode ชั้น 2.6) · ฟังก์ชันล้วน ไม่แตะหน้าจอ
   นับจากฉากที่จำไว้ตรง ๆ จำนวนที่บอกจึงเท่ากับที่เล่นเสมอ */
import type { SavedScene } from "../api";
import { mainPose } from "./adultTags";

const HEART = "♥";
/** pose ท่าหลัก รวมทุกแบบย่อย */
type TagKind = "heart" | "tag" | "pose";
/** scenes เรียงตามที่ส่งเข้ามา ฉากใหม่สุดอยู่ตัวแรก ใช้เป็นหน้าปกของแถว */
export type SceneTagGroup = { kind: TagKind; name: string; scenes: SavedScene[] };

const said = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

function group(kind: TagKind, scenes: SavedScene[], names: (s: SavedScene) => string[]): SceneTagGroup[] {
  const out = new Map<string, SavedScene[]>();
  for (const s of scenes) for (const n of new Set(names(s))) out.set(n, [...(out.get(n) ?? []), s]);
  return [...out]
    .map(([name, scenes]) => ({ kind, name, scenes }))
    .sort((a, b) => b.scenes.length - a.scenes.length || said(a.name, b.name));
}
/** ใช้บ่อยขึ้นก่อน */
export const tagGroups = (scenes: SavedScene[]) => ({
  heart: { kind: "heart" as const, name: HEART, scenes: scenes.filter((s) => s.liked) },
  tags: group("tag", scenes, (s) => s.tags),
  poses: group("pose", scenes, (s) => s.poses.map(mainPose)),
});

/** ทีละเรื่องตามชื่อ ในเรื่องเรียงตามเวลา */
export const inOrder = (scenes: SavedScene[]) =>
  [...scenes].sort((a, b) => said(a.title, b.title) || said(a.file.path, b.file.path) || a.from - b.from);

export function mixed<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** เปิดหรือปิดสุ่มกลางทาง ฉากที่เล่นไปแล้วกับฉากนี้อยู่ที่เดิม จัดเฉพาะที่เหลือ */
export function reorder(list: SavedScene[], now: string | null, shuffle: boolean): SavedScene[] {
  const at = list.findIndex((s) => s.id === now) + 1,
    rest = list.slice(at);
  return [...list.slice(0, at), ...(shuffle ? mixed(rest) : inOrder(rest))];
}

export const filmsIn = (scenes: SavedScene[]) => new Set(scenes.map((s) => s.file.path)).size;
