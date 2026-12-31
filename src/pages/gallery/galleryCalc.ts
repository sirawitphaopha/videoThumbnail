/* คำนวณของหน้าคลังภาพ (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html · สองคลังกับฉาก BUGS ข้อ 1113)
   รวมหัวใจ ภาพที่บันทึก ภาพเคลื่อนไหว และฉากที่จำไว้ กรอง ค้นชื่อเรื่อง เรียง แบ่งกลุ่มตามเรื่องหรือตามวันที่เก็บ
   ฟังก์ชันล้วน ไม่แตะหน้าจอ */
import type { Movie, SavedOut, SavedScene } from "../../lib/api";
import type { PinSpot } from "../../lib/poses/asScene";
import { mainPose } from "../../lib/scene/adultTags";
import { searchByName } from "../../lib/thaiSearch";
import { likeItems } from "../framegrab/LikesTab";
import { oneEach, together, type Mark } from "./galleryOrigin";

export type GalKind = "still" | "anim" | "scene";
/** เรื่องของชิ้นนี้ · ฉากของไฟล์ที่ไม่อยู่บนชั้นมีแค่ชื่อกับที่อยู่ */
export type GalMovie = Pick<Movie, "path" | "name"> & Partial<Pick<Movie, "id" | "missing" | "thumb" | "linked">>;
/** at เวลาที่เก็บ มิลลิวินาทีนับจาก 1970 ไม่มี = เก็บก่อนโปรแกรมจดวันที่ */
type Common = { key: string; liked: boolean; at: number | null };
/** ภาพนิ่งหรือภาพเคลื่อนไหว · ms เวลาในหนัง -1 คือรู้แค่เลขเฟรม */
export type GalShot = Common & {
  kind: "still" | "anim";
  m: Movie;
  n: number;
  ms: number;
  saved: SavedOut | null;
  /** ไฟล์ที่โปรแกรมทำเอง หรือเฟรมนี้มีภาพจากไฟล์อื่นด้วย */
  mark?: Mark;
};
/** quiet ช่วงท่าทั่วไปจากหน้าติดแท็ก มีหลักหมื่น ขึ้นเมื่อเลือกแท็กหรือท่าของมันเท่านั้น (BUGS ข้อ 1232) */
export type GalScene = Common & {
  kind: "scene";
  m: GalMovie;
  scene: SavedScene;
  quiet?: boolean;
  /** หมุดฉากเสร็จ ไม่ใช่ฉากที่ครอบไว้ (BUGS ข้อ 1479) */
  pin?: PinSpot;
};
export type GalItem = GalShot | GalScene;

export type GalFilter = "all" | "like" | "saved";
export type GalSort = "new" | "old" | "time";
export type GalLayout = "stack" | "side" | "date";
export type GalGroup = { key: string; title: string; m: GalMovie | null; items: GalItem[] };

const n2 = (v: number) => v.toLocaleString("en-US");
export const markOf = (it: GalItem) => (it.kind === "scene" ? undefined : it.mark);
/** เรื่องที่ชิ้นนี้อยู่ในกลุ่ม ภาพจากไฟล์ที่แปลงอยู่กับต้นฉบับ */
export const homeOf = (it: GalItem): GalMovie => markOf(it)?.home ?? it.m;
const atOf = (x: { at?: number } | null | undefined): number | null => (x?.at && x.at > 0 ? x.at : null);
const latest = (...ats: (number | null)[]) => Math.max(0, ...ats.map((v) => v ?? 0)) || null;

/** ภาพทั้งหมดของเรื่องเดียว ภาพนิ่งก่อนแล้วภาพเคลื่อนไหว · ภาพนิ่งที่บันทึกพร้อมซับกับไม่มีซับของเฟรมเดียวกันนับเป็นภาพเดียว (แบบแท็บเฟรมที่ชอบ) */
export function itemsOf(m: Movie, saved: SavedOut[]): GalShot[] {
  const likeAt = new Map((m.likes ?? []).map((l) => [l.n, atOf(l)]));
  const stills = likeItems(
    m,
    saved.filter((s) => !s.kind),
  ).map(({ n, ms, liked, saved: file }): GalShot => ({
    key: `${m.path}|${n}`,
    kind: "still",
    m,
    n,
    ms,
    liked,
    saved: file,
    at: latest(likeAt.get(n) ?? null, atOf(file)),
  }));
  const anims = saved
    .filter((s) => s.kind)
    .map((s): GalShot => ({
      key: `${m.path}|${s.n}|${s.path}`,
      kind: "anim",
      m,
      n: s.n,
      ms: -1,
      liked: false,
      saved: s,
      at: atOf(s),
    }));
  return [...stills, ...anims];
}

/** ฉากที่ตัดเป็นไฟล์แล้ว · ช่อง files มาพร้อมชั้น 2.5 (ข้อตกลง 2.5 หัวข้อ 3) */
export const isCut = (s: SavedScene & { files?: unknown[] }) => !!s.files?.length;

/** ไฟล์หนังหาไม่เจอ */
export const isGone = (it: GalItem) => !!it.m.missing || (it.kind === "scene" && !it.scene.here);

export function passFilter(it: GalItem, f: GalFilter): boolean {
  if (f === "all") return true;
  if (f === "like") return it.liked;
  return it.kind === "scene" ? isCut(it.scene) : !!it.saved?.exists;
}

/** ชนิดบนปุ่ม หมุดฉากเสร็จแยกจากฉาก */
export type ShownKind = GalKind | "pin";
export const kindOf = (it: GalItem): ShownKind => (it.kind === "scene" && it.pin ? "pin" : it.kind);
export type KindCounts = Record<ShownKind | "all", number>;
export function kindCounts(items: GalItem[]): KindCounts {
  const c: KindCounts = { all: items.length, still: 0, anim: 0, scene: 0, pin: 0 };
  for (const it of items) c[kindOf(it)]++;
  return c;
}

/** คำของฉาก แท็กกับท่า · ท่าที่มีแบบย่อยเจอได้จากชื่อท่าหลักด้วย */
const wordsOf = (it: GalItem) =>
  it.kind === "scene" ? [...new Set([...it.scene.tags, ...it.scene.poses, ...it.scene.poses.map(mainPose)])] : [];
/** ฉากที่มีครบทุกแท็กที่เลือก */
const passTags = (it: GalItem, tags: string[]) => {
  if (!tags.length) return true;
  const words = wordsOf(it);
  return tags.every((t) => words.includes(t));
};
export type TagCount = { tag: string; n: number };
/** แท็กทุกคำของคลัง ใช้มากขึ้นก่อน ลำดับไม่เปลี่ยนตามที่เลือก · n เลือกเพิ่มแล้วเหลือกี่ฉาก */
function tagCounts(all: GalItem[], shown: GalItem[], picked: string[]): TagCount[] {
  const used = new Map<string, number>(),
    left = new Map<string, number>();
  for (const it of all) for (const t of new Set(wordsOf(it))) used.set(t, (used.get(t) ?? 0) + 1);
  for (const it of shown)
    if (passTags(it, picked)) for (const t of new Set(wordsOf(it))) left.set(t, (left.get(t) ?? 0) + 1);
  return [...used]
    .sort((a, b) => b[1] - a[1] || TH.compare(a[0], b[0]))
    .map(([tag]) => ({ tag, n: left.get(tag) ?? 0 }));
}

const TH = new Intl.Collator("th");
/** มีชิ้นไหนจดวันที่ไว้บ้าง · ไม่มีเลย = เรียงล่าสุดหรือเก่าสุดไม่ได้ */
export const hasDates = (items: GalItem[]) => items.some((x) => x.at !== null);

/** ที่ในต้นฉบับ ภาพจากไฟล์ที่แปลงหรือตัดเลขเฟรมไม่ตรงกับต้นฉบับ */
const frameOf = (it: GalItem) => (it.kind === "scene" ? it.scene.frames[0] : (it.mark?.pos ?? it.n));
/** เรียงภาพ · ไม่มีวันที่ตกไปท้าย แล้วเรียงตามเวลาในหนัง */
export function sortItems(items: GalItem[], s: GalSort): GalItem[] {
  const byTime = (a: GalItem, b: GalItem) => frameOf(a) - frameOf(b);
  if (s === "time") return [...items].sort(byTime);
  const dir = s === "new" ? -1 : 1;
  return [...items].sort((a, b) => {
    if ((a.at === null) !== (b.at === null)) return a.at === null ? 1 : -1;
    return ((a.at ?? 0) - (b.at ?? 0)) * dir || byTime(a, b);
  });
}

/** บรรทัดใต้ชื่อเรื่อง · ภาพเคลื่อนไหวเป็นไฟล์ที่บันทึกแล้ว นับรวมในบันทึกแล้ว และกดหัวใจไม่ได้ */
export function countText(items: GalItem[]): string {
  const { still, anim, scene, pin } = kindCounts(items),
    of = (f: GalFilter) => n2(items.filter((x) => passFilter(x, f)).length);
  return [
    still && `หัวใจ ${of("like")}`,
    still + anim && `บันทึกแล้ว ${of("saved")}`,
    scene && `ฉาก ${n2(scene)}`,
    pin && `หมุด ${n2(pin)}`,
  ]
    .filter(Boolean)
    .join(" ");
}
/** จำนวนทั้งกลุ่ม ฉากกับหมุดไม่ใช่ภาพ จึงนับแยก */
export function sizeText(items: GalItem[]): string {
  const { scene, pin, all } = kindCounts(items),
    pics = all - scene - pin;
  return (
    [pics && `${n2(pics)} ภาพ`, scene && `${n2(scene)} ฉาก`, pin && `${n2(pin)} หมุด`].filter(Boolean).join(" ") ||
    "0 ภาพ"
  );
}

/** กลุ่มตามเรื่อง · เรื่องที่มีภาพเก็บล่าสุดขึ้นก่อน ไม่มีวันที่เรียงตามชื่อ */
export function byMovie(items: GalItem[], s: GalSort): GalGroup[] {
  const map = new Map<string, { m: GalMovie; items: GalItem[]; last: number }>();
  for (const it of items) {
    const m = homeOf(it),
      g = map.get(m.path) ?? { m, items: [], last: 0 };
    g.items.push(it);
    g.last = Math.max(g.last, it.at ?? 0);
    map.set(m.path, g);
  }
  const dir = s === "time" ? 0 : s === "old" ? -1 : 1;
  return [...map.values()]
    .sort((a, b) => (b.last - a.last) * dir || TH.compare(a.m.name, b.m.name))
    .map((g) => ({ key: g.m.path, title: g.m.name, m: g.m, items: together(sortItems(g.items, s)) }));
}

const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** ชื่อกลุ่มวันที่ วันนี้ เมื่อวาน หรือ 28 พ.ย. 2569 */
export function dayLabel(at: number, now = Date.now()) {
  const d = new Date(at),
    t = new Date(now);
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
  const dated = sortItems(
    items.filter((x) => x.at !== null),
    s === "old" ? "old" : "new",
  );
  const groups: GalGroup[] = [];
  for (const it of dated) {
    const title = dayLabel(it.at as number, now),
      g = groups.at(-1);
    if (g?.title === title) g.items.push(it);
    else groups.push({ key: title, title, m: null, items: [it] });
  }
  const rest = items
    .filter((x) => x.at === null)
    .sort((a, b) => TH.compare(a.m.name, b.m.name) || frameOf(a) - frameOf(b));
  if (rest.length) groups.push({ key: NO_DATE, title: NO_DATE, m: null, items: rest });
  return groups.map((g) => ({ ...g, items: together(g.items) }));
}

/** ค้นชื่อเรื่อง · คืนภาพที่ผ่าน กับคำที่ใช้ค้นจริงตอนแปลงแป้น · ค้นเรื่องละครั้ง เรื่องหนึ่งมีได้หลายร้อยภาพ */
export function searchItems(items: GalItem[], q: string): { items: GalItem[]; swapLabel: string } {
  if (!q.trim()) return { items, swapLabel: "" };
  const names = new Map(items.flatMap((x) => [x.m, homeOf(x)]).map((m) => [m.path, m.name])),
    r = searchByName([...names], q, ([, name]) => name),
    hit = new Set(r.items.map(([path]) => path));
  return {
    items: items.filter((x) => hit.has(x.m.path) || hit.has(homeOf(x).path)),
    swapLabel: r.swapped ? r.used : "",
  };
}

export type KindPick = ShownKind | "all";
/** ตัวกรองที่เลือกอยู่ */
export type Picks = {
  filter: GalFilter;
  kind: KindPick;
  tags: string[];
  q: string;
  /** เฟรมละภาพเดียว */
  one?: boolean;
};
/** ของที่ผ่านตัวกรองทั้งหมด · count จำนวนบนปุ่ม นับหลังหัวใจกับคำค้น กดปุ่มไหนได้เท่าที่ปุ่มนั้นบอก
    film เลือกเรื่องเดียวอยู่ นับเฉพาะเรื่องนั้น ให้ตรงกับภาพที่เห็น (BUGS ข้อ 1481) */
export function pickItems(all: GalItem[], { filter, kind, tags, q, one }: Picks, order: GalSort) {
  const { items: every, swapLabel } = searchItems(
      all.filter((x) => passFilter(x, filter)),
      q,
    ),
    found = every.filter((x) => x.kind !== "scene" || !x.quiet || (tags.length > 0 && passTags(x, tags))),
    items = one ? oneEach(found) : found,
    shown = items.filter((x) => (kind === "all" || kindOf(x) === kind) && passTags(x, tags));
  return {
    swapLabel,
    shown,
    hidden: found.length - items.length,
    movies: byMovie(shown, order),
    count: (film: string | null) => {
      const here = (x: GalItem) => film === null || homeOf(x).path === film,
        words = tagCounts(all, every.filter(here), tags);
      return {
        counts: kindCounts(items.filter(here)),
        words: film === null ? words : words.filter((w) => w.n > 0 || tags.includes(w.tag)),
      };
    },
  };
}

/** กลุ่มที่แสดงในแบบหน้านี้ · pick เรื่องเดียวที่เลือกอยู่ในแบบรายชื่อ
    sel null ยังไม่เคยเลือก ใช้เรื่องแรก · ว่างคือทุกเรื่อง · เรื่องที่เลือกหลุดจากผลค้นใช้ทุกเรื่อง
    list ทุกชิ้นตามลำดับบนจอ ลูกศรในตัวดูเต็มจอเดินตามนี้ · sub จำนวนข้างชื่อหน้า */
export function groupsOf(shown: GalItem[], movies: GalGroup[], layout: GalLayout, order: GalSort, sel: string | null) {
  const key = sel ?? movies[0]?.key,
    pick = (layout === "side" && movies.find((g) => g.key === key)) || null,
    groups = layout === "date" ? byDate(shown, order) : pick ? [pick] : movies;
  return {
    groups,
    pick,
    list: groups.flatMap((g) => g.items),
    sub: pick ? countText(pick.items) : `${n2(movies.length)} เรื่อง ${sizeText(shown)}`,
  };
}

/** มีบรรทัดที่สองใต้ภาพ */
const hasSub = (it: GalItem) => it.kind !== "still" || !!it.mark;
/** หนึ่งแถวบนจอ · tall มีชิ้นที่ป้ายสองบรรทัด แถวจึงสูงกว่า */
export type GalLine = { items: GalItem[]; tall: boolean };
/** แบ่งเป็นแถวตามจำนวนช่องที่จอวางได้ */
export function linesOf(items: GalItem[], per: number): GalLine[] {
  return Array.from({ length: Math.ceil(items.length / per) }, (_, i) => {
    const row = items.slice(i * per, (i + 1) * per);
    return { items: row, tall: row.some(hasSub) };
  });
}
