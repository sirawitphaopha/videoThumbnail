/* รายการเล่นต่อกันที่บันทึกไว้ อยู่เหนือรายชื่อฉาก (BUGS ข้อ 1112 · รายงานข้อ 18.2.3)
   กดแล้วเปิดในแผงรวม เล่น สลับลำดับ หรือรวมเป็นไฟล์ต่อได้ · มีเยอะเห็นสองรายการแรกก่อน กดดูที่เหลือได้
   ชื่อรายการมาจากชื่อเรื่องหรือแท็ก รายการที่มีฉากของคลังผู้ใหญ่จึงขึ้นเฉพาะตอนเปิดเรื่องของคลังนั้น (BUGS ข้อ 1145) */
import { memo, useMemo, useState } from "react";
import { IbCross, IbPlayLine, IcChevronDown, IcRefresh } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import type { SavedScene, SceneList } from "../../../lib/api";
import { useSavedScenes } from "../../../lib/savedScenes";
import { useSceneLists } from "../../../lib/scene/lists";
import "../../../styles/scene/join.css";
import type { Side } from "../useSide";

const FEW = 2,
  WHOLE = {};
/** แต่ละรายการอยู่คลังเดียว ปนกันหรือฉากถูกลบจนไม่รู้ว่าของคลังไหนถือเป็นของคลังผู้ใหญ่ */
function listsAt(lists: SceneList[], all: SavedScene[], side: Side): SceneList[] {
  const known = new Set(all.map((s) => s.id)),
    mine = new Set(side.mine(all).map((s) => s.id)),
    grown = (id: string) => known.has(id) && mine.has(id) === side.adult,
    some = all.some((s) => grown(s.id)),
    isGrown = (l: SceneList) => l.scenes.some(grown) || (some && !l.scenes.some((id) => known.has(id)));
  return lists.filter((l) => isGrown(l) === side.adult);
}

type ListsProps = { side: Side; onOpen: (l: SceneList) => void; onRemove: (l: SceneList) => void };
export default memo(function SceneLists({ side, onOpen, onRemove }: ListsProps) {
  const { lists: every, failed, reload } = useSceneLists(),
    { items: all } = useSavedScenes(every?.length ? WHOLE : null),
    lists = useMemo(() => (every && all && side.sure ? listsAt(every, all, side) : null), [every, all, side]),
    [whole, setWhole] = useState(false);
  if (failed)
    return (
      <p className="sj-listbad" role="alert" title={String(failed)} data-sc-lists="failed">
        <IcWarn size={14} />
        <span>เปิดรายการที่บันทึกไว้ไม่ได้</span>
        <button type="button" className="enc-link" onClick={() => void reload()}>
          <IcRefresh size={12} />
          ลองอีกครั้ง
        </button>
      </p>
    );
  if (!lists?.length) return null;
  const seen = whole ? lists : lists.slice(0, FEW),
    more = lists.length - FEW;
  return (
    <section className="sj-lists" aria-label="รายการเล่นต่อกันที่บันทึกไว้" data-sc-lists={lists.length}>
      {seen.map((l) => (
        <div key={l.id} className="sj-listrow" data-sc-playlist={l.id}>
          <button type="button" title={`${l.name} กดเพื่อเล่น สลับลำดับ หรือรวมเป็นไฟล์`} onClick={() => onOpen(l)}>
            <IbPlayLine size={14} />
            <span data-elip>{l.name}</span>
            <small>{l.scenes.length} ฉาก</small>
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={`ลบรายการ ${l.name}`}
            title="ลบรายการนี้ ฉากในรายการยังอยู่ และเลิกทำได้"
            onClick={() => onRemove(l)}
            data-sc-list-remove
          >
            <IbCross size={12} />
          </button>
        </div>
      ))}
      {more > 0 && (
        <button type="button" className="enc-link" aria-expanded={whole} onClick={() => setWhole(!whole)} data-sc-more>
          <IcChevronDown size={12} />
          {whole ? "ย่อ" : `ดูอีก ${more} รายการ`}
        </button>
      )}
    </section>
  );
});
