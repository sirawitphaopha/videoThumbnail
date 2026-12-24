/* รายการเรื่องที่แปลงแล้วคุ้ม คำที่ขึ้นบนจอ ผลรวม และเรื่องที่อยู่ในคิวแล้ว (แผน encode ชั้น 4.3 · รายงานข้อ 18.5.9) · ฟังก์ชันล้วน */
import type { EncodeItem } from "../api";
import type { WorthGain, WorthRow, WorthSkipWhy } from "../api/aim";
import type { EncodeFile } from "../encodeBus";
import { fmtSize } from "../format";

export const SKIP_NAME: Record<WorthSkipWhy, string> = {
  modern: "เป็นชนิดใหม่อยู่แล้ว เช่น H.265 หรือ AV1",
  small: "เล็กอยู่แล้ว แปลงแล้วแทบไม่ได้คืน",
  bad: "ไฟล์เสียหรืออ่านไม่ได้",
  made: "แปลงไปแล้ว",
  gone: "หาไฟล์ไม่เจอตอนนี้",
  unknown: "ข้อมูลไฟล์ไม่ครบ",
};

export const gainText = ({ low, high }: WorthGain) => `${fmtSize(low)} ถึง ${fmtSize(high)}`;
export const sumGain = (rows: WorthRow[]): WorthGain =>
  rows.reduce((sum, { gain }) => ({ low: sum.low + gain.low, high: sum.high + gain.high }), { low: 0, high: 0 });
/** ส่วนของแท่งขนาด ร้อยละของไฟล์ตอนนี้ · kept เหลือแน่ maybe อาจได้คืน */
export const barOf = ({ size, gain }: WorthRow) => ({
  kept: (1 - gain.high / size) * 100,
  maybe: ((gain.high - gain.low) / size) * 100,
});

export const fileOf = ({ path, movie, title, adult }: WorthRow): EncodeFile => ({ path, movie, title, adult });
export const pathKey = (path: string) => path.toLowerCase();
/** ที่อยู่ของเรื่องที่อยู่ในคิวแล้ว · เสร็จแล้วใส่ใหม่ได้ ฉากที่ตัดมาไม่นับเป็นทั้งเรื่อง · ที่หยุดหรือไม่สำเร็จยังนับ ไปกดลองใหม่ในคิว */
export const queuedPaths = (items: EncodeItem[]): ReadonlySet<string> =>
  new Set(items.filter((x) => x.state !== "done" && !x.job.cut && !x.job.scene).map((x) => pathKey(x.job.src)));
