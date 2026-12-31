/* ตารางของหน้าต่างดึงข้อมูลจากรหัส วาดเฉพาะแถวใกล้จอ เลื่อนตามเรื่องที่กำลังดึง (แถวอยู่ JavBatchRow.tsx)
   เดิมวาดครบทุกแถว คลัง 1,833 เรื่องได้เก้าหมื่นชิ้น เปิดแล้วจอค้างสิบวินาที ดึงและบันทึกแต่ละเรื่องก็วาดใหม่ทั้งตาราง (BUGS ข้อ 1421 1424) */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { holdRow, nearHeight, useNearRows } from "../../lib/nearRows";
import { kb } from "../../lib/popup";
import { BatchRow, Cbx, type RowActs } from "./JavBatchRow";
import { RowsWait } from "./JavBatchWait";
import { flipAll, flipTo, within } from "./javBatchCalc";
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

/** เลขแถวที่ขึ้นจอ ไม่ได้ค้นอยู่คือทุกแถว */
const useSeen = (shown: number[] | null, count: number) =>
  useMemo(() => shown ?? Array.from({ length: count }, (_, i) => i), [shown, count]);

export function BatchTable(
  p: Omit<RowActs, "onPick"> & {
    rows: Row[];
    /** ดึงหรือบันทึกอยู่ ช่องบนหัวตารางกดไม่ได้ */
    locked: boolean;
    /** เลขแถวที่ตรงกับคำค้น ว่างคือไม่ได้ค้นอยู่ */
    shown: number[] | null;
    /** จำนวนเรื่องที่กำลังแกะรหัส ตารางยังไม่มีแถว */
    waiting: number;
    /** แถวที่กำลังดึงตอนดึงหลายเรื่อง */
    at: number | null;
    /** แถวที่ให้เลื่อนไปหาตอนนี้ */
    jump: { i: number } | null;
  },
) {
  const { rows, setRows } = p,
    // แถวบนจอเป็นแถวไหนของตารางเต็ม
    seen = useSeen(p.shown, rows.length),
    where = (i: number | null | undefined) => {
      const k = i == null ? -1 : seen.indexOf(i);
      return k < 0 ? null : k;
    },
    table = useRef<HTMLTableElement>(null),
    last = useRef<number | null>(null),
    [a, b] = useNearRows(table, seen.length, Math.ceil(window.innerHeight / ROW_H) + 1, bodyRows);
  useLayoutEffect(() => {
    if (table.current) nearHeight(table.current, bodyRows(table.current));
  }, [seen.length]);
  useFollow(table, where(p.at));
  // jump เปลี่ยนเมื่อกดเลือกเท่านั้น พิมพ์ค้นทีหลังไม่ต้องเลื่อนซ้ำ
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (p.jump ? showRow(table.current, where(p.jump.i) ?? -1) : undefined), [p.jump]);
  const picked = seen.filter((i) => rows[i]?.checked).length,
    all = picked > 0 && picked === seen.length,
    some = !all && picked > 0;
  const onPick = (i: number, range: boolean) => {
    const from = range ? where(last.current) : null,
      at = where(i);
    last.current = i;
    if (at !== null) setRows((prev) => within(prev, seen, (l) => flipTo(l, at, from)));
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
                // กดโดนตอนดึงอยู่ ที่เลือกไว้หายหมด เรื่องที่ได้แล้วไม่ถูกบันทึก (BUGS ข้อ 1454)
                aria-disabled={p.locked || undefined}
                aria-checked={all ? true : some ? "mixed" : false}
                aria-label="เลือกทุกเรื่อง"
                title={
                  p.locked
                    ? "กำลังทำงาน หยุดชั่วคราวหรือรอให้เสร็จก่อน"
                    : all || some
                      ? "เอาออกจากที่เลือกทุกเรื่อง"
                      : "เลือกทุกเรื่องที่ยังไม่มีข้อมูล"
                }
                {...kb(() => !p.locked && setRows((prev) => within(prev, seen, flipAll)))}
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
          {seen.map((i, k) => {
            const r = rows[i];
            return r && <BatchRow key={r.movie.id} i={i} near={k >= a && k < b ? { r, acts } : null} />;
          })}
        </tbody>
      </table>
    </div>
  );
}
