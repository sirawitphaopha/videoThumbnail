/* อ่านโค้ดของไฟล์ในกล่อง เลขบรรทัด สีคำ ค้นหา คัดลอก เปลี่ยนธีม และเล่นพิมพ์ให้ดู (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
   เนื้อไฟล์มาจาก useCode ใน CardBody แถวที่เห็นมาจาก useRows วาดด้วย Lines ปุ่มอยู่ CodeBar */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { scrollQuiet } from "../../../../../components/ovbar/ovCalc";
import { Skel } from "../../../../../components/ui";
import type { Card, Cards, Only } from "../cardData";
import CodeBar from "./CodeBar";
import { codeTheme, paint, useLook } from "./codeLook";
import { Finder, useFind } from "./Finder";
import Lines from "./Lines";
import MiniMap, { mapFit } from "./MiniMap";
import { closedWhy, imageUrl, isImage, type Got } from "./useCode";
import { usePlay } from "./usePlay";
import { useRows } from "./useRows";

const Wait = () => (
  <div className="fc-load" aria-label="กำลังเปิดไฟล์">
    {Array.from({ length: 18 }, (_, i) => (
      <Skel key={i} w={`${28 + ((i * 23) % 52)}%`} h={12} />
    ))}
  </div>
);

type Props = {
  c: Card;
  /** เนื้อไฟล์ null คือกำลังเปิด */ got: Got | null;
  all: Cards;
  go: (i: number) => void;
  /** แท็บโค้ดเปิดอยู่ไหม ไม่เปิดคือวาดรอไว้ข้างหลัง */ shown: boolean;
  full: boolean;
  onFull: () => void;
  only: Only;
  onOnly: (k: Only) => void;
  /** ที่วางช่องค้นกับธีมบนบาร์บน null คือวางเหนือแถวปุ่ม */ slot: HTMLElement | null;
};
export default function CodeView({ c, got, all, go, shown, full, onFull, only, onOnly, slot }: Props) {
  const text = got?.text ?? "",
    [look, save] = useLook(),
    [typed, setTyped] = useState(""),
    box = useRef<HTMLDivElement>(null);
  const rows = useRows(c, text, { only, pack: look.pack, open: !!typed.trim() || only === "note" }),
    play = usePlay(c.p, rows.lines, shown),
    find = useFind(c.p, typed, play.shown);
  /** ไฟล์กับตัวกรองที่เลื่อนค้างไว้ สลับแท็บกลับมาอยู่ที่เดิม เปลี่ยนไฟล์แล้วเริ่มจากบน */
  const spot = useRef("");
  useEffect(() => {
    // ซ่อนอยู่สั่งเลื่อนไม่ได้ รอจนเปิด
    if (!shown || spot.current === c.p + only) return;
    spot.current = c.p + only;
    box.current?.scrollTo({ top: 0, left: 0 });
  }, [c.p, only, shown]);
  const { run, at } = play;
  useEffect(() => {
    if (run && box.current) scrollQuiet(box.current, box.current.scrollHeight);
  }, [run, at]);
  const dice = () => {
    const pool = all.cards.filter((x) => x.code && x.i !== c.i),
      to = pool[Math.floor(Math.random() * pool.length)];
    if (to) go(to.i);
  };
  const finder = (
    <Finder
      typed={typed}
      onTyped={setTyped}
      find={find}
      theme={codeTheme(look.theme).id}
      onTheme={(theme) => save({ theme })}
    />
  );
  const none = (say: ReactNode) => <p className="fc-none">{say}</p>;
  const body = () => {
    const why = closedWhy(c);
    if (why) return none(why);
    if (isImage(c)) return <img className="fc-pic" src={imageUrl(c)} alt={c.name} />;
    if (!got) return <Wait />;
    if (got.err) return none(`เปิดไฟล์นี้ไม่ได้ ${got.err}`);
    if (!text) return none("ไฟล์นี้ว่าง");
    if (only && !rows.lines.length) return none(`ไฟล์นี้ไม่มี${only === "note" ? "ความเห็น" : "โค้ด"}`);
    return <Lines lines={play.shown} full={rows.lines} q={find.q} hit={shown ? find.hit : -1} fold={rows.folding} />;
  };
  return (
    <div className="fc-code">
      {slot ? shown && createPortal(finder, slot) : <div className="fc-findrow">{finder}</div>}
      <CodeBar
        look={look}
        save={save}
        rows={rows}
        play={play}
        only={only}
        onOnly={onOnly}
        text={text}
        onDice={dice}
        onStop={() => {
          play.stop();
          box.current?.scrollTo({ top: 0 });
        }}
        full={full}
        onFull={onFull}
      />
      <div
        className={"fc-codebox" + (look.wrap ? " wrap" : "")}
        style={{ ...paint(codeTheme(look.theme)), "--cd-size": `${look.size}px` } as CSSProperties}
      >
        <div className="fc-codescroll" ref={box} data-fc-code={text ? c.p : ""} tabIndex={0}>
          {body()}
        </div>
        {look.map && text && (
          <MiniMap
            lines={play.shown}
            box={box}
            dress={`${look.theme}${look.size}${look.wrap}${full}${shown}`}
            width={mapFit(look.mapW)}
            onWidth={(mapW) => save({ mapW })}
          />
        )}
      </div>
    </div>
  );
}
