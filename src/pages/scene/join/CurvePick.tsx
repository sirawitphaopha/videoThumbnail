/* เลือกรูปโค้งของเสียงรอยต่อ เห็นเป็นรูปทั้งปุ่มและรายการ (BUGS ข้อ 1112) · เส้นวาดจากสูตรเดียวกับ ffmpeg
   ปุ่มอยู่ชิดขอบขวาของจอ รายการจึงกางชิดขวาของปุ่มด้วย WordMenu ดรอปดาวน์กลางกางไปทางขวาแล้วชื่อไม่มีที่ */
import { useRef, useState } from "react";
import { IbTick, IcChevronDown } from "../../../components/icons";
import { curvePath, CURVES, type Curve } from "../../../lib/scene/curves";
import WordMenu from "../WordMenu";

const W = 9,
  H = 11;
/** เบาลงแล้วดังขึ้น */
const Shape = ({ curve }: { curve: Curve }) => (
  <svg className="sj-curve" width="20" height="13" viewBox="-0.5 -1 20 13" aria-hidden="true">
    <path d={curvePath(curve, W, H, true)} />
    <path d={curvePath(curve, W, H)} transform={`translate(${W + 1} 0)`} />
  </svg>
);

type PickProps = {
  value: string;
  label: string;
  /** ยังเลือกไม่ได้เพราะอะไร */
  off?: string;
  onChange: (id: string) => void;
};
export default function CurvePick({ value, label, off, onChange }: PickProps) {
  const [open, setOpen] = useState(false),
    btn = useRef<HTMLButtonElement>(null),
    now = CURVES.find((c) => c.id === value) ?? CURVES[0]!;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={"dd sj-curveb" + (off ? " off" : "")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label} ${now.name}`}
        aria-disabled={off ? true : undefined}
        title={off ?? `รูปโค้ง ${now.name}`}
        onClick={() => !off && setOpen(!open)}
        data-sc-curve={value}
      >
        <Shape curve={now} />
        <IcChevronDown />
      </button>
      {open && (
        <WordMenu from={btn} label={label} width={218} onClose={() => setOpen(false)}>
          {CURVES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={c === now}
              className={"opt" + (c === now ? " on" : "")}
              onClick={() => {
                setOpen(false);
                onChange(c.id);
              }}
              data-sc-curve-pick={c.id}
            >
              <span className="opt-i">
                <Shape curve={c} />
              </span>
              <span className="opt-t">{c.name}</span>
              {c === now && <IbTick size={14} />}
            </button>
          ))}
        </WordMenu>
      )}
    </>
  );
}
