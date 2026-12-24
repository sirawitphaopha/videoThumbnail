/* ชนิดข้อมูลของแผงตั้งค่าเสียงแบบขั้นสูง กับตัวช่วยเล็ก (แบ่งจาก lib/codecAdv.ts BUGS ข้อ 792) */
/** คำอธิบายในกล่อง ⓘ · w คืออะไร · o ปรับแบบนี้ได้อะไร [ชื่อ ได้อะไร ข้อดี ข้อเสีย] · p ข้อดี · c ข้อเสีย · r แนะนำ */
/** id กับ title มาจากทะเบียนหมายเหตุ src/lib/tips (BUGS ข้อ 490) title ในทะเบียนชนะหัวกล่องที่หน้าส่งมา */
export type Tip = {
  w: string;
  o?: [string, string, string, string][];
  p?: string;
  c?: string;
  r?: string;
  /** เครื่องหมายจริงหน้าหัวข้อย่อยแต่ละข้อ ตามลำดับของ o (InfoTip.tsx MARKS) */ marks?: string[];
  id?: string;
  title?: string;
  vals?: Record<string, unknown>;
  /** หัวข้อในคู่มือที่พูดเรื่องเดียวกัน เล่มกับชื่อหัวข้อ (lib/tipGuide.ts) */ guide?: [book: string, key: string];
};
export type Vals = Record<string, string | number>;
/** สิ่งที่ใช้คิดขนาด · secs ความยาวหลังเปลี่ยนความเร็ว · ch ช่องในไฟล์ใหม่ · rate อัตราสุ่มใหม่ · bits ความลึกบิตที่ตัวแปลงได้รับ */
export type SizeCtx = { secs: number; ch: number; rate: number; bits: number };
export type Opt = string | [string, string];
export type Card = {
  key: string;
  label: string;
  kind: "step" | "seg" | "dd";
  def: string | number;
  stops?: number[];
  unit?: string;
  free?: [number, number];
  major?: number[];
  pre?: string;
  signed?: boolean;
  snap?: boolean;
  opts?: Opt[];
  note: string;
  tip: Tip;
  /** ฟังก์ชัน = ขนาดทั้งแทร็กเป็นไบต์ · ข้อความ = บอกผลต่อขนาดแบบคงที่ · ไม่มี = ไม่เปลี่ยนขนาดไฟล์ */
  size?: ((v: Vals, x: SizeCtx) => number) | string;
  /** ตัวแปลงที่มีช่องนี้ · ไม่ระบุ = ทุกตัว */
  eng?: string[];
  /** แสดงเมื่อ เช่น การ์ด TVBR quality เฉพาะโหมด TVBR */
  when?: (v: Vals) => boolean;
};

export const optVal = (o: Opt) => (typeof o === "string" ? o : o[0]);
export const optLabel = (o: Opt) => (typeof o === "string" ? o : o[1]);
export const ints = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const num = (v: string | number | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
/** การ์ดทั้งหมดของตัวแปลงหนึ่งตัว */
export type CodecCards = { tip: Tip; cards: Card[] };
