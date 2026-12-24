/* หาตัวเข้ารหัสในรายชื่อ (แผน encode ชั้น 3.2) · ฟังก์ชันล้วน รายชื่อสดอยู่ exes.ts */
import type { EncoderExe, ExeItem } from "../api";

/** ทุกตัวของชนิดนี้ ตัวที่แนบอยู่แรก */
export const exesOf = (list: ExeItem[] | null, codec: string): ExeItem[] =>
  list?.filter((x) => x.exe.codec === codec) ?? [];
/** ตัวที่เพิ่มเอง · ตัวที่แนบกับตัวที่ไม่อยู่ในรายชื่อแล้วไม่ได้อะไร */
export const exeById = (list: ExeItem[] | null, id: string | undefined): ExeItem | undefined =>
  id ? list?.find((x) => x.exe.id === id) : undefined;
export const exeTitle = ({ name, version }: EncoderExe) => `${name} ${version}`;
