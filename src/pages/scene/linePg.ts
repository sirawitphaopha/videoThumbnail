/* ของที่จอเล่นกับเส้นเวลาต้องใช้ (BUGS ข้อ 1229) · หน้าฉากส่งก้อนของหน้าทั้งก้อน หน้าติดแท็กส่งก้อนของตัวเองที่มีเท่านี้ */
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
  | "items"
  | "cur"
  | "range"
  | "draft"
  | "setRange"
  | "toggle"
>;
/** เส้นทั้งเรื่อง กดบล็อกแล้วเปิดฉากนั้น */
export type WholePg = LinePg & Pick<ScenePg, "open">;
/** จอเล่น · cover ภาพคลุมตอนเล่นข้ามเรื่อง */
export type StagePg = Pick<LinePg, "active" | "stage" | "subject" | "gone" | "cur" | "toggle"> & {
  row: { cover: string | null };
};
/** ปุ่มเล่นกับเดินเฟรม */
export type PlayPg = Pick<LinePg, "stage" | "subject" | "gone" | "ready" | "toggle"> & Pick<ScenePg, "playing">;
