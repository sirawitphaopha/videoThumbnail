/* ช่วงเวลาของหน้าบรรทัดโค้ด ทั้งปุ่มลัด ดรอปดาวน์เดือน และการ์ดตัวเลข · เลือกแล้วกราฟซูมกับตารางเหลือเฉพาะช่วงนั้น
   แยกจาก SetLines.tsx ตอนจัดบรรทัดด้วย Prettier (BUGS ข้อ 726) */
import { useEffect, useRef, useState } from "react";
import { thDate, type Row } from "./lineCalc";
import type { Pt } from "./lineChartCalc";
import type { LineStats } from "./lineData";
import { useLineZoom } from "./useLineZoom";

const monthName = (m: string) => {
  const [y, mm] = m.split("-").map(Number);
  return `${thDate(`${y}-${String(mm).padStart(2, "0")}-01`).replace(/^1 /, "")} ${y + 543}`;
};

/** จุดบนกราฟเรียงตาม commit จุดสุดท้ายคือตอนนี้ */
export const chartPoints = (st: LineStats): Pt[] => [
  ...st.points,
  ...(st.now ? [{ d: st.now.d, v: st.now.v, vm: 0 as const, s: "", now: true }] : []),
];

export function useLineSpan(st: LineStats) {
  // ช่วงซูมของกราฟอยู่ระดับหน้า แถวซูมวางได้ทั้งในแถวตัวกรองและเหนือกราฟ (BUGS ข้อ 214.3)
  const z = useLineZoom(st.points.length + (st.now ? 1 : 0));
  // ตัวกรองเดือน เลือกแล้วกราฟซูมไปเฉพาะ commit ของเดือนนั้น ตารางเหลือรุ่นของเดือนนั้น (BUGS ข้อ 232 พี่กันสั่ง "เพิ่มเเถวตัวกรองอีกอัน คือตามเดือนหน่อย")
  const [month, setMonth] = useState("all");
  const allDates = [...st.points.map((p) => p.d), ...(st.now ? [st.now.d] : [])];
  /** เดือนที่มีงาน ใหม่ไปเก่า */
  const months = [...new Set(allDates.map((d) => d.slice(0, 7)))].reverse().map((m) => ({
    value: m,
    label: monthName(m),
    note: `${st.points.filter((p) => p.d.startsWith(m)).length} commit`,
  }));
  // ช่วงเวลาลัด ทั้งหมด วันนี้ 7 วัน 30 วัน ตั้งแต่รุ่นล่าสุด นับจากวันล่าสุดที่มี commit (BUGS ข้อ 232.1 พี่กันสั่ง "เพิ่มปุ่มอื่นๆเกี่ยวกับการกรองเวลาหน่อย")
  // month เก็บได้ทั้งเดือน YYYY-MM และช่วงลัด · ช่วงคือวันแรกถึงวันสุดท้ายแบบ YYYY-MM-DD เทียบเป็นข้อความได้
  const lastDay = allDates[allDates.length - 1]?.slice(0, 10) ?? "";
  const dayBack = (n: number) => {
    const d = new Date(lastDay + "T00:00:00");
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  // ตั้งแต่รุ่นล่าสุดนับจาก commit ของรุ่นล่าสุด ไม่นับจากวันที่ รุ่นก่อนหน้าที่ออกวันเดียวกันจะได้ไม่ติดมา
  const lastVmIdx = st.points.map((q) => q.vm).lastIndexOf(1);
  // รุ่นล่าสุดเทียบรุ่นก่อน จากการ์ดตัวเลข (BUGS ข้อ 723.9) เริ่มที่ commit ของรุ่นก่อน กราฟเห็นจุดตั้งต้น
  const prevVmIdx = lastVmIdx > 0 ? st.points.map((q) => q.vm).lastIndexOf(1, lastVmIdx - 1) : -1;
  const inLast = (i: number) => i >= Math.max(0, prevVmIdx) && i <= lastVmIdx;
  const sinceVer = lastVmIdx >= 0 ? st.points[lastVmIdx].d.slice(0, 10) : "";
  const span = (k: string): [string, string] | null => {
    if (k === "all") return null;
    if (k === "today") return [lastDay, lastDay];
    if (k === "7d") return [dayBack(6), lastDay];
    if (k === "30d") return [dayBack(29), lastDay];
    if (k === "since") return [sinceVer, lastDay];
    return [k + "-01", k + "-31"];
  };
  const inSpan = (d: string, k: string) => {
    const r = span(k);
    const x = d.slice(0, 10);
    return !r || (x >= r[0] && x <= r[1]);
  };
  // ซูมหรือลากกราฟเองจนช่วงที่เห็นไม่ตรงกับที่ปุ่มตั้งไว้ ปล่อยปุ่มกรองกลับเป็นทั้งหมด (BUGS ข้อ 232.4 พี่กันว่า "พอเราขยายกราฟคืน ปุ่มกรองนี้จะหายไปเองนะ")
  const picked = useRef<{ fresh: boolean; a: number; b: number }>({ fresh: false, a: 0, b: 0 });
  useEffect(() => {
    const p = picked.current;
    if (p.fresh) {
      picked.current = { fresh: false, a: z.a, b: z.b };
      return;
    }
    if (month !== "all" && (Math.abs(z.a - p.a) > 0.01 || Math.abs(z.b - p.b) > 0.01)) setMonth("all");
  }, [z.a, z.b, month]);
  const pickMonth = (m: string) => {
    picked.current = { ...picked.current, fresh: true };
    setMonth(m);
    if (m === "all") {
      z.showRange(0, z.full);
      return;
    }
    const inside = (d: string, i: number) => {
      if (m === "since") return i >= lastVmIdx;
      return m === "last" ? inLast(i) : inSpan(d, m);
    };
    const idx = allDates.flatMap((d, i) => (inside(d, i) ? [i] : []));
    if (idx.length) z.showRange(idx[0], idx[idx.length - 1]);
  };
  /** แถวของตารางที่อยู่ในช่วงที่เลือก */
  const rowsIn = (rows: Row[]) => {
    if (month === "all") return rows;
    if (month === "since") return rows.filter((r) => r.now || (r.i ?? -1) >= lastVmIdx);
    if (month === "last") return rows.filter((r) => !r.now && !r.first && inLast(r.i ?? -1));
    return rows.filter((r) => inSpan(r.date, month));
  };
  return { z, month, months, pickMonth, rowsIn, lastDay, weekDay: dayBack(6), sinceVer };
}
export type LineSpan = ReturnType<typeof useLineSpan>;
