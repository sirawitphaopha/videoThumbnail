/* ตารางของหน้าต่างดึงข้อมูลจากรหัส วาดเฉพาะแถวใกล้จอ เลื่อนตามเรื่องที่กำลังดึง (แถวอยู่ JavBatchRow.tsx)
   เดิมวาดครบทุกแถว คลัง 1,833 เรื่องได้เก้าหมื่นชิ้น เปิดแล้วจอค้างสิบวินาที ดึงและบันทึกแต่ละเรื่องก็วาดใหม่ทั้งตาราง (BUGS ข้อ 1421 1424) */
import { useEffect, useLayoutEffect, useRef } from "react";
import { holdRow, nearHeight, useNearRows } from "../../lib/nearRows";
import { kb } from "../../lib/popup";
import { BatchRow, Cbx, type RowActs } from "./JavBatchRow";
import { RowsWait } from "./JavBatchWait";
import { flipAll, flipTo } from "./javBatchCalc";
import type { Row } from "./useJavBatch";

/** ความสูงแถวก่อนวัดของจริง ปกสูง 162 กับขอบบนล่าง */
const ROW_H = 179;
const bodyRows = (t: HTMLElement) => t.querySelector("tbody")!.children;

/** เลื่อนให้แถวที่ i อยู่ใต้หัวตาราง เห็นเต็มแถวอยู่แล้วไม่ขยับ · คืนตัวเลิกตาม */
function showRow(table: HTMLTableElement | null, i: number) {
  const row = table?.tBodies[0].rows[i],
    box = table?.parentElement;
  if (!row || !box) return;
  const head = table.tHead!.offsetHeight,
    b = box.getBoundingClientRect(),
    r = row.getBoundingClientRect();
  if (r.top >= b.top + head && r.bottom <= b.bottom) return;
  return holdRow(box, row, head);
}

/** ดึงหลายเรื่อง แถวที่กำลังดึงพ้นจอแล้วเลื่อนไปหา · ผู้ใช้เลื่อนเองเมื่อไหร่ รอบนี้เลิกตาม */
function useFollow(table: React.RefObject<HTMLTableElement | null>, at: number | null) {
  const free = useRef(false);
  useEffect(() => {
    const box = table.current?.parentElement;
    if (!box) return;
    const mine = () => (free.current = true);
    const hands = ["wheel", "pointerdown"] as const;
    hands.forEach((h) => box.addEventListener(h, mine, { passive: true }));
    return () => hands.forEach((h) => box.removeEventListener(h, mine));
  }, [table]);
  useEffect(() => {
    if (at === null) free.current = false;
    else if (!free.current) return showRow(table.current, at);
  }, [table, at]);
}

export function BatchTable(
  p: Omit<RowActs, "onPick"> & {
    rows: Row[];
    /** จำนวนเรื่องที่กำลังแกะรหัส ตารางยังไม่มีแถว */
    waiting: number;
    /** แถวที่กำลังดึงตอนดึงหลายเรื่อง */
    at: number | null;
    /** แถวที่ให้เลื่อนไปหาตอนนี้ */
    jump: { i: number } | null;
  },
) {
  const { rows, setRows } = p,
    table = useRef<HTMLTableElement>(null),
    last = useRef<number | null>(null),
    [a, b] = useNearRows(table, rows.length, Math.ceil(window.innerHeight / ROW_H) + 1, bodyRows);
  useLayoutEffect(() => {
    if (table.current) nearHeight(table.current, bodyRows(table.current));
  }, [rows.length]);
  useFollow(table, p.at);
  useEffect(() => (p.jump ? showRow(table.current, p.jump.i) : undefined), [p.jump]);
  const all = rows.length > 0 && rows.every((r) => r.checked),
    some = !all && rows.some((r) => r.checked);
  const onPick = (i: number, range: boolean) => {
    const from = range ? last.current : null;
    last.current = i;
    setRows((prev) => flipTo(prev, i, from));
  };
  const acts = { ...p, onPick };
  return (
    // หน้าต่างกว้างได้ถึง 1,600 สูงเกือบเต็มจอ ตารางกินที่ที่เหลือแล้วเลื่อนในตัว หัวตารางตรึง (BUGS ข้อ 580.4)
    <div className="tblwrap jbatch-wrap" data-jav-batch-wrap>
      {/* ล็อกความกว้างคอลัมน์ ช่องข้อมูลได้ที่มากสุด ชื่อไฟล์ไม่กินที่ (BUGS ข้อ 580.7) */}
      <table className="jbatch-tbl" ref={table}>
        <colgroup>
          <col style={{ width: 44 }} />
          <col style={{ width: "24%" }} />
          <col style={{ width: 168 }} />
          <col />
          <col style={{ width: 266 }} />
          <col style={{ width: 156 }} />
        </colgroup>
        <thead>
          <tr>
            <th>
              <span
                className="chk"
                aria-checked={all ? true : some ? "mixed" : false}
                aria-label="เลือกทุกเรื่อง"
                title={all || some ? "เอาออกจากที่เลือกทุกเรื่อง" : "เลือกทุกเรื่องที่ยังไม่มีข้อมูล"}
                {...kb(() => setRows(flipAll))}
                role="checkbox"
                data-jav-allpick
              >
                <Cbx on={all} some={some} />
              </span>
            </th>
            <th>ไฟล์ต้นทาง</th>
            <th>รหัสที่แกะได้</th>
            <th>ข้อมูลที่จะบันทึก</th>
            <th>ปก</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {p.waiting > 0 && <RowsWait n={p.waiting} />}
          {rows.map((r, i) => (
            <BatchRow key={r.movie.id} i={i} near={i >= a && i < b ? { r, acts } : null} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
