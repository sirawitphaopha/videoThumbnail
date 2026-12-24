/* เทียบว่าค่าสองชุดเท่ากันไหม (BUGS ข้อ 1069 1074) · ใช้ทั้งชุดตั้งต้น คิว และหมวดของหน้าต่างปรับภาพ */
import { FILTERS_OFF } from "./filtersOff";

/** ช่องที่ไม่มีแปลว่าค่านี้ ชุดตั้งต้นในโปรแกรมกับชุดรุ่นเก่าไม่มีช่องตัวกรองภาพ เครื่องเล่นปลายทาง กับตัวเข้ารหัสที่เพิ่มเอง แต่ Rust เติมให้ครบเสมอ */
const MISSING: Record<string, unknown> = { filters: FILTERS_OFF, device: "", exe: "", zones: [] };

/** ไม่สนลำดับช่อง · ช่องที่ไม่มีกับช่องที่เป็น null หรือ undefined ถือว่าเท่ากัน */
export function sameSpec(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == b;
  if (typeof a !== "object" || typeof b !== "object") return a === b;
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) =>
    sameSpec(x[k] ?? MISSING[k], y[k] ?? MISSING[k]),
  );
}
