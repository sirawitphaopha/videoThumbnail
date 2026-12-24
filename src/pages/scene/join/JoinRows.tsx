/* รายการฉากที่จะรวม ลากหรือกดลูกศรสลับลำดับ ลากชิดขอบแล้วเลื่อนเอง (BUGS ข้อ 1112) · ตัวลากใช้ของคิว encode */
import { useLayoutEffect, useRef } from "react";
import { scrollQuiet } from "../../../components/ovbar/ovCalc";
import type { SavedScene } from "../../../lib/api";
import { moved } from "../../../lib/scene/joinCalc";
import { useRowDrag } from "../../encode/useRowDrag";
import JoinItem from "./JoinItem";
import type { JoinPg } from "./useJoin";

export default function JoinRows({ jp }: { jp: JoinPg }) {
  const { join, row, pg } = jp,
    { scenes, ids } = join,
    rows = useRef<HTMLDivElement>(null),
    /** แถวที่เพิ่งย้ายด้วยแป้นพิมพ์ ย้ายแล้วโฟกัสหลุด ต้องคืนให้กดซ้ำได้ */
    held = useRef<string | null>(null),
    { drag, grab, nudge } = useRowDrag(rows, ids, (id, to) => join.edit({ ids: moved(ids, id, to) }));
  useLayoutEffect(() => {
    if (!held.current) return;
    rows.current
      ?.querySelector<HTMLElement>(`[data-sc-join-row="${CSS.escape(held.current)}"] [data-sc-grip]`)
      ?.focus();
    held.current = null;
  }, [ids]);
  // เล่นไปถึงฉากไหน หรือเพิ่งรู้ว่าฉากไหนต่อไม่ได้ ฉากนั้นอยู่นอกกรอบเลื่อนให้เห็นเลย
  const odd = jp.odd[0]?.id ?? null,
    look = (id: string | null) => {
      const box = rows.current?.parentElement,
        at = id && rows.current?.querySelector(`[data-sc-join-row="${CSS.escape(id)}"]`);
      if (!box || !at) return;
      const r = at.getBoundingClientRect(),
        c = box.getBoundingClientRect(),
        by = r.top < c.top ? r.top - c.top - 6 : r.bottom > c.bottom ? r.bottom - c.bottom + 6 : 0;
      if (by) scrollQuiet(box, box.scrollTop + by);
    };
  useLayoutEffect(() => look(row.now), [row.now]);
  useLayoutEffect(() => look(odd), [odd]);
  const pick = (s: SavedScene) => {
    if (row.now) row.play(s);
    else if (s.file.path === pg.subject?.path) pg.open(s);
    else pg.go(s);
  };
  return (
    <div className="sj-list" data-sc-rows>
      <div ref={rows} className={drag ? "dragging" : ""}>
        {scenes.map((s, i) => (
          <JoinItem
            key={s.id}
            jp={jp}
            s={s}
            i={i}
            drag={drag}
            onGrab={grab}
            onNudge={(id, e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") held.current = id;
              nudge(id, e);
            }}
            onPick={pick}
          />
        ))}
      </div>
    </div>
  );
}
