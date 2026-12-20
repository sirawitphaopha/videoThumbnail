/* ชื่อญี่ปุ่นของนักแสดง ข้อมูลหนังก่อน ไม่มีค่อยใช้จากประวัติที่ดึงไว้ (BUGS ข้อ 909) */
import { canonActress } from "./actressAlias";
import type { Actress, ActressProfile } from "./api";

const words = (s: string) => s.trim().toLowerCase().split(/\s+/).sort().join(" ");

/** ชื่อในคลังเป็นชื่อเก่า ใช้ชื่อญี่ปุ่นของชื่อนั้น ไม่ใช่ชื่อปัจจุบันบนเว็บ เช่น Morikawa Suzuka ได้ 森川涼花 ไม่ใช่ 堤あみ */
function fromProfile(p: ActressProfile | undefined, name: string): string {
  if (!p) return "";
  const old =
    words(p.roman ?? "") === words(name) ? undefined : p.aliasNotes?.find((a) => words(a.roman) === words(name));
  return (old?.name ?? p.kanji ?? "").trim();
}

/** ประวัติเก็บใต้ชื่อโรมันที่ใช้ในคลัง · ไม่มีทั้งสองที่คืนค่าว่าง */
export function japaneseName(a: Actress, profiles: Record<string, ActressProfile>): string {
  const c = canonActress(a);
  const own = c.kanji?.trim();
  if (own) return own;
  for (const n of [c.romaji, c.name, a.romaji, a.name]) {
    const got = n && fromProfile(profiles[n.trim()], n);
    if (got) return got;
  }
  return "";
}
