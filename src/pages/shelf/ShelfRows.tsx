/* แถวของการ์ดบนชั้น วาดเฉพาะแถวใกล้จอ จองความสูงแถวไกล หัวข้อวัน · แยกจาก bookParts.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import type { Movie } from "../../lib/api";
import { scrollerOf, useNearRows } from "../../lib/nearRows";
import { useReveal } from "../../lib/reveal";
import KeepRow from "./KeepRow";

/** หัวข้อวันบนชั้น (lib/shelfDays.ts) */
export type DayHead = { day: string; label: string; count: number };

/** ท้ายแถวทุกแถว เรียงจากบนลงล่าง ขอบล่างของมันคือขอบล่างของแถว */
const rowEnds = (root: HTMLElement) => root.querySelectorAll<HTMLElement>(":scope > [data-rowend]");

/** ความสูงหัวข้อวัน ต้องตรงกับ --day-h ใน shelf.css (BUGS ข้อ 1024) */
const DAY_H = 48;
/** วัดความสูงของแถวที่เห็น รวมระยะห่างใต้แถว · each ได้ทีละแถว กุญแจคือการ์ดใบแรกของแถว · คืนค่าเฉลี่ยไม่รวมหัวข้อวัน ยังไม่มีแถวไหนขึ้นจอคืนศูนย์ */
function measureRows(root: HTMLElement | null, each?: (first: string, height: number) => void): number {
  if (!root?.clientWidth) return 0;
  let top = root.getBoundingClientRect().top,
    sum = 0,
    n = 0;
  for (const e of rowEnds(root)) {
    const { bottom } = e.getBoundingClientRect();
    // แถวที่เตรียมไว้แต่เบราว์เซอร์ยังไม่วาด สูงโดยประมาณ ไม่จด
    if (
      !e.hasAttribute("data-far") &&
      e.previousElementSibling?.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })
    ) {
      each?.(e.dataset.rowend ?? "", bottom - top);
      sum += bottom - top - (e.hasAttribute("data-day") ? DAY_H : 0);
      n++;
    }
    top = bottom;
  }
  return n && sum / n;
}

/** การ์ดบนชั้น วาดเฉพาะแถวที่เห็นกับแถวใกล้จอ และแถวของเรื่องที่เลือก (BUGS ข้อ 715.6)
    การ์ดทุกใบเป็นลูกของชั้นตรง ๆ จบแถวด้วยตัวปิดแถว · เดิมการ์ดอยู่ในกล่องแถว จำนวนต่อแถวเปลี่ยน (เปิดปิดแผงขวา) การ์ดย้ายกล่อง
    React ทิ้งแล้วสร้างใหม่ร้อยกว่าใบ ปิดแผงทีค้างเกินครึ่งวินาที ตอนนี้ใบเดิมแค่เลื่อนที่ (BUGS ข้อ 1012.3)
    แถวไกลจอไม่มีการ์ด มีแต่ตัวปิดแถวที่สูงเท่าแถวจริง แถบเลื่อนจึงยาวใกล้จริงตั้งแต่แรก · draw ได้ลำดับของการ์ดในชั้น
    per จำนวนการ์ดเต็มแถว · days หัวข้อวันเหนือแถว ใส่เฉพาะแถวแรกของวัน · wave เลขเปลี่ยน ปกบนจอลอยขึ้นใหม่ไล่จากบนลงล่าง */
export function ShelfRows({
  root,
  rows,
  per,
  days,
  wave,
  selId,
  rowH,
  draw,
}: {
  root: RefObject<HTMLDivElement | null>;
  rows: (Movie | null)[][];
  per: number;
  days?: (DayHead | undefined)[];
  wave?: number;
  selId: string | null;
  rowH: number;
  draw: (m: Movie | null, at: number) => ReactNode;
}) {
  // เรื่องที่เพิ่งเลิกเลือกยังวาดไว้ ตัวรักษาระดับ (useKeepSel.ts) ต้องหาเจอตอนแผงขวาปิดแล้วชั้นจัดแถวใหม่
  const [last, setLast] = useState(selId);
  if (selId && selId !== last) setLast(selId);
  const hold = selId ?? last;
  // แถวที่เคยวาดแล้วพับเก็บ สูงเท่าของจริงที่วัดไว้ ของข้างล่างไม่ขยับ (BUGS ข้อ 1023) · ขนาดปกหรือจำนวนต่อแถวเปลี่ยน วัดใหม่หมด
  const shape = `${per} ${Math.round(rowH)}`,
    known = useMemo(() => new Map<string, number>(), [shape]); // eslint-disable-line react-hooks/exhaustive-deps
  // ค่าเฉลี่ยให้แถวที่ยังไม่เคยวัดใช้ ตั้งครั้งเดียวต่อขนาดปก ตั้งบ่อยแล้วแถบเลื่อนยืดหด
  const guessed = useRef("");
  const guess = (height: number) => {
    if (!height || guessed.current === shape) return;
    guessed.current = shape;
    const el = root.current,
      sc = el && scrollerOf(el);
    if (!sc) return;
    // แถวข้างบนสูงขึ้นหรือเตี้ยลงพร้อมกันหลายสิบแถว เลื่อนตามให้ของที่เห็นอยู่ที่เดิม
    const mark = el.querySelector(":scope > .book") ?? el,
      was = mark.getBoundingClientRect().top;
    el.style.setProperty("--shelf-rowh", height.toFixed(1) + "px");
    const moved = mark.getBoundingClientRect().top - was;
    if (Math.abs(moved) > 1) scrollQuiet(sc, sc.scrollTop + moved);
  };
  // ต้องอยู่ก่อน useNearRows แถวไกลได้ความสูงใหม่แล้วค่อยหาว่าแถวไหนอยู่บนจอ
  useLayoutEffect(() => {
    guess(measureRows(root.current));
  }, [root, shape]); // eslint-disable-line react-hooks/exhaustive-deps
  // จดหลังจอขึ้นหนึ่งเฟรม ป้ายใต้ปกย่อให้พอสองบรรทัดเสร็จแล้ว จดก่อนนั้นได้แถวสูงเกินจริง
  // เปิดหน้าครั้งแรกยังไม่มีการ์ดขึ้นจอให้วัด ค่าเฉลี่ยได้จากรอบนี้
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      guess(measureRows(root.current, (first, height) => known.set(first, height))),
    );
    return () => cancelAnimationFrame(id);
  });
  const [a, b] = useNearRows(root, rows.length, Math.ceil(window.innerHeight / rowH) + 1, rowEnds, per);
  // ต้องอยู่หลัง useNearRows แถวที่เพิ่งวาดเพิ่มจึงถูกซ่อนรอในรอบเดียวกัน
  useReveal(root, wave);
  // ลำดับของการ์ดใบแรกในแต่ละแถว
  let next = 0;
  const starts = rows.map((row) => (next += row.length) - row.length);
  // รายการเดียวชั้นเดียว ซ้อนเป็นรายการละแถวไม่ได้ React จับคู่ใบเดิมข้ามรายการไม่เป็น
  const cells = rows.flatMap((row, i) => {
    const near = (i >= a && i < b) || row.some((m) => m && m.id === hold),
      from = starts[i] ?? 0;
    // กุญแจผูกกับจุดจบแถว แถวจบที่ใบใหม่ได้ตัวปิดแถวใหม่ การ์ดไม่ต้องย้ายที่ในหน้าสักใบ
    const id = row[0]?.id ?? "",
      height = near ? undefined : known.get(id);
    const day = days?.[i];
    const end = (
      <div
        key={`end${i}-${from + row.length}`}
        data-rowend={id}
        data-day={day?.day}
        data-far={near ? undefined : ""}
        style={height ? { height } : undefined}
      />
    );
    if (!near) return [end];
    const cards = [...row.map((m, j) => draw(m, from + j)), end];
    if (!day) return cards;
    return [
      <h3 key={"day" + day.day} className="shelf-day">
        {day.label}
        <span className="small">{day.count} เรื่อง</span>
      </h3>,
      ...cards,
    ];
  });
  return [<KeepRow key="keep" root={root} per={per} sel={hold} />, ...cells];
}
