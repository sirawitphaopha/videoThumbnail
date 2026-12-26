/* กราฟความยาวของไฟล์ จุดบนเส้นคือ commit สีบอกว่าทำอะไร กดแล้วบอกว่าวันนั้นเกิดอะไร (มอค BUGS ข้อ 1214.2)
   ตามรอยไฟล์ที่ย้ายหรือเปลี่ยนชื่อ เส้นจึงเริ่มวันที่สร้างจริง · จุดที่ใกล้กันรวมเป็นจุดเดียวมีเลขกำกับ */
import { useLayoutEffect, useRef, useState } from "react";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import { dayText } from "../../../src/pages/settings/lines/tree/treeData";
import { KIND, type Card, type LogKind, type Step } from "./cardData";
import { StepRow } from "./CardBits";
import { IbBack, IbNext } from "../../../src/components/icons";

type Dot = { x: number; y: number; from: number; to: number; kind: LogKind };
/** จุดที่เมาส์ชี้อยู่บนเส้น */
type Spot = { x: number; y: number; lines: number; day: string; /** จุดที่รวมหลาย commit บอกว่าทำกี่ครั้ง */ did?: string };
const GAP = 13;

/** ตำแหน่งจุดกับเส้น · รวม commit ที่ห่างกันไม่ถึง GAP จุดภาพ · find หาว่าตรงตำแหน่งนั้นคือวันไหน ยาวกี่บรรทัด */
function layout(log: Step[], w: number, h: number) {
  const t0 = Date.parse(log[0].at),
    t1 = Math.max(Date.now(), t0 + 3_600_000),
    top = Math.max(...log.map((s) => s.lines), 1);
  const x = (s: Step) => 8 + ((Date.parse(s.at) - t0) / (t1 - t0)) * (w - 16),
    y = (v: number) => h - 8 - (v / top) * (h - 26);
  let d = "";
  const dots: Dot[] = [];
  log.forEach((s, i) => {
    const px = x(s),
      py = y(s.lines);
    d += i ? `H${px.toFixed(1)}V${py.toFixed(1)}` : `M${px.toFixed(1)},${py.toFixed(1)}`;
    const last = dots[dots.length - 1];
    if (last && px - last.x < GAP) Object.assign(last, { to: i, y: py, kind: s.kind });
    else dots.push({ x: px, y: py, from: i, to: i, kind: s.kind });
  });
  const find = (px: number): Spot => {
    const at = t0 + ((px - 8) / (w - 16)) * (t1 - t0),
      s = [...log].reverse().find((v) => Date.parse(v.at) <= at) ?? log[0],
      day = new Date(at);
    return {
      x: px,
      y: y(s.lines),
      lines: s.lines,
      day: dayText(
        [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, "0")).join("-"),
      ),
    };
  };
  return { d: `${d}H${w - 8}`, dots, top, find, y };
}

/** 22 พ.ย. หรือ 22 พ.ย. ถึง 25 พ.ย. ถ้าจุดนั้นรวมหลายวัน */
const span = (a: string, b: string) => (a === b ? dayText(a) : `${dayText(a)} ถึง ${dayText(b)}`);

type Props = {
  c: Card;
  /** ความสูงเทียบกับความสูงหน้าต่าง */ tall: number;
  /** จุดที่เลือก */ sel: number;
  onSel: (i: number) => void;
};

/** วัดความกว้างจริงของช่อง จอใหญ่เส้นยาวขึ้นแต่จุดกับเลขขนาดเดิม */
function useWidth() {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 300, vh: 800 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = () => setSize({ w: Math.round(el.clientWidth) || 300, vh: innerHeight });
    see();
    const ro = new ResizeObserver(see);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

function Chart({ c, w, h, sel, onSel }: Omit<Props, "tall"> & { w: number; h: number }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  if (!c.log.length) return <p className="fc-none">ไฟล์นี้ยังไม่ได้ commit จึงยังไม่มีเส้นทาง</p>;
  if (!c.log.some((s) => s.lines > 0)) return <p className="fc-none">ไฟล์นี้ไม่มีจำนวนบรรทัด</p>;
  const { d, dots, top, find } = layout(c.log, w, h);
  const here = dots.find((o) => sel >= o.from && sel <= o.to) ?? dots[dots.length - 1],
    many = here.to - here.from + 1;
  /** เส้นวิ่งตามเมาส์ ใกล้จุดไหนดูดเข้าจุดนั้นแล้วเลือก commit ของจุดนั้น */
  const track = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = Math.min(w - 8, Math.max(8, e.clientX - e.currentTarget.getBoundingClientRect().left)),
      o = dots.find((v) => Math.abs(v.x - px) < 10);
    if (!o) return setSpot(find(px));
    if (o !== here) onSel(o.from);
    const n = o.to - o.from + 1,
      day = (i: number) => c.log[i].at.slice(0, 10);
    setSpot({
      x: o.x,
      y: o.y,
      lines: c.log[o.to].lines,
      day: span(day(o.from), day(o.to)),
      did: n > 1 ? (o.from ? `แก้ ${n} ครั้ง` : `เกิดแล้วแก้ ${n - 1} ครั้ง`) : undefined,
    });
  };
  return (
    <>
      <div className="fc-plot" onPointerLeave={() => setSpot(null)}>
        <svg
          key={c.p}
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          role="group"
          aria-label={`ความยาวของไฟล์ มากสุด ${fmt(top)} บรรทัด`}
          onPointerMove={track}
        >
          <path d={`${d}V${h - 8}H8Z`} className="fill" />
          <path d={d} className="line" pathLength={1} />
          {spot && (
            <g className="cross" style={{ transform: `translateX(${spot.x}px)` }}>
              <path d={`M0 8V${h - 8}`} />
              <circle r="4" style={{ transform: `translateY(${spot.y}px)` }} />
            </g>
          )}
          {dots.map((o, k) => {
            const on = sel >= o.from && sel <= o.to,
              many = o.to - o.from + 1;
            const pick = () => onSel(on && many > 1 ? (sel < o.to ? sel + 1 : o.from) : o.from);
            return (
              <g key={o.from} transform={`translate(${o.x} ${o.y})`}>
                <g
                  className={`dot k-${o.kind}${on ? " on" : ""}${many > 1 ? " many" : ""}`}
                  style={{ animationDelay: `${200 + (k / dots.length) * 450}ms` }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${dayText(c.log[o.from].at.slice(0, 10))} ${many > 1 ? `${many} commit` : KIND[o.kind]} ${fmt(c.log[o.to].lines)} บรรทัด`}
                  onClick={pick}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick())}
                >
                  <circle r="13" className="hit" />
                  <circle className="ball" />
                  {many > 1 && (
                    <text y="3.5" textAnchor="middle">
                      {many}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
        {spot && (
          <span
            className="fc-bubble fc-onplot"
            // เลื่อนตามสัดส่วน ป้ายจึงไม่เลยขอบกราฟทั้งสองข้าง · จุดใกล้ขอบบนวางป้ายไว้ใต้จุดแทน ไม่ทับจุด
            style={{
              transform: `translate(${spot.x}px, ${spot.y >= 46 ? spot.y - 44 : spot.y + 16}px) translateX(${(-spot.x / w) * 100}%)`,
            }}
            data-fc-bubble
          >
            {spot.day} {spot.did && `${spot.did} เหลือ `}
            <b>{fmt(spot.lines)} บรรทัด</b>
          </span>
        )}
      </div>
      <figcaption className="small">
        <span>{dayText(c.log[0].at.slice(0, 10))}</span>
        <span>ยาวสุด {fmt(top)} บรรทัด</span>
        <span>ตอนนี้ {fmt(c.log[c.log.length - 1].lines)} บรรทัด</span>
      </figcaption>
      <div className="fc-pager" data-fc-pager>
        <button
          type="button"
          className="icon-btn"
          aria-label="commit ก่อนหน้า"
          title="commit ก่อนหน้า"
          disabled={sel <= 0}
          onClick={() => onSel(sel - 1)}
        >
          <IbBack size={14} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="commit ถัดไป"
          title="commit ถัดไป"
          disabled={sel >= c.log.length - 1}
          onClick={() => onSel(sel + 1)}
        >
          <IbNext size={14} />
        </button>
        <span>{many > 1 ? `ครั้งที่ ${sel - here.from + 1} จาก ${many} ในจุดนี้` : "จุดนี้มี commit เดียว"}</span>
        <b>{fmt(c.log[sel].lines)} บรรทัด</b>
      </div>
      {/* จอใหญ่ของแบบ 1 มีที่ว่างใต้กราฟ บอกทุก commit ของจุดที่ชี้ ข้อความเต็มไม่ตัด (filecard.css) */}
      <div className="fc-dotlist" data-fc-dotlist>
        {c.log.slice(here.from, here.to + 1).map((s, k) => {
          const i = here.from + k;
          return (
            <button
              key={s.hash}
              type="button"
              aria-pressed={i === sel}
              className={i === sel ? "on" : undefined}
              ref={i === sel ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              onClick={() => onSel(i)}
            >
              <StepRow s={s} slim />
            </button>
          );
        })}
      </div>
    </>
  );
}

export function GrowthChart({ c, tall, sel, onSel }: Props) {
  const { ref, w, vh } = useWidth();
  return (
    <figure className="fc-grow" ref={ref}>
      <Chart c={c} w={w} h={Math.round(Math.min(vh, 1500) * tall)} sel={sel} onSel={onSel} />
    </figure>
  );
}

/** กราฟเล็กพร้อมบรรทัดบอกว่าจุดที่ชี้คืออะไร ความสูงคงที่ */
export default function Growth({ c }: { c: Card }) {
  const [sel, setSel] = useState<{ p: string; i: number }>({ p: "", i: 0 });
  const at = sel.p === c.p ? sel.i : c.log.length - 1;
  return (
    <div className="fc-growbox">
      <GrowthChart c={c} tall={0.13} sel={at} onSel={(i) => setSel({ p: c.p, i })} />
      {c.log[at] && <StepRow s={c.log[at]} slim />}
    </div>
  );
}
