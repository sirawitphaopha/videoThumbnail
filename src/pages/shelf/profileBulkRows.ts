/* แถวของหน้าต่างดึงประวัติหลายคน สถานะ ป้ายผลตรวจชื่อ และตัวสลับลำดับชื่อ
   แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import type { ActressProfile } from "../../lib/api";
import type { NameVerdict } from "../../lib/kana";
import type { Key } from "./profileFields";

export type Row = {
  name: string;
  want: string;
  /** ชื่อเก่า ค้นต่อเมื่อ want ไม่เจอ (BUGS ข้อ 985.1) */
  old?: string[];
  go: boolean;
  order?: string;
  state: "wait" | "run" | "ok" | "many" | "none" | "err";
  profile?: ActressProfile;
  verdict?: NameVerdict;
  /** คนที่เว็บเจอ เก็บไว้หลังเลือกแล้ว กดดูคนอื่นต่อได้ */
  cands?: { name: string; url: string }[];
  /** คนที่เลือกเอง */
  chosen?: string;
  msg?: string;
  pick: boolean;
  keys?: Key[];
  photo?: boolean;
};
export const STATE: Record<Row["state"], string> = {
  wait: "รอ",
  run: "กำลังอ่าน",
  ok: "ได้ประวัติ",
  many: "เจอหลายคน",
  none: "ไม่เจอ",
  err: "อ่านไม่ได้",
};
export const VERDICT: Record<NameVerdict, string> = {
  ok: "ชื่อตรง",
  swapped: "ลำดับชื่อสลับ",
  spelling: "สะกดต่าง",
  unsplit: "ชื่อติดกัน",
  alias: "ชื่อเก่าของคนนี้",
  unknown: "เทียบไม่ได้",
};
// ชื่อตรง ชื่อในคลังเป็นชื่ออื่นของคนนี้บนเว็บ หรือแค่ลำดับสลับ ถือว่าคนเดียวกัน ติ๊กไว้ให้ (BUGS ข้อ 584.185 584.189)
export const SURE: NameVerdict[] = ["ok", "alias", "swapped"];
/** ชื่อสองคำสลับลำดับ Alice Nanase เป็น Nanase Alice */
export const flip = (n: string) => {
  const w = n.trim().split(/\s+/);
  return w.length === 2 ? `${w[1]} ${w[0]}` : n;
};

/** ล้างผลที่อ่านได้ของแถวหนึ่ง ใช้ก่อนดึงใหม่กับตอนกดลบข้อมูล */
export const EMPTY: Partial<Row> = {
  keys: undefined,
  photo: undefined,
  msg: undefined,
  profile: undefined,
  verdict: undefined,
  order: undefined,
  cands: undefined,
  chosen: undefined,
  pick: false,
};
/** ยังดึงได้อีก ยังไม่ดึงหรือดึงแล้วอ่านไม่ได้ */
export const canFetch = (r: Row) => r.state === "wait" || r.state === "err";
