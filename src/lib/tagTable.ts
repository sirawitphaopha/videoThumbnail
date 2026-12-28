/* ค้น กรอง เรียงตารางแท็กในหน้าตั้งค่า (BUGS ข้อ 719) ฟังก์ชันล้วน ตัวตรวจรันด้วย node ได้
   ค้นทุกช่องพร้อมกัน ชื่อแท็ก ความหมาย คำที่รวม คำแนะนำ และชื่อหมวด · ลืมสลับแป้นแปลงให้ (thaiSearch.ts) */
import { searchByName } from "./thaiSearch";
import { catLabel, catOrder, type TagGroup } from "./tagGroups";

export type TagShow = "all" | "used" | "unused" | "hidden" | "mine" | "blank";
export type TagSort = "count" | "name";
/** จำนวนเรื่องในคลัง กับจำนวนเรื่องที่ใส่แท็กนี้เอง */
export type TagCount = { n: (g: TagGroup) => number; mine: (g: TagGroup) => number };

export const TAG_SHOWS: { value: TagShow; label: string; pass: (g: TagGroup, c: TagCount) => boolean }[] = [
  { value: "all", label: "ทุกแท็ก", pass: () => true },
  // แท็กที่ซ่อนไม่ถูกนับเรื่อง จึงไม่เข้าทั้งสองพวกนี้ ดูได้ที่ซ่อนอยู่
  { value: "used", label: "มีหนังในคลัง", pass: (g, c) => !g.hidden && c.n(g) > 0 },
  { value: "unused", label: "ยังไม่มีหนังในคลัง", pass: (g, c) => !g.hidden && c.n(g) === 0 },
  { value: "mine", label: "ใส่เองในบางเรื่อง", pass: (g, c) => c.mine(g) > 0 },
  { value: "hidden", label: "ซ่อนจากตัวกรอง", pass: (g) => g.hidden },
  { value: "blank", label: "ยังไม่มีความหมายหรือหมวด", pass: (g) => !g.meaning.trim() || !g.cat },
];

/** คำที่คนเรียกหมวดนี้ แต่ไม่อยู่ในชื่อหมวด */
const CAT_WORDS: Record<string, string> = {
  kink: "ของเล่น เซ็กซ์ทอย",
  look: "สีผม ทรงผม",
  role: "อาชีพ ชุด คอสเพลย์",
  scene: "ที่เกิดเหตุ",
  format: "คุณภาพ ความละเอียด",
};
const textOf = (g: TagGroup) =>
  [g.name, g.meaning, ...g.words, ...(g.hints ?? []), catLabel(g.cat), CAT_WORDS[g.cat ?? ""] ?? ""].join("\n");

export type TagView = {
  list: TagGroup[];
  /** คำที่ใช้ค้นจริง */ used: string;
  swapped: boolean;
  /** จำนวนต่อหมวดหลังค้นและกรอง */ per: Map<string, number>;
};
export function viewTags(groups: TagGroup[], o: { q: string; show: TagShow; sort: TagSort }, c: TagCount): TagView {
  const pass = TAG_SHOWS.find((x) => x.value === o.show)!.pass;
  const r = searchByName(
    groups.filter((g) => pass(g, c)),
    o.q,
    textOf,
  );
  // แบ่งตามหมวดเสมอ การเรียงมีผลข้างในหมวด (BUGS ข้อ 584.158)
  const list = [...r.items].sort(
    (a, b) =>
      catOrder(a.cat) - catOrder(b.cat) || (o.sort === "count" ? c.n(b) - c.n(a) : 0) || a.name.localeCompare(b.name),
  );
  const per = new Map<string, number>();
  for (const g of list) per.set(catLabel(g.cat), (per.get(catLabel(g.cat)) ?? 0) + 1);
  return { list, used: r.used, swapped: r.swapped, per };
}
