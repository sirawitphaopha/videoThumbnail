/* ตัวคิดของหน้าต่างดึงข้อมูลจากรหัส เลือกเรื่องไหน เหลืออีกนานเท่าไหร่ ไม่เกี่ยวกับหน้าจอ (BUGS ข้อ 1424) */
import { isSample } from "./javSample";
import type { Prog, Row } from "./useJavBatch";

/** เรื่องที่โปรแกรมเลือกให้ มีรหัส ยังไม่มีข้อมูล ไม่ใช่ตัวอย่างหนัง (ข้อ 1397.6) */
export const wantsFetch = (r: Pick<Row, "code" | "meta" | "movie">) => !!r.code.trim() && !r.meta && !isSample(r.movie);

/** ช่องเลือกบนหัวตาราง มีเรื่องที่เลือกอยู่กดแล้วล้างหมด ไม่มีเลยกดแล้วเลือกเรื่องที่ยังไม่มีข้อมูล
    เดิมกดครั้งแรกเลือกครบทั้งคลังรวมเรื่องที่มีข้อมูลแล้ว ต้องกดสองครั้งจึงล้าง */
export function flipAll(rows: Row[]): Row[] {
  const any = rows.some((r) => r.checked);
  const fresh = !any && rows.some(wantsFetch);
  return rows.map((r) => ({ ...r, checked: !any && (!fresh || wantsFetch(r)) }));
}

/** กด Shift ค้าง ทุกแถวจากที่กดครั้งก่อนถึงแถวนี้เป็นแบบเดียวกับแถวนี้
    เลือกโดยกดแถวที่ยังไม่มีข้อมูล ข้ามเรื่องที่มีข้อมูลแล้วให้ · กดแถวที่มีข้อมูลแล้วคือตั้งใจดึงซ้ำ เลือกครบทั้งช่วง (BUGS ข้อ 1447) */
export function flipTo(rows: Row[], i: number, from: number | null): Row[] {
  const on = !rows[i]?.checked,
    [a, b] = from === null ? [i, i] : [Math.min(from, i), Math.max(from, i)],
    skip = on && !!rows[i] && wantsFetch(rows[i]);
  return rows.map((r, k) => (k >= a && k <= b && !(skip && !wantsFetch(r)) ? { ...r, checked: on } : r));
}

/** ทำกับเฉพาะแถวที่เห็นตอนค้นอยู่ แถวอื่นคงเดิม */
export function within(rows: Row[], shown: number[], change: (seen: Row[]) => Row[]): Row[] {
  const next = change(shown.flatMap((i) => rows[i] ?? [])),
    at = new Map(shown.map((i, k) => [i, next[k]]));
  return rows.map((r, i) => at.get(i) ?? r);
}

/** เลือกเฉพาะเรื่องที่ค้นเจอ เรื่องอื่นไม่เลือก · มีข้อมูลครบทุกเรื่องแล้วเลือกทั้งหมดไว้ดึงซ้ำ */
export function pickOnly(rows: Row[], seen: ReadonlySet<number>): Row[] {
  const fresh = rows.some((r, i) => seen.has(i) && wantsFetch(r));
  return rows.map((r, i) => ({ ...r, checked: seen.has(i) && (fresh ? wantsFetch(r) : !!r.code.trim()) }));
}

/** เลือกเฉพาะ n เรื่องแรกที่ยังไม่มีข้อมูล เรื่องอื่นไม่เลือก */
export function pickFirst(rows: Row[], n: number): Row[] {
  let left = n;
  return rows.map((r) => ({ ...r, checked: wantsFetch(r) && left-- > 0 }));
}

/** แถวที่ต้องดึง เลือกไว้และมีรหัส · done เรื่องที่ดึงจบแล้วก่อนหยุดชั่วคราว only เฉพาะเรื่องพวกนี้ */
export const queueOf = (rows: Row[], done?: ReadonlySet<string>, only?: ReadonlySet<string>): number[] =>
  rows.flatMap((r, i) =>
    r.checked && r.code.trim() && !done?.has(r.movie.id) && (!only || only.has(r.movie.id)) ? i : [],
  );

/** ของเดิมของแถวก่อนดึง */
export type Old = Pick<Row, "meta" | "cover" | "code">;
/** คืนแถวเป็นแบบก่อนดึง ที่เลือกไว้กับรหัสที่แก้เองคงเดิม */
export const undoRows = (rows: Row[], old: ReadonlyMap<string, Old>): Row[] =>
  rows.map((r) => {
    const o = old.get(r.movie.id);
    return o ? { ...r, meta: o.meta, cover: o.cover, busy: false, coverBusy: false, err: "", warn: "" } : r;
  });

/** ดูแค่เรื่องหลัง ๆ เรื่องแรกยังไม่ต้องรอคิวของแต่ละเว็บจึงเร็วกว่าเรื่องต่อไป */
const RECENT = 5;
/** เวลาที่เหลือ มิลลิวินาที · took เวลาของเรื่องที่จบแล้ว left เรื่องที่ยังไม่จบรวมเรื่องที่ดึงอยู่ cur เวลาที่เรื่องนี้ใช้ไปแล้ว */
export function leftMs(took: number[], left: number, cur: number): number {
  const last = (took.length > 1 ? took.slice(1) : took).slice(-RECENT);
  if (!last.length) return 0;
  const avg = last.reduce((s, x) => s + x, 0) / last.length;
  return avg * (left - 1) + Math.max(0, avg - cur);
}

/** คำบอกเวลาที่เหลือของทั้งรอบ sec ผ่านไปกี่วินาทีแล้ว · ยังเดาไม่ได้คืนว่าง */
export function leftText(prog: Prog, sec: number): string {
  const cur = Math.max(0, prog.t0 + sec * 1000 - prog.since),
    ms = leftMs(prog.took, prog.total - prog.n + 1, cur);
  if (!ms) return "";
  return ms < 60000 ? "เหลือไม่ถึงนาที" : `เหลือราว ${Math.ceil(ms / 60000)} นาที`;
}
