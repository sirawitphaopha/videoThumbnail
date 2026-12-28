/* นักแสดงคนเดียวหลายชื่อ (BUGS ข้อ 395 · 433.2 · ROADMAP ข้อ 20.9.4)
   รวมชื่อเป็นกลุ่มด้วยสามแหล่ง ① ชื่ออื่นที่เว็บบอกมาในข้อมูลเรื่อง (Actress.aliases เช่น JavLibrary Kurimiya Futaba มี Mochino Yogi กับ Shitara Yuuhi)
   ② ตารางชื่ออื่นที่ตั้งเองในค่าตั้ง javActressAliases (ชื่อหลัก -> ชื่ออื่น)
   ③ รายชื่ออื่นในประวัติ minnano-av คนที่เปลี่ยนชื่อในวงการ (actressPeople.ts · BUGS ข้อ 985.1)
   ทุกจุดที่จัดกลุ่มนักแสดง (การ์ดนักแสดงที่ชอบ ตัวกรอง ป้ายหัวใจ รูปนักแสดง) เทียบด้วยกลุ่ม คนเดียวกันจึงเป็นการ์ดเดียว
   ชื่อหลักของกลุ่ม ชื่อที่ตั้งเองชนะ · ไม่มีก็ใช้ชื่อที่เว็บวางเป็นชื่อหลัก (คนที่มีรายการชื่ออื่นติดมา) */
import { apartKey, apartNames, bareKanji, personFinder } from "./actressPeople";
import type { Actress, ActressProfile, JavMeta } from "./api";
import { soundKey } from "./phonetic";

const norm = (s: string) => s.trim().toLowerCase();

let manual: Record<string, string[]> = {};
let metaMap: Record<string, JavMeta> = {};
let profiles: Record<string, ActressProfile> = {};
/** คนละคนที่ชื่อโรมันตรงกัน ชื่อที่ต่อคันจิแล้ว (actressPeople.ts) */
let apart = new Map<string, string>();
type OtherName = { name: string; manual: boolean };
let idx: {
  root: Map<string, string>;
  canon: Map<string, Actress>;
  members: Map<string, string[]>;
  /** ชื่ออื่นที่เคยหาแล้ว · การ์ดนักแสดงทุกใบถาม เดิมไล่ข้อมูลเรื่องทั้งคลังใหม่ทุกครั้ง (BUGS ข้อ 1329) */
  others: Map<string, readonly OtherName[]>;
  /** กุญแจทุกชื่อของนักแสดงในเรื่อง ถามซ้ำหลายแสนครั้งต่อหนึ่งหน้า (BUGS ข้อ 1329) */
  keys: WeakMap<Actress, ReadonlySet<string>>;
} | null = null;

// ตัวสะกดอักษรโรมันบนจอ เฮปเบิร์นตั้งต้น · คุนเรใช้ช่อง kunrei ที่ Rust เติมให้ (BUGS ข้อ 520)
let romajiStyle: "hepburn" | "kunrei" = "hepburn";
// นับทุกครั้งที่กติกาชื่อเปลี่ยน (ค่าตั้งหรือประวัติ) ที่ที่จำผลไว้ใช้ซ้ำเทียบเลขนี้ · ข้อมูลเรื่องเปลี่ยนไม่นับ คนใช้ถือข้อมูลเรื่องอยู่แล้ว (BUGS ข้อ 1012.1)
let rules = 0;
export const aliasRules = () => rules;
// ไม่มีค่าตั้ง ใช้ชิ้นเดิมทุกครั้ง ไม่งั้นเทียบแล้วต่างทุกครั้งที่เรียก (BUGS ข้อ 713)
const NONE_LIST: string[] = [],
  NONE_MAP: Record<string, string[]> = {};
export function setRomajiStyle(s: "hepburn" | "kunrei" | undefined) {
  const next = s === "kunrei" ? "kunrei" : "hepburn";
  if (next !== romajiStyle) {
    romajiStyle = next;
    rules++;
  }
}
/** ชื่ออักษรโรมันตามตัวสะกดที่เลือก · ไม่มีช่องคุนเรใช้เฮปเบิร์น */
export function romajiOf(a: Actress): string {
  return romajiStyle === "kunrei" && a.kunrei ? a.kunrei : a.romaji;
}

// คู่ชื่อสลับที่ผู้ใช้สั่งแยก (กุญแจคำเรียงตัวอักษร เช่น "aoi rena") · BUGS ข้อ 518
let noMerge: string[] = [];
export function setAliasNoMerge(list: string[] | undefined) {
  const next = list ?? NONE_LIST;
  if (next !== noMerge) {
    noMerge = next;
    idx = null;
    rules++;
  }
}
/** กุญแจไม่สนลำดับคำของชื่ออักษรโรมันสองคำขึ้นไป · ชื่ออื่นคืนค่าว่าง */
export function swapKey(name: string): string {
  const w = name.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (w.length < 2 || !/^\p{ASCII}+$/u.test(name)) return "";
  return [...w].sort().join(" ");
}

export function setActressAliases(m: Record<string, string[]> | undefined) {
  const next = m ?? NONE_MAP;
  if (next !== manual) {
    manual = next;
    idx = null;
    rules++;
  }
}

export function setAliasMeta(m: Record<string, JavMeta>) {
  if (m !== metaMap) {
    metaMap = m;
    idx = null;
  }
}

/** ประวัติที่ดึงไว้จาก minnano-av ใช้รายชื่ออื่นรวมคนที่เปลี่ยนชื่อ (BUGS ข้อ 985.1) */
export function setAliasProfiles(p: Record<string, ActressProfile>) {
  if (p !== profiles) {
    profiles = p;
    idx = null;
    rules++;
  }
}

/** นักแสดงที่ชื่อโรมันไปตรงกับคนอื่น ใช้ชื่อที่ต่อคันจิแล้ว คนอื่นคืนตัวเดิม */
function distinct(a: Actress): Actress {
  const label = apart.size ? apart.get(apartKey(a)) : undefined;
  if (!label) return a;
  const latin = a.name.trim().toLowerCase() === a.romaji.trim().toLowerCase();
  return {
    ...a,
    romaji: label,
    kunrei: a.kunrei && `${a.kunrei} (${bareKanji(a.kanji)})`,
    name: latin ? label : a.name,
  };
}

const namesOf = (a: Actress) =>
  [a.romaji, a.kunrei ?? "", a.name, a.kanji, ...(a.aliases ?? [])].filter((s) => s && s.trim());

function build() {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (c !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  const add = (x: string) => {
    if (!parent.has(x)) parent.set(x, x);
  };
  const union = (a: string, b: string) => {
    add(a);
    add(b);
    const ra = find(a),
      rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  // บันทึกตัวแทนของแต่ละชื่อ ไว้หยิบชื่อญี่ปุ่นกับอักษรโรมันของชื่อหลัก
  const recOf = new Map<string, Actress>();
  const primary: Actress[] = [];
  const person = personFinder(profiles);
  const raw = Object.values(metaMap).flatMap((m) => m.actresses ?? []);
  apart = apartNames(raw, person);
  /** ชื่อแรกที่เจอของแต่ละประวัติ minnano-av ชื่อถัดไปของคนเดียวกันรวมเข้าชื่อนี้ */
  const personName = new Map<number, string>();
  /** จำนวนเรื่องของแต่ละแบบเขียน ไว้เลือกชื่อหลักของคนที่เขียนหลายแบบ */
  const films = new Map<string, { a: Actress; first: string; n: number }>();
  for (const a0 of raw) {
    const a = distinct(a0);
    const ns = namesOf(a).map(norm);
    const [head, ...others] = ns;
    if (head === undefined) continue;
    ns.forEach(add);
    for (const n of others) union(head, n);
    for (const n of [a.romaji, a.name, a.kanji].filter(Boolean).map(norm)) if (!recOf.has(n)) recOf.set(n, a);
    if ((a.aliases ?? []).length) primary.push(a);
    const id = person(a0);
    if (id >= 0) {
      const had = personName.get(id);
      if (had) union(had, head);
      else personName.set(id, head);
    }
    const way = `${head}|${norm(a.kanji)}`;
    const f = films.get(way);
    if (f) {
      f.n++;
      if (!f.a.kana && a.kana) f.a = a;
    } else films.set(way, { a, first: head, n: 1 });
  }
  // ชื่อเดียวกันที่สลับนามสกุลกับชื่อต้น (Aoi Rena กับ Rena Aoi) รวมเป็นคนเดียว · ทั้งคู่มีชื่อญี่ปุ่นที่ต่างกันถือว่าคนละคน · คู่ที่ผู้ใช้สั่งแยกไม่รวม (BUGS ข้อ 518)
  const bySwap = new Map<string, Map<string, string>>();
  for (const [n, a] of recOf) {
    if (n !== norm(a.romaji || a.name || "")) continue;
    // เทียบด้วยเสียง เสียงสั้นกับเสียงยาว Ito กับ Itou เป็นชื่อเดียวกันด้วย (BUGS ข้อ 916)
    const k = swapKey(n) && soundKey(n).split(" ").sort().join(" ");
    if (!k || noMerge.includes(k) || noMerge.includes(swapKey(n))) continue;
    const g = bySwap.get(k) ?? new Map<string, string>();
    g.set(n, norm(a.kanji || ""));
    bySwap.set(k, g);
  }
  const swaps: { key: string; names: string[] }[] = [];
  const sounds: string[][] = [];
  for (const [k, g] of bySwap) {
    if (g.size < 2) continue;
    const kanjis = new Set([...g.values()].filter(Boolean));
    if (kanjis.size > 1) continue;
    const ns = [...g.keys()];
    for (const n of ns.slice(1)) union(ns[0], n);
    // เขียนเหมือนกันแค่สลับคำ ใช้กุญแจแบบเดิม คู่ที่ผู้ใช้เคยสั่งแยกไว้ยังใช้ได้
    const keys = new Set(ns.map(swapKey));
    if (keys.size > 1) sounds.push(ns);
    swaps.push({
      key: keys.size === 1 ? keys.values().next().value || k : k,
      names: ns.map((n) => recOf.get(n)?.romaji || recOf.get(n)?.name || n),
    });
  }
  swapList = swaps.sort((a, b) => a.key.localeCompare(b.key));

  const mains: string[] = [];
  for (const [main, list] of Object.entries(manual)) {
    const k = norm(main);
    if (!k) continue;
    mains.push(main.trim());
    add(k);
    for (const al of list ?? []) if (norm(al)) union(k, norm(al));
  }

  const root = new Map<string, string>();
  const members = new Map<string, string[]>();
  for (const k of parent.keys()) {
    const r = find(k);
    root.set(k, r);
    const arr = members.get(r) ?? [];
    arr.push(k);
    members.set(r, arr);
  }

  const asAct = (name: string): Actress => {
    const rec = recOf.get(norm(name));
    if (rec) return rec;
    const latin = /^\p{ASCII}+$/u.test(name);
    return { name, romaji: latin ? name : "", kanji: latin ? "" : name, aliases: [] };
  };
  const canon = new Map<string, Actress>();
  // ชื่อที่เว็บวางเป็นชื่อหลักก่อน แล้วชื่อที่ตั้งเองทับ (ตั้งเองชนะ)
  for (const a of primary) {
    const r = root.get(norm(namesOf(a)[0]));
    if (r && !canon.has(r)) canon.set(r, a);
  }
  // คนที่มินนาโนบอกว่าเปลี่ยนชื่อ ใช้ชื่อที่อยู่ในคลังมากเรื่องสุด ไม่ใช่ชื่อที่ JavLibrary วางไว้
  const ways = [...films.values()].sort((x, y) => Number(!!y.a.kanji) - Number(!!x.a.kanji) || y.n - x.n);
  const best = (r: string | undefined, kana: boolean) =>
    ways.find((w) => root.get(w.first) === r && (!kana || !!w.a.kana))?.a;
  for (const n of personName.values()) {
    const r = root.get(n);
    const a = best(r, false);
    if (r && a) canon.set(r, a);
  }
  for (const main of mains) {
    const r = root.get(norm(main));
    if (r) canon.set(r, asAct(main));
  }
  // คู่เสียงสั้นเสียงยาวขึ้นชื่อเดียวกันทุกที่ ใช้ชื่อของคนที่มีชื่อญี่ปุ่นก่อน (BUGS ข้อ 916)
  for (const ns of sounds) {
    const r = root.get(ns.at(0) ?? "");
    const recs = ns.map((n) => recOf.get(n)).filter((a) => !!a);
    const pick = recs.find((a) => a.kanji.trim()) ?? recs.at(0);
    if (r && pick && !canon.has(r)) canon.set(r, pick);
  }
  // คนเดียวกันที่บางเรื่องเขียนโรมันต่างกัน (芹沢恋 เป็น Serizawa Ren กับ Serizawa Rin) ขึ้นแบบที่มีคานะยืนยัน ไม่มีใช้แบบที่เจอมากสุด (BUGS ข้อ 985.1)
  const seen = new Map<string, string>();
  for (const { first: n } of ways) {
    const r = root.get(n) ?? n;
    if ((seen.get(r) ?? n) !== n && !canon.has(r)) {
      const pick = best(r, true) ?? best(r, false);
      if (pick) canon.set(r, pick);
    }
    seen.set(r, n);
  }
  idx = { root, canon, members, others: new Map(), keys: new WeakMap() };
  return idx;
}

const ix = () => idx ?? build();

let swapList: { key: string; names: string[] }[] = [];
/** คู่ชื่อสลับที่รวมให้อัตโนมัติ ไว้เตือนในหน้าตั้งค่าให้ผู้ใช้แก้ชื่อเอง หรือสั่งแยก (BUGS ข้อ 518) */
export function swappedNames(): { key: string; names: string[] }[] {
  ix();
  return swapList;
}

/** กุญแจกลุ่มของชื่อ ชื่อที่ไม่อยู่ในกลุ่มไหนคืนตัวเอง (ตัวพิมพ์เล็ก) */
export function aliasKey(name: string): string {
  const k = norm(name);
  return ix().root.get(k) ?? k;
}

/** นักแสดงตัวแทนของกลุ่ม ไม่มีกลุ่มคืนตัวเดิม */
export function canonActress(a0: Actress): Actress {
  const i = ix();
  const a = distinct(a0);
  for (const n of namesOf(a)) {
    const r = i.root.get(norm(n));
    const c = r ? i.canon.get(r) : undefined;
    if (c) return c;
  }
  return a;
}

/** ชื่อหลักของกลุ่มเป็นตัวหนังสือ (ใช้กับชื่อที่เก็บเป็นข้อความ เช่นรายชื่อนักแสดงที่ชอบ) */
export function canonName(name: string): string {
  const i = ix();
  const r = i.root.get(norm(name));
  const c = r ? i.canon.get(r) : undefined;
  return c ? romajiOf(c) || c.name || c.kanji : name;
}

/** ตารางกลุ่มชื่อชุดที่ใช้อยู่ เปลี่ยนชิ้นเมื่อข้อมูลเรื่อง ประวัติ หรือชื่อที่ตั้งเองเปลี่ยน ใช้ผูกอายุของที่จำไว้ */
export const aliasTable = (): object => ix();

function keysOf(a: Actress): ReadonlySet<string> {
  const { keys } = ix();
  let known = keys.get(a);
  if (!known) {
    known = new Set(namesOf(distinct(a)).map(aliasKey));
    keys.set(a, known);
  }
  return known;
}

/** นักแสดงแต่ละคน (aliasKey) เล่นเรื่องไหนบ้าง · ถามหลายคนใช้ตัวนี้ ไล่เรื่องรอบเดียว
    เดิมถามทีละคนด้วย actressIs ไล่ทั้งคลังทุกคน เปิดหน้านักแสดงค้างหลายวินาที (BUGS ข้อ 1329) */
export function filmsByPerson<T>(
  films: readonly T[],
  castOf: (film: T) => readonly Actress[] | undefined,
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const film of films) {
    const keys = new Set((castOf(film) ?? []).flatMap((a) => [...keysOf(a)]));
    for (const k of keys) {
      const list = out.get(k);
      if (list) list.push(film);
      else out.set(k, [film]);
    }
  }
  return out;
}

/** นักแสดงในเรื่องตรงกับชื่อนี้ไหม เทียบทั้งกลุ่ม */
export function actressIs(a: Actress, name: string): boolean {
  const k = aliasKey(name);
  return !!k && keysOf(a).has(k);
}

/** ชื่ออื่นทั้งหมดในกลุ่มของชื่อนี้ แยกที่มา ตั้งเองกับเว็บบอก (ไม่รวมชื่อหลักกับชื่อญี่ปุ่นของคนเดียวกัน) */
export function aliasesOf(name: string): readonly OtherName[] {
  const i = ix(),
    known = i.others.get(name);
  if (known) return known;
  const found = findAliases(i, name);
  i.others.set(name, found);
  return found;
}
function findAliases(i: ReturnType<typeof ix>, name: string): OtherName[] {
  const r = i.root.get(norm(name));
  if (!r) return [];
  const c = i.canon.get(r);
  const self = new Set([
    norm(name),
    ...(c ? [c.romaji, c.kunrei ?? "", c.name, c.kanji].filter(Boolean).map(norm) : []),
  ]);
  const manualSet = new Map<string, string>();
  for (const [main, list] of Object.entries(manual)) {
    if (i.root.get(norm(main)) !== r) continue;
    for (const al of [main, ...(list ?? [])]) if (norm(al)) manualSet.set(norm(al), al.trim());
  }
  // ชื่อแบบตัวพิมพ์เดิม หาจากข้อมูลเรื่อง
  const pretty = new Map<string, string>();
  for (const m of Object.values(metaMap))
    for (const a of m.actresses ?? [])
      for (const n of namesOf(a)) if (!pretty.has(norm(n))) pretty.set(norm(n), n.trim());
  // ชื่อญี่ปุ่นที่คู่กับอักษรโรมันของชื่อเดียวกันไม่นับเป็นชื่ออื่น
  for (const m of Object.values(metaMap))
    for (const a of m.actresses ?? []) {
      const ks = [a.romaji, a.kunrei ?? "", a.name, a.kanji].filter(Boolean).map(norm);
      if (ks.some((k) => self.has(k))) ks.forEach((k) => self.add(k));
    }
  const out: OtherName[] = [];
  for (const k of i.members.get(r) ?? []) {
    if (self.has(k)) continue;
    // ต่างแค่เสียงสั้นเสียงยาวคือชื่อเดียวกัน ไม่ใช่ชื่ออื่น (BUGS ข้อ 916)
    if (!manualSet.has(k) && soundKey(k) && soundKey(k) === soundKey(name)) continue;
    out.push({ name: manualSet.get(k) ?? pretty.get(k) ?? k, manual: manualSet.has(k) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** จำนวนคนในรายชื่อนักแสดงที่ชอบ คนเดียวที่กดหัวใจไว้หลายชื่อนับเป็นคนเดียว */
export function favPeople(favs: string[] | undefined): number {
  return new Set((favs ?? []).map(aliasKey).filter(Boolean)).size;
}

/** เพิ่มชื่ออื่นให้ชื่อหลักในตารางที่ตั้งเอง */
export function withAlias(
  table: Record<string, string[]> | undefined,
  main: string,
  alias: string,
): Record<string, string[]> {
  const t = { ...table };
  const m = main.trim(),
    al = alias.trim();
  if (!m || !al || norm(m) === norm(al)) return t;
  const key = Object.keys(t).find((k) => norm(k) === norm(m)) ?? m;
  const cur = t[key] ?? [];
  if (!cur.some((x) => norm(x) === norm(al))) t[key] = [...cur, al];
  return t;
}

/** เอาชื่ออื่นออกจากตารางที่ตั้งเอง ชื่อหลักที่ไม่เหลือชื่ออื่นลบทั้งแถว */
export function withoutAlias(table: Record<string, string[]> | undefined, alias: string): Record<string, string[]> {
  const t: Record<string, string[]> = {};
  const k = norm(alias);
  for (const [main, list] of Object.entries(table ?? {})) {
    if (norm(main) === k) continue;
    const rest = (list ?? []).filter((x) => norm(x) !== k);
    if (rest.length) t[main] = rest;
  }
  return t;
}
