/* แถวของแผนที่ภาพ หัวซีนกับแถวช่องภาพ (BUGS ข้อ 1229) · กดช่องรับที่กรอบแผนที่ที่เดียว ช่องมีแต่เวลา (data-tg-cell) */
import { memo, useState, useSyncExternalStore } from "react";
import { IcScene } from "../../components/icons/encode";
import { IcFold, IcUnfold } from "../../components/icons/scene";
import { picLane } from "../../lib/scene/pics";
import { minutes, secLabel, stamp, type CellRow, type HeadRow, type Section } from "../../lib/tagging/mapCalc";
import { tileAt, tileStyle, type Tiles } from "../../lib/tagging/tiles";

/** ภาพตรงเวลาของช่องตอนซูมสุด · เลขประจำภาพคือมิลลิวินาที */
export const cellLane = picLane("tagmap", { height: 144, slots: 3, batch: 4, keep: 900 });
export const keyOf = (t: number) => Math.round(t * 1000);

const NAMES: Record<Section["piece"], string> = {
  whole: "",
  before: "ก่อนช่วงที่ขยาย",
  open: "ช่วงที่ขยาย",
  after: "หลังช่วงที่ขยาย",
};
type HeadProps = {
  row: HeadRow;
  /** แบ่งซีนไว้แล้ว */
  many: boolean;
  /** ขยายต่อได้อีก */
  canOpen: boolean;
  onOpen: (s: Section) => void;
  onFold: () => void;
};
export const Head = memo(function Head({ row: { section: s }, many, canOpen, onOpen, onFold }: HeadProps) {
  const name = [many && `ซีนที่ ${s.n}`, NAMES[s.piece]].filter(Boolean).join(" ") || "ทั้งเรื่อง",
    wide = many || s.piece !== "whole";
  return (
    <div className={"tg-head" + (s.row ? " folded" : "")} data-tg-head={s.n} data-piece={s.piece} data-from={s.from}>
      <b>
        <IcScene size={15} />
        {name}
      </b>
      <span>เริ่ม {stamp(s.from)}</span>
      <span>ยาว {minutes(s.to - s.from)}</span>
      {!s.row && <span>ช่องละ {secLabel(s.sec)}</span>}
      <i />
      {s.open ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onFold} data-tg-fold>
          <IcFold size={14} />
          ย่อกลับ
        </button>
      ) : (
        wide &&
        canOpen && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpen(s)} data-tg-open>
            <IcUnfold size={14} />
            ขยาย
          </button>
        )
      )}
    </div>
  );
});

type RowProps = {
  row: CellRow;
  /** ไกลจอ เป็นกล่องเปล่าสูงเท่าเดิม */
  far: boolean;
  tiles: Tiles;
  /** ช่องที่หัวเล่นอยู่ ไม่มีในแถวนี้เป็น -1 */
  on: number;
};
export const Cells = memo(function Cells({ row, far, tiles, on }: RowProps) {
  if (far) return <div className="tg-row" data-far />;
  return (
    <div className={"tg-row" + (row.folded ? " folded" : "")}>
      {row.cells.map(({ from }, i) => {
        const tile = tileAt(tiles, from),
          at = stamp(from);
        return (
          <button
            key={from}
            type="button"
            className={"tg-cell" + (i === on ? " on" : "")}
            aria-label={`ไปที่ ${at}`}
            aria-current={i === on || undefined}
            data-tg-cell={from}
          >
            {tile === "wait" ? (
              <span className="tg-pic skel" data-tg-wait />
            ) : tile === "none" ? (
              <span className="tg-pic none" />
            ) : (
              <span className="tg-pic" style={tileStyle(tile, tiles)} data-tg-pic={tile.t} />
            )}
            {row.exact && <Exact t={from} />}
            <span className="tg-time">{at}</span>
          </button>
        );
      })}
    </div>
  );
});

/** ภาพตรงเวลา วางทับภาพหยาบเมื่อโหลดเสร็จ · ฟังเฉพาะภาพของช่องตัวเอง ภาพช่องอื่นมาไม่ต้องวาดใหม่ */
function Exact({ t }: { t: number }) {
  const url = useSyncExternalStore(cellLane.subscribe, () => cellLane.at(keyOf(t))),
    [loaded, setLoaded] = useState<string | null>(null);
  if (!url) return null;
  return (
    <img
      className={loaded === url ? "" : "wait"}
      src={url}
      alt=""
      draggable={false}
      onLoad={() => setLoaded(url)}
      data-tg-exact={t}
    />
  );
}
