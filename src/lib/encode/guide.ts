/* คู่มือ encode สร้างหัวข้อจากข้อมูลช่องชุดเดียวกับหน้าตั้งค่าละเอียด ไม่เขียนความหมายซ้ำ (แผน encode ชั้น 3.1 · รายงานข้อ 18.6.9)
   หนึ่งเล่มต่อหนึ่งตัวเข้ารหัส แบ่งบทตามแท็บกับกลุ่มเดียวกับบนหน้าต่าง */
import type { EncodeField, EncodeFields, FieldTab } from "./fields";

/** หนึ่งค่า · k ชื่อค่า w ความหมาย t ปรับยังไง pro ข้อดี con ข้อเสีย */
export type GuideItem = {
  k: string;
  w: string;
  t?: string;
  pro?: string;
  con?: string;
  /** ตัวเลือกกับความหมาย หรือค่าย่อยกับความหมาย ตามด้วยข้อดีกับข้อเสียถ้ามี */
  v?: [value: string, what: string, pro?: string, con?: string][];
  /** ข้อมูลสั้นใต้คำอธิบาย ป้ายกับค่า เช่น รับ 0 ถึง 51 */
  facts?: [string, string][];
  /** ปรับในโปรแกรมไม่ได้เพราะอะไร */
  no?: string;
};
/** about เรื่องของบทเมื่อชื่อบทมีคำอื่นนำหน้า ใช้เลือกไอคอน */
export type GuidePart = { title: string; about?: string; items: GuideItem[] };
export type GuideBook = {
  id: string;
  label: string;
  intro: string;
  parts: GuidePart[];
  /** ชื่อหัวข้อเป็นคำอ่าน ไม่ใช่ชื่อค่าในคำสั่ง จึงใช้ตัวหนังสือปกติ */
  words?: boolean;
};

export const TAB_NAMES: Record<FieldTab, string> = {
  main: "Main",
  frame: "Frame-Type",
  rate: "Rate Control",
  analysis: "Analysis",
  misc: "Misc",
};
const TABS = Object.keys(TAB_NAMES) as FieldTab[];

/** ป้ายในดรอปดาวน์ขึ้นต้นด้วยตัวค่า เช่น 0 main ในคู่มือค่าอยู่คอลัมน์ซ้ายแล้ว */
const plain = (c: { value: string; label: string }) =>
  c.label.startsWith(c.value + " ") ? c.label.slice(c.value.length + 1) : c.label;
/** ความหมายของคำพิเศษ ตัวเลือก และค่าย่อย · ป้ายที่ซ้ำกับตัวค่าไม่บอกอะไรเพิ่ม ไม่ต้องขึ้น */
function valuesOf(f: EncodeField): [string, string][] {
  return [...(f.parts ?? []).map((p) => ({ value: p.name, label: p.what })), ...(f.words ?? []), ...(f.choices ?? [])]
    .filter((c) => c.label !== "" && c.label !== c.value)
    .map((c) => [c.value, plain(c)]);
}

/** รายชื่อตัวเลือกที่ชื่อบอกความหมายในตัว เช่น ultrafast superfast */
const namesOf = (f: EncodeField) =>
  (f.choices ?? [])
    .filter((c) => c.label === c.value)
    .map((c) => c.value)
    .join(" ");

/** สวิตช์บอกเป็นคำ ไม่ใช่ 0 กับ 1 · ค่าที่ไม่ใช่สองแบบนี้คือประโยค เช่น แล้วแต่ตัว */
const onOff = (f: EncodeField, value: string) =>
  [f.on ?? "1", "true"].includes(value) ? "เปิด" : [f.off ?? "0", "false"].includes(value) ? "ปิด" : value;

export function itemOf(f: EncodeField, base: Record<string, string> = {}): GuideItem {
  const flag = f.kind === "switch",
    v = valuesOf(f),
    range = flag ? "เปิด ปิด" : f.range || namesOf(f),
    // เลขที่ตัวเข้ารหัสใช้จริงมาก่อนที่คู่มือเขียน
    value = base[f.name] ?? f.def,
    def = flag ? onOff(f, value) : value,
    facts = (
      [
        ["รับ", range],
        ["ไม่ตั้งใช้", def],
        ["มีผลเมื่อเปิด", f.parent?.name ?? ""],
      ] as [string, string][]
    ).filter((x) => x[1]);
  return {
    k: f.name,
    w: f.what,
    // คำแนะนำของค่าที่ปรับไม่ได้บางตัวคือเหตุผลเดียวกัน ขึ้นครั้งเดียวพอ
    ...(f.tip && f.tip !== f.why && { t: f.tip }),
    ...(v.length && { v }),
    ...(facts.length && { facts }),
    ...(f.use !== "yes" && { no: f.why ?? "ปรับในโปรแกรมไม่ได้" }),
  };
}

/** หนึ่งตัวเข้ารหัสเป็นหนึ่งเล่ม บทเรียงตามแท็บบนหน้าต่าง */
export function bookOf(data: EncodeFields, label: string): GuideBook {
  const parts = new Map<string, GuidePart>();
  for (const tab of TABS)
    for (const f of data.fields.filter((x) => x.tab === tab)) {
      const title = `${TAB_NAMES[tab]} ${f.group}`,
        part = parts.get(title) ?? { title, about: f.group, items: [] };
      part.items.push(itemOf(f, data.defaults.base));
      parts.set(title, part);
    }
  const able = data.fields.filter((f) => f.use === "yes").length;
  return {
    id: data.encoder,
    label,
    intro: `ค่าของ ${label} ${data.fields.length} ค่า ปรับในหน้าตั้งค่าละเอียดได้ ${able} ค่า`,
    parts: [...parts.values()],
  };
}

const textsOf = (i: GuideItem) => [
  i.k,
  i.w,
  i.t ?? "",
  i.pro ?? "",
  i.con ?? "",
  ...(i.v ?? []).flatMap((row) => row.map((x) => x ?? "")),
  ...(i.facts ?? []).map((x) => x[1]),
];
/** ค้นทุกเล่มพร้อมกัน ไม่สนตัวใหญ่เล็ก ขีดกลางกับขีดล่างถือว่าเหมือนกัน เพราะแต่ละตัวเข้ารหัสสะกดไม่เหมือนกัน */
export function findIn(books: GuideBook[], q: string): GuideBook[] {
  const same = (s: string) => s.toLowerCase().replace(/[_\s]/g, "-"),
    want = same(q.trim());
  if (!want) return books;
  return books
    .map((b) => ({
      ...b,
      parts: b.parts
        .map((p) => ({ ...p, items: p.items.filter((i) => textsOf(i).some((x) => same(x).includes(want))) }))
        .filter((p) => p.items.length),
    }))
    .filter((b) => b.parts.length);
}
