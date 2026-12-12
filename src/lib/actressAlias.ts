/* นักแสดงคนเดียวหลายชื่อ (BUGS ข้อ 395 · 433.2 · ROADMAP ข้อ 20.9.4)
   รวมชื่อเป็นกลุ่มด้วยสองแหล่ง ① ชื่ออื่นที่เว็บบอกมาในข้อมูลเรื่อง (Actress.aliases เช่น JavLibrary Kurimiya Futaba มี Mochino Yogi กับ Shitara Yuuhi)
   ② ตารางชื่ออื่นที่ตั้งเองในค่าตั้ง javActressAliases (ชื่อหลัก -> ชื่ออื่น)
   ทุกจุดที่จัดกลุ่มนักแสดง (การ์ดนักแสดงที่ชอบ ตัวกรอง ป้ายหัวใจ รูปนักแสดง) เทียบด้วยกลุ่ม คนเดียวกันจึงเป็นการ์ดเดียว
   ชื่อหลักของกลุ่ม ชื่อที่ตั้งเองชนะ · ไม่มีก็ใช้ชื่อที่เว็บวางเป็นชื่อหลัก (คนที่มีรายการชื่ออื่นติดมา) */
import type { Actress, JavMeta } from "./api";

const norm = (s: string) => s.trim().toLowerCase();

let manual: Record<string, string[]> = {};
let metaMap: Record<string, JavMeta> = {};
let idx: { root: Map<string, string>; canon: Map<string, Actress>; members: Map<string, string[]> } | null = null;

export function setActressAliases(m: Record<string, string[]> | undefined) {
  const next = m ?? {};
  if (next !== manual) { manual = next; idx = null; }
}

export function setAliasMeta(m: Record<string, JavMeta>) {
  if (m !== metaMap) { metaMap = m; idx = null; }
}

const namesOf = (a: Actress) => [a.romaji, a.name, a.kanji, ...(a.aliases ?? [])].filter((s) => s && s.trim());

function build() {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (c !== r) { const n = parent.get(c)!; parent.set(c, r); c = n; }
    return r;
  };
  const add = (x: string) => { if (!parent.has(x)) parent.set(x, x); };
  const union = (a: string, b: string) => { add(a); add(b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };

  // บันทึกตัวแทนของแต่ละชื่อ ไว้หยิบชื่อญี่ปุ่นกับอักษรโรมันของชื่อหลัก
  const recOf = new Map<string, Actress>();
  const primary: Actress[] = [];
  for (const m of Object.values(metaMap)) {
    for (const a of m.actresses ?? []) {
      const ns = namesOf(a).map(norm);
      if (!ns.length) continue;
      ns.forEach(add);
      for (const n of ns.slice(1)) union(ns[0], n);
      for (const n of [a.romaji, a.name, a.kanji].filter(Boolean).map(norm)) if (!recOf.has(n)) recOf.set(n, a);
      if ((a.aliases ?? []).length) primary.push(a);
    }
  }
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
    const latin = /^[\x00-\x7F]+$/.test(name);
    return { name, romaji: latin ? name : "", kanji: latin ? "" : name, aliases: [] };
  };
  const canon = new Map<string, Actress>();
  // ชื่อที่เว็บวางเป็นชื่อหลักก่อน แล้วชื่อที่ตั้งเองทับ (ตั้งเองชนะ)
  for (const a of primary) {
    const r = root.get(norm(namesOf(a)[0]));
    if (r && !canon.has(r)) canon.set(r, a);
  }
  for (const main of mains) {
    const r = root.get(norm(main));
    if (r) canon.set(r, asAct(main));
  }
  idx = { root, canon, members };
  return idx;
}

const ix = () => idx ?? build();

/** กุญแจกลุ่มของชื่อ ชื่อที่ไม่อยู่ในกลุ่มไหนคืนตัวเอง (ตัวพิมพ์เล็ก) */
export function aliasKey(name: string): string {
  const k = norm(name);
  return ix().root.get(k) ?? k;
}

/** นักแสดงตัวแทนของกลุ่ม ไม่มีกลุ่มคืนตัวเดิม */
export function canonActress(a: Actress): Actress {
  const i = ix();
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
  return c ? (c.romaji || c.name || c.kanji) : name;
}

/** นักแสดงในเรื่องตรงกับชื่อนี้ไหม เทียบทั้งกลุ่ม */
export function actressIs(a: Actress, name: string): boolean {
  const k = aliasKey(name);
  return !!k && namesOf(a).some((n) => aliasKey(n) === k);
}

/** ชื่ออื่นทั้งหมดในกลุ่มของชื่อนี้ แยกที่มา ตั้งเองกับเว็บบอก (ไม่รวมชื่อหลักกับชื่อญี่ปุ่นของคนเดียวกัน) */
export function aliasesOf(name: string): { name: string; manual: boolean }[] {
  const i = ix();
  const r = i.root.get(norm(name));
  if (!r) return [];
  const c = i.canon.get(r);
  const self = new Set([norm(name), ...(c ? [c.romaji, c.name, c.kanji].filter(Boolean).map(norm) : [])]);
  const manualSet = new Map<string, string>();
  for (const [main, list] of Object.entries(manual)) {
    if (i.root.get(norm(main)) !== r) continue;
    for (const al of [main, ...(list ?? [])]) if (norm(al)) manualSet.set(norm(al), al.trim());
  }
  // ชื่อแบบตัวพิมพ์เดิม หาจากข้อมูลเรื่อง
  const pretty = new Map<string, string>();
  for (const m of Object.values(metaMap)) for (const a of m.actresses ?? []) for (const n of namesOf(a)) if (!pretty.has(norm(n))) pretty.set(norm(n), n.trim());
  // ชื่อญี่ปุ่นที่คู่กับอักษรโรมันของชื่อเดียวกันไม่นับเป็นชื่ออื่น
  for (const m of Object.values(metaMap)) for (const a of m.actresses ?? []) {
    const ks = [a.romaji, a.name, a.kanji].filter(Boolean).map(norm);
    if (ks.some((k) => self.has(k))) ks.forEach((k) => self.add(k));
  }
  const out: { name: string; manual: boolean }[] = [];
  for (const k of i.members.get(r) ?? []) {
    if (self.has(k)) continue;
    out.push({ name: manualSet.get(k) ?? pretty.get(k) ?? k, manual: manualSet.has(k) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** จำนวนคนในรายชื่อนักแสดงที่ชอบ คนเดียวที่กดหัวใจไว้หลายชื่อนับเป็นคนเดียว */
export function favPeople(favs: string[] | undefined): number {
  return new Set((favs ?? []).map(aliasKey).filter(Boolean)).size;
}

/** เพิ่มชื่ออื่นให้ชื่อหลักในตารางที่ตั้งเอง */
export function withAlias(table: Record<string, string[]> | undefined, main: string, alias: string): Record<string, string[]> {
  const t = { ...(table ?? {}) };
  const m = main.trim(), al = alias.trim();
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
