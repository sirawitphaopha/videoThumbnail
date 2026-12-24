/* ชื่อสีของกราฟหน้าไฟล์ ลอยอยู่ในที่ว่างของกราฟ ไม่กินที่ของกราฟ (BUGS ข้อ 1178 พี่กันสั่ง "ไม่อยากให้ดันกราฟ เราอยากให้กราฟเด่นที่สุด")
   กราฟซ้อนโตไปทางขวา ที่ว่างอยู่ซ้ายบน · กราฟบรรทัดต่อไฟล์สูงช่วงแรก ที่ว่างอยู่ขวาบน
   ชี้ชื่อแล้วกราฟเน้นชนิดนั้น กดแล้วเอาออกหรือใส่กลับ */
import type { ReactNode } from "react";
import LineFilterPop from "../LineFilterPop";
import type { KindRow } from "./fileCalc";
import { KINDS, type View } from "./fileKinds";
import Swatch from "../Swatch";

type Props = {
  rows: KindRow[];
  view: View;
  off: string[];
  side: "left" | "right";
  onFocus: (chart: string | null) => void;
  onToggle: (ids: string[]) => void;
  /** รายการชนิดพร้อมตัวเลข ลอยเหนือกราฟตอนกดปุ่มใต้ชื่อสี */ children: ReactNode;
};

export default function FileLegend({ rows, view, off, side, onFocus, onToggle, children }: Props) {
  // หนึ่งปุ่มต่อหนึ่งชิ้นในกราฟ · มุมนามสกุล ตัวที่มีไม่กี่ไฟล์อยู่ชิ้น อื่น ๆ ด้วยกัน
  const items = KINDS[view]
    .map((k) => ({ ...k, rows: rows.filter((r) => r.chart === k.id && r.plotted) }))
    .filter((k) => k.rows.length)
    .map((k) => ({ ...k, ids: k.rows.map((r) => r.id), n: k.rows.reduce((t, r) => t + r.now[0], 0) }))
    .sort((a, b) => b.n - a.n);
  return (
    <div className={`fst-legend ${side}`} onMouseLeave={() => onFocus(null)}>
      <div className="fst-names" data-files-legend>
        {items.map((k) => {
          const on = k.ids.some((id) => !off.includes(id));
          return (
            <button
              key={k.id}
              type="button"
              className={on ? "" : "off"}
              aria-pressed={on}
              title={on ? `เอา ${k.name} ออกจากกราฟ` : `ใส่ ${k.name} กลับในกราฟ`}
              onMouseEnter={() => onFocus(on ? k.id : null)}
              onClick={() => onToggle(k.ids)}
            >
              <Swatch color={k.rows[0].color} />
              {k.name}
            </button>
          );
        })}
      </div>
      <LineFilterPop label="ดูตัวเลขทุกชนิด" align={side} icon="list">
        {children}
      </LineFilterPop>
    </div>
  );
}
