/* แผงขวาของหน้าฉาก รายชื่อฉากกับรายละเอียดของฉากที่เลือก (BUGS ข้อ 1112) */
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { IbMerge, IbRange, IbUndo, IcClose, IcRefresh } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import InfoTip from "../../components/InfoTip";
import type { SavedScene, VidTable } from "../../lib/api";
import { nearMoved, useNearRows } from "../../lib/nearRows";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { clock1, longText } from "../../lib/scene/scale";
import { NOT_YET, SCENE_READY } from "../../lib/scene/ready";
import { tip } from "../../lib/tips";
import { firstMs } from "../../lib/watchJob";
import SceneDetail from "./SceneDetail";
import SceneRow from "./SceneRow";
import { RowSkeleton } from "./SceneSkeleton";
import { useSame } from "./useSame";
import type { ScenePg } from "./useScenePage";

export default function ScenePanel({ pg }: { pg: ScenePg }) {
  const { items, set, cur } = pg,
    waiting = !set.items && !set.failed && !set.broken,
    open = useSame((s: SavedScene) => pg.open(s)),
    tick = useSame((s: SavedScene) => pg.tick(s.id));
  return (
    <aside className="sp-panel" data-sp-panel>
      <div className="sp-phead">
        <b>
          <IcScene size={16} />
          ฉากในเรื่องนี้ <span data-sp-total>{set.items ? `${items.length.toLocaleString("en-US")} ฉาก` : ""}</span>
        </b>
        <InfoTip title="ฉากในเรื่องนี้" tip={tip("scene.LIST")} />
      </div>
      {set.broken || set.failed ? (
        <Trouble broken={set.broken} failed={set.failed} onAgain={() => void set.reload()} />
      ) : waiting ? (
        <RowSkeleton />
      ) : items.length ? (
        <List items={items} on={cur?.id} ticked={pg.ticked} table={pg.stage.w.table} onPick={open} onTick={tick} />
      ) : (
        <div className="sp-none" data-sp-none>
          <IcScene size={26} />
          <b>เรื่องนี้ยังไม่มีฉากที่จำไว้</b>
          <span>เล่นไปถึงจุดที่ชอบแล้วกดเริ่มฉาก</span>
          <span>ถึงตอนท้ายกดจบฉาก แล้วกดจำเป็นฉากใหม่</span>
        </div>
      )}
      {cur && <SceneDetail key={cur.id} pg={pg} s={cur} />}
      {pg.draft && <DraftNote pg={pg} />}
      {!!items.length && <JoinRow pg={pg} />}
      <Removed pg={pg} />
    </aside>
  );
}

/** อ่านรายการไม่ได้ ต่างจากยังไม่มีฉาก */
export function Trouble({ broken, failed, onAgain }: { broken: string | null; failed: unknown; onAgain: () => void }) {
  return (
    <div className="sp-none bad" data-sp-broken>
      <IcScene size={26} />
      <b>{broken ? "เปิดรายการฉากที่จำไว้ไม่ได้" : "ถามรายการฉากไม่สำเร็จ"}</b>
      <span>{broken ?? String(failed)}</span>
      {broken && <span>โปรแกรมไม่ได้เขียนทับไฟล์เดิม ฉากที่เคยจำไว้ยังอยู่ในไฟล์นั้น</span>}
      <button type="button" className="btn btn-ghost btn-sm" onClick={onAgain} data-sp-again>
        <IcRefresh size={14} />
        ลองอ่านอีกครั้ง
      </button>
    </div>
  );
}

type ListProps = {
  items: SavedScene[];
  on?: string;
  ticked: string[];
  table: VidTable | null;
  onPick: (s: SavedScene) => void;
  onTick: (s: SavedScene) => void;
};
/** เล่นหนังหรือลากอยู่ รายชื่อไม่ถูกวาดใหม่ */
const List = memo(function List({ items, on, ticked, table, onPick, onTick }: ListProps) {
  const root = useRef<HTMLDivElement>(null),
    [a, b] = useNearRows(root, items.length, 16, (r) => r.children),
    // แถวไกลจอใช้ชิ้นเดิมทุกรอบ React ข้ามให้ เลื่อนเร็ว ๆ แล้วไม่สร้างใหม่ห้าร้อยแถว
    far = useMemo(() => items.map((s) => <div key={s.id} className="sp-item" data-far />), [items]),
    at = items.findIndex((s) => s.id === on);
  // เลือกจากเส้นเวลา หรือลบแล้วไปฉากถัดไป แถวต้องอยู่ในจอ
  useLayoutEffect(() => {
    const box = root.current?.parentElement,
      row = root.current?.children[at];
    if (!box || !row) return;
    const r = row.getBoundingClientRect(),
      c = box.getBoundingClientRect(),
      by = r.top < c.top ? r.top - c.top - 6 : r.bottom > c.bottom ? r.bottom - c.bottom + 6 : 0;
    if (!by) return;
    scrollQuiet(box, box.scrollTop + by);
    nearMoved(box, true);
  }, [at, on]);
  return (
    <div className="sp-list" data-sp-list>
      <div ref={root}>
        {items.map((s, i) =>
          i >= a && i < b ? (
            <SceneRow
              key={s.id}
              s={s}
              on={s.id === on}
              no={ticked.indexOf(s.id) + 1}
              table={table}
              onPick={onPick}
              onTick={onTick}
            />
          ) : (
            far[i]
          ),
        )}
      </div>
    </div>
  );
});

/** ช่วงใหม่ที่ยังไม่ได้จำ ไม่มีรายละเอียดให้แก้ บอกว่าต้องทำอะไรต่อ */
function DraftNote({ pg }: { pg: ScenePg }) {
  return (
    <div className="sp-draft" data-sp-draft>
      <IbRange size={16} />
      <span>
        <b>ช่วงใหม่ยังไม่ได้จำ</b>
        ปรับปลายสองข้างแล้วกดจำเป็นฉากใหม่
      </span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={pg.clear} data-sp-clear>
        <IcClose size={12} />
        ทิ้งช่วงนี้
      </button>
    </div>
  );
}

/** เลือกหลายฉากไว้รวมเป็นไฟล์เดียว */
function JoinRow({ pg }: { pg: ScenePg }) {
  const { items, ticked } = pg,
    list = items.filter((s) => ticked.includes(s.id)),
    ms = list.reduce((sum, s) => sum + (s.to - s.from) * 1000, 0),
    frames = list.reduce((sum, s) => sum + s.frames[1] - s.frames[0] + 1, 0),
    why = SCENE_READY.join ? (list.length < 2 ? "เลือกอย่างน้อย 2 ฉากก่อน" : null) : NOT_YET;
  return (
    <div className="sp-join">
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-ghost sp-off" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "เรียงลำดับและเลือกวิธีรวม"}
        data-sp-join
      >
        <IbMerge size={15} />
        {list.length > 1 ? `รวม ${list.length} ฉาก ยาว ${longText(frames, ms)}` : "เลือก 2 ฉากขึ้นไปเพื่อรวมไฟล์"}
      </button>
    </div>
  );
}

/** ลบแล้วเลิกทำได้ตรงนั้น ขึ้นทับหัวรายชื่อ แผงไม่ขยับ */
function Removed({ pg }: { pg: ScenePg }) {
  const { removed, set, stage } = pg;
  if (!removed) return null;
  return (
    <div className="sp-removed" key={removed.id} role="status" data-sp-removed>
      <span>ลบฉากที่ {clock1(firstMs(stage.w.table, removed.from))} แล้ว</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void set.undo()}>
        <IbUndo size={14} />
        เลิกทำ
      </button>
    </div>
  );
}
