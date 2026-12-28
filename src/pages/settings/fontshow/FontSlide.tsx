/* หน้าโชว์ฟอนต์ แถบเลื่อนค่าหนึ่งแถว มีขีดกับตัวเลขใต้แถบ และช่องพิมพ์ค่าเอง (BUGS ข้อ 1314)
   ลากใกล้ขีดแล้วหยุดที่ขีด ค่าระหว่างขีดใช้ปุ่มลูกศรหรือพิมพ์ในช่อง */
import { useRef, useState } from "react";
import { digitKey } from "../../../components/ColorPick";
import { Range } from "../../../components/ui";

/** ใกล้ขีดไม่เกินเท่านี้ของความยาวแถบถือว่าตรงขีด */
const NEAR = 0.012;

export default function FontSlide(p: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  ticks: number[];
  unit?: string;
  /** จำนวนตำแหน่งทศนิยมที่แสดง */ digits?: number;
  onChange: (v: number) => void;
}) {
  const { min, max, step } = p,
    ticks = p.ticks.filter((t) => t >= min && t <= max),
    show = (v: number) => v.toFixed(p.digits ?? 0);
  const [text, setText] = useState<string | null>(null),
    drag = useRef(false);
  const set = (v: number) =>
    p.onChange(Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(p.digits ?? 0)));
  const slide = (v: number) => {
    setText(null);
    const t = drag.current && ticks.find((x) => Math.abs(x - v) <= (max - min) * NEAR);
    set(typeof t === "number" ? t : v);
  };
  // พิมพ์อยู่ค่าเข้าทันทีเมื่ออยู่ในช่วง ออกจากช่องหรือกด Enter ค่าที่เกินช่วงใช้ค่าสุดทาง
  const type = (t: string) => {
    setText(t);
    const v = t.trim() ? Number(t) : NaN;
    if (v >= min && v <= max) set(v);
  };
  const done = () => {
    const v = text?.trim() ? Number(text) : NaN;
    if (!Number.isNaN(v)) set(v);
    setText(null);
  };
  return (
    <div className="fs-slide" data-fs-slide={p.id}>
      <span>{p.label}</span>
      <span className="qnum">
        <input
          value={text ?? show(p.value)}
          inputMode="decimal"
          maxLength={6}
          aria-label={`${p.label} พิมพ์เลข ${show(min)} ถึง ${show(max)}`}
          title={`พิมพ์เลข ${show(min)} ถึง ${show(max)}`}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => type(e.target.value.replace(/[^\d.-]/g, ""))}
          onBlur={done}
          onKeyDown={(e) => {
            const d = { ArrowUp: step, ArrowDown: -step }[e.key];
            if (e.key === "Enter") e.currentTarget.blur();
            else if (d) {
              e.preventDefault();
              setText(null);
              set(p.value + d);
            } else digitKey(e, type, 6);
          }}
        />
        {!!p.unit && <span className="fs-unit">{p.unit}</span>}
      </span>
      <div
        className="fs-bar"
        onPointerDownCapture={() => (drag.current = true)}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
      >
        <Range
          value={p.value}
          min={min}
          max={max}
          step={step}
          ticks={ticks}
          label={p.label}
          format={(v) => `${show(v)} ${p.unit ?? ""}`.trim()}
          onChange={slide}
        />
        <div className="fs-marks">
          {ticks.map((t) => (
            <button
              key={t}
              type="button"
              tabIndex={-1}
              className={t === p.value ? "on" : ""}
              style={{ left: `${((t - min) / (max - min)) * 100}%` }}
              title={`${p.label} ${t}`}
              data-fs-mark={t}
              onClick={() => {
                setText(null);
                set(t);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
