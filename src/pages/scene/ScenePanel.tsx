/* แผงขวาของหน้าฉาก สามแท็บ ฉากกับรายละเอียด ค้นจากบทพูด เล่นตามแท็ก · รวมฉากอยู่ใช้ทั้งแผง (BUGS ข้อ 1112) */
import { lazy, memo, Suspense, useLayoutEffect, useMemo, useRef } from "react";
import { IbMerge, IbRange, IbUncheck, IbUndo, IcClose, IcRefresh } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import type { SavedScene, SceneList, VidTable } from "../../lib/api";
import { nearMoved, useNearRows } from "../../lib/nearRows";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { framesIn } from "../../lib/scene/joinCalc";
import { longText } from "../../lib/scene/scale";
import { labelWords } from "../../lib/tagging/labels";
import { NOT_YET, SCENE_READY } from "../../lib/scene/ready";
import SideTabs from "./find/SideTabs";
import TagPlayer from "./find/TagPlayer";
import SceneLists from "./join/SceneLists";
import SceneDetail from "./SceneDetail";
import type { SceneGo } from "./ScenePage";
import SceneRow from "./SceneRow";
import { RowSkeleton } from "./SceneSkeleton";
import { useSame } from "./useSame";
import type { ScenePg } from "./useScenePage";

/** โหลดตอนเปิดครั้งแรก หน้าฉากจึงไม่ช้าลง */
const JoinPanel = lazy(() => import("./join/JoinPanel"));
const LinesPanel = lazy(() => import("./find/LinesPanel"));
const TagsPanel = lazy(() => import("./find/TagsPanel"));

export default function ScenePanel({ pg, go }: { pg: ScenePg; go: SceneGo }) {
  const { join, tab, tags } = pg;
  return (
    <aside className="sp-panel" data-sp-panel>
      {!join.open && <SideTabs pg={pg} />}
      {tags.run && <TagPlayer tags={tags} run={tags.run} />}
      <Suspense fallback={<RowSkeleton />}>
        {join.open ? (
          <JoinPanel pg={pg} go={go} />
        ) : tab === "lines" ? (
          <LinesPanel pg={pg} go={go} />
        ) : tab === "tags" ? (
          <TagsPanel pg={pg} />
        ) : (
          <Scenes pg={pg} />
        )}
      </Suspense>
      <Removed pg={pg} />
    </aside>
  );
}

/** ฉากในเรื่องนี้กับรายละเอียดของฉากที่เลือก */
function Scenes({ pg }: { pg: ScenePg }) {
  const { items, set, cur, join, side } = pg,
    waiting = !set.items && !set.failed && !set.broken,
    open = useSame((s: SavedScene) => pg.open(s)),
    tick = useSame((s: SavedScene) => join.tick(s.id)),
    openList = useSame((l: SceneList) => pg.openJoin(l)),
    removeList = useSame((l: SceneList) => void pg.removeList(l)),
    { labelsOf, label } = pg.labels,
    /** ฉากที่ยังไม่ได้ตั้งชื่อ เรียกด้วยสิ่งที่ติดไว้ */
    called = new Map(items.map((s) => [s.id, labelWords(labelsOf(s), label)])),
    lists = useMemo(
      () => (SCENE_READY.join ? <SceneLists side={side} onOpen={openList} onRemove={removeList} /> : null),
      [side, openList, removeList],
    );
  return (
    <>
      {set.broken || set.failed ? (
        <Trouble broken={set.broken} failed={set.failed} onAgain={() => void set.reload()} />
      ) : waiting ? (
        <RowSkeleton />
      ) : items.length ? (
        <List
          items={items}
          called={called}
          on={cur?.id}
          ticked={join.ticked}
          table={pg.stage.w.table}
          onPick={open}
          onTick={tick}
          above={lists}
        />
      ) : (
        <>
          {lists}
          <div className="sp-none" data-sp-none>
            <IcScene size={26} />
            <b>เรื่องนี้ยังไม่มีฉากที่จำไว้</b>
            <span>เล่นไปถึงจุดที่ชอบแล้วกดเริ่มฉาก</span>
            <span>ถึงตอนท้ายกดจบฉาก แล้วกดจำเป็นฉากใหม่</span>
          </div>
        </>
      )}
      {cur && <SceneDetail key={cur.id} pg={pg} s={cur} />}
      {pg.draft && <DraftNote pg={pg} />}
      {(!!items.length || !!join.picked.length) && <JoinRow pg={pg} />}
    </>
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
  called: ReadonlyMap<string, string>;
  on?: string;
  ticked: string[];
  table: VidTable | null;
  onPick: (s: SavedScene) => void;
  onTick: (s: SavedScene) => void;
  /** อยู่เหนือแถวฉากในกล่องเลื่อนเดียวกัน */
  above: React.ReactNode;
};
/** เล่นหนังหรือลากอยู่ รายชื่อไม่ถูกวาดใหม่ */
const List = memo(function List({ items, called, on, ticked, table, onPick, onTick, above }: ListProps) {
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
      {above}
      <div ref={root}>
        {items.map((s, i) =>
          i >= a && i < b ? (
            <SceneRow
              key={s.id}
              s={s}
              called={called.get(s.id) ?? ""}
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

/** เลือกหลายฉากไว้รวมเป็นไฟล์เดียว นับฉากของเรื่องอื่นที่ติ๊กไว้ด้วย */
function JoinRow({ pg: { join, openJoin } }: { pg: ScenePg }) {
  const list = join.picked,
    ms = list.reduce((sum, s) => sum + (s.to - s.from) * 1000, 0),
    frames = list.reduce((sum, s) => sum + framesIn(s), 0),
    films = new Set(list.map((s) => s.title)).size,
    why = SCENE_READY.join ? (list.length < 2 ? "เลือกอย่างน้อย 2 ฉากก่อน" : null) : NOT_YET;
  return (
    <div className="sp-join">
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-ghost sp-off" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? `เรียงลำดับและเลือกวิธีรวม${films > 1 ? ` ฉากจาก ${films} เรื่อง` : ""}`}
        onClick={() => !why && openJoin(null)}
        data-sp-join
      >
        <IbMerge size={15} />
        {list.length > 1
          ? `รวม ${list.length} ฉาก ยาว ${longText(frames, ms)}`
          : list.length
            ? "เลือกอีก 1 ฉากเพื่อรวมไฟล์"
            : "เลือก 2 ฉากขึ้นไปเพื่อรวมไฟล์"}
      </button>
      {list.length > 0 && (
        <button
          type="button"
          className="icon-btn"
          aria-label="เลิกเลือกทุกฉาก"
          title="เลิกเลือกทุกฉาก รวมฉากของเรื่องอื่น"
          onClick={join.untickAll}
          data-sp-uncheck
        >
          <IbUncheck size={15} />
        </button>
      )}
    </div>
  );
}

/** ลบแล้วเลิกทำได้ตรงนั้น ขึ้นทับหัวรายชื่อ แผงไม่ขยับ */
function Removed({ pg }: { pg: ScenePg }) {
  const { removed, set } = pg;
  if (!removed) return null;
  return (
    <div className="sp-removed" key={removed.key} role="status" data-sp-removed>
      <span data-elip>{removed.text}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void set.undo()}>
        <IbUndo size={14} />
        เลิกทำ
      </button>
    </div>
  );
}
