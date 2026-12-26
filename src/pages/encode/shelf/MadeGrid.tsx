/* ไฟล์ที่แปลงแบบภาพปก (BUGS ข้อ 1105) · ตัวปกกับการวาดเฉพาะแถวใกล้จอใช้ชิ้นเดียวกับชั้นวาง (bookParts.tsx)
   ช่องปกทุกใบเท่ากัน จำนวนต่อแถวเท่ากัน คอลัมน์จึงตรงทุกแถว ปกที่สัดส่วนต่างจากช่องย่อให้เห็นเต็มใบ */
import { memo, type CSSProperties } from "react";
import type { EncodedItem, Movie } from "../../../lib/api";
import { encodedSlot, fitInSlot } from "../../../lib/coverRatio";
import { AWAY_NAME, fileAway, filmOf, type Art } from "../../../lib/encode/shelf";
import { lineText } from "../../../lib/encodeTag";
import { fmtSize } from "../../../lib/format";
import { BookCard, ShelfRows, perRowOf, useShelfWidth, useStableSel } from "../../shelf/bookParts";
import { Hl, SIZES } from "../../shelf/common";
import { Pills, Shrunk, srcSizeText } from "./madeMarks";
import type { MadeShelf } from "./useMadeShelf";

/** ใต้ปกมีชื่อ ขนาด ค่าที่ใช้ และป้าย ราวเท่านี้ ใช้ก่อนวัดแถวจริง */
const UNDER = 104;

export default function MadeGrid({ sh }: { sh: MadeShelf }) {
  const { list, look, adult, slot, art, selected, used, frames } = sh,
    { ref, w } = useShelfWidth(),
    { onSel } = useStableSel(sh.pick),
    { w: base, gap } = SIZES[look.size];
  // ปกนอนสูงใกล้ปกตั้งขนาดเดียวกัน แล้วขยายช่องให้เต็มแถวพอดี
  const per = perRowOf(w, (base / encodedSlot(adult, "tall")) * slot, gap),
    wide = (w - (per - 1) * gap) / per;
  const rows: Movie[][] = [];
  for (let i = 0; i < list.length; i += per) rows.push(list.slice(i, i + per).map((it) => filmOf(it, it)));
  // ช่องปกคิดจากความกว้างจริงของหน้าต่าง ฝากไว้ที่ชั้นให้การ์ดกับปกหยิบไปใช้ (shelf.css)
  const slotSize = { "--bw": `${wide}px`, "--bh": `${wide / slot}px` } as CSSProperties;
  return (
    <div ref={ref} className={"size-" + look.size} data-shelf style={slotSize}>
      <ShelfRows
        root={ref}
        rows={rows}
        per={per}
        selId={selected?.id ?? null}
        rowH={wide / slot + UNDER}
        draw={(_, at) => {
          const it = list[at];
          if (!it) return null;
          const { cover, coverAspect } = art(it);
          return (
            <Card
              key={it.id}
              it={it}
              cover={cover}
              coverAspect={coverAspect}
              slot={slot}
              sel={it === selected}
              onSel={onSel}
              used={used}
              frames={frames}
            />
          );
        }}
      />
    </div>
  );
}

/** ปกส่งเป็นค่าเดี่ยว ใบที่หยิบปกอีกแนวมาได้ก้อนใหม่ทุกรอบ ส่งทั้งก้อนแล้วการ์ดวาดใหม่ทุกครั้งที่เลื่อน */
type CardProps = Art & {
  it: EncodedItem;
  slot: number;
  sel: boolean;
  onSel: (id: string) => void;
  used: string;
  frames: boolean;
};
/** กล่องนอกเป็น .book ด้วย ตัวจัดแถวกับชื่อที่วิ่งตอนชี้ของชั้นวางจึงใช้ได้ทันที · ปกข้างในเป็นชิ้นของชั้นวางทั้งก้อน */
const Card = memo(function Card({ it, cover, coverAspect, slot, sel, onSel, used, frames }: CardProps) {
  const away = fileAway(it);
  return (
    <div
      className="book es-card"
      data-es-card={it.id}
      data-mid={it.id}
      data-here={away || "yes"}
      data-onshelf={it.onShelf ? "" : undefined}
    >
      <BookCard
        m={filmOf(it, { cover, coverAspect })}
        fit={fitInSlot(coverAspect, slot)}
        sel={sel}
        onSel={onSel}
        used={used}
        reminder={0}
        showNames={false}
        showDots={false}
        // ไฟล์ไม่อยู่ ดึงภาพจากหนังไม่ได้
        showFrames={frames && !away}
        name={null}
        state={away ? AWAY_NAME[away] : it.damaged ? "ต้นฉบับมีจุดเสีย" : "แปลงแล้ว"}
      />
      {/* กดที่ข้อความก็เลือกได้ แป้นพิมพ์ใช้ที่ปก */}
      <div className="es-under" onClick={() => onSel(it.id)}>
        <div className="bn1" data-htitle={it.title}>
          <span className="bn1-run">
            <Hl text={it.title} used={used} />
          </span>
        </div>
        <span className="es-bytes" data-es-size-line>
          <span>{srcSizeText(it)}</span>
          <span>→ {fmtSize(it.size)}</span>
          <Shrunk it={it} />
        </span>
        <span className="es-line" data-elip data-es-line>
          {lineText(it.line)}
        </span>
        <Pills it={it} />
      </div>
    </div>
  );
});
