/* ช่องของหน้าตั้งค่าละเอียด (BUGS ข้อ 1075) · ไฟล์ใน data/fields สร้างด้วย scripts/make-encode-fields.mjs ห้ามแก้ด้วยมือ */
import devices from "./data/devices.json";

/** Main · Frame-Type · Rate Control · Analysis · Misc */
export type FieldTab = "main" | "frame" | "rate" | "analysis" | "misc";
export type FieldChoice = { value: string; label: string };
export type FieldPart = { name: string; min: number; max: number; step: number; what: string };
export type EncodeField = {
  /** ชื่อที่ลง video.params ตรงตัว */
  name: string;
  tab: FieldTab;
  group: string;
  kind: "switch" | "number" | "choice" | "text" | "file" | "parts" | "matrix" | "times";
  /** ค่าที่ส่งจริงของ switch ไม่มีคือ "1" กับ "0" */
  on?: string;
  off?: string;
  min?: number;
  max?: number;
  step?: number;
  /** รับเฉพาะจำนวนเต็ม · ไม่มีคือรับทศนิยม หรือยังไม่รู้แน่ */
  whole?: boolean;
  unit?: string;
  /** คำพิเศษที่รับนอกจากค่าปกติ เช่น -1 อัตโนมัติ */
  words?: FieldChoice[];
  /** ชื่อของรายการคำพิเศษ ไม่ตั้งใช้คำว่า คำพิเศษ */
  wordsName?: string;
  choices?: FieldChoice[];
  /** เลือกได้หลายตัว คั่นด้วยจุลภาค */
  many?: boolean;
  parts?: FieldPart[];
  join?: string;
  /** ตารางกี่ช่อง 16 หรือ 64 */
  size?: number;
  /** ค่าแม่เป็นหนึ่งใน off ช่องนี้ไม่มีผล */
  parent?: { name: string; off: string[] };
  /** ค่า value ใช้ได้เมื่อช่อง name ไม่เกิน max เกินแล้วตัวเข้ารหัสล้มกลางทาง */
  limit?: { value: string; name: string; max: number };
  /** คุมช่องอื่นของ VideoSpec เช่น rate.crf ไม่ลง params */
  bind?: string;
  def: string;
  /** ปรับได้ · เห็นแต่กดไม่ได้ · โปรแกรมจัดการให้ */
  use: "yes" | "no" | "program";
  why?: string;
  /** ใช้ได้เมื่อมีตัวเข้ารหัสต้นฉบับ (ชั้น 3.2) */
  later?: "encoder";
  /** ตัวเข้ารหัสเขียนไฟล์นี้ออก เลือกไฟล์ที่มีอยู่แล้วไม่ได้ */
  writes?: boolean;
  /** นามสกุลของไฟล์ที่เขียนแล้วกลับมาใช้ซ้ำได้ */
  ownExt?: string;
  /** ชื่ออีกแบบของค่าเดียวกัน */
  same?: string;
  what: string;
  tip: string;
  range: string;
};
type Values = Record<string, string>;
export type EncodeFields = {
  encoder: string;
  fields: EncodeField[];
  /** ค่าที่ตัวเข้ารหัสใช้เองเมื่อไม่ได้ตั้ง · ชั้นอื่นมีเฉพาะที่ต่างจาก base */
  defaults: { base: Values; speed: Record<string, Values>; tune: Record<string, Values>; pair: Record<string, Values> };
  /** ชื่อที่ฝังในไฟล์ เป็นชื่อค่า เฉพาะที่ไม่ตรงกัน */
  embedded: Values;
};

/** null คือผู้ผลิตไม่ได้บอก ห้ามเตือนว่าเกิน · hdr [] คือไม่รับ HDR */
export type DeviceCodec = {
  profile: string;
  level: string | null;
  /** ระดับที่ต่างไปตามกล่องไฟล์ เช่น PS5 รับ MKV แค่ 4.2 */
  levelIn?: Record<string, string>;
  bits: number;
  maxW: number | null;
  maxH: number | null;
  maxFps: number | null;
  maxKbps: number | null;
  bufKbps?: number;
  refs?: number;
  bframes?: number;
  hdr: string[] | null;
};
export type EncodeDevice = {
  id: string;
  group: string;
  name: string;
  note: string;
  codecs: Partial<Record<"h264" | "hevc" | "av1" | "vp9", DeviceCodec>>;
  containers?: string[];
  source: string;
};
export const ENCODE_DEVICES = devices as EncodeDevice[];

/** ทั้งชุดราวเจ็ดแสนตัวอักษร โหลดเฉพาะตัวเข้ารหัสที่เปิด */
const FILES = import.meta.glob<EncodeFields>("./data/fields/*.json", { import: "default" });
/** ตัวเข้ารหัสที่ไม่มีค่าละเอียดให้ปรับได้ null */
export const encodeFields = (encoder: string): Promise<EncodeFields | null> =>
  FILES[`./data/fields/${encoder}.json`]?.() ?? Promise.resolve(null);

/** ค่าที่ตัวเข้ารหัสใช้เองกับความเร็วและ tune นี้ · ชั้นหลังทับชั้นก่อน */
export function encoderValues({ defaults: d }: EncodeFields, speed: string, tune: string): Values {
  return { ...d.base, ...d.speed[speed], ...d.tune[tune], ...d.pair[`${speed}/${tune}`] };
}

/** ช่องนี้ตั้งแล้วไม่มีผล เพราะค่าแม่หรือแม่ของแม่ปิดอยู่ · คืนชื่อค่าแม่ที่ปิด */
export function offBecause(
  field: EncodeField,
  byName: Map<string, EncodeField>,
  valueOf: (name: string) => string | undefined,
): string | null {
  for (let at: EncodeField | undefined = field; at?.parent; at = byName.get(at.parent.name))
    if (at.parent.off.includes(valueOf(at.parent.name) ?? "")) return at.parent.name;
  return null;
}

const outside = (text: string, { min, max }: { min?: number; max?: number }): string | null => {
  const n = Number(text);
  if (text.trim() === "" || Number.isNaN(n)) return "ใส่ได้เฉพาะตัวเลข";
  if ((min === undefined || n >= min) && (max === undefined || n <= max)) return null;
  if (min === undefined) return `รับไม่เกิน ${max}`;
  return max === undefined ? `รับตั้งแต่ ${min} ขึ้นไป` : `รับตั้งแต่ ${min} ถึง ${max}`;
};

/** ค่านี้ใช้กับช่องนี้ไม่ได้เพราะอะไร · null คือใช้ได้ */
export function badValue(field: EncodeField, value: string): string | null {
  if (field.words?.some((w) => w.value === value)) return null;
  if (value.trim() === "") return "ยังไม่ได้ใส่ค่า";
  switch (field.kind) {
    case "switch":
      return [field.on ?? "1", field.off ?? "0"].includes(value) ? null : "เลือกได้แค่เปิดกับปิด";
    case "choice": {
      const unknown = (field.many ? value.split(",") : [value]).find((v) => !field.choices?.some((c) => c.value === v));
      return unknown === undefined ? null : `ไม่มีตัวเลือก ${unknown}`;
    }
    case "number":
      return outside(value, field) ?? (field.whole && !Number.isInteger(Number(value)) ? "ใส่ได้เฉพาะเลขจำนวนเต็ม" : null);
    case "parts": {
      const parts = field.parts ?? [],
        given = value.split(field.join ?? ":");
      if (given.length !== parts.length) return `ต้องใส่ ${parts.length} ค่า`;
      const at = parts.findIndex((p, i) => outside(given[i] ?? "", p));
      const part = parts[at];
      return part ? `${part.name} ${outside(given[at] ?? "", part)}` : null;
    }
    case "matrix": {
      const cells = value.split(",");
      if (cells.length !== field.size) return `ต้องใส่ครบ ${field.size} ช่อง`;
      return cells.every((c) => /^\d+$/.test(c.trim()) && Number(c) >= 1 && Number(c) <= 255)
        ? null
        : "แต่ละช่องรับตั้งแต่ 1 ถึง 255";
    }
    case "times":
      return value.split(",").every((at) => /^\d+(\.\d+)?s?$/.test(at.trim()))
        ? null
        : "ใส่เวลาเป็นวินาที คั่นด้วยจุลภาค เช่น 0,61.5";
    default:
      return null;
  }
}
