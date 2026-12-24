/* ไฟล์ที่แปลงแบบตาราง (BUGS ข้อ 1105) · โครงตาราง หัวตรึง และรูปย่อใช้สไตล์เดียวกับชั้นวาง (shelf-table.css)
   หัวคอลัมน์เรียงด้วยค่าเดียวกับปุ่มเรียงตาม กดที่ไหนอีกที่ตาม */
import { memo, useLayoutEffect, useRef } from "react";
import { useFarRows } from "../../../components/farRows";
import HoverBig from "../../../components/HoverBig";
import { Skel, SortArrow } from "../../../components/ui";
import { thumbUrl, type EncodedItem } from "../../../lib/api";
import { fileAway, type Art, type EncodedSort } from "../../../lib/encode/shelf";
import { lineText } from "../../../lib/encodeTag";
import { fmtDateTime, fmtSize } from "../../../lib/format";
import { nearHeight, useNearRows } from "../../../lib/nearRows";
import { kb } from "../../../lib/popup";
import { useStableSel } from "../../shelf/bookParts";
import { Hl } from "../../shelf/common";
import { Pills, Shrunk, srcSizeText } from "./madeMarks";
import type { MadeShelf } from "./useMadeShelf";

type Key = "date" | "name" | "saved" | "size";
/** กดครั้งแรกเรียงทางไหน ชื่อเริ่มจาก ก ที่เหลือเริ่มจากมาก */
const FIRST: Record<Key, EncodedSort> = {
  date: "date-desc",
  name: "name-asc",
  saved: "saved-desc",
  size: "size-desc",
};
const flip = (sort: EncodedSort) =>
  (sort.endsWith("asc") ? sort.replace("asc", "desc") : sort.replace("desc", "asc")) as EncodedSort;

/** แถวเตี้ยสุดราวเท่านี้ ใช้เดาจำนวนแถวรอบแรก */
const LOW_ROW = 56;
/** จำนวนคอลัมน์ แถวไกลจอใช้ช่องเดียวกินครบ */
const COLS = 7;

export default function MadeTable({ sh }: { sh: MadeShelf }) {
  const { list, look, art, selected, used } = sh,
    { onSel } = useStableSel(sh.pick),
    root = useRef<HTMLDivElement>(null),
    far = useFarRows(list, COLS);
  const bodyRows = (r: HTMLElement) => r.querySelector("tbody")!.children;
  const [a, b] = useNearRows(root, list.length, Math.ceil(window.innerHeight / LOW_ROW) + 1, bodyRows);
  useLayoutEffect(() => {
    if (root.current) nearHeight(root.current, bodyRows(root.current));
  }, [look.size, look.orient]);
  return (
    <div ref={root} className={"tblwrap es-table tb-" + look.size} data-table>
      <table className="lv">
        <Head sort={look.sort} onSort={(sort) => sh.setLook({ sort })} />
        <tbody>
          {list.map((it, i) => {
            if ((i < a || i >= b) && it !== selected) return far.get(it.id);
            const { cover, coverAspect } = art(it);
            return (
              <Row
                key={it.id}
                it={it}
                cover={cover}
                coverAspect={coverAspect}
                sel={it === selected}
                onSel={onSel}
                used={used}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Head({ sort, onSort }: { sort: EncodedSort; onSort?: (s: EncodedSort) => void }) {
  const col = (key: Key, label: string) => {
    const on = sort.startsWith(key),
      up = sort.endsWith("asc");
    return (
      <th className={"c-" + key} aria-sort={on ? (up ? "ascending" : "descending") : "none"}>
        <button type="button" className="thsort" onClick={() => onSort?.(on ? flip(sort) : FIRST[key])}>
          {label}
          <SortArrow dir={on ? (up ? 1 : -1) : 0} />
        </button>
      </th>
    );
  };
  return (
    <thead>
      <tr>
        <th className="c-th">ปก</th>
        {col("name", "เรื่อง")}
        <th className="c-was">ต้นฉบับ</th>
        {col("size", "ไฟล์ใหม่")}
        {col("saved", "ผล")}
        {col("date", "แปลงเมื่อ")}
        <th className="c-state">สภาพ</th>
      </tr>
    </thead>
  );
}

type RowProps = Art & { it: EncodedItem; sel: boolean; onSel: (id: string) => void; used: string };
const Row = memo(function Row({ it, cover, coverAspect, sel, onSel, used }: RowProps) {
  const src = thumbUrl(cover),
    [day, time] = fmtDateTime(it.at / 1000).split(" เวลา ");
  return (
    <tr
      className={sel ? "sel" : ""}
      {...kb(() => onSel(it.id))}
      aria-selected={sel}
      data-es-card={it.id}
      data-mid={it.id}
      data-here={fileAway(it) || "yes"}
      data-onshelf={it.onShelf ? "" : undefined}
    >
      <td>
        {src ? (
          <HoverBig src={src} ratio={coverAspect || 2 / 3} name={it.title}>
            <img className="th" src={src} alt="" loading="lazy" />
          </HoverBig>
        ) : (
          <span className="th none" />
        )}
      </td>
      <td>
        <span className="es-name" data-elip>
          <Hl text={it.title} used={used} />
        </span>
        <span className="es-line" data-elip data-es-line>
          {lineText(it.line)}
        </span>
      </td>
      <td className="nw">{srcSizeText(it)}</td>
      <td className="nw">{fmtSize(it.size)}</td>
      <td className="nw">
        <Shrunk it={it} />
      </td>
      <td>
        <span className="nw">{day}</span> <span className="small nw">{time}</span>
      </td>
      <td>
        <Pills it={it} />
      </td>
    </tr>
  );
});

/** โครงจางตอนรอรายการ คอลัมน์ชุดเดียวกับตารางจริง */
export function SkelTable({ sh }: { sh: MadeShelf }) {
  return (
    <div className={"tblwrap es-table tb-" + sh.look.size} data-table aria-hidden="true">
      <table className="lv">
        <Head sort={sh.look.sort} />
        <tbody>
          {[70, 52, 81, 60, 74, 48, 66, 58].map((w, i) => (
            <tr key={i}>
              <td>
                <span className="th none" />
              </td>
              <td>
                <Skel w={`${w}%`} h={13} />
              </td>
              {[58, 58, 72, 80, 64].map((cell, at) => (
                <td key={at}>
                  <Skel w={cell} h={11} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
