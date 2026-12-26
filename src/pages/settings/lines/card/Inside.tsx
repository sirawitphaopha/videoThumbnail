/* ข้างในไฟล์มีโค้ด ความเห็น และบรรทัดว่างอย่างละเท่าไหร่ ชี้แล้วบอกเปอร์เซ็นต์ กดแล้วเปิดอ่านเฉพาะส่วนนั้น (BUGS ข้อ 1225.7) */
import { useState } from "react";
import { fmt } from "../lineCalc";
import type { Card, Only } from "./cardData";

const PARTS = [
  { k: "code", name: "โค้ด", only: "code" },
  { k: "note", name: "ความเห็น", only: "note" },
  { k: "blank", name: "บรรทัดว่าง", only: "" },
] as const;

/** onPick เปิดโค้ดที่กรองเฉพาะส่วนนั้น บรรทัดว่างไม่มีอะไรให้ดู */
export default function Inside({ c, onPick }: { c: Card; onPick: (k: Only) => void }) {
  const [on, setOn] = useState(-1);
  const sum = c.inside?.reduce((a, b) => a + b, 0) ?? 0;
  if (!c.inside || !sum) return <p className="fc-none">ไฟล์ชนิดนี้ไม่ได้แยกนับ</p>;
  const parts = PARTS.map((p, i) => {
      const n = c.inside?.[i] ?? 0;
      return { ...p, n, only: c.open && n ? p.only : ("" as Only), share: (n / sum) * 100 };
    }),
    now = parts[on];
  /** ชี้ กด หรือเลื่อนแป้นมาที่ส่วนไหน ส่วนนั้นเด่น */
  const act = (i: number, only: Only) => ({
    onPointerEnter: () => setOn(i),
    onFocus: () => setOn(i),
    onClick: () => only && onPick(only),
    className: on === i ? "on" : undefined,
    "aria-disabled": !only,
  });
  return (
    <div className={"fc-inside" + (now ? " pick" : "")} onPointerLeave={() => setOn(-1)} onBlur={() => setOn(-1)}>
      <div className="fc-insidebar" key={c.p}>
        {parts.map(
          (p, i) =>
            p.n > 0 && (
              <button
                key={p.k}
                type="button"
                aria-label={`${p.name} ${fmt(p.n)} บรรทัด`}
                {...act(i, p.only)}
                style={{ flexGrow: p.n }}
              >
                <i className={`p-${p.k}`} />
              </button>
            ),
        )}
        {now && (
          <span className="fc-bubble fc-onbar" data-fc-bubble>
            {now.name} <b>{fmt(now.n)} บรรทัด</b> {now.share.toFixed(now.share < 10 ? 1 : 0)}%
          </span>
        )}
      </div>
      <div className="fc-insidekey">
        {parts.map((p, i) => (
          <button
            key={p.k}
            type="button"
            title={p.only ? `ดูเฉพาะ${p.name}` : undefined}
            {...act(i, p.only)}
            data-fc-only={p.k}
          >
            <i className={`p-${p.k}`} />
            {p.name} {fmt(p.n)}
          </button>
        ))}
      </div>
    </div>
  );
}
