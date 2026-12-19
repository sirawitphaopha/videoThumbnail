/* กราฟพื้นที่ซ้อนของหัวข้อบรรทัดโค้ด ทุก commit ตามลำดับ ปักหมุดเลขรุ่น ชี้แล้วขึ้นตัวเลขของ commit นั้น (BUGS ข้อ 160)
   แกนนอนเว้นระยะเท่ากันทุก commit ไม่ใช่ตามเวลา (หลาย commit ในวันเดียวกันจะได้ไม่เบียด) ป้ายวันที่ใต้แกนบอกเวลา
   แต่ละชั้นเว้นเส้นสีพื้นบาง ๆ คั่น (สกิลกราฟ ข้อเว้นช่องระหว่างพื้นที่ซ้อน) · สีของชั้นตามกลุ่มหรือชนิดบรรทัด ไม่เปลี่ยนตามจำนวนที่เลือก
   ซูมแบบหน้ากราฟเสียง Ctrl หมุนล้อซูมตรงที่ชี้ Shift หมุนล้อหรือกดลากเลื่อน เส้น commit ย่อยขึ้นเมื่อซูมจนห่างพอ (BUGS ข้อ 214)
   ขนาดอยู่ useChartSize ตำแหน่งทุกอย่างคำนวณที่ lineChartCalc หมุดอยู่ LineChartMarks กล่องตัวเลขอยู่ LineChartTip */
import { useEffect, useMemo, useRef, useState } from "react";
import { TimeScroll, VZoom } from "../../graph/zoom";
import LineChartMarks from "./LineChartMarks";
import LineChartTip from "./LineChartTip";
import LineZoomBar from "./LineZoomBar";
import { fmt, thDate, type Filter } from "./lineCalc";
import { ML, MR, MT, layoutChart, seriesOf, type Pt } from "./lineChartCalc";
import type { Group, Point } from "./lineData";
import { milestoneHits } from "./lineMarks";
import { useChartSize } from "./useChartSize";
import type { Stack } from "./useLineFilter";
import type { LineZoom } from "./useLineZoom";

type Props = { points: Point[]; now?: Pt; groups: Group[]; filter: Filter; stack: Stack; dark: boolean; z: LineZoom };

export default function LineChart({ points, now, groups, filter, stack, dark, z }: Props) {
  const { box, svgBox, w, H, svgTop } = useChartSize();
  const [hover, setHover] = useState<number | null>(null);
  const pts: Pt[] = useMemo(() => (now ? [...points, now] : points), [points, now]);
  const series = useMemo(() => seriesOf(pts, groups, filter, stack, dark), [pts, groups, filter, stack, dark]);
  const layout = layoutChart({ pts, series, groups, stack, z, w, H });
  const { N, pw, ph, tot, ticks, X, Y, areas, marks, dates } = layout;
  const { a, b, span } = z;
  // หลักไมล์ของตัวโปรแกรม ป้ายวางในกราฟใต้ขอบบน ฝั่งที่มีที่ว่าง (จุดอยู่ครึ่งขวาวางป้ายทางซ้ายของเส้น)
  const miles = useMemo(() => milestoneHits(pts, groups), [pts, groups]);

  const idxAt = (clientX: number) => {
    const r = svgBox.current?.getBoundingClientRect();
    if (!r) return 0;
    return a + ((clientX - r.left - ML) / pw) * span;
  };
  // กดลากเลื่อนช่วงที่ดูตอนซูมอยู่ (แบบหน้ากราฟเสียง) ระหว่างลากไม่ขึ้นกล่องตัวเลข
  const drag = useRef<{ x: number; c: number } | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (drag.current) {
      z.panTo(drag.current.c - ((e.clientX - drag.current.x) / pw) * span);
      return;
    }
    // ชี้ชิดขอบซ้ายขวาไม่เกิน 3 จุดได้จุดแรกกับจุดสุดท้ายในช่วงที่ดูเสมอ ดูทั้งหมดแต่ละ commit ห่างไม่ถึงจุดเดียว ปัดเศษแล้วขอบขวาตกไป commit ก่อนตอนนี้ (BUGS ข้อ 482.1)
    const rx = e.clientX - (svgBox.current?.getBoundingClientRect().left ?? 0);
    const i =
      N <= 1
        ? 0
        : rx >= ML + pw - 3
          ? Math.floor(b + 0.001)
          : rx <= ML + 3
            ? Math.ceil(a - 0.001)
            : Math.round(idxAt(e.clientX));
    setHover(Math.max(Math.ceil(a - 0.001), Math.min(Math.floor(b + 0.001), i)));
  };
  // Ctrl หมุนล้อ ซูมตรงที่ชี้ · Shift หมุนล้อ หรือเลื่อนแนวนอนของทัชแพด เลื่อนซ้ายขวา · หมุนล้อเฉย ๆ เลื่อนหน้าตามปกติ
  useEffect(() => {
    const el = svgBox.current;
    if (!el) return;
    const fn = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        z.zoomBy(e.deltaY < 0 ? 0.5 : 2, idxAt(e.clientX));
      } else if (z.zoomed && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
        e.preventDefault();
        z.panTo((a + b) / 2 + ((e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) / Math.max(1, pw)) * span);
      }
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  });
  const hp = hover != null && !grabbing ? pts[hover] : null;
  const tipLeft = hover != null && X(hover) > w * 0.62;

  return (
    <div className="lst-chart" ref={box} data-lines-chart>
      <LineZoomBar z={z} where="above" />
      <svg
        ref={svgBox}
        width={w}
        height={H}
        role="img"
        aria-label={`กราฟบรรทัดโค้ด ${N} จุด ตั้งแต่ ${N ? thDate(pts[0].d) : ""} ถึงตอนนี้ ล่าสุดรวม ${fmt(tot[N - 1] ?? 0)} บรรทัด`}
      >
        <defs>
          <clipPath id="lst-clip">
            <rect x={ML} y={0} width={pw} height={H} />
          </clipPath>
          <clipPath id="lst-clip-plot">
            <rect x={ML} y={MT - 4} width={pw} height={ph + 4} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ML} x2={w - MR} y1={Y(t)} y2={Y(t)} className="lst-grid" />
            <text x={ML - 8} y={Y(t) + 4} textAnchor="end" className="lst-axis">
              {fmt(t)}
            </text>
          </g>
        ))}
        <g clipPath="url(#lst-clip)">
          <g clipPath="url(#lst-clip-plot)">
            {areas.map((ar) => (
              <path
                key={ar.s.key}
                d={ar.d}
                fill={ar.s.color}
                opacity={hover != null ? 0.92 : 1}
                data-lines-area={ar.s.key}
              />
            ))}
            {areas.map((ar) => (
              <path key={ar.s.key + "e"} d={ar.edge} className="lst-edge" />
            ))}
          </g>
          <LineChartMarks pts={pts} layout={layout} miles={miles} dark={dark} />
          {hover != null && !grabbing && (
            <line x1={X(hover)} x2={X(hover)} y1={MT - 4} y2={MT + ph} className="lst-cross" />
          )}
        </g>
        {/* เลขรุ่นอยู่นอกที่ตัด เลขที่ชิดขอบขวาไม่ถูกตัดครึ่ง (BUGS ข้อ 214.5) */}
        {marks.map((m) =>
          m.row >= 0 ? (
            <text
              key={"t" + m.label + m.x}
              x={m.tx}
              y={m.row === 0 ? 12 : 29}
              textAnchor="middle"
              className={m.hot ? "lst-mlab hot" : "lst-mlab"}
              data-lines-mlab={m.label}
            >
              {m.label}
            </text>
          ) : null,
        )}
        <line x1={ML} x2={w - MR} y1={MT + ph} y2={MT + ph} className="lst-base" />
        {dates.map((d) => (
          <text key={d.i} x={d.x} y={H - 8} textAnchor={d.anchor} className="lst-axis">
            {d.text}
          </text>
        ))}
        <rect
          x={ML}
          y={MT - 4}
          width={pw}
          height={ph + 4}
          fill="transparent"
          className={z.zoomed ? (grabbing ? "lst-hit grabbing" : "lst-hit grab") : "lst-hit"}
          onPointerMove={onMove}
          onPointerLeave={() => {
            if (!drag.current) setHover(null);
          }}
          onPointerDown={(e) => {
            if (!z.zoomed || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, c: (a + b) / 2 };
            setGrabbing(true);
          }}
          onPointerUp={() => {
            drag.current = null;
            setGrabbing(false);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setGrabbing(false);
          }}
          data-lines-hit
        />
      </svg>
      {/* แถบซูมแนวตั้งในที่ว่างขวาของกราฟ สูงเท่าพื้นที่กราฟ (BUGS ข้อ 214.4) */}
      <div className="lst-vzoom" style={{ top: svgTop + MT - 4, height: ph + 4 }} data-lines-vzoom>
        <VZoom value={z.vz} onChange={z.setVz} />
      </div>
      {/* จองที่แถบเลื่อนไว้ตลอด ซูมเข้าออกแล้วตารางข้างล่างไม่กระโดด (BUGS ข้อ 214.2) */}
      {z.zoomed ? (
        <TimeScroll dur={z.full} t0={a} t1={b} left={ML} right={MR} onPan={z.panTo} />
      ) : (
        <div className="lst-tsph" aria-hidden="true" />
      )}
      {hover != null && hp && (
        <LineChartTip
          p={hp}
          i={hover}
          series={series}
          total={tot[hover]}
          left={tipLeft}
          style={{
            top: svgTop + 24,
            left: tipLeft ? undefined : X(hover) + 12,
            right: tipLeft ? w - X(hover) + 12 : undefined,
          }}
        />
      )}
    </div>
  );
}
