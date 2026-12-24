/* รายการประโยคที่ค้นเจอ วาดเฉพาะแถวใกล้จอ (BUGS ข้อ 1112) · รอนานขึ้นโครงจางรูปแถวจริง */
import { memo, useLayoutEffect, useRef, type ReactNode } from "react";
import { scrollQuiet } from "../../../components/ovbar/ovCalc";
import type { LineHit, VidTable } from "../../../lib/api";
import { nearHeight, nearMoved, useNearRows } from "../../../lib/nearRows";
import { lineKey } from "../../../lib/scene/lineCalc";
import { firstMs } from "../../../lib/watchJob";
import LineRow from "./LineRow";
import type { SceneIds } from "./useKeptLines";

type RowsProps = {
  hits: LineHit[];
  /** คำถามที่ได้แถวชุดนี้ */
  ask: string;
  late: boolean;
  /** เห็นไม่ครบ เห็นกี่ประโยค 0 คือครบ */
  more: number;
  film: boolean;
  /** ตารางเฟรมของเรื่องที่เปิดอยู่ (here) เวลาบนจอจึงนับจากเฟรมแรกแบบเดียวกับที่อื่นในหน้า */
  table: VidTable | null;
  here: string | null;
  now: number;
  lost: Set<string>;
  kept: SceneIds;
  /** กำลังตั้งเป็นฉากอยู่ */
  busy: readonly string[];
  onGo: (h: LineHit) => void;
  onKeep: (h: LineHit) => void;
  below: ReactNode;
};
export default memo(function LineRows(p: RowsProps) {
  const { hits, table, here } = p,
    root = useRef<HTMLDivElement>(null),
    [a, b] = useNearRows(root, hits.length, 16, (r) => r.children);
  useLayoutEffect(() => nearHeight(root.current, root.current?.children));
  // ผลของคำใหม่เริ่มดูจากบนสุด · คำเดิมที่ถามซ้ำเพราะเพิ่งอ่านซับเพิ่ม อยู่ตรงที่ดูอยู่
  useLayoutEffect(() => {
    const box = root.current?.parentElement;
    if (!box?.scrollTop) return;
    scrollQuiet(box, 0);
    nearMoved(box, true);
  }, [p.ask]);
  return (
    <div className="sf-scroll" data-sf-rows>
      {p.late ? (
        <Waiting />
      ) : (
        <div ref={root}>
          {hits.map((h, i) => {
            const key = lineKey(h);
            return i >= a && i < b ? (
              <LineRow
                key={key}
                h={h}
                i={i}
                ms={firstMs(h.path === here ? table : null, h.from)}
                on={i === p.now}
                film={p.film}
                lost={p.lost.has(h.path)}
                kept={p.busy.includes(key) ? "busy" : p.kept[key] ? "yes" : "no"}
                onGo={p.onGo}
                onKeep={p.onKeep}
              />
            ) : (
              <div key={key} className="sf-hit" data-far />
            );
          })}
        </div>
      )}
      {p.more > 0 && <p className="sf-more">เห็น {p.more}&nbsp;ประโยคแรก พิมพ์คำให้ยาวขึ้นเพื่อหาต่อ</p>}
      {p.below}
    </div>
  );
});

const WIDE = [74, 52, 88, 61, 79];
const Waiting = () => (
  <div aria-label="กำลังค้น" data-sf-wait>
    {WIDE.map((w) => (
      <div key={w} className="sf-hit">
        <div className="sf-top">
          <span className="skel" style={{ width: 46, height: 11 }} />
          <span className="skel" style={{ width: 40, height: 11 }} />
        </div>
        <span className="skel" style={{ width: `${w}%`, height: 12 }} />
      </div>
    ))}
  </div>
);
