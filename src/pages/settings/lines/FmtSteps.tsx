/* กราฟขั้นบันได จำนวนไฟล์ที่จัดบรรทัดแล้วสะสมตามวันที่จัด ชี้แล้วบอกวันที่กับจำนวน (แยกจาก FmtDialog.tsx BUGS ข้อ 726.1) */
import { useMemo, useState, type MouseEvent } from "react";
import type { FmtRow } from "./fmtData";
import { fmt, thDate } from "./lineCalc";

const W = 420;
const H = 250;
const L = 34;
const R = 14;
const T = 14;
const B = 28;
const DAY = 86_400_000;

export default function FmtSteps({ rows }: { rows: FmtRow[] }) {
  const [at, setAt] = useState<number | null>(null);
  const pts = useMemo(() => {
    const per = new Map<string, number>();
    for (const r of rows) if (r.at) per.set(r.at, (per.get(r.at) ?? 0) + 1);
    let sum = 0;
    return [...per]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, n]) => ({ d, n, sum: (sum += n), t: Date.parse(d) }));
  }, [rows]);
  const first = pts[0];
  const end = pts.at(-1);
  if (!first || !end) return <div className="small fmb-none">ยังไม่มีไฟล์ที่จัดแล้ว</div>;

  const t0 = first.t - DAY;
  const top = Math.ceil(end.sum / 5) * 5;
  const x = (t: number) => L + ((t - t0) / Math.max(DAY, end.t - t0)) * (W - L - R);
  const y = (n: number) => H - B - (n / top) * (H - T - B);
  const path = `M${x(t0)} ${y(0)}` + pts.map((p) => `H${x(p.t)}V${y(p.sum)}`).join("");
  const near = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const gaps = pts.map((p) => Math.abs(x(p.t) - px));
    setAt(gaps.indexOf(Math.min(...gaps)));
  };
  const p = at == null ? undefined : pts[at];
  return (
    <div className="fmb-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`จัดแล้วสะสม ${end.sum} ไฟล์`}
        onMouseMove={near}
        onMouseLeave={() => setAt(null)}
        data-fmt-chart
      >
        {[0, top / 2, top].map((n) => (
          <g key={n}>
            <line x1={L} x2={W - R} y1={y(n)} y2={y(n)} className="fmb-grid" />
            <text x={L - 6} y={y(n) + 4} textAnchor="end">
              {Math.round(n)}
            </text>
          </g>
        ))}
        <path d={`${path}V${y(0)}Z`} className="fmb-area" />
        <path d={path} className="fmb-line" />
        {p && <line x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} className="fmb-cross" />}
        {pts.map((q, i) => (
          <circle key={q.d} cx={x(q.t)} cy={y(q.sum)} r={at === i ? 6 : 4.5} className="fmb-dot" />
        ))}
        <text x={x(first.t)} y={H - 8} textAnchor={pts.length > 1 ? "start" : "middle"}>
          {thDate(first.d)}
        </text>
        {pts.length > 1 && (
          <text x={W - R} y={H - 8} textAnchor="end">
            {thDate(end.d)}
          </text>
        )}
      </svg>
      {p && (
        <div
          className="fmb-tip"
          style={{ left: `${Math.min(80, Math.max(20, (x(p.t) / W) * 100))}%` }}
          role="tooltip"
          data-fmt-tip
        >
          <b>{fmt(p.sum)} ไฟล์</b>
          <span>
            {thDate(p.d)} เพิ่ม {p.n} ไฟล์
          </span>
        </div>
      )}
    </div>
  );
}
