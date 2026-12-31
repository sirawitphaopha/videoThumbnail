/* แท็กคลังหนังผู้ใหญ่ รวมคำความหมายเดียวกันเป็นกลุ่ม ความหมายภาษาไทย ซ่อนแท็กที่ไม่ใช่เนื้อหา
   แท็กที่ใส่เองกับแท็กที่ซ่อนเฉพาะเรื่อง ผูกกับรหัสหนัง ดึงข้อมูลทับแล้วไม่หาย · แนะนำแท็กจากชื่อเรื่องญี่ปุ่น
   (BUGS ข้อ 584.145 584.149 · แผน docs/PLAN-2026-12-15-รวมแท็ก.md) · ตรรกะเดียวกับ src-tauri/src/app/javmeta/tags.rs
   ฟังก์ชันล้วน ไม่แตะ React ตัวตรวจ scripts/check-jav-tags.mjs รันด้วย node ได้ */

export type TagGroup = {
  name: string;
  meaning: string;
  words: string[];
  hidden: boolean;
  hints?: string[];
  cat?: string;
};
/** หมวดของแท็ก เรียงตามนี้ในหน้าตั้งค่ากับดรอปดาวน์ (BUGS ข้อ 584.158 รายงาน docs/REPORT-2026-12-15-สารานุกรมแท็ก.md) */
export const TAG_CATS: { id: string; label: string }[] = [
  { id: "act", label: "การกระทำ" },
  { id: "kink", label: "อุปกรณ์และแนวเฉพาะ" },
  { id: "body", label: "รูปร่าง" },
  { id: "look", label: "ผมและเชื้อชาติ" },
  { id: "role", label: "บทบาทและชุด" },
  { id: "scene", label: "สถานการณ์และสถานที่" },
  { id: "male", label: "ผู้ชายในเรื่อง" },
  { id: "format", label: "รูปแบบและข้อมูลตัวสินค้า" },
];
const OTHER = "ไม่มีหมวด";
/** ชื่อหมวดบนจอ แท็กที่ไม่อยู่กลุ่มหรือไม่มีหมวดเป็น ไม่มีหมวด */
export const catLabel = (cat: string | undefined) => TAG_CATS.find((c) => c.id === cat)?.label ?? OTHER;
/** ลำดับหมวด ใช้เรียง ไม่มีหมวดไว้ท้าย */
export const catOrder = (cat: string | undefined) => {
  const i = TAG_CATS.findIndex((c) => c.id === cat);
  return i < 0 ? TAG_CATS.length : i;
};
export type JavTags = {
  groups: TagGroup[];
  manual: Record<string, string[]>;
  hiddenFor: Record<string, string[]>;
  seedVer?: number;
  qualityShown?: boolean;
};
/** แท็กหนึ่งตัวของเรื่อง · web คำเดิมจากเว็บ · manual ใส่เอง · hidden ซ่อนทั้งคลัง · off ซ่อนเฉพาะเรื่องนี้ */
export type TagView = { name: string; meaning: string; hidden: boolean; manual: boolean; off: boolean; web: string[] };

export const normTag = (s: string) => s.trim().split(/\s+/).join(" ").toLowerCase();
export const codeKey = (c: string) => c.trim().toUpperCase();
export const EMPTY_TAGS: JavTags = { groups: [], manual: {}, hiddenFor: {} };

/** คำที่มีอักษรญี่ปุ่น ใช้หาในชื่อเรื่องญี่ปุ่น */
const isJa = (s: string) => /[぀-ヿ㐀-鿿]/.test(s);

let cfg: JavTags = EMPTY_TAGS;
let raw: unknown = undefined;
let idx: Map<string, TagGroup> | null = null;
/** แท็กที่ขึ้นของแต่ละเรื่อง จำไว้ตามก้อนข้อมูล แถบกรองกับช่องค้นหาถามทั้งคลังซ้ำทุกครั้งที่คลังเปลี่ยน (BUGS ข้อ 1447) */
let shown = new WeakMap<string[], { code: string; names: string[] }>();

/** ค่าตั้งแท็กจาก settings.tsx ทุกรอบที่วาด · ค่าเดิม (ตัวเดิม) ไม่คำนวณดัชนีใหม่ */
export function setTagConfig(t: Partial<JavTags> | undefined) {
  if (t === raw) return;
  raw = t;
  cfg = {
    groups: t?.groups ?? [],
    manual: t?.manual ?? {},
    hiddenFor: t?.hiddenFor ?? {},
    seedVer: t?.seedVer,
    qualityShown: t?.qualityShown,
  };
  idx = null;
  shown = new WeakMap();
}
export const tagConfig = () => cfg;

function index(): Map<string, TagGroup> {
  if (idx) return idx;
  const m = new Map<string, TagGroup>();
  for (const g of cfg.groups) {
    if (!g.name.trim()) continue;
    m.set(normTag(g.name), g);
    for (const w of g.words) if (!m.has(normTag(w))) m.set(normTag(w), g);
  }
  idx = m;
  return m;
}

/** กลุ่มของคำนี้ (ชื่อหลักหรือคำที่รวม) */
export const groupOf = (word: string) => index().get(normTag(word));

/** แท็กทั้งหมดของเรื่อง เรียงแท็กเว็บก่อนแล้วแท็กที่ใส่เอง ตัดที่ซ้ำ · รวมตัวที่ซ่อน (ติดป้าย hidden off) ให้หน้าจอเลือกเอง */
export function tagViews(tags: string[] | undefined, code: string | undefined): TagView[] {
  const k = codeKey(code ?? "");
  const manual = k ? (cfg.manual[k] ?? []) : [];
  const offSet = new Set((k ? (cfg.hiddenFor[k] ?? []) : []).map(normTag));
  const out = new Map<string, TagView>();
  const add = (raw: string, isManual: boolean) => {
    if (!normTag(raw)) return;
    const g = groupOf(raw);
    const name = g ? g.name.trim() : raw.trim();
    const key = normTag(name);
    const cur = out.get(key);
    if (cur) {
      if (!isManual) cur.web.push(raw);
      else cur.manual = true;
      return;
    }
    out.set(key, {
      name,
      meaning: g?.meaning ?? "",
      hidden: !!g?.hidden,
      manual: isManual,
      off: false,
      web: isManual ? [] : [raw],
    });
  };
  for (const t of tags ?? []) add(t, false);
  for (const t of manual) add(t, true);
  for (const v of out.values())
    v.off = !v.manual && (offSet.has(normTag(v.name)) || v.web.some((w) => offSet.has(normTag(w))));
  return [...out.values()];
}

/** แท็กที่ขึ้นในตัวกรองและนับ ไม่รวมที่ซ่อนทั้งคลังหรือซ่อนเฉพาะเรื่อง */
export function shownTags(tags: string[] | undefined, code: string | undefined): string[] {
  const kept = tags && shown.get(tags);
  if (kept && kept.code === (code ?? "")) return kept.names;
  const names = tagViews(tags, code)
    .filter((v) => !v.hidden && !v.off)
    .map((v) => v.name);
  if (tags) shown.set(tags, { code: code ?? "", names });
  return names;
}

/** แท็กที่แนะนำจากชื่อเรื่องญี่ปุ่น · คำตั้งแต่สองตัวอักษร คำตัวเดียวตรงมั่วเกิน · คำญี่ปุ่นของกลุ่มกับคำแนะนำ เจอในชื่อเรื่องแต่เรื่องยังไม่มีแท็กนั้น · ไม่ใช้ชื่ออังกฤษ (พี่กัน "เเต่ต้องดูจากชื่อญี่ปุ่น") */
export function suggestTags(titleOrig: string | undefined, have: TagView[]): TagGroup[] {
  // ไม่สนตัวพิมพ์ คำอังกฤษในชื่อเรื่องญี่ปุ่น NTR กับ ntr เจอเหมือนกัน (Gemini ชุดแรก BUGS ข้อ 588.2)
  const title = (titleOrig ?? "").normalize("NFKC").toLowerCase();
  if (!title || !isJa(title)) return [];
  // แท็กที่กดซ่อนเฉพาะเรื่องไว้ ไม่แนะนำกลับมาอีก (Gemini รอบสอง BUGS ข้อ 584.239)
  const got = new Set(have.map((v) => normTag(v.name)));
  return cfg.groups.filter(
    (g) =>
      !g.hidden &&
      !got.has(normTag(g.name)) &&
      [...g.words.filter(isJa), ...(g.hints ?? [])].some(
        (w) => [...w.trim()].length >= 2 && title.includes(w.normalize("NFKC").toLowerCase()),
      ),
  );
}

// ── แก้ค่าตั้ง คืนค่าใหม่ ไม่แก้ของเดิม ──

const listWith = (m: Record<string, string[]>, code: string, name: string, on: boolean) => {
  const k = codeKey(code);
  const cur = (m[k] ?? []).filter((x) => normTag(x) !== normTag(name));
  const next = on ? [...cur, name.trim()] : cur;
  const out = { ...m };
  if (next.length) out[k] = next;
  else delete out[k];
  return out;
};

/** ใส่หรือเอาแท็กที่ใส่เองออกจากเรื่อง · ใส่แล้วเลิกซ่อนเฉพาะเรื่องของแท็กนั้นด้วย */
export function withManual(t: JavTags, code: string, name: string, on: boolean): JavTags {
  const r = { ...t, manual: listWith(t.manual, code, name, on) };
  return on ? { ...r, hiddenFor: listWith(t.hiddenFor, code, name, false) } : r;
}

/** ซ่อนหรือเลิกซ่อนแท็กของเว็บเฉพาะเรื่อง ข้อมูลเว็บยังเก็บ */
export const withHiddenFor = (t: JavTags, code: string, name: string, on: boolean): JavTags => ({
  ...t,
  hiddenFor: listWith(t.hiddenFor, code, name, on),
});

/** รวมคำเข้ากลุ่ม (เอาออกจากกลุ่มเดิมก่อน) · ไม่มีกลุ่มชื่อนี้สร้างใหม่ */
export function withWord(t: JavTags, word: string, groupName: string): JavTags {
  const w = word.trim(),
    gk = normTag(groupName);
  const groups = t.groups.map((g) => ({ ...g, words: g.words.filter((x) => normTag(x) !== normTag(w)) }));
  const at = groups.findIndex((g) => normTag(g.name) === gk);
  if (at < 0)
    groups.push({ name: groupName.trim(), meaning: "", words: normTag(w) === gk ? [] : [w], hidden: false, hints: [] });
  else if (normTag(groups[at].name) !== normTag(w)) groups[at] = { ...groups[at], words: [...groups[at].words, w] };
  return { ...t, groups };
}

/** แก้กลุ่มตามชื่อเดิม (เปลี่ยนชื่อ ความหมาย คำ ซ่อน คำแนะนำ) */
export function withGroup(t: JavTags, oldName: string, g: TagGroup): JavTags {
  const k = normTag(oldName);
  const has = t.groups.some((x) => normTag(x.name) === k);
  return { ...t, groups: has ? t.groups.map((x) => (normTag(x.name) === k ? g : x)) : [...t.groups, g] };
}

/** ลบกลุ่ม คำที่เคยรวมกลับเป็นแท็กเดิมของเว็บ */
export const withoutGroup = (t: JavTags, name: string): JavTags => ({
  ...t,
  groups: t.groups.filter((g) => normTag(g.name) !== normTag(name)),
});

/** รหัสหนังที่ใส่แท็กนี้เอง */
export const codesWith = (t: JavTags, name: string) =>
  Object.entries(t.manual)
    .filter(([, v]) => v.some((x) => normTag(x) === normTag(name)))
    .map(([k]) => k);

/** รุ่นของชุดตั้งต้น tagSeed.json · ต้องตรงกับ SEED_VER ใน tags.rs · รุ่น 2 คือ 159 แท็กแบ่งหมวด แยก Gonzo จาก POV (BUGS ข้อ 584.158) */
export const SEED_VER = 2;

/** อัปเกรดค่าตั้งที่บันทึกจากชุดตั้งต้นรุ่นเก่า · แท็กที่ชื่อตรงกับชุดใหม่ใช้แบบชุดใหม่ (รุ่น 1 แก้ในโปรแกรมยังไม่ได้ ไม่มีของพี่กันหาย)
    แท็กที่สร้างเองคงไว้ คำที่ชุดใหม่ใช้แล้วเอาออกจากแท็กที่สร้างเอง กันคำเดียวอยู่สองแท็ก · แท็กที่ใส่เองกับที่ซ่อนเฉพาะเรื่องไม่แตะ
    รุ่นเท่ากันหรือใหม่กว่าคืนค่าเดิม (ตัวเดิม) */
export function upgradeTags(t: JavTags, seed: TagGroup[]): JavTags {
  if ((t.seedVer ?? 1) >= SEED_VER) return t;
  const seedNames = new Set(seed.map((g) => normTag(g.name)));
  const owned = new Set(seed.flatMap((g) => [g.name, ...g.words].map(normTag)));
  const mine = t.groups
    .filter((g) => !seedNames.has(normTag(g.name)))
    .map((g) => ({ ...g, words: g.words.filter((w) => !owned.has(normTag(w))) }));
  return { ...t, groups: [...seed.map((g) => ({ ...g })), ...mine], seedVer: SEED_VER };
}
