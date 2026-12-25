/* เส้นทั้งเรื่อง (BUGS ข้อ 1112) · บล็อกคือฉากที่จำไว้ กรอบคือช่วงที่เส้นซูมแสดง ลากได้
   กดบล็อกเลือกฉาก กดที่ว่างกรอบย้ายมาตรงนั้น · ฉากซ้อนเวลากันแยกเป็นสองแนว */
import { memo, useMemo, useRef } from "react";
import type { VidTable } from "../../lib/api";
import { barsOf } from "../../lib/scene/bars";
import { clock1 } from "../../lib/scene/scale";
import { firstMs } from "../../lib/watchJob";
import type { WholePg } from "./linePg";
import { nameOf, type LineItem } from "./sceneCalc";
import { useSame } from "./useSame";
import { useSize, useWheel } from "./useStripBox";
import { useViewNow, type View } from "./useView";

/** กรอบแคบกว่านี้ลากไม่โดน */
const WINDOW_MIN = 10;
const windowOf = (view: View, count: number, width: number) => {
  const { a, b } = view.now(),
    wide = Math.max(((b - a) / count) * width, WINDOW_MIN);
  return { wide, left: Math.min(Math.max(((a + b) / 2 / count) * width - wide / 2, 0), Math.max(0, width - wide)) };
};

export default function Overview({ pg }: { pg: WholePg }) {
  const { items, cur, count, view, stage } = pg,
    box = useRef<HTMLDivElement>(null),
    { width } = useSize(box),
    grabRef = useRef<{ x0: number; off: number; moved: boolean } | null>(null),
    pick = useSame((s: LineItem) => pg.open(s));
  // ตารางเฟรมยังไม่มา รู้แต่เวลา
  const share = pg.ready ? stage.frame / count : stage.durMs > 0 ? stage.w.posMs / stage.durMs : 0;
  useWheel(box, view, count);
  const frameAt = (x: number) => ((x - box.current!.getBoundingClientRect().left) / width) * count;

  return (
    <div
      className="sp-over"
      ref={box}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const at = frameAt(e.clientX),
          x = (at / count) * width,
          { left, wide } = windowOf(view, count, width),
          { a, b } = view.now(),
          inside = x >= left && x <= left + wide;
        // จับในกรอบ กรอบไม่กระโดด · จับนอกกรอบ กรอบมาอยู่ตรงเมาส์ เว้นแต่กดบล็อก ซึ่งยังไม่รู้ว่าจะกดหรือลาก
        grabRef.current = { x0: e.clientX, off: inside ? at - (a + b) / 2 : 0, moved: false };
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!inside) view.centre(at);
      }}
      onPointerMove={(e) => {
        const g = grabRef.current;
        if (!g) return;
        if (!e.buttons) return void (grabRef.current = null);
        if (!g.moved && Math.abs(e.clientX - g.x0) < 3) return;
        g.moved = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        view.centre(frameAt(e.clientX) - g.off);
      }}
      onPointerUp={() => {
        // ปุ่มได้เหตุการณ์กดตามหลังทันที ต้องยังรู้ว่าเพิ่งลาก
        setTimeout(() => (grabRef.current = null));
      }}
      onPointerCancel={() => (grabRef.current = null)}
      // เพิ่งลากผ่านบล็อก ไม่นับว่ากดบล็อก
      onClickCapture={(e) => grabRef.current?.moved && e.stopPropagation()}
      data-sp-over
    >
      <Blocks items={items} count={count} width={width} on={cur?.id} table={stage.w.table} onPick={pick} />
      {pg.ready && <Window view={view} count={count} width={width} />}
      {!pg.gone && <span className="sp-ohead" style={{ left: share * width }} />}
    </div>
  );
}

function Window({ view, count, width }: { view: View; count: number; width: number }) {
  useViewNow(view);
  const { left, wide } = windowOf(view, count, width);
  return <span className="sp-window" style={{ left, width: wide }} data-sp-window />;
}

type BlocksProps = {
  items: readonly LineItem[];
  count: number;
  width: number;
  on?: string;
  table: VidTable | null;
  onPick: (s: LineItem) => void;
};
/** ฉากห้าร้อยบล็อกวาดใหม่เฉพาะตอนรายการหรือฉากที่เลือกเปลี่ยน */
const Blocks = memo(function Blocks({ items, count, width, on, table, onPick }: BlocksProps) {
  const bars = useMemo(
      () =>
        barsOf(
          items.map((s) => ({ id: s.id, from: s.frames[0], to: s.frames[1] + 1 })),
          count,
          width,
        ),
      [items, count, width],
    ),
    byId = useMemo(() => new Map(items.map((s) => [s.id, s])), [items]);
  return (
    <div className={"sp-blocks" + (bars.some((x) => x.lane) ? " split" : "")}>
      {bars.map((x) => {
        const s = byId.get(x.id)!,
          from = clock1(firstMs(table, s.from)),
          words = `${nameOf(s, from)} ${from} ถึง ${clock1(firstMs(table, s.to))}`;
        return (
          <button
            key={x.id}
            type="button"
            className={"sp-block" + (x.id === on ? " on" : "")}
            style={{ marginLeft: x.left, width: x.width, ...(s.tint && { background: s.tint }) }}
            title={words}
            aria-label={words}
            aria-pressed={x.id === on}
            onClick={() => onPick(s)}
            data-lane={x.lane}
            data-sp-block={x.id}
          />
        );
      })}
    </div>
  );
});
