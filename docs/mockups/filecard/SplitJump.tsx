/* ไอคอนในแถว commit ที่แบ่งไฟล์ กดแล้วไปไฟล์ที่แบ่งออกมา ออกมาหลายไฟล์กางรายชื่อให้เลือก (มอค BUGS ข้อ 1214.9) */
import { createPortal } from "react-dom";
import { useTipBox } from "../../../src/components/infotip/useTipBox";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import { dayText } from "../../../src/pages/settings/lines/tree/treeData";
import { FileLink } from "./CardBits";
import { EDGE, type Card, type Cards, type Step } from "./cardData";
import { ic } from "./icons";

/** ไฟล์ที่เกิดใน commit นั้นและรู้แน่ว่ามาจากไฟล์นี้ คือหัวไฟล์บอกไว้ เป็นไฟล์เทสคู่กัน หรืออยู่ในโฟลเดอร์ชื่อเดียวกับไฟล์นี้ */
export function splitTo(c: Card, all: Cards, s: Step): Card[] {
  if (s.kind !== "split") return [];
  const own = c.p.replace(/\.[^./]+$/, "/"),
    kin = new Set([...c.kids, ...c.tests]);
  return all.cards.filter((x) => x.log[0]?.hash === s.hash && x.i !== c.i && (kin.has(x.i) || x.p.startsWith(own)));
}

/** 23 ธ.ค. 69 01:20 */
const short = (at: string) =>
  `${dayText(at.slice(0, 10))} ${String(Number(at.slice(0, 4)) + 543).slice(2)} ${at.slice(11, 16)}`;

export function SplitJump({ to, at, go }: { to: Card[]; at: string; go: (i: number) => void }) {
  const { open, pos, btn, box, close, toggle } = useTipBox({});
  const say = to.length === 1 ? `ไปที่ ${to[0].name} แบ่งเมื่อ ${short(at)}` : `ดู ${fmt(to.length)} ไฟล์ที่แบ่งออกมา`;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="fc-jump"
        aria-label={say}
        title={say}
        aria-expanded={to.length > 1 ? open : undefined}
        onClick={() => (to.length === 1 ? go(to[0].i) : toggle())}
        data-fc-jump={to.length}
      >
        <ic.uses size={14} />
        {to.length > 1 && fmt(to.length)}
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            className="infotip pop-in fc-jumpbox"
            role="dialog"
            aria-label={say}
            style={
              pos
                ? { top: pos.top, left: pos.left, maxHeight: pos.max + EDGE }
                : { top: 0, left: 0, visibility: "hidden" }
            }
          >
            <div className="fc-jumphead">
              <b>แบ่งออกมา {fmt(to.length)} ไฟล์</b>
              <small>{short(at)}</small>
            </div>
            {to.map((x) => (
              <FileLink
                key={x.p}
                c={x}
                go={(i) => {
                  close();
                  go(i);
                }}
              />
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
