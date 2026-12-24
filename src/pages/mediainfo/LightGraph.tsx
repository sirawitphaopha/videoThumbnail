/* กราฟความสว่างทั้งเรื่อง แกนเดียวหน่วย nits · เส้นบนคือจุดที่สว่างสุดของฉาก พื้นทึบคือค่าเฉลี่ย (แผน encode ชั้น 5.2) */
import { memo, useMemo, useRef, useState } from "react";
import type { LightCurve } from "../../lib/api/dynamic";
import { axisOf, nitsText, sceneAt, stepPath } from "../../lib/light";
import { clock } from "../framegrab/grabCalc";

/** หน่วยของเส้นในกรอบ ยืดเต็มช่องด้วย svg เอง */
const W = 1000,
  H = 100;
export type Shown = { max: boolean; avg: boolean };

type Props = { curve: LightCurve; seconds: number; shown: Shown };
export default memo(function LightGraph({ curve, seconds, shown }: Props) {
  const { points, peak, peakAt } = curve,
    box = useRef<HTMLDivElement>(null),
    [at, setAt] = useState<number | null>(null);
  const { axis, max, avg } = useMemo(() => {
    const axis = axisOf(peak);
    return {
      axis,
      max: stepPath(points, "max", axis, seconds, W, H),
      avg: stepPath(points, "avg", axis, seconds, W, H),
    };
  }, [points, peak, seconds]);
  const left = (t: number) => `${(Math.min(1, t / (seconds || 1)) * 100).toFixed(3)}%`,
    seen = at === null ? null : sceneAt(points, at);
  return (
    <div className="light-plot" data-dv-graph={curve.kind} data-top={axis.top}>
      <div
        ref={box}
        className="light-area"
        role="img"
        aria-label={`ความสว่างทั้งเรื่อง สว่างสุด ${nitsText(peak)}`}
        onPointerMove={(e) => {
          const r = box.current!.getBoundingClientRect();
          setAt(((e.clientX - r.left) / r.width) * seconds);
        }}
        onPointerLeave={() => setAt(null)}
      >
        {axis.ticks.map((t) => (
          <span key={t} className="light-tick" style={{ top: `${(axis.y(t) * 100).toFixed(2)}%` }}>
            <i>{t.toLocaleString("en-US")}</i>
          </span>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {shown.avg && <path className="light-avg" d={`${avg}V${H}H0Z`} />}
          {shown.max && <path className="light-max" d={max} />}
        </svg>
        {shown.max && (
          <span
            className="light-peak"
            style={{ left: left(peakAt), top: `${(axis.y(peak) * 100).toFixed(2)}%` }}
            title={`สว่างสุดทั้งเรื่อง ${nitsText(peak)}`}
            data-light-peak
          />
        )}
        {seen && (
          <span className={"light-seen" + (at! / seconds > 0.6 ? " flip" : "")} style={{ left: left(at!) }}>
            <i data-light-seen>
              {clock(seen.at * 1000, false)} สูงสุด {nitsText(seen.max)} เฉลี่ย {nitsText(seen.avg)}
              {seen.min !== null && ` ต่ำสุด ${nitsText(seen.min)}`}
            </i>
          </span>
        )}
      </div>
      <div className="light-times" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((part) => (
          <span key={part}>{clock(seconds * part * 1000, false)}</span>
        ))}
      </div>
    </div>
  );
});
