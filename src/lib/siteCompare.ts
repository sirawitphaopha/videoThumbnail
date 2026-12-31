/* กติกาเทียบค่าของแต่ละเว็บกับค่าที่คลังใช้อยู่ (BUGS ข้อ 987.5) ตัวคิดล้วน ไม่มีหน้าจอ
   คลังเก็บผลที่รวมแล้ว ไม่ได้จดว่าช่องไหนมาจากเว็บไหน เว็บที่ใช้อยู่จึงหาจากเว็บแรกตามลำดับที่ให้ค่าตรงกับในคลัง
   ไม่นับว่าต่าง เพราะเทียบกันไม่ได้หรือไม่ใช่ค่าผิด ค่ายคนละภาษา ชื่ออังกฤษที่แต่ละเว็บแปลเอง วันวางขายที่ห่างกันไม่เกินเจ็ดวัน
   (คลังทดสอบ 925 เรื่อง นับสองอย่างหลังด้วยแล้วเหลืองเกือบทุกแถว กรองหาเรื่องที่ผิดจริงไม่ได้) */
import { bareKanji } from "./actressPeople";
import type { Actress, JavMeta, SiteBook } from "./api";

/** ห้าเว็บหลักเป็นคอลัมน์เสมอ เรียงตามลำดับที่เชื่อ (BUGS ข้อ 986.3) เว็บอื่นขึ้นเฉพาะเรื่องที่มี */
export const MAIN_SITES = ["FANZA", "libredmm", "r18.dev", "JavLibrary", "Jav321"];

/** ช่องที่เทียบ รหัสตรงกับ merge::FIELDS ฝั่ง Rust ยกเว้นชื่อเรื่องที่แยกสองภาษา */
export const SITE_FIELDS = [
  { id: "titleOrig", label: "ชื่อหนังญี่ปุ่น", short: "ชื่อญี่ปุ่น" },
  { id: "titleEn", label: "ชื่อหนังอังกฤษ", short: "ชื่ออังกฤษ" },
  { id: "actresses", label: "นักแสดง", short: "นักแสดง" },
  { id: "studio", label: "ค่าย", short: "ค่าย" },
  { id: "label", label: "ป้าย", short: "ป้าย" },
  { id: "series", label: "ซีรีส์", short: "ซีรีส์" },
  { id: "director", label: "ผู้กำกับ", short: "ผู้กำกับ" },
  { id: "release", label: "วันวางขาย", short: "วันวางขาย" },
  { id: "runtime", label: "ความยาว", short: "ความยาว" },
] as const;
export type SiteField = (typeof SITE_FIELDS)[number]["id"];

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** JavLibrary จดความยาวต่างจากเว็บอื่น 1 ถึง 5 นาที 732 จาก 901 เรื่อง นับแล้วหาเรื่องที่ผิดจริงไม่เจอ (BUGS ข้อ 987.8) */
const NEAR_MINUTES = 5;
type Same = "same" | "diff" | "unknown";
/** ผลของช่องหนึ่งในเรื่องหนึ่ง · used เว็บที่ใช้อยู่ · own ค่าในคลังไม่ตรงกับเว็บไหนเลย · diffs เว็บที่ให้ไม่ตรง */
export type FieldState = { used: string | null; own: boolean; diffs: string[]; kind: "same" | "diff" | "empty" };
export type SiteRow = {
  code: string;
  /** หนังทุกไฟล์ของรหัสนี้ */
  ids: string[];
  meta: JavMeta;
  book: SiteBook | null;
  name: string;
  f: Record<SiteField, FieldState>;
};

const isJapanese = (s: string) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(s);
const plain = (s: string) => s.toLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
/** ชื่อโรมันไม่สนลำดับคำ เสียงยาว และป้ายท้ายชื่อของ JavLibrary เช่น [TS] */
const romanKey = (s: string) =>
  s
    .replace(/\[.*?\]/g, "")
    .toLowerCase()
    .replace(/ou|oo|ō/g, "o")
    .replace(/uu|ū/g, "u")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .sort()
    .join(" ");

export function siteText(m: JavMeta, f: SiteField): string {
  if (f === "actresses") return m.actresses.map((a) => a.kanji || a.romaji || a.name).join(" ");
  if (f === "release") return m.releaseDate;
  if (f === "runtime") return m.runtime ?? "";
  return m[f];
}
export const hasValue = (m: JavMeta | undefined, f: SiteField) => !!m && siteText(m, f).trim() !== "";

/** ชื่อหน้าวงเล็บกับในวงเล็บ เว็บเขียนชื่อเดิมของคนเดียวกันไว้ในวงเล็บ เช่น 山岸あや花（山岸逢花） */
const namesIn = (a: Actress) =>
  (a.kanji || a.name)
    .split(/[（）()、,]/)
    .map(plain)
    .filter(Boolean);
/** ชื่อสองชื่อตรงกันไหม · มีคันจิทั้งคู่เทียบคันจิ ไม่งั้นเทียบโรมัน ไม่มีของที่เทียบกันได้คือไม่รู้ */
function sameName(a: Actress, b: Actress): Same {
  const known = namesIn(b);
  if (namesIn(a).some((n) => known.includes(n))) return "same";
  const [ka, kb] = [bareKanji(a.kanji || a.name), bareKanji(b.kanji || b.name)];
  if (ka && kb) return "diff";
  const [ra, rb] = [romanKey(a.romaji || a.name), romanKey(b.romaji || b.name)];
  if (ra && rb) return ra === rb ? "same" : "diff";
  return "unknown";
}
function sameCast(a: Actress[], b: Actress[]): Same {
  if (a.length !== b.length) return "diff";
  let out: Same = "same";
  for (const x of a) {
    const got = b.map((y) => sameName(x, y));
    if (got.includes("same")) continue;
    if (!got.includes("unknown")) return "diff";
    out = "unknown";
  }
  return out;
}
/** ชื่อนักแสดงของทุกเว็บในเรื่องหนึ่ง กับชื่อเรื่องที่ตัดแล้ว · เรื่องเดียวกันเทียบหลายเว็บ คิดครั้งเดียว (BUGS ข้อ 1489) */
const bared = new WeakMap<Actress[][], { names: string[]; titles: Map<string, string> }>();
/** ชื่อเรื่องที่บางเว็บต่อชื่อนักแสดงไว้ท้าย ตัดชื่อออกก่อนเทียบ */
function bareTitle(title: string, casts: Actress[][]): string {
  let known = bared.get(casts);
  if (!known) {
    const names = casts.flat().flatMap((a) => a.kanji.split(/[（）()]/).filter((n) => n.trim()));
    known = { names: names.map(plain), titles: new Map() };
    bared.set(casts, known);
  }
  let t = known.titles.get(title);
  if (t === undefined) {
    t = known.names.reduce((s, n) => s.replace(n, ""), plain(title));
    known.titles.set(title, t);
  }
  return t;
}

/** ค่าของเว็บตรงกับค่าในคลังไหม · casts นักแสดงของทุกเว็บ ใช้ตัดชื่อท้ายชื่อเรื่อง */
export function sameValue(cur: JavMeta, web: JavMeta, f: SiteField, casts: Actress[][]): Same {
  if (f === "actresses") return sameCast(cur.actresses, web.actresses);
  const [a, b] = [siteText(cur, f).trim(), siteText(web, f).trim()];
  if (f === "runtime") {
    const gap = Math.abs(Number(a) - Number(b));
    return gap === 0 ? "same" : gap <= NEAR_MINUTES ? "unknown" : "diff";
  }
  if (f === "titleOrig") return bareTitle(a, casts) === bareTitle(b, casts) ? "same" : "diff";
  if (plain(a) === plain(b)) return "same";
  if (f === "titleEn") return "unknown";
  if (f === "release") return Math.abs(Date.parse(a) - Date.parse(b)) <= WEEK ? "unknown" : "diff";
  return isJapanese(a) === isJapanese(b) ? "diff" : "unknown";
}

/** เว็บที่มีข้อมูลของเรื่องนี้ ห้าเว็บหลักก่อน แล้วเว็บอื่นตามชื่อ */
export function sitesOf(book: SiteBook | null): string[] {
  const all = Object.keys(book?.sites ?? {});
  return [...MAIN_SITES.filter((s) => all.includes(s)), ...all.filter((s) => !MAIN_SITES.includes(s)).sort()];
}

function stateOf(meta: JavMeta, book: SiteBook | null, f: SiteField, casts: Actress[][]): FieldState {
  if (!hasValue(meta, f)) return { used: null, own: false, diffs: [], kind: "empty" };
  let used: string | null = null;
  let unsure = false;
  const diffs: string[] = [];
  for (const s of sitesOf(book)) {
    const web = book!.sites[s]!.meta;
    // ช่องชื่อญี่ปุ่นในคลังเป็นชื่ออังกฤษ เพราะตอนดึงมีแต่ JavLibrary ที่ให้ชื่อ
    if (f === "titleOrig" && web.titleEn && plain(web.titleEn) === plain(meta.titleOrig)) used ??= s;
    if (!hasValue(web, f)) continue;
    const r = sameValue(meta, web, f, casts);
    if (r === "same") used ??= s;
    else if (r === "diff") diffs.push(s);
    // ชื่อคนที่ฝั่งหนึ่งมีแต่คันจิ อีกฝั่งมีแต่โรมัน อาจเป็นคนเดียวกัน · ช่องอื่นค่าคนละแบบคือไม่ได้มาจากเว็บนั้นแน่
    else if (f === "actresses") unsure = true;
  }
  return { used, own: !!book && !used && !unsure, diffs, kind: diffs.length ? "diff" : "same" };
}

/** หนึ่งแถวต่อหนึ่งรหัส จากทุกเรื่องในคลังที่มีรหัส */
export function siteRows(metas: JavMeta[], books: Map<string, SiteBook>, nameOf: (m: JavMeta) => string): SiteRow[] {
  const rows = new Map<string, SiteRow>();
  for (const meta of metas) {
    const code = meta.code.trim().toUpperCase();
    if (!code) continue;
    const old = rows.get(code);
    if (old) {
      old.ids.push(meta.movieId);
      continue;
    }
    rows.set(code, siteRow(meta, books.get(code) ?? null, nameOf(meta)));
  }
  return [...rows.values()];
}
export function siteRow(meta: JavMeta, book: SiteBook | null, name: string): SiteRow {
  const casts = [meta, ...Object.values(book?.sites ?? {}).map((r) => r.meta)].map((m) => m.actresses);
  const f = Object.fromEntries(SITE_FIELDS.map((x) => [x.id, stateOf(meta, book, x.id, casts)]));
  return { code: meta.code.trim().toUpperCase(), ids: [meta.movieId], meta, book, name, f: f as SiteRow["f"] };
}

/** หน้าตาของช่องเว็บหนึ่ง · picked เว็บที่เพิ่งกดเลือกในหน้าต่าง */
export type CellLook = "none" | "use" | "diff" | "plain";
export function cellLook(row: SiteRow, site: string, f: SiteField, picked?: string): CellLook {
  if (!hasValue(row.book?.sites[site]?.meta, f)) return "none";
  if ((picked ?? row.f[f].used) === site) return "use";
  return row.f[f].diffs.includes(site) ? "diff" : "plain";
}

export type SiteView = "all" | SiteField;
export type SiteKeep = "all" | "diff" | "single" | "nofanza" | "empty" | "nobook";
/** ผ่านตัวกรองไหม · ภาพรวมนับทุกช่อง แบบทีละช่องนับช่องนั้นช่องเดียว */
export function keepRow(row: SiteRow, keep: SiteKeep, view: SiteView): boolean {
  const states = view === "all" ? Object.values(row.f) : [row.f[view]];
  if (keep === "diff") return states.some((x) => x.kind === "diff");
  if (keep === "empty") return states.some((x) => x.kind === "empty");
  // ช่องที่มีเว็บเดียวให้ค่า ไม่มีเว็บอื่นยืนยัน (BUGS ข้อ 1033.2)
  if (keep === "single") {
    const metas = Object.values(row.book?.sites ?? {}).map((x) => x.meta);
    const fields = view === "all" ? SITE_FIELDS.map((x) => x.id) : [view];
    return fields.some((f) => metas.filter((m) => hasValue(m, f)).length === 1);
  }
  if (keep === "nofanza") return !!row.book && !row.book.sites["FANZA"];
  if (keep === "nobook") return !row.book;
  return true;
}

export type SiteSort = { by: string; down: boolean };
/** เรียงตามรหัส ชื่อที่แสดง หรือค่าของเว็บในช่องที่ดูอยู่ · ค่าว่างไปท้ายเสมอทั้งสองทาง */
export function sortRows(rows: SiteRow[], sort: SiteSort, view: SiteView): SiteRow[] {
  const keyOf = (r: SiteRow) => {
    if (sort.by === "name") return r.name;
    const web = r.book?.sites[sort.by]?.meta;
    if (sort.by === "code" || view === "all") return r.code;
    return web ? siteText(web, view) : "";
  };
  const cmp = new Intl.Collator("ja", { numeric: true });
  return rows
    .map((r) => ({ r, k: keyOf(r) }))
    .sort((a, b) => {
      if (!a.k || !b.k) return Number(!a.k) - Number(!b.k) || cmp.compare(a.r.code, b.r.code);
      return cmp.compare(a.k, b.k) * (sort.down ? -1 : 1) || cmp.compare(a.r.code, b.r.code);
    })
    .map((x) => x.r);
}

/** ข้อความที่ใช้ค้นของแถว รหัสแบบไม่มีขีด ชื่อเรื่อง และนักแสดงของทุกเว็บ */
export function siteHay(r: SiteRow): string {
  const metas = [r.meta, ...Object.values(r.book?.sites ?? {}).map((x) => x.meta)];
  const names = metas.flatMap((m) => m.actresses.flatMap((a) => [a.kanji, a.kana ?? "", a.romaji]));
  return [
    ...new Set([r.code, r.code.replace("-", ""), r.name, ...metas.flatMap((m) => [m.titleOrig, m.titleEn]), ...names]),
  ].join(" ");
}

/** ตารางทั้งหมดเป็น csv หนึ่งแถวต่อเรื่อง ทุกช่องของทุกเว็บ เปิดใน Excel ได้ · tagOf ป้ายชื่อนักแสดงของเว็บหนึ่ง */
export function siteCsv(rows: SiteRow[], tagOf: (code: string, site: string) => string): string {
  const extra = [...new Set(rows.flatMap((r) => sitesOf(r.book)))].filter((s) => !MAIN_SITES.includes(s)).sort();
  const sites = [...MAIN_SITES, ...extra];
  const cell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  const head = [
    "รหัส",
    "ชื่อที่แสดง",
    ...SITE_FIELDS.flatMap((f) => ["ใช้อยู่", ...sites].map((s) => `${f.label} ${s}`)),
    ...sites.map((s) => `ป้ายชื่อนักแสดง ${s}`),
  ];
  const line = (r: SiteRow) => [
    r.code,
    r.name,
    ...SITE_FIELDS.flatMap((f) =>
      [r.meta, ...sites.map((s) => r.book?.sites[s]?.meta)].map((m) => (m ? siteText(m, f.id) : "")),
    ),
    ...sites.map((s) => tagOf(r.code, s)),
  ];
  return [head, ...rows.map(line)].map((x) => x.map(cell).join(",")).join("\r\n");
}
