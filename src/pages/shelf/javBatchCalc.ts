/* ตัวคิดของหน้าต่างดึงข้อมูลจากรหัส เลือกเรื่องไหน เหลืออีกนานเท่าไหร่ ไม่เกี่ยวกับหน้าจอ (BUGS ข้อ 1424) */
import { isSample } from "./javSample";
import type { Row } from "./useJavBatch";

/** เรื่องที่โปรแกรมเลือกให้ มีรหัส ยังไม่มีข้อมูล ไม่ใช่ตัวอย่างหนัง (ข้อ 1397.6) */
export const wantsFetch = (r: Pick<Row, "code" | "meta" | "movie">) => !!r.code.trim() && !r.meta && !isSample(r.movie);

/** ช่องเลือกบนหัวตาราง มีเรื่องที่เลือกอยู่กดแล้วล้างหมด ไม่มีเลยกดแล้วเลือกเรื่องที่ยังไม่มีข้อมูล
    เดิมกดครั้งแรกเลือกครบทั้งคลังรวมเรื่องที่มีข้อมูลแล้ว ต้องกดสองครั้งจึงล้าง */
export function flipAll(rows: Row[]): Row[] {
  const any = rows.some((r) => r.checked);
  const fresh = !any && rows.some(wantsFetch);
  return rows.map((r) => ({ ...r, checked: !any && (!fresh || wantsFetch(r)) }));
}

/** กด Shift ค้าง ทุกแถวจากที่กดครั้งก่อนถึงแถวนี้เป็นแบบเดียวกับแถวนี้ */
export function flipTo(rows: Row[], i: number, from: number | null): Row[] {
  const on = !rows[i]?.checked,
    [a, b] = from === null ? [i, i] : [Math.min(from, i), Math.max(from, i)];
  return rows.map((r, k) => (k >= a && k <= b ? { ...r, checked: on } : r));
}

/** เลือกเฉพาะ n เรื่องแรกที่ยังไม่มีข้อมูล เรื่องอื่นไม่เลือก */
export function pickFirst(rows: Row[], n: number): Row[] {
  let left = n;
  return rows.map((r) => ({ ...r, checked: wantsFetch(r) && left-- > 0 }));
}

/** ดูแค่เรื่องหลัง ๆ เรื่องแรกยังไม่ต้องรอคิวของแต่ละเว็บจึงเร็วกว่าเรื่องต่อไป */
const RECENT = 5;
/** เวลาที่เหลือ มิลลิวินาที · took เวลาของเรื่องที่จบแล้ว left เรื่องที่ยังไม่จบรวมเรื่องที่ดึงอยู่ cur เวลาที่เรื่องนี้ใช้ไปแล้ว */
export function leftMs(took: number[], left: number, cur: number): number {
  const last = (took.length > 1 ? took.slice(1) : took).slice(-RECENT);
  if (!last.length) return 0;
  const avg = last.reduce((s, x) => s + x, 0) / last.length;
  return avg * (left - 1) + Math.max(0, avg - cur);
}
