/* คำที่ใช้กับเรื่องในแผ่น (แผน encode ชั้น 5.3) */
import type { Disc, DiscTitle, DiscTrack } from "../api/disc";
import { langName } from "../langs";

/** ชื่อที่แผ่นตั้งไว้มักเป็นตัวใหญ่ติดขีดล่าง SOME_MOVIE_DISC1 */
export const discName = (raw: string): string => raw.replace(/[_\s]+/g, " ").trim() || "หนังจากแผ่น";

/** เรื่องที่เลือกไว้ให้ก่อน · แผ่นซีรีส์มีหลายตอนยาวใกล้กัน เลือกทุกตอน */
export function picksOf(disc: Disc): number[] {
  const longest = disc.titles[0];
  if (!longest) return [];
  const alike = disc.titles.filter((t) => t.seconds > longest.seconds * 0.8);
  // แผ่นหนังมีรายการเล่นยาวใกล้กันสองสามเลขได้ ต่างกันแค่ภาษาของไตเติล เอาเลขแรก
  return longest.seconds < 3600 && alike.length > 2 ? alike.map((t) => t.id).sort((a, b) => a - b) : [longest.id];
}

/** เลือกหลายเรื่องต่อเลขท้ายชื่อตามลำดับในแผ่น */
export function namesOf(name: string, ids: number[]): string[] {
  if (ids.length < 2) return ids.map(() => name);
  const wide = Math.max(2, String(ids.length).length);
  return ids.map((_, i) => `${name} ${String(i + 1).padStart(wide, "0")}`);
}

/** ภาษาละครั้งเดียว แผ่นหนึ่งมีเสียงอังกฤษได้สี่แทร็ก */
export function langsText(tracks: DiscTrack[]): string {
  const names = new Set(tracks.map((t) => (t.lang ? langName(t.lang) : "ไม่บอกภาษา")));
  return [...names].join(", ");
}

export function pictureText({ width, height }: DiscTitle): string {
  return width && height ? `${width} × ${height}` : "";
}
