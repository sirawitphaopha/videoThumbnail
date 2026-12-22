/* ตารางตัวอักษรของหน้าพจนานุกรมคันจิ วาดเฉพาะแถวใกล้จอ หมื่นสามพันตัวเลื่อนได้ลื่น (BUGS ข้อ 1037) */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNearRows } from "../../../lib/nearRows";

const CELL = 68;
export type Cell = { char: string; note: string; heat: number };

export default function KanjiGrid(p: { cells: Cell[]; cur: string; pick: (c: string) => void }) {
  const { cells } = p;
  const root = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(12);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      const n = Math.max(4, Math.floor(el.clientWidth / CELL));
      if (!el.clientWidth) return;
      el.style.setProperty("--cols", String(n));
      setCols(n);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rows = Math.ceil(cells.length / cols);
  const [from, to] = useNearRows(root, rows, 14, (el) => el.children, cols);
  // เปลี่ยนตัวกรองหรือคำค้น เริ่มดูจากแถวแรก
  useEffect(() => {
    root.current?.parentElement?.scrollTo(0, 0);
  }, [cells]);

  const step = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = cells.findIndex((x) => x.char === p.cur);
    const at = Math.min(cells.length - 1, Math.max(0, i + d));
    const next = cells[at];
    if (!next) return;
    p.pick(next.char);
    root.current?.children[Math.floor(at / cols)]?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="kj-wrap">
      <div
        ref={root}
        className="kj-grid"
        role="listbox"
        aria-label="ตัวอักษร"
        tabIndex={0}
        onKeyDown={step}
        data-kj-grid={cells.length}
      >
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="kj-row">
            {r >= from &&
              r < to &&
              cells.slice(r * cols, (r + 1) * cols).map((x) => (
                <button
                  key={x.char}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={x.char === p.cur}
                  className={`kj-cell h${x.heat}` + (x.char === p.cur ? " on" : "")}
                  onClick={() => p.pick(x.char)}
                  data-kj={x.char}
                >
                  <b lang="ja">{x.char}</b>
                  <small>{x.note}</small>
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
