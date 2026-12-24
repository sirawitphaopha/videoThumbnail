/* ชั้นไฟล์ที่แปลง ค้น กรอง เรียง รวมยอด ช่องปก และเหตุที่ไฟล์ไม่อยู่ (BUGS ข้อ 1105) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ */
import type { EncodedAway, EncodedItem, Movie } from "../api";
import { driveName } from "../drives";
import { searchByName } from "../thaiSearch";
import { extOf } from "./describe";

/* ---------- ไฟล์อยู่ไหม ---------- */
/** ไดรฟ์ไม่ได้ต่ออยู่กับไฟล์หายเป็นคนละเรื่องกัน ห้ามรวมเป็นคำเดียว */
export const awayOf = (here: boolean, away: EncodedAway | undefined): EncodedAway => (here ? "" : away || "gone");
const driveAt = (path: string) => (/^[A-Za-z]:/.test(path) ? driveName(path.slice(0, 2)) : "ที่เก็บในเครือข่าย");

/** ป้ายสั้นบนการ์ด */
export const AWAY_NAME: Record<Exclude<EncodedAway, "">, string> = {
  gone: "หาไฟล์ไม่เจอ",
  drive: "ไดรฟ์ไม่ได้ต่ออยู่",
  slow: "ไดรฟ์ยังไม่ตอบ",
};
/** เหตุที่ใช้ไฟล์นี้ไม่ได้ · whose ใส่เมื่อไม่ใช่ไฟล์ที่แปลง เช่น ต้นฉบับ */
export function awayWhy(away: EncodedAway, path: string, whose = "ไฟล์"): string | null {
  switch (away) {
    case "gone":
      return `หา${whose}ไม่เจอ อาจถูกย้ายหรือลบไปแล้ว`;
    case "drive":
      return `${driveAt(path)} ไม่ได้ต่ออยู่`;
    case "slow":
      return `${driveAt(path)} ยังไม่ตอบ รอสักครู่`;
    default:
      return null;
  }
}
export const fileAway = (it: EncodedItem) => awayOf(it.here, it.away);
export const sourceAway = (it: EncodedItem) => awayOf(it.srcHere, it.srcAway);

/* ---------- กรองกับเรียง ---------- */
export type EncodedFilter = "all" | "on" | "off" | "lost";
export const ENCODED_FILTERS: { value: EncodedFilter; label: string }[] = [
  { value: "all", label: "ทั้งหมด" },
  { value: "on", label: "อยู่บนชั้น" },
  { value: "off", label: "ยังไม่ขึ้นชั้น" },
  { value: "lost", label: "หาไฟล์ไม่เจอ" },
];
const PASS: Record<EncodedFilter, (it: EncodedItem) => boolean> = {
  all: () => true,
  on: (it) => it.onShelf,
  off: (it) => !it.onShelf,
  lost: (it) => !it.here,
};

type SortKey = "date" | "name" | "saved" | "size";
export type EncodedSort = `${SortKey}-${"asc" | "desc"}`;
export const ENCODED_SORTS: { value: EncodedSort; label: string }[] = [
  { value: "date-desc", label: "แปลงล่าสุด" },
  { value: "date-asc", label: "แปลงก่อนสุด" },
  { value: "name-asc", label: "ชื่อ ก–ฮ" },
  { value: "name-desc", label: "ชื่อ ฮ–ก" },
  { value: "saved-desc", label: "เล็กลงมากสุด" },
  { value: "saved-asc", label: "เล็กลงน้อยสุด" },
  { value: "size-desc", label: "ไฟล์ใหม่ใหญ่สุด" },
  { value: "size-asc", label: "ไฟล์ใหม่เล็กสุด" },
];
/** สร้างตัวเทียบครั้งเดียว localeCompare สร้างใหม่ทุกคู่ พันเรื่องแล้วช้า */
const thai = new Intl.Collator("th", { numeric: true });
/** เทียบขนาดกับต้นฉบับได้ไหม ตัดมาช่วงเดียวเล็กลงเพราะสั้นลง ส่วนสคริปต์ไม่มีขนาดของหนัง */
export const sizeCompares = (it: EncodedItem) => !it.cut && it.srcSize > 0;
/** ไฟล์ใหม่เหลือกี่ส่วนของต้นฉบับ · เทียบไม่ได้ถือว่าเท่าเดิม */
const leftOf = (it: EncodedItem) => (sizeCompares(it) ? it.size / it.srcSize : 1);
/** เทียบจากน้อยไปมาก · เล็กลงคิดเป็นสัดส่วนเดียวกับเปอร์เซ็นต์ที่เห็นใต้ปก */
const LESS: Record<SortKey, (a: EncodedItem, b: EncodedItem) => number> = {
  date: (a, b) => a.at - b.at,
  name: (a, b) => thai.compare(a.title, b.title),
  saved: (a, b) => leftOf(b) - leftOf(a),
  size: (a, b) => a.size - b.size,
};
export function sortEncoded(list: EncodedItem[], sort: EncodedSort): EncodedItem[] {
  const [key, way] = sort.split("-") as [SortKey, "asc" | "desc"],
    turn = way === "asc" ? 1 : -1;
  // ค่าเท่ากันเอาที่แปลงหลังสุดขึ้นก่อน
  return [...list].sort((a, b) => LESS[key](a, b) * turn || b.at - a.at);
}

/** ไบต์ที่ประหยัดไปรวม · นับเฉพาะไฟล์ที่ยังอยู่ เรื่องที่ใหญ่ขึ้นลบออก */
export const savedBytes = (list: EncodedItem[]) =>
  list.reduce((sum, it) => (it.here && sizeCompares(it) ? sum + it.srcSize - it.size : sum), 0);

/** รายการที่ขึ้นจอหลังค้น กรอง และเรียง พร้อมยอดของทั้งหน้า */
export function digest(all: EncodedItem[], query: string, filter: EncodedFilter, sort: EncodedSort) {
  const found = searchByName(all, query, (it) => it.title);
  return {
    list: sortEncoded(
      found.items.filter((it) => PASS[filter](it)),
      sort,
    ),
    /** จำนวนในแต่ละตัวกรอง นับจากที่ค้นเจอ */
    counts: ENCODED_FILTERS.map((f) => ({ ...f, count: found.items.filter((it) => PASS[f.value](it)).length })),
    found: found.items.length,
    /** คำที่ใช้ค้นจริง ต่างจากที่พิมพ์เมื่อลืมสลับแป้น */
    used: found.used,
    swapped: found.swapped,
    total: all.length,
    saved: savedBytes(all),
  };
}

/* ---------- ปก ---------- */
export type Orient = "tall" | "wide";
export type Art = Pick<EncodedItem, "cover" | "coverAspect">;

/** ชิ้นการ์ดกับแผงของชั้นวางรับเป็นเรื่องในคลัง ส่งเฉพาะช่องที่ชิ้นเหล่านั้นใช้ */
export const filmOf = (it: EncodedItem, { cover, coverAspect }: Art): Movie => ({
  id: it.id,
  path: it.path,
  root: "",
  name: it.title,
  ext: extOf(it.path).toLowerCase(),
  size: it.size,
  mtime: 0,
  added: it.at,
  year: null,
  duration: it.duration,
  video: null,
  videoShort: null,
  audio: [],
  subs: [],
  images: 0,
  hasCover: !!cover,
  coverName: null,
  coverSha256: null,
  thumb: cover,
  coverAspect,
  // ไฟล์ที่ไม่อยู่ตอนนี้ บอกไม่ได้ว่าสมบูรณ์
  status: !it.here ? "unchecked" : it.damaged ? "bad" : "ok",
  check: null,
  sha256: null,
  missing: false,
  error: null,
});
