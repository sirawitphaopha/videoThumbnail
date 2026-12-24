/* เส้นคะแนนทั้งเรื่อง ขอบบนคือเหมือนต้นฉบับกว่าเสมอ หลุมคือฉากที่ภาพเสีย · ชี้แล้วอ่านค่า กดแล้วไปเฟรมนั้น (แผน encode ชั้น 4.2) */
import { memo, useMemo, useRef, useState } from "react";
import type { ScoreRun } from "../../../lib/api/lab";
import { linePath, pointAt, scaleOf, SCORES, scoreText } from "../../../lib/encode/labScore";
import { clock } from "../../framegrab/grabCalc";

/** หน่วยของเส้นในกรอบ ยืดเต็มช่องด้วย svg เอง */
const W = 1000,
  H = 100;
/** กดห่างจากเลขของจุดที่แย่สุดไม่เกินเท่านี้ ไปที่จุดนั้นพอดี หน่วยเป็นจุดภาพ */
const SNAP = 9;

type Props = { run: ScoreRun; at: number; onGo: (at: number) => void };
export default memo(function ScoreGraph({ run, at, onGo }: Props) {
  const { kind, points, worst } = run,
    box = useRef<HTMLDivElement>(null),
    [seen, setSeen] = useState<[number, number] | null>(null);
  const { scale, line, from, long } = useMemo(() => {
    const scale = scaleOf(kind, points),
      from = points[0]?.[0] ?? 0;
    return { scale, line: linePath(points, scale, W, H), from, long: (points.at(-1)?.[0] ?? 0) - from || 1 };
  }, [kind, points]);
  const left = (t: number) => `${(Math.min(1, Math.max(0, (t - from) / long)) * 100).toFixed(3)}%`,
    top = (v: number) => `${(Math.min(1, Math.max(0, scale.y(v))) * 100).toFixed(2)}%`;
  /** จุดใต้เมาส์ ใกล้จุดที่แย่สุดได้จุดนั้น */
  const under = (x: number): [number, number] | null => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return null;
    const t = from + ((x - r.left) / r.width) * long,
      snap = worst.find((w) => (Math.abs(w.at - t) / long) * r.width < SNAP);
    return snap ? [snap.at, snap.value] : pointAt(points, t);
  };
  return (
    <div className="score-plot">
      <div
        ref={box}
        className="score-area"
        onPointerMove={(e) => setSeen(under(e.clientX))}
        onPointerLeave={() => setSeen(null)}
        onClick={(e) => {
          const p = under(e.clientX);
          if (p) onGo(p[0]);
        }}
      >
        {scale.ticks.map(({ value, text }) => (
          <span key={value} className="score-tick" style={{ top: top(value) }}>
            <i>{text}</i>
          </span>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="score-fill" d={`${line}L${W} ${H}L0 ${H}Z`} />
          <path className="score-line" d={line} />
        </svg>
        <span className="score-now" style={{ left: left(at) }} />
        {worst.map((w, i) => (
          <span key={w.at} className="score-dot" style={{ left: left(w.at), top: top(w.value) }} aria-hidden="true">
            {i + 1}
          </span>
        ))}
        {seen && (
          <span
            className={"score-seen" + ((seen[0] - from) / long > 0.6 ? " flip" : "")}
            style={{ left: left(seen[0]) }}
          >
            <i>
              {SCORES[kind].name} {scoreText(kind, seen[1])} ที่ {clock(seen[0] * 1000, false)}
            </i>
          </span>
        )}
      </div>
      <div className="score-times" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((part) => (
          <span key={part}>{clock((from + long * part) * 1000, false)}</span>
        ))}
      </div>
    </div>
  );
});
