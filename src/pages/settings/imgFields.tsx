/* ช่องตัวเลขกับแถบเลื่อนเป็นขั้นของแถวรูปกราฟที่บันทึก (GraphImgRows) ช่องที่ใช้ไม่ได้จางไว้พร้อมเหตุผล (แบ่งไฟล์ BUGS ข้อ 1294) */
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Range } from "../../components/ui";

/** ช่องที่ใช้กับชนิดไฟล์นี้ไม่ได้ จางไว้ ชี้แล้วขึ้นเหตุผลและเคอร์เซอร์บอกว่ากดไม่ได้ · กันกดในโค้ด ไม่ใช้ pointer-events: none ที่ทำให้ชี้แล้วเงียบ (AUDIT ข้อ 155) */
const blockOff = (reason?: string) =>
  reason
    ? {
        title: reason,
        onPointerDownCapture: (e: React.PointerEvent) => {
          e.preventDefault();
          e.stopPropagation();
        },
        onClickCapture: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        },
        onKeyDownCapture: (e: React.KeyboardEvent) => {
          if (e.key !== "Tab") {
            e.preventDefault();
            e.stopPropagation();
          }
        },
      }
    : {};
export function NumField({
  value,
  min,
  max,
  label,
  unit,
  onCommit,
  data,
  reason,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  unit: string;
  onCommit: (v: number) => void;
  data: string;
  reason?: string;
}) {
  const [txt, setTxt] = useState<string | null>(null);
  const off = !!reason;
  const done = () => {
    if (txt == null) return;
    const v = parseInt(txt, 10);
    if (!Number.isNaN(v)) onCommit(Math.max(min, Math.min(max, v)));
    setTxt(null);
  };
  return (
    <label className={"imgnum" + (off ? " off" : "")} {...blockOff(reason)}>
      <input
        value={txt ?? String(value)}
        inputMode="numeric"
        readOnly={off}
        tabIndex={off ? -1 : undefined}
        aria-label={label}
        aria-disabled={off || undefined}
        onChange={(e) => setTxt(e.target.value.replace(/[^0-9]/g, ""))}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        {...{ [data]: "" }}
      />
      <span>{unit}</span>
    </label>
  );
}
/** แถบเลื่อนเป็นขั้น ขีดกับป้ายตามระดับแบบแผงตั้งค่าเสียง · ลากแล้วเลขในช่องขยับตาม บันทึกเมื่อหยุดลาก ไม่เขียนไฟล์ตั้งค่าทุกเฟรม
    (พี่กันสั่ง 9 พ.ย. 2569 "ขอเส้นยาว ๆ ที และแบ่งตามช่อง แบ่งตามระดับได้" · "ตอนเลื่อนบาร์ เลขมันจะขยับด้วย") */
export function ImgSlide({
  value,
  stops,
  major,
  fineMarks,
  label,
  onDrag,
  onCommit,
  reason,
  data,
}: {
  value: number;
  stops: number[];
  major?: number[];
  fineMarks: number[];
  label: string;
  onDrag: (v: number) => void;
  onCommit: (v: number) => void;
  reason?: string;
  data: string;
}) {
  const off = !!reason;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  // ติ๊กแล้วเลื่อนละเอียดทีละ 1 ไม่ติดขั้น (พี่กันสั่ง 9 พ.ย. 2569 "เราขอทุกบาร์ มีติ๊กแล้วมันจะเปลี่ยนเป็นเลื่อนละเอียด") · จำแยกแต่ละแถบในเครื่องนี้
  const key = "ms.imgFine." + data;
  const [fine, setFine] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () => {
    const v = !fine;
    setFine(v);
    try {
      localStorage.setItem(key, v ? "1" : "0");
    } catch {
      /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
    }
  };
  const push = (v: number) => {
    onDrag(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onCommit(v), 250);
  };
  const n = stops.length,
    lo = stops[0],
    hi = stops[n - 1],
    marks = major ?? stops;
  const stepPct = (i: number) => (i / (n - 1)) * 100 + "%",
    finePct = (x: number) => ((x - lo) / (hi - lo)) * 100 + "%";
  const at = stops.reduce((best, x, i) => (Math.abs(x - value) < Math.abs(stops[best] - value) ? i : best), 0);
  return (
    <div className={"imgslidebox" + (off ? " off" : "")} aria-hidden={off || undefined} {...blockOff(reason)}>
      <button
        type="button"
        role="checkbox"
        aria-checked={fine}
        className={"imgfine" + (fine ? " on" : "")}
        tabIndex={off ? -1 : undefined}
        title="ติ๊กแล้วเลื่อนละเอียดทีละ 1 ไม่ติดขั้น"
        onClick={toggle}
        {...{ [data + "-fine"]: "" }}
      >
        <i aria-hidden="true">
          {fine && (
            <Swap
              L={LuCheck}
              c={
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7" />
                </svg>
              }
            />
          )}
        </i>
        ละเอียด
      </button>
      <div className="stepw imgslide" {...{ [data]: "" }}>
        {fine ? (
          <Range
            label={label + " แบบละเอียด"}
            min={lo}
            max={hi}
            value={Math.max(lo, Math.min(hi, value))}
            format={(v) => String(v)}
            onChange={push}
          />
        ) : (
          <Range
            label={label}
            min={0}
            max={n - 1}
            value={at}
            format={(i) => String(stops[i])}
            onChange={(i) => push(stops[i])}
          />
        )}
        <div className="ticks" aria-hidden="true">
          {fine
            ? fineMarks.map((x) => <i key={x} className="mj" style={{ left: finePct(x) }} />)
            : stops.map((x, i) => (
                <i key={x} style={{ left: stepPct(i) }} className={marks.includes(x) ? "mj" : undefined} />
              ))}
        </div>
        <div className="tlabels" aria-hidden="true">
          {fine
            ? fineMarks.map((x) => (
                <span key={x} style={{ left: finePct(x) }}>
                  {x}
                </span>
              ))
            : marks.map((x) => (
                <span key={x} style={{ left: stepPct(stops.indexOf(x)) }}>
                  {x}
                </span>
              ))}
        </div>
      </div>
    </div>
  );
}
