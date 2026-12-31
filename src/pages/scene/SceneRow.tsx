/* หนึ่งแถวในรายชื่อฉาก (BUGS ข้อ 1112) */
import { memo } from "react";
import { IcClock, IcLike, LIKE_PINK } from "../../components/icons";
import { IcOut } from "../../components/icons/encode";
import type { SavedScene, VidTable } from "../../lib/api";
import { clock1, longText } from "../../lib/scene/scale";
import { firstMs } from "../../lib/watchJob";
import SceneCover from "./SceneCover";

type RowProps = {
  s: SavedScene;
  /** ท่า การกระทำ และเสร็จที่ติดไว้ ใช้แทนชื่อที่ยังไม่ได้ตั้ง */
  called: string;
  on: boolean;
  /** ลำดับที่เลือกไว้รวม 0 คือไม่ได้เลือก */
  no: number;
  table: VidTable | null;
  onPick: (s: SavedScene) => void;
  onTick: (s: SavedScene) => void;
};
export default memo(function SceneRow({ s, called, on, no, table, onPick, onTick }: RowProps) {
  const from = clock1(firstMs(table, s.from)),
    name = s.name || `ฉากที่ ${from}`,
    files = s.files ?? [],
    last = files.at(-1)?.path.split(/[\\/]/).pop();
  return (
    <div className={"sp-item" + (on ? " on" : "")} data-sp-row={s.id}>
      <button
        type="button"
        className={"sp-check" + (no ? " on" : "")}
        aria-pressed={!!no}
        aria-label={`เลือก${name}ไว้รวม`}
        title={no ? `รวมเป็นลำดับที่ ${no} กดเพื่อเอาออก` : "เลือกไว้รวมเป็นไฟล์เดียว"}
        onClick={() => onTick(s)}
        data-sp-check
      >
        {no || ""}
      </button>
      <button type="button" className="sp-pick" aria-current={on || undefined} onClick={() => onPick(s)}>
        <SceneCover s={s} />
        <span className="sp-words">
          <b className={s.name || called ? "" : "none"} title={s.name || called || undefined}>
            <span data-elip>{s.name || called || "ยังไม่ได้ตั้งชื่อ"}</span>
            {s.liked && <IcLike size={12} fill stroke={LIKE_PINK} />}
          </b>
          <small>
            {from} ถึง {clock1(firstMs(table, s.to))}
          </small>
        </span>
        <span
          className="sp-kind"
          title={last ? `ตัดเป็นไฟล์แล้ว ${files.length} ไฟล์ ล่าสุด ${last}` : "จำเป็นช่วงเวลาไว้ในหนัง ยังไม่มีไฟล์แยก"}
          data-sp-files={files.length || undefined}
        >
          {last ? <IcOut size={14} /> : <IcClock size={14} />}
          <small>{longText(s.frames[1] - s.frames[0] + 1, (s.to - s.from) * 1000)}</small>
        </span>
      </button>
    </div>
  );
});
