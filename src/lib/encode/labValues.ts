/* ค่าที่จะลองในห้องลองค่า ค่าตั้งต้นรอบค่าที่ใช้อยู่ ตรวจก่อนเริ่ม และชื่อของแต่ละระดับ (แผน encode ชั้น 4.2) · ฟังก์ชันล้วน
   ลองได้สองแบบ ค่าหนึ่งช่องหลายระดับ หรือค่าเดียวกันด้วยตัวเข้ารหัสสองรุ่น */
import type { ExeItem } from "../api";
import type { LabVary } from "../api/lab";
import { sayValue, tidyValue, wrongValue, type AdvField } from "./advFields";
import { exeTitle } from "./exeList";

export type LabWhat = { kind: "field"; field: AdvField } | { kind: "exe"; exes: ExeItem[] };

/** ตัวที่ลองได้ ตัวที่แนบอยู่ในโปรแกรมเสมอ ตัวที่เพิ่มเองไฟล์อาจหาย */
export const readyExes = (all: ExeItem[]) => all.filter((x) => !x.exe.id || x.state === "ready");

/** ลองได้ครั้งละกี่ระดับ */
export const MOST_VALUES = 5;
export const mostOf = (what: LabWhat) => (what.kind === "exe" ? 2 : MOST_VALUES);

/** ชื่อที่ Rust ใช้ชี้ช่อง */
export const fieldKey = (f: AdvField) => f.bind ?? `params.${f.name}`;
export const labKey = (what: LabWhat) => (what.kind === "exe" ? "exe" : fieldKey(what.field));
export const labName = (what: LabWhat) =>
  what.kind === "exe" ? "รุ่นของตัวเข้ารหัส" : (what.field.label ?? what.field.name);

/** ช่องที่เปลี่ยนแล้วภาพกับขนาดไม่เปลี่ยน หรือเปลี่ยนวิธีคุมไปเป็นคนละเรื่อง ลองแล้วไม่มีอะไรให้เทียบ */
const NOTHING_TO_SEE = new Set(["rate.mode", "rate.lossless", "device", "keysAtChapters"]);
/** กลุ่มที่มีแต่ป้ายกับโครงของสตรีม ภาพข้างในเหมือนเดิมทุกจุด */
const ONLY_TAGS = new Set(["ป้ายสีและ HDR", "ป้ายข้อมูลภาพ", "โครงสตรีม", "มาตรฐานและโครงสตรีม", "วัดผลและไฟล์ช่วย"]);
export function canTry({ use, kind, group, bind = "" }: AdvField): boolean {
  if (use !== "yes" || kind === "matrix" || kind === "file") return false;
  return !ONLY_TAGS.has(group) && !NOTHING_TO_SEE.has(bind) && !bind.startsWith("color.");
}

/** เลือกจากปุ่มหรือพิมพ์เอง */
type LabChoice = { value: string; label: string };
export function choicesOf(what: LabWhat): LabChoice[] | null {
  if (what.kind === "exe") return what.exes.map(({ exe }) => ({ value: exe.id, label: exeTitle(exe) }));
  const { field: f } = what;
  if (f.kind === "switch")
    return [
      { value: f.off ?? "0", label: "ปิด" },
      { value: f.on ?? "1", label: "เปิด" },
    ];
  return f.kind === "choice" && !f.many ? (f.choices ?? []) : null;
}
/** ช่องกรอกเป็นตัวเลขล้วน */
export const isNumber = (what: LabWhat) => what.kind === "field" && /^(number|parts)$/.test(what.field.kind);

/* ---------- ค่าตั้งต้น ---------- */
const digits = (n: number) => (String(n).split(".")[1] ?? "").length;
/** เลขกลมที่ใกล้สุด 1 2 5 10 20 50 */
function round125(x: number): number {
  const ten = 10 ** Math.floor(Math.log10(x)),
    near = [1, 2, 5, 10].map((n) => n * ten);
  return near.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
}
type Span = { min?: number; max?: number; step?: number; whole?: boolean };
/** ห้าระดับรอบ now ห่างกันพอให้เห็นความต่าง */
function around(now: number, { min = -Infinity, max = Infinity, step = 1, whole }: Span): number[] {
  const range = max - min,
    unit = whole ? Math.max(1, step) : step,
    clean = (v: number) => +v.toFixed(Math.max(digits(unit), digits(now)));
  if (range / unit < MOST_VALUES)
    return Array.from({ length: Math.round(range / unit) + 1 }, (_, i) => clean(min + i * unit));
  const wide = Math.min(range / 20, now ? Math.abs(now) / 4 : Infinity),
    gap = Number.isFinite(wide) ? Math.max(unit, Math.round(round125(wide) / unit) * unit) : unit;
  return [-2, -1, 0, 1, 2].map((n) => clean(now + n * gap)).filter((v) => v >= min && v <= max);
}
/** บิตเรตกับขนาดไฟล์ต่างกันเป็นเท่าตัวจึงเห็นผล บวกลบทีละเท่ากันไม่มีความหมาย */
const RATIOS = [0.5, 0.75, 1, 1.5, 2];
const START_KBPS = 4000;
const byRatio = (now: number) =>
  RATIOS.map((r) => (r === 1 ? now : +(now * r).toPrecision(2))).filter((v) => Number.isInteger(v));

/** รายการยาว เลือกตัวที่อยู่ติดกับตัวที่ใช้อยู่ */
function beside(list: string[], now: string): string[] {
  if (list.length <= MOST_VALUES) return list;
  const at = Math.max(0, list.indexOf(now)),
    from = Math.min(Math.max(0, at - 1), list.length - 3);
  return list.slice(from, from + 3);
}

/** สองถึงห้าระดับ มีค่าที่ใช้อยู่ด้วยเสมอ · now ค่าที่ใช้อยู่ ไม่ได้ตั้งคือค่าที่ตัวเข้ารหัสใช้เอง */
export function firstValues(what: LabWhat, now: string): string[] {
  const choices = choicesOf(what)?.map((c) => c.value);
  if (what.kind === "exe") {
    const other = choices?.find((v) => v !== now);
    return choices?.filter((v) => v === now || v === other) ?? [];
  }
  if (choices) return beside(choices, now);
  const { field: f } = what,
    n = Number(now);
  if (f.bind && /kbps|sizeMb/i.test(f.bind)) return byRatio(n || START_KBPS).map(String);
  if (f.kind === "number") {
    const numeric = now !== "" && !Number.isNaN(n) && !f.words?.some((w) => w.value === now);
    if (numeric) return around(n, f).map(String);
    // ใช้คำพิเศษอยู่ เช่น อัตโนมัติ ลองเทียบกับเลขจริงสามตัวแรก
    return [
      now,
      ...around(f.min ?? 0, f)
        .slice(0, 3)
        .map(String),
    ].filter(Boolean);
  }
  if (f.kind === "parts") {
    const cut = f.join ?? ":",
      [first = "", ...rest] = now.split(cut),
      part = f.parts?.[0];
    if (part && first !== "" && !Number.isNaN(Number(first)))
      return around(Number(first), part).map((v) => [v, ...rest].join(cut));
  }
  return now ? [now] : [];
}

/* ---------- ก่อนเริ่ม ---------- */
/** ค่าที่ส่งจริง ช่องว่างคือไม่ลอง · ตัวที่แนบมีรหัสว่าง จึงไม่ใช่ช่องว่าง */
export function sentValues(what: LabWhat, values: string[]): string[] {
  if (what.kind === "exe") return values;
  return values.filter((v) => v.trim() !== "").map((v) => tidyValue(what.field, v));
}
/** ค่านี้ใช้ไม่ได้เพราะอะไร ช่องว่างไม่ผิด */
export const wrongOf = (what: LabWhat, value: string) =>
  what.kind === "exe" || value.trim() === "" ? null : wrongValue(what.field, value);

/** สั่งลองไม่ได้เพราะค่าที่ใส่ null คือลองได้ */
export function valuesWrong(what: LabWhat, values: string[]): string | null {
  const sent = sentValues(what, values);
  if (what.kind === "exe") return sent.length === 2 ? null : "เลือกให้ครบสองรุ่นก่อน";
  if (!sent.length) return "ใส่ค่าที่จะลองอย่างน้อยหนึ่งค่า";
  for (const v of sent) {
    const why = wrongOf(what, v);
    if (why) return `${labName(what)} ${v} ใช้ไม่ได้ ${why}`;
  }
  const twice = sent.find((v, i) => sent.indexOf(v) !== i);
  return twice === undefined ? null : `ใส่ค่า ${twice} ซ้ำกัน`;
}
export const varyOf = (what: LabWhat, values: string[]): LabVary =>
  what.kind === "exe"
    ? { exe: [values[0] ?? "", values[1] ?? ""] }
    : { field: fieldKey(what.field), values: sentValues(what, values) };

/** ชื่อของระดับหนึ่ง ใช้ในตารางและข้อความ */
export function valueName(what: LabWhat, value: string): string {
  if (what.kind === "exe") {
    const exe = what.exes.find((x) => x.exe.id === value)?.exe;
    return exe ? exeTitle(exe) : value;
  }
  return value === "" ? "ไม่ตั้ง" : sayValue(what.field, value);
}
