/* กราฟพื้นที่ซ้อนของหัวข้อบรรทัดโค้ด ทุก commit ตามลำดับ ปักหมุดเลขรุ่น ชี้แล้วขึ้นตัวเลขของ commit นั้น (BUGS ข้อ 160)
   แกนนอนเว้นระยะเท่ากันทุก commit ไม่ใช่ตามเวลา (หลาย commit ในวันเดียวกันจะได้ไม่เบียด) ป้ายวันที่ใต้แกนบอกเวลา
   ใช้ทั้งหน้าบรรทัดและหน้าไฟล์ แต่ละหน้าส่งชั้นข้อมูล ยอดรวม และดาวมาเอง (BUGS ข้อ 1178)
   แต่ละชั้นเว้นเส้นสีพื้นบาง ๆ คั่น (สกิลกราฟ ข้อเว้นช่องระหว่างพื้นที่ซ้อน) · สีของชั้นตามกลุ่มหรือชนิดบรรทัด ไม่เปลี่ยนตามจำนวนที่เลือก
   ซูมแบบหน้ากราฟเสียง Ctrl หมุนล้อซูมตรงที่ชี้ Shift หมุนล้อหรือกดลากเลื่อน เส้น commit ย่อยขึ้นเมื่อซูมจนห่างพอ (BUGS ข้อ 214)
   ขนาดอยู่ useChartSize ตำแหน่งทุกอย่างคำนวณที่ lineChartCalc หมุดอยู่ LineChartMarks กล่องตัวเลขอยู่ LineChartTip */
import { useEffect, useRef, useState } from "react";
import { TimeScroll } from "../../graph/lanes/TimeScroll";
import { VZoom } from "../../graph/zoom";
import LineChartLayers from "./LineChartLayers";
import LineChartMarks from "./LineChartMarks";
import LineChartTip from "./LineChartTip";
import LineZoomBar from "./LineZoomBar";
import { fmt, thDate } from "./lineCalc";
import { ML, MR, MT, layoutChart, type Pt, type Series, type Shape } from "./lineChartCalc";
import type { Star } from "./lineMarks";
import { useChartSize } from "./useChartSize";
import type { LineZoom } from "./useLineZoom";

type Props = {
  pts: Pt[];
  series: Series[];
  /** ยอดรวมของแต่ละจุด */ total: (number | null)[];
  shape?: Shape;
  stars: Star[];
  dark: boolean;
  z: LineZoom;
  /** ชื่อกราฟกับหน่วย ให้โปรแกรมอ่านจอ */ name: string;
  unit: string;
  /** ชื่อแถวรวมในกล่องตัวเลข */ totalName?: string;
  show?: (v: number | null) => string;
  /** ไม่มีแถวซูมเหนือกราฟ หน้าที่เรียกวางแถวซูมเอง */ bare?: boolean;
  /** ตัวเลขบนแกนตั้ง */ tick?: (v: number) => string;
  /** ชั้นที่เน้น ชั้นอื่นจางลง ใช้ตอนชี้ชื่อในรายการข้างกราฟ */ focus?: string | null;
};
const plain = (v: number | null) => fmt(v ?? 0);

export default function LineChart(p: Props) {
  const { pts, series, total, shape = "area", stars, dark, z, show = plain } = p;
  const { box, svgBox, w, H, svgTop } = useChartSize();
  const [hover, setHover] = useState<number | null>(null);
  const layout = layoutChart({ pts, series, total, shape, z, w, H });
  const { N, pw, ph, ticks, X, Y, marks, dates } = layout;
  const { a, b, span } = z;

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
      {!p.bare && <LineZoomBar z={z} where="above" />}
      <svg
        ref={svgBox}
        width={w}
        height={H}
        role="img"
        aria-label={`${p.name} ${N} จุด ตั้งแต่ ${N ? thDate(pts[0].d) : ""} ถึงตอนนี้ ล่าสุด ${show(total[N - 1] ?? 0)} ${p.unit}`}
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
              {(p.tick ?? fmt)(t)}
            </text>
          </g>
        ))}
        <g clipPath="url(#lst-clip)">
          <g clipPath="url(#lst-clip-plot)">
            <LineChartLayers layout={layout} shape={shape} hovering={hover != null} focus={p.focus} />
          </g>
          <LineChartMarks pts={pts} layout={layout} stars={stars} dark={dark} />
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
          total={total[hover]}
          totalName={p.totalName}
          show={show}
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
