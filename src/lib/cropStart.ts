/* ค่าที่หน้าครอปของปกจับคู่เปิดขึ้นมา ใช้ที่เดียวกันทั้งตารางจับคู่กับแผงรายละเอียด (BUGS ข้อ 856 · รายงานตรวจทานข้อ 10)
   ปกที่เคยเลือกชนิดไฟล์กับคุณภาพไว้ ใช้ค่านั้น ไม่มีค่อยใช้ค่าจากหน้าตั้งค่า เดิมใช้ค่าตั้งเสมอ PNG กลับเป็น JPG */
import type { CropChoice } from "../components/crop/cropCalc";
import type { LinkPick } from "./api";

type Defaults = { posterFormat?: string; jpgQuality?: number } | null | undefined;
type Kind = "jpg" | "png";

export function cropKind(pick: LinkPick | null | undefined, set: Defaults): { format: Kind; quality: number } {
  const f = pick?.format ?? set?.posterFormat;
  return { format: f === "png" ? "png" : "jpg", quality: pick?.quality ?? set?.jpgQuality ?? 90 };
}

/** ยังไม่เคยครอป ได้ null หน้าครอปเริ่มจากกลางรูป */
export const cropStart = (pick: LinkPick | null | undefined, set: Defaults): CropChoice | null =>
  pick?.geo ? { geo: pick.geo, ...cropKind(pick, set), render: null as never } : null;
