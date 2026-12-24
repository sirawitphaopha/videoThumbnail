/* กล่อง ⓘ ของหน้า encode อยู่หัวข้อไหนในคู่มือ (แผน encode ชั้น 3.1 · BUGS ข้อ 1133) */
import type { Tip } from "../codecAdv";
import { BASICS, FILTERS, type TipItem } from "./guideBooks";

type Place = [book: string, key: string];
const PLACES = new Map(
  [BASICS, FILTERS].flatMap((b) =>
    b.parts.flatMap((p) => (p.items as TipItem[]).map((i): [string, Place] => [i.tip, [b.id, i.tip]])),
  ),
);
/** ค่าของตัวเข้ารหัสบอกที่มาเองใน tip.guide · กล่องอื่นหาจากรหัสในทะเบียน */
export const placeOf = (tip: Tip): Place | null => tip.guide ?? PLACES.get(tip.id ?? "") ?? null;
