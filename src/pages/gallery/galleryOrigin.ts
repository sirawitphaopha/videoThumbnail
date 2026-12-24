/* ภาพมาจากไฟล์ไหน ต้นฉบับ ไฟล์ที่แปลง หรือฉากที่ตัด และภาพไหนเป็นเฟรมเดียวกัน (รายงานข้อ 14.10.7 · BUGS ข้อ 1150) · ฟังก์ชันล้วน
   นับว่าเฟรมเดียวกันด้วยเวลาในต้นฉบับ ไม่ใช่เลขเฟรม แปลงแล้วเฟรมเรตเปลี่ยนได้ และฉากที่ตัดเริ่มกลางเรื่อง */
import type { CompareKind, EncodedItem, Movie, SavedScene, VidTable } from "../../lib/api";
import { firstMs } from "../../lib/watchJob";
import type { GalItem, GalShot } from "./galleryCalc";

/** คำเดียวกับหน้าเทียบเฟรม */
export type Side = Exclude<CompareKind, "other">;
/** ไฟล์นี้ทำมาจากไฟล์ไหน เมื่อไหร่ · from เฟรมแรกของมันอยู่วินาทีไหนของต้นฉบับ null คือไม่รู้ เช่นรวมหลายฉาก */
export type Made = { side: Exclude<Side, "original">; src: string; at: number; from: number | null };
/** ภาพของเฟรมเดียวกัน ไฟล์ละภาพ · ต้นฉบับก่อน แล้วไฟล์ที่ทำล่าสุดก่อน
    เทียบกันด้วย key ป้ายที่ใช้ชิ้นเดิมต่อถือก้อนของรอบก่อนอยู่ */
export type Same = { key: string; films: { path: string; id: string; ms: number }[] };
/** home เรื่องที่ภาพนี้ไปรวมกลุ่มด้วย · pos เลขเฟรมเทียบเท่าในต้นฉบับ null คือไม่รู้ */
export type Mark = { side: Side; home: Movie; pos: number | null; same: Same | null };

export const pathKey = (path: string) => path.toLowerCase();
const newer = (a: Made | null, b: Made | null) => (b?.at ?? 0) - (a?.at ?? 0);

/** ไฟล์ทุกไฟล์ที่โปรแกรมทำเอง · cutAt วินาทีเริ่มของรายการที่แปลงมาแค่บางช่วง */
export function madeOf(encoded: EncodedItem[], scenes: SavedScene[], cutAt: (id: string) => number | null) {
  const all = new Map<string, Made>();
  for (const s of scenes)
    for (const { path, from, at } of s.files ?? []) all.set(pathKey(path), { side: "cut", src: s.file.path, at, from });
  // ใหม่ไปเก่า แปลงทับชื่อเดิม รายการแรกคือไฟล์ที่อยู่ตอนนี้
  const seen = new Set<string>();
  for (const e of encoded) {
    const key = pathKey(e.path),
      scene = all.get(key);
    if (seen.has(key)) continue;
    seen.add(key);
    // ฉากจดเวลาเริ่มที่วัดจากไฟล์จริงไว้แล้ว แม่นกว่าช่วงที่สั่งแปลง
    if (e.cut && scene) continue;
    all.set(key, {
      side: e.cut ? "cut" : "encoded",
      src: e.src,
      at: e.at,
      from: e.cut ? cutAt(e.id) : 0,
    });
  }
  return all;
}

/** ไล่ไปถึงไฟล์แรกสุด ไฟล์ที่แปลงเอามาแปลงหรือตัดต่ออีกได้ */
function rootOf(path: string, all: Map<string, Made>): Made | null {
  let at = all.get(pathKey(path)) ?? null;
  for (let hops = 0; at && hops < 8; hops++) {
    const up = all.get(pathKey(at.src));
    if (!up) return at;
    at = {
      ...at,
      src: up.src,
      side: up.side === "cut" ? "cut" : at.side,
      from: at.from === null || up.from === null ? null : at.from + up.from,
    };
  }
  return at;
}

export type Family = { home: Movie; src: string; films: { m: Movie; made: Made | null }[] };
/** จัดไฟล์ที่ทำมาจากเรื่องเดียวกันเป็นครอบครัว · have เรื่องที่มีภาพ mine ทุกเรื่องของคลังนี้ */
export function familiesOf(have: Movie[], mine: Movie[], all: Map<string, Made>): Family[] {
  const byPath = new Map(mine.map((m) => [pathKey(m.path), m])),
    kids = new Map<string, Family["films"]>();
  for (const m of have) {
    const made = rootOf(m.path, all);
    if (!made) continue;
    const key = pathKey(made.src),
      list = kids.get(key);
    if (list) list.push({ m, made });
    else kids.set(key, [{ m, made }]);
  }
  return [...kids].map(([key, films]) => {
    films.sort((a, b) => Number(a.made!.side === "cut") - Number(b.made!.side === "cut") || newer(a.made, b.made));
    const source = byPath.get(key),
      own = source && have.includes(source) ? [{ m: source, made: null }] : [];
    return { home: source ?? films[0]!.m, src: source?.path ?? films[0]!.made!.src, films: [...own, ...films] };
  });
}

/** เรื่องที่ต้องรู้เวลาของทุกเฟรมก่อนจับคู่ · มีไฟล์เดียวไม่มีอะไรให้จับคู่ */
export const tablesFor = (families: Family[]): string[] =>
  families.flatMap(({ src, films }) => (films.length > 1 ? [...new Set([src, ...films.map((f) => f.m.path)])] : []));

type Tables = Map<string, VidTable | null>;
type Timed = { it: GalShot; ms: number };
const halfOf = (t: VidTable | null | undefined) => 500 / (t?.fps || 24) + 0.5;

/** เวลาของภาพนี้ในต้นฉบับ นับจากเฟรมแรก */
function sourceMs(it: GalShot, made: Made | null, tables: Tables, src: VidTable | null | undefined): number | null {
  const own = it.ms >= 0 ? it.ms : tables.get(it.m.path)?.times[it.n];
  if (own === undefined || made?.from === null) return null;
  if (!made?.from) return own;
  const at = firstMs(src ?? null, made.from) - 0.5;
  // ตัดแล้วเริ่มที่เฟรมแรกซึ่งไม่ก่อนเวลาที่จดไว้
  return own + (src?.times.find((t) => t >= at) ?? at);
}

const kept = new WeakMap<GalShot, { mark: Mark; made: GalShot }>();
const alike = (a: Mark, b: Mark) =>
  a.side === b.side && a.home === b.home && a.pos === b.pos && a.same?.key === b.same?.key;
/** ป้ายเดิมใช้ชิ้นเดิม ช่องของมันไม่ต้องวาดใหม่ */
function marked(it: GalShot, mark: Mark): GalShot {
  const old = kept.get(it);
  if (old && alike(old.mark, mark)) return old.made;
  const made = { ...it, mark };
  kept.set(it, { mark, made });
  return made;
}

function markFamily({ home, src, films }: Family, shotsOf: (m: Movie) => GalShot[], tables: Tables) {
  const srcTable = tables.get(src),
    half = halfOf(srcTable ?? tables.get(films[0]!.m.path)),
    timed: Timed[] = [],
    when = new Map<GalShot, number>();
  for (const { m, made } of films)
    for (const it of shotsOf(m)) {
      const ms = sourceMs(it, made, tables, srcTable);
      if (ms === null) continue;
      when.set(it, ms);
      if (it.kind === "still") timed.push({ it, ms });
    }
  timed.sort((a, b) => a.ms - b.ms);
  const same = new Map<GalShot, Same>(),
    rank = new Map(films.map((f, i) => [f.m.path, i]));
  for (let i = 0, j = 0; i < timed.length; i = j) {
    while (j < timed.length && timed[j]!.ms - timed[i]!.ms <= half) j++;
    const mates = timed.slice(i, j).sort((a, b) => rank.get(a.it.m.path)! - rank.get(b.it.m.path)!),
      each = mates.filter((x, k) => mates[k - 1]?.it.m !== x.it.m);
    if (each.length < 2) continue;
    const one = {
      key: each.map((x) => x.it.key).join("\n"),
      films: each.map(({ it }) => ({ path: it.m.path, id: it.m.id, ms: ownMs(it, tables) })),
    };
    for (const { it } of mates) same.set(it, one);
  }
  const fps = srcTable?.fps || 24;
  return films.flatMap(({ m, made }) =>
    shotsOf(m).map((it) => {
      const mates = same.get(it) ?? null,
        ms = when.get(it);
      // ต้นฉบับที่ไม่มีภาพจากไฟล์อื่น ไม่ต้องมีป้าย
      if (!made && !mates) return it;
      const pos = made ? (ms === undefined ? null : (ms * fps) / 1000) : it.n;
      return marked(it, { side: made?.side ?? "original", home, pos, same: mates });
    }),
  );
}
const ownMs = (it: GalShot, tables: Tables) => (it.ms >= 0 ? it.ms : (tables.get(it.m.path)?.times[it.n] ?? 0));

/** ภาพของทุกเรื่อง ใส่ป้ายให้เรื่องที่มีไฟล์ซึ่งโปรแกรมทำเอง เรื่องอื่นได้ชิ้นเดิม */
export function withMarks(
  have: Movie[],
  shotsOf: (m: Movie) => GalShot[],
  families: Family[],
  tables: Tables,
): GalShot[] {
  if (!families.length) return have.flatMap(shotsOf);
  const inside = new Set(families.flatMap((f) => f.films.map((x) => x.m)));
  return [
    ...have.filter((m) => !inside.has(m)).flatMap(shotsOf),
    ...families.flatMap((f) => markFamily(f, shotsOf, tables)),
  ];
}

const sameOf = (it: GalItem) => (it.kind === "scene" ? null : (it.mark?.same ?? null));
const placeIn = (it: GalItem, same: Same) => same.films.findIndex((f) => f.path === it.m.path);

/** ภาพของเฟรมเดียวกันอยู่ติดกัน ตรงที่ภาพแรกของมันอยู่ */
export function together(items: GalItem[]): GalItem[] {
  const mates = new Map<string, GalItem[]>();
  for (const it of items) {
    const key = sameOf(it)?.key;
    if (key) mates.set(key, [...(mates.get(key) ?? []), it]);
  }
  if (!mates.size) return items;
  return items.flatMap((it) => {
    const same = sameOf(it);
    if (!same) return [it];
    const all = mates.get(same.key) ?? [];
    mates.delete(same.key);
    return all.sort((a, b) => placeIn(a, same) - placeIn(b, same));
  });
}

/** เฟรมละภาพเดียว ต้นฉบับก่อน ไม่มีต้นฉบับใช้ไฟล์ที่ทำล่าสุด */
export function oneEach(items: GalItem[]): GalItem[] {
  const best = new Map<string, GalItem>();
  for (const it of items) {
    const same = sameOf(it),
      now = same && best.get(same.key);
    if (same && (!now || placeIn(it, same) < placeIn(now, same))) best.set(same.key, it);
  }
  if (!best.size) return items;
  return items.filter((it) => {
    const same = sameOf(it);
    return !same || best.get(same.key) === it;
  });
}
export const hasSame = (items: GalItem[]) => items.some(sameOf);
