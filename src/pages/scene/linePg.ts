/* ของที่จอเล่นกับเส้นเวลาต้องใช้ (BUGS ข้อ 1229) · หน้าฉากส่งก้อนของหน้าทั้งก้อน หน้าติดแท็กส่งก้อนของตัวเองที่มีเท่านี้ */
import type { SavedScene } from "../../lib/api";
import type { LineItem } from "./sceneCalc";
import type { ScenePg } from "./useScenePage";

/** เส้นซูม แถวซูม และการลาก */
export type LinePg = Pick<
  ScenePg,
  | "active"
  | "stage"
  | "subject"
  | "gone"
  | "ready"
  | "count"
  | "view"
  | "cuts"
  | "range"
  | "draft"
  | "setRange"
  | "toggle"
> & {
  items: readonly LineItem[];
  /** ฉากหรือช่วงที่เลือก */
  cur: Pick<SavedScene, "id" | "cover"> | null;
};
/** เส้นทั้งเรื่อง กดบล็อกแล้วเปิดฉากนั้น */
export type WholePg = LinePg & {
  // เขียนแบบเมธอด รับได้ทั้งฉากเต็มก้อนของหน้าฉากและช่วงของหน้าติดแท็ก ของที่ส่งเข้ามาคือชิ้นจาก items เสมอ
  open(s: LineItem): void;
};
/** จอเล่น · cover ภาพคลุมตอนเล่นข้ามเรื่อง */
export type StagePg = Pick<LinePg, "active" | "stage" | "subject" | "gone" | "cur" | "toggle"> & {
  row: { cover: string | null };
};
/** ปุ่มเล่นกับเดินเฟรม */
export type PlayPg = Pick<LinePg, "stage" | "subject" | "gone" | "ready" | "count" | "toggle"> &
  Pick<ScenePg, "playing">;
