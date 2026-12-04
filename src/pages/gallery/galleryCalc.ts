/* คำนวณของหน้าคลังภาพ (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   รวมเฟรมที่กดหัวใจกับเฟรมที่บันทึกแล้วของทุกเรื่องบนชั้นวาง กรอง ค้นชื่อเรื่อง เรียง แบ่งกลุ่มตามเรื่องหรือตามวันที่เก็บ
   ฟังก์ชันล้วน ไม่แตะหน้าจอ */
import type { Movie, SavedOut } from "../../lib/api";
import { likeItems } from "../framegrab/LikesTab";
import { searchByName } from "../../lib/thaiSearch";

/** ภาพหนึ่งภาพในคลัง · ms เวลาในหนัง (-1 = ภาพที่บันทึกโดยไม่ได้กดหัวใจ รู้แค่เลขเฟรม) · at เวลาที่เก็บ (มิลลิวินาทีนับจาก 1970) ไม่มี = เก็บก่อนโปรแกรมจดวันที่ */
export type GalItem = { key: string; m: Movie; n: number; ms: number; liked: boolean; saved: SavedOut | null; at: number | null };
export type GalFilter = "all" | "like" | "saved";
export type GalSort = "new" | "old" | "time";
export type GalLayout = "stack" | "side" | "date";
export type GalGroup = { key: string; title: string; m: Movie | null; items: GalItem[] };

/** เวลาที่เก็บ ถ้าฝั่งโปรแกรมส่งมา (รอ Rust จดวันที่ BUGS ข้อ 202.5) */
const atOf = (x: unknown): number | null => { const v = (x as { at?: unknown } | null)?.at; return typeof v === "number" && v > 0 ? v : null; };

/** ภาพทั้งหมดของเรื่องเดียว · ภาพที่บันทึกพร้อมซับกับไม่มีซับของเฟรมเดียวกันนับเป็นภาพเดียว (แบบแท็บเฟรมที่ชอบ) */
export function itemsOf(m: Movie, saved: SavedOut[]): GalItem[] {
  const likeAt = new Map((m.likes ?? []).map((l) => [l.n, atOf(l)]));
  return likeItems(m, saved).map((it) => {
    const ats = [likeAt.get(it.n) ?? null, atOf(it.saved)].filter((v): v is number => v !== null);
    return { key: `${m.path}|${it.n}`, m, n: it.n, ms: it.ms, liked: it.liked, saved: it.saved, at: ats.length ? Math.max(...ats) : null };
  });
}

export const passFilter = (it: GalItem, f: GalFilter) => f === "all" || (f === "like" ? it.liked : !!it.saved?.exists);

/** มีภาพไหนจดวันที่ไว้บ้าง · ไม่มีเลย = เรียงล่าสุดหรือเก่าสุดไม่ได้ */
export const hasDates = (items: GalItem[]) => items.some((x) => x.at !== null);

/** เรียงภาพ · ไม่มีวันที่ตกไปท้าย แล้วเรียงตามเวลาในหนัง */
export function sortItems(items: GalItem[], s: GalSort): GalItem[] {
  const byTime = (a: GalItem, b: GalItem) => a.n - b.n;
  if (s === "time") return [...items].sort(byTime);
  const dir = s === "new" ? -1 : 1;
  return [...items].sort((a, b) => (a.at === null) !== (b.at === null) ? (a.at === null ? 1 : -1) : a.at !== null && b.at !== null && a.at !== b.at ? (a.at - b.at) * dir : byTime(a, b));
}

/** นับหัวใจกับบันทึกแล้ว ใช้ในบรรทัดใต้ชื่อเรื่อง */
export function counts(items: GalItem[]) {
  return { like: items.filter((x) => x.liked).length, saved: items.filter((x) => x.saved?.exists).length };
}
export const countText = (items: GalItem[]) => { const c = counts(items); return `หัวใจ ${c.like.toLocaleString("en-US")} บันทึกแล้ว ${c.saved.toLocaleString("en-US")}`; };

/** กลุ่มตามเรื่อง · เรื่องที่มีภาพเก็บล่าสุดขึ้นก่อน ไม่มีวันที่เรียงตามชื่อ */
export function byMovie(items: GalItem[], s: GalSort): GalGroup[] {
  const map = new Map<string, GalItem[]>();
  for (const it of items) { const l = map.get(it.m.path); if (l) l.push(it); else map.set(it.m.path, [it]); }
  const last = (l: GalItem[]) => Math.max(0, ...l.map((x) => x.at ?? 0));
  return [...map.values()]
    .sort((a, b) => (s === "time" ? 0 : (last(b) - last(a)) * (s === "old" ? -1 : 1)) || a[0].m.name.localeCompare(b[0].m.name, "th"))
    .map((l) => ({ key: l[0].m.path, title: l[0].m.name, m: l[0].m, items: sortItems(l, s) }));
}

const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** ชื่อกลุ่มวันที่ วันนี้ เมื่อวาน หรือ 28 พ.ย. 2569 */
export function dayLabel(at: number, now = Date.now()) {
  const d = new Date(at), t = new Date(now);
  const day = (x: Date) => Math.floor((x.getTime() - x.getTimezoneOffset() * 60_000) / 86_400_000);
  const diff = day(t) - day(d);
  if (diff === 0) return "วันนี้";
  if (diff === 1) return "เมื่อวาน";
  return `${d.getDate()} ${TH_MONTH[d.getMonth()]} ${d.getFullYear() + 543}`;
}
/** ชื่อกลุ่มของภาพที่เก็บก่อนโปรแกรมจดวันที่ */
export const NO_DATE = "ภาพที่เก็บก่อนโปรแกรมจดวันที่";

/** กลุ่มตามวันที่เก็บ ไม่แยกเรื่อง · ภาพที่ไม่มีวันที่รวมกลุ่มท้าย เรียงตามชื่อเรื่องแล้วเวลาในหนัง */
export function byDate(items: GalItem[], s: GalSort, now = Date.now()): GalGroup[] {
  const dated = sortItems(items.filter((x) => x.at !== null), s === "old" ? "old" : "new");
  const groups: GalGroup[] = [];
  for (const it of dated) {
    const title = dayLabel(it.at as number, now);
    const g = groups[groups.length - 1];
    if (g && g.title === title) g.items.push(it); else groups.push({ key: title, title, m: null, items: [it] });
  }
  const rest = items.filter((x) => x.at === null).sort((a, b) => a.m.name.localeCompare(b.m.name, "th") || a.n - b.n);
  if (rest.length) groups.push({ key: NO_DATE, title: NO_DATE, m: null, items: rest });
  return groups;
}

/** ค้นชื่อเรื่อง · คืนภาพที่ผ่าน กับคำที่ใช้ค้นจริงตอนแปลงแป้น */
export function searchItems(items: GalItem[], q: string) {
  const r = searchByName(items, q, (x) => x.m.name);
  return { items: r.items, swapLabel: r.swapped ? r.used : "" };
}
