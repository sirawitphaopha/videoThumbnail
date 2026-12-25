/* ปุ่มเสร็จปุ่มเดียว กดแล้วเลือกว่าใครเสร็จที่ไหน ได้หมุดที่ภาพที่เห็นอยู่ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.81 1.87)
   ระหว่างดูฉากเสร็จจากหมุด ปุ่มนี้เป็นปุ่มตั้งจุดจบ กดตรงไหนรอบหน้าจบตรงนั้น (ข้อ 1.72) */
import { useRef, useState } from "react";
import { IbTick } from "../../components/icons";
import { IcFinish } from "../../components/icons/tagging";
import { Keep } from "../../components/ui";
import type { FilmTags, PinHow, PinWho } from "../../lib/api";
import { clock1 } from "../../lib/scene/scale";
import { addPin, PIN_HOW, PIN_WHO, pinName } from "../../lib/tagging/pins";
import type { PlayPg } from "../scene/linePg";
import WordMenu from "../scene/WordMenu";
import { usePinPlay } from "./usePinPlay";
import type { PlayRange } from "./usePlayRange";
import type { Saves } from "./useSaves";

export type PinProps = {
  /** จอเล่น · pg.stage.frame เฟรมที่เห็น */
  pg: PlayPg;
  tags: FilmTags | null;
  /** saves.change("ชื่อสิ่งที่ทำ", (now) => addPin(now, …)) เลิกทำและบอกผลให้เอง */
  saves: Saves;
  /** แก้ไม่ได้เพราะอะไร ใช้เป็น title ของปุ่ม */
  why: string | null;
  /** เล่นเฉพาะช่วง once(r) เล่นรอบเดียวแล้วหยุด stop() · on กำลังเล่นแบบไหน own เป็น false คือช่วงที่หมุดสั่ง */
  play: PlayRange;
  /** เฟรมเป็นวินาทีในไฟล์ กับกลับกัน */
  clock: (frame: number) => number;
  frameAt: (sec: number) => number;
};
const WORDS = ["เสร็จ", "จบตรงนี้"];

export default function PinTools(p: PinProps) {
  const { pg, saves, why, clock } = p,
    box = useRef<HTMLSpanElement>(null),
    /** เฟรมที่กดปุ่ม หนังเล่นต่อระหว่างเลือก หมุดยังอยู่ตรงที่กด */
    [at, setAt] = useState<number | null>(null),
    show = usePinPlay(p),
    endWhy = show.pin && show.endWhy(show.pin),
    off = show.pin ? endWhy : why;
  const add = (who: PinWho, how: PinHow | null) => {
    if (at === null) return;
    setAt(null);
    void saves.change(`ปัก${pinName({ who, how })}`, (now) =>
      addPin(now, { who, how, at: clock(at), frame: at }, crypto.randomUUID()),
    );
  };
  return (
    <span ref={box} className="tg-pintool">
      <button
        type="button"
        className={"btn btn-sm " + (show.pin && !off ? "btn-main" : "btn-ghost") + (off ? " sp-off" : "")}
        aria-haspopup={show.pin ? undefined : "listbox"}
        aria-expanded={show.pin ? undefined : at !== null}
        aria-disabled={!!off || undefined}
        title={
          off ?? (show.pin ? "หยุดแล้วใช้ภาพที่เห็นเป็นจุดจบ ดูหมุดนี้ครั้งหน้าจบตรงนี้" : "ปักหมุดฉากเสร็จที่ภาพที่เห็นอยู่ แล้วเลือกว่าใครเสร็จที่ไหน")
        }
        onClick={() => {
          if (off) return;
          if (show.pin) show.endHere(show.pin);
          else setAt(at === null ? pg.stage.frame : null);
        }}
        data-tg-finish={show.pin ? "end" : "add"}
      >
        <Keep all={WORDS} icon={show.pin ? <IbTick size={14} /> : <IcFinish size={15} />}>
          {show.pin ? WORDS[1] : WORDS[0]}
        </Keep>
      </button>
      {at !== null && (
        <WordMenu from={box} label="ฉากเสร็จแบบไหน" width={300} onClose={() => setAt(null)}>
          <div className="sp-mhead">ปักหมุดที่ {clock1(clock(at) * 1000)}</div>
          <p className="tg-pinwho">{PIN_WHO[0]!.name}</p>
          <div className="sp-mwords">
            {PIN_HOW.map((h) => (
              <button
                key={h.value}
                type="button"
                role="option"
                aria-selected={false}
                className="sp-word"
                title={pinName({ who: "male", how: h.value })}
                onClick={() => add("male", h.value)}
                data-tg-pinhow={h.value}
              >
                {h.name}
              </button>
            ))}
          </div>
          <div className="sp-mwords tg-pinrest">
            {PIN_WHO.slice(1).map((w) => (
              <button
                key={w.value}
                type="button"
                role="option"
                aria-selected={false}
                className="sp-word"
                title={w.means}
                onClick={() => add(w.value, null)}
                data-tg-pinhow={w.value}
              >
                {w.name}
              </button>
            ))}
          </div>
        </WordMenu>
      )}
    </span>
  );
}
