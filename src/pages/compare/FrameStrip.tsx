/* แถบภาพเล็กของทุกเฟรมที่จะเทียบ บอกว่าเลือกเพราะอะไร เพิ่มเฟรมเองจากเวลาหรือเฟรมที่ดูอยู่ (แผน encode ชั้น 4.1)
   ภาพเล็กมาจาก scene_strip ของต้นฉบับ ไม่ใช้ cmp_frame ซึ่งถอดภาพเต็มขนาดและยกเลิกกันเอง */
import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IbCross, IcClock, IcPlus, IcRefresh } from "../../components/icons";
import { IcWarn } from "../../components/icons/encode";
import InfoTip from "../../components/InfoTip";
import SideScroll from "../../components/SideScroll";
import { Phr } from "../../components/ui";
import type { Frame } from "../../lib/compare/timing";
import { readClock } from "../../lib/encode/zones";
import { picLane } from "../../lib/scene/pics";
import { tip } from "../../lib/tips";
import { clock } from "../framegrab/grabCalc";
import { WHYS } from "./compareMarks";

const FRAMES_TIP = tip("compare.FRAMES");
const lane = picLane("cmp", { height: 108, slots: 3, batch: 4, keep: 300 });
/** ที่เก็บภาพเล็กค้นด้วยเลขจำนวนเต็ม หน้านี้ใช้เวลาเป็นมิลลิวินาที */
const keyOf = (f: Frame) => Math.round(f.at * 1000);
/** กำลังเลือกเฟรมอยู่ กันที่ไว้เท่าจำนวนที่ขอ */
const EMPTY = Array.from({ length: 10 }, (_, i) => i);

function useThumbs(path: string, frames: Frame[], active: boolean) {
  useSyncExternalStore(lane.subscribe, lane.version);
  useEffect(() => {
    if (!path || !active) return;
    lane.open(path);
    lane.want(frames.map((f) => ({ frame: keyOf(f), t: f.at })));
  }, [path, frames, active]);
}

type StripProps = {
  /** ต้นฉบับ ภาพเล็กมาจากไฟล์นี้ */
  path: string;
  frames: Frame[];
  /** เวลากับลำดับของเฟรมที่ดูอยู่ นอกรายการได้ -1 */
  at: number;
  index: number;
  picking: "" | "busy" | { why: string };
  active: boolean;
  onGo: (at: number) => void;
  onAdd: (at: number) => void;
  onDrop: (f: Frame) => void;
  onAgain: () => void;
};
/** สลับไฟล์แล้วแถบนี้ไม่เปลี่ยน memo จึงข้ามทั้งแถบ ภาพใหญ่ขึ้นเร็วขึ้น */
export default memo(function FrameStrip(p: StripProps) {
  const { path, frames, index, picking } = p;
  useThumbs(path, frames, p.active);
  return (
    <div className="cmp-strip">
      <SideScroll className="cmp-film">
        {frames.map((f, i) => (
          <FilmCell key={keyOf(f)} f={f} n={i + 1} on={i === index} onGo={p.onGo} onDrop={p.onDrop} />
        ))}
        {picking === "busy" &&
          EMPTY.slice(frames.length).map((i) => (
            <span key={`wait-${i}`} className="cmp-cell" aria-hidden="true">
              <span className="cmp-thumb skel" />
              <span className="skel cmp-skel-l" />
            </span>
          ))}
        {typeof picking === "object" && (
          <span className="cmp-nopick" role="alert" data-cmp-nopick>
            <IcWarn size={16} />
            <span>
              <b>เลือกเฟรมให้ไม่สำเร็จ</b>
              <Phr>{picking.why}</Phr>
            </span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={p.onAgain} data-cmp-pickagain>
              <IcRefresh size={14} />
              ลองใหม่
            </button>
          </span>
        )}
      </SideScroll>
      <AddFrame at={p.at} listed={index >= 0} onAdd={p.onAdd} />
    </div>
  );
});

type CellProps = { f: Frame; n: number; on: boolean } & Pick<StripProps, "onGo" | "onDrop">;
function FilmCell({ f, n, on, onGo, onDrop }: CellProps) {
  const why = WHYS[f.why],
    url = lane.at(keyOf(f)),
    box = useRef<HTMLSpanElement>(null),
    time = clock(f.at * 1000, false);
  // n เปลี่ยนเมื่อมีเฟรมใหม่แทรกข้างหน้า ช่องที่เลือกอยู่เลื่อนหลุดจอไปได้
  useEffect(() => {
    if (on) box.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [on, n]);
  return (
    <span ref={box} className={"cmp-cell" + (on ? " on" : "")}>
      <button
        type="button"
        className="cmp-shot"
        aria-pressed={on}
        title={`เฟรมที่ ${n} ${why.name} ที่ ${clock(f.at * 1000)}`}
        onClick={() => onGo(f.at)}
        data-cmp-frame={n}
        data-why={f.why}
      >
        <span className="cmp-thumb">{url ? <img src={url} alt="" draggable={false} /> : <why.Mark size={18} />}</span>
        <span className={"cmp-why " + f.why}>
          <why.Mark size={12} />
          {time}
        </span>
      </button>
      <button
        type="button"
        className="cmp-drop"
        aria-label="เอาเฟรมนี้ออกจากรายการ"
        title="เอาเฟรมนี้ออกจากรายการ"
        onClick={() => onDrop(f)}
        data-cmp-drop={n}
      >
        <IbCross size={12} />
      </button>
    </span>
  );
}

type AddProps = { at: number; listed: boolean } & Pick<StripProps, "onAdd">;
function AddFrame({ at, listed, onAdd }: AddProps) {
  const [text, setText] = useState(""),
    time = readClock(text),
    here = listed && "เฟรมนี้อยู่ในรายการแล้ว เดินทีละเฟรมไปเฟรมอื่นก่อน",
    wrong = !!text.trim() && time === null,
    noTime = time === null && "ใส่เวลาแบบ นาที:วินาที เช่น 12:30.5 หรือ 1:02:30";
  const go = () => {
    if (time === null) return;
    onAdd(time);
    setText("");
  };
  return (
    <div className="cmp-own">
      <div className="cmp-grp">
        <button
          type="button"
          className={"btn btn-sm " + (here ? "btn-ghost cmp-dim" : "btn-main")}
          aria-disabled={!!here || undefined}
          title={here || "เก็บเฟรมที่ดูอยู่ไว้ในรายการ"}
          onClick={() => !here && onAdd(at)}
          data-cmp-addhere
        >
          <IcPlus size={14} />
          เพิ่มเฟรมนี้
        </button>
        <InfoTip title="เฟรมที่จะเทียบ" tip={FRAMES_TIP} />
      </div>
      <div className={"cmp-time" + (wrong ? " err" : "")}>
        <IcClock size={14} />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go()}
          placeholder="นาที:วินาที"
          aria-label="เวลาของเฟรมที่จะเพิ่ม"
          aria-invalid={wrong || undefined}
          title={wrong ? noTime || undefined : "เพิ่มเฟรมจากเวลาในต้นฉบับ"}
          inputMode="numeric"
          spellCheck={false}
          autoComplete="off"
          data-digits
          data-cmp-time
        />
        <button
          type="button"
          className={"icon-btn" + (noTime ? " off" : "")}
          aria-label="เพิ่มเฟรมจากเวลา"
          aria-disabled={!!noTime || undefined}
          title={noTime || "เพิ่มเฟรมที่เวลานี้แล้วไปดู"}
          onClick={go}
          data-cmp-addtime
        >
          <IcPlus size={15} />
        </button>
      </div>
    </div>
  );
}
