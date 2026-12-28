/* แถวของแผนที่ภาพ หัวซีนกับแถวช่องภาพ (BUGS ข้อ 1229) · กดช่องรับที่กรอบแผนที่ที่เดียว ช่องมีแต่เวลา (data-tg-cell) */
import { memo, useState, useSyncExternalStore } from "react";
import { IcScene } from "../../components/icons/encode";
import { IcFold, IcUnfold } from "../../components/icons/scene";
import { IcJoinUp } from "../../components/icons/tagging";
import { PoseIcon } from "../../components/icons/poses";
import { picLane } from "../../lib/scene/pics";
import { minutes, secLabel, stamp, type CellRow, type HeadRow, type Section } from "../../lib/tagging/mapCalc";
import { nameFits, type CellMarks } from "../../lib/tagging/mapBars";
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
  /** โปรแกรมแบ่งให้ ผู้ใช้ยังไม่ได้แก้ */
  auto: boolean;
  /** เอาเส้นแบ่งต้นซีนนี้ออก · null แก้ไม่ได้ */
  onJoin: ((at: number) => void) | null;
  /** ขยายต่อได้อีก */
  canOpen: boolean;
  onOpen: (s: Section) => void;
  onFold: () => void;
};
export const Head = memo(function Head({
  row: { section: s },
  many,
  auto,
  onJoin,
  canOpen,
  onOpen,
  onFold,
}: HeadProps) {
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
      {many && auto && s.n === 1 && <span className="auto">โปรแกรมแบ่งซีนให้ แก้ได้</span>}
      <i />
      {many && s.n > 1 && onJoin && (s.piece === "whole" || s.piece === "before") && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="เอาเส้นแบ่งตรงนี้ออก ซีนนี้ต่อกับซีนก่อนหน้า"
          onClick={() => onJoin(s.from)}
          data-tg-join={s.n}
        >
          <IcJoinUp size={14} />
          รวมกับซีนก่อน
        </button>
      )}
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
  /** ช่วงที่ติดไว้ในแต่ละช่อง */
  marks: (CellMarks | null)[] | null;
  /** ช่องแรกกับช่องสุดท้ายที่อยู่ในช่วงที่เลือก เช่น 2-5 ไม่มีเป็นว่าง */
  cover: string;
  cellW: number;
  /** จุดที่น่าจะเปลี่ยนซีนในแถวนี้ ลำดับช่อง:วินาที เว้นวรรค ไม่มีเป็นว่าง */
  maybe: string;
};
export const Cells = memo(function Cells({ row, far, tiles, on, marks, cover, cellW, maybe }: RowProps) {
  if (far) return <div className="tg-row" data-far />;
  const [first, last] = cover ? cover.split("-").map(Number) : [-1, -2];
  return (
    <div className={"tg-row" + (row.folded ? " folded" : "")}>
      {row.cells.map(({ from }, i) => {
        const tile = tileAt(tiles, from),
          at = stamp(from),
          mark = marks?.[i],
          held = i >= first! && i <= last!;
        return (
          <button
            key={from}
            type="button"
            className={"tg-cell" + (i === on ? " on" : "") + (held ? " held" : "") + (mark ? " marked" : "")}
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
            {mark && <Marks mark={mark} cellW={cellW} />}
            <span className="tg-time">{at}</span>
            {maybe
              .split(" ")
              .filter((x) => x.startsWith(`${i}:`))
              .map((x) => (
                <span
                  key={x}
                  className="tg-maybe"
                  title="สีของภาพเปลี่ยนตรงนี้ น่าจะขึ้นซีนใหม่ กดเพื่อแบ่งซีน"
                  data-tg-maybe={x.slice(x.indexOf(":") + 1)}
                >
                  <IcScene size={12} />
                  แบ่ง
                </span>
              ))}
          </button>
        );
      })}
    </div>
  );
});

/** แถบสีของช่วงที่ขอบล่างช่อง กับชื่อท่าที่เริ่มในช่องนี้ ช่องแคบเหลือไอคอน */
function Marks({ mark: { bits, name }, cellW }: { mark: CellMarks; cellW: number }) {
  return (
    <>
      {bits.map((b) => (
        <i
          key={b.id}
          className={b.color ? "tg-bit" : "tg-bit act"}
          style={{ left: `${b.left * 100}%`, width: `${b.wide * 100}%`, ...(b.color && { background: b.color }) }}
          data-tg-bit={b.id}
        />
      ))}
      {name && (
        <span className="tg-pname" style={{ background: name.color }} title={name.text} data-tg-pname={name.text}>
          {nameFits(name.text, cellW) ? name.text : <PoseIcon pose={name.text} size={12} />}
        </span>
      )}
    </>
  );
}

/** ภาพตรงเวลา วางทับภาพหยาบเมื่อโหลดเสร็จ ระหว่างรอมีวงหมุนมุมขวา · ฟังเฉพาะภาพของช่องตัวเอง ภาพช่องอื่นมาไม่ต้องวาดใหม่ */
function Exact({ t }: { t: number }) {
  const url = useSyncExternalStore(cellLane.subscribe, () => cellLane.at(keyOf(t))),
    waits = useSyncExternalStore(cellLane.subscribe, () => cellLane.waits(keyOf(t))),
    [loaded, setLoaded] = useState<string | null>(null);
  if (!url) return waits ? <i className="tg-sharp spinner" data-tg-sharp /> : null;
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
