/* ตารางเรื่องที่แปลงแล้วน่าจะคุ้ม คลังจริงมีราวเก้าร้อยแถว วาดเฉพาะแถวใกล้จอ (แผน encode ชั้น 4.3 · lib/nearRows.ts)
   แถวรวมเป็นก้อนละสี่ ก้อนไกลจอเป็นกล่องเปล่า และจัดช่องด้วย grid · เดิมแถวละกล่องเป็นตารางปกติ
   เลื่อนหนึ่งจอเบราว์เซอร์คิดสไตล์กับจัดวางใหม่ครบทุกแถว เฟรมละ 115 มิลลิวินาที
   หัวคอลัมน์อยู่นอกกล่องเลื่อน แถวจึงไม่ลอดใต้หัว · กดที่ไหนในแถวก็ติ๊กได้ ช่องติ๊กรับแป้นพิมพ์ */
import { memo, useMemo, useRef } from "react";
import { IbRows, IbTick } from "../../../components/icons";
import { IcCap, IcDrive, IcFilmRoll } from "../../../components/icons/encode";
import { Skel } from "../../../components/ui";
import { thumbUrl } from "../../../lib/api";
import type { WorthRow } from "../../../lib/api/aim";
import { barOf, gainText, pathKey } from "../../../lib/encode/worth";
import { fmtSize } from "../../../lib/format";
import { useNearRows } from "../../../lib/nearRows";
import type { WorthPg } from "./useWorth";

/** ความสูงแถวกับจำนวนแถวต่อก้อน ตรงกับ worth.css */
const ROW_H = 60,
  CHUNK = 4;
const chunkEls = (root: HTMLElement) => root.children;

export default function WorthTable({ w }: { w: WorthPg }) {
  const { rows, picked, queued, tick } = w,
    root = useRef<HTMLTableElement>(null);
  const chunks = useMemo(
    () => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK)),
    [rows],
  );
  // ก้อนไกลเป็นชิ้นเดิมทุกครั้งที่เลื่อน React ข้ามทั้งก้อน
  const far = useMemo(() => chunks.map(([first]) => <tbody key={first!.movie} data-far="" />), [chunks]);
  const [from, to] = useNearRows(root, chunks.length, Math.ceil(window.innerHeight / ROW_H / CHUNK), chunkEls),
    last = chunks.length - 1;
  return (
    <div className="worth-list">
      <Columns />
      <div className="worth-scroll">
        <table ref={root} className="worth-table" aria-label="เรื่องที่แปลงแล้วน่าจะคุ้ม เรียงตามที่น่าจะได้คืนมากสุด">
          {chunks.map((chunk, i) =>
            // ก้อนท้ายมีแถวไม่ครบ วาดไว้เสมอ ก้อนไกลจึงสูงเท่ากันทุกก้อน
            (i < from || i >= to) && i !== last ? (
              far[i]
            ) : (
              <tbody key={chunk[0]!.movie}>
                {chunk.map((r) => (
                  <Row
                    key={r.movie}
                    r={r}
                    picked={picked.has(r.movie)}
                    queued={queued.has(pathKey(r.path))}
                    onTick={tick}
                  />
                ))}
              </tbody>
            ),
          )}
        </table>
      </div>
    </div>
  );
}

const Columns = () => (
  <table className="worth-table">
    <thead>
      <tr>
        <th aria-label="เลือก" />
        <th aria-label="ปก" />
        <th>
          <span className="enc-iconed">
            <IcFilmRoll size={14} />
            เรื่อง
          </span>
        </th>
        <th>
          <span className="enc-iconed">
            <IcDrive size={14} />
            ตอนนี้
          </span>
        </th>
        <th>
          <span className="enc-iconed">
            <IcCap size={14} />
            น่าจะได้คืนราว
          </span>
        </th>
      </tr>
    </thead>
  </table>
);

type RowProps = { r: WorthRow; picked: boolean; queued: boolean; onTick: (movie: string) => void };
const Row = memo(function Row({ r, picked, queued, onTick }: RowProps) {
  const src = thumbUrl(r.thumb),
    on = picked && !queued,
    { kept, maybe } = barOf(r);
  const flip = () => {
    if (!queued) onTick(r.movie);
  };
  return (
    <tr className={(on ? "on" : "") + (queued ? " queued" : "")} onClick={flip} data-worth-row={r.movie}>
      <td>
        <span
          role="checkbox"
          tabIndex={0}
          className={"cbx " + (on ? "on" : "off")}
          aria-checked={on}
          aria-disabled={queued || undefined}
          aria-label={`เลือก ${r.title}`}
          title={queued ? "อยู่ในคิวแล้ว" : undefined}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            flip();
          }}
          data-worth-tick
        >
          {on && <IbTick size={12} />}
        </span>
      </td>
      <td className={"worth-cover" + (src ? "" : " none")}>
        {src && <img src={src} alt="" loading="lazy" draggable={false} />}
      </td>
      <td>
        <span className="worth-title" data-elip title={r.title}>
          {r.title}
        </span>
        <span data-worth-why>{r.why}</span>
        {queued && (
          <span className="encpill ok" data-worth-queued>
            <IbRows size={12} />
            อยู่ในคิวแล้ว
          </span>
        )}
      </td>
      <td data-worth-size>{fmtSize(r.size)}</td>
      <td>
        <b data-worth-gain>
          {/* ทั้งแท่งคือไฟล์ตอนนี้ ซ้ายเหลืออยู่แน่ กลางอาจได้คืน ขวาน่าจะได้คืนแน่ */}
          <svg className="worth-bar" viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true">
            <rect className="maybe" x={kept} width={maybe} height="9" />
            <rect className="kept" width={kept} height="9" />
          </svg>
          {gainText(r.gain)}
        </b>
      </td>
    </tr>
  );
});

/** ความยาวชื่อในโครงจาง ร้อยละของช่อง */
const NAMES = [62, 48, 71, 55, 80, 44, 66, 58, 73];
/** โครงจางคอลัมน์ชุดเดียวกับตารางจริง ยาวจนสุดหน้าต่างทุกขนาดจอ */
export const SkelWorth = () => (
  <div className="worth-list wait" aria-hidden="true">
    <Columns />
    <table className="worth-table">
      <tbody>
        {Array.from({ length: Math.ceil(window.innerHeight / ROW_H) }, (_, i) => (
          <tr key={i} className="wait">
            <td>
              <Skel w={18} h={18} r={5} />
            </td>
            <td>
              <Skel w={34} h={48} r={0} />
            </td>
            <td>
              <Skel w={`${NAMES[i % NAMES.length]}%`} h={13} />
              <Skel w={140} h={10} />
            </td>
            <td>
              <Skel w={56} h={11} />
            </td>
            <td>
              <Skel w={170} h={12} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
