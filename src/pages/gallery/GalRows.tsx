/* แถวของช่องภาพในคลังภาพ วาดเฉพาะก้อนใกล้จอ ห้าพันภาพก็ลื่น (lib/nearRows.ts BUGS ข้อ 1113)
   ทุกก้อนไหลตามปกติ ก้อนไกลเป็นกล่องเปล่าสูงเท่าของจริง (galleryChunks.ts) */
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { nearMoved, scrollerOf, useNearRows } from "../../lib/nearRows";
import GalCell, { type CellEv } from "./GalCell";
import type { GalGroup } from "./galleryCalc";
import { chunkHeight, chunksOf, colsOf, lineTop, type Chunk } from "./galleryChunks";
import { GroupHead } from "./GalleryParts";
import { useGalFlash } from "./useGalFlash";

/** ความกว้างของรายการ วัดก่อนจอวาด · หน้าซ่อนอยู่วัดได้ศูนย์ ใช้ค่าเดิม */
function useWidth(root: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(1000);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => setWidth((was) => el.getBoundingClientRect().width || was);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [root]);
  return width;
}

const chunkEls = (root: HTMLElement) => root.children as HTMLCollectionOf<HTMLElement>;

type RowsProps = {
  groups: GalGroup[];
  /** มีหัวกลุ่มไหม · เลือกเรื่องเดียว ชื่อเรื่องอยู่หัวหน้าแล้ว ไม่ขึ้นซ้ำ (ตามมอคอัป) */
  heads: boolean;
  withName: boolean;
  /** เปลี่ยนเมื่อเลือกดูอย่างอื่น เริ่มที่บนสุดใหม่ */
  view: string;
  /** ชิ้นที่ให้เลื่อนไปหาแล้วกะพริบบอก */
  flash: string | null;
  onFlashed: () => void;
  ev: CellEv;
};
export default memo(function GalRows({ groups, heads, withName, view, flash, onFlashed, ev }: RowsProps) {
  const root = useRef<HTMLDivElement>(null),
    width = useWidth(root),
    per = colsOf(width),
    chunks = useMemo(() => chunksOf(groups, per, heads), [groups, per, heads]),
    [a, b] = useNearRows(root, chunks.length, 3, chunkEls, per);

  const seen = useRef(view);
  useLayoutEffect(() => {
    const box = root.current && scrollerOf(root.current);
    if (seen.current === view || !box) return;
    seen.current = view;
    scrollQuiet(box, 0);
    nearMoved(box, true);
  }, [view]);

  const goal = flash ? chunks.findIndex((c) => c.lines.some((l) => l.items.some((it) => it.key === flash))) : -1,
    line = goal < 0 ? 0 : chunks[goal].lines.findIndex((l) => l.items.some((it) => it.key === flash));
  // ต้องอยู่หลังตัวเลื่อนกลับบนสุด เปิดจากหน้าอื่นมาเรื่องที่ไม่ได้เลือกอยู่ เปลี่ยนเรื่องกับเลื่อนไปหาภาพในรอบเดียวกัน
  useGalFlash(root, chunkEls, goal, goal < 0 ? 0 : lineTop(chunks[goal], line, width, per), onFlashed);

  return (
    <div ref={root} className="galrows" style={{ "--cols": per } as CSSProperties}>
      {chunks.map((c, i) => {
        const near = i >= a && i < b;
        return (
          <ChunkBox
            key={c.key}
            c={c}
            far={near ? null : chunkHeight(c, width, per)}
            withName={withName}
            flash={i === goal ? flash : null}
            ev={ev}
          />
        );
      })}
    </div>
  );
});

/** far ความสูงที่จองไว้ตอนไกลจอ อยู่ใกล้จอเป็น null */
type ChunkProps = { c: Chunk; far: number | null; withName: boolean; flash: string | null; ev: CellEv };
/** ไกลหรือใกล้ใช้กล่องเดิม ตัวเลื่อนไปหาภาพ (holdRow) เกาะกล่องนี้อยู่ */
const ChunkBox = memo(function ChunkBox({ c, far, withName, flash, ev }: ChunkProps) {
  const look = "galgroup" + (c.rule ? " rule" : c.first ? "" : " more");
  if (far !== null) return <section className={look} style={{ height: far }} data-far />;
  return (
    <section className={look} data-gal-group={c.head ? c.g.key : undefined}>
      {c.head && <GroupHead g={c.g} onGrabPage={ev.onGrabPage} />}
      {c.lines.map(({ items }) => (
        <div key={items[0].key} className="galline">
          {items.map((it) => (
            <GalCell key={it.key} it={it} withName={withName} flash={it.key === flash} ev={ev} />
          ))}
        </div>
      ))}
    </section>
  );
});
