/* กราฟความยาวของไฟล์ จุดบนเส้นคือ commit สีบอกว่าทำอะไร กดแล้วบอกว่าวันนั้นเกิดอะไร (BUGS ข้อ 1225.7)
   ตามรอยไฟล์ที่ย้ายหรือเปลี่ยนชื่อ เส้นจึงเริ่มวันที่สร้างจริง · จุดที่ใกล้กันรวมเป็นจุดเดียวมีเลขกำกับ */
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { IbBack, IbNext } from "../../../../components/icons";
import { fmt } from "../lineCalc";
import { dayText } from "../tree/treeData";
import { KIND, type Card, type Step } from "./cardData";
import { layout, spotOf, type Dot, type Spot } from "./growCalc";
import { StepRow } from "./Steps";

/** ความสูงของกราฟเทียบกับหน้าต่าง */
const TALL = 0.13;
/** ใกล้จุดเท่านี้ เส้นที่ตามเมาส์ดูดเข้าจุด */
const PULL = 10;

type Pick = { sel: number; onSel: (i: number) => void };

function Ball({ o, k, of, log, sel, onSel }: Pick & { o: Dot; k: number; of: number; log: Step[] }) {
  const on = sel >= o.from && sel <= o.to,
    many = o.to - o.from + 1;
  /** กดจุดเดิมซ้ำ ไล่ดูทีละ commit ในจุดนั้น */
  const pick = () => onSel(on && sel < o.to ? sel + 1 : o.from);
  return (
    <g transform={`translate(${o.x} ${o.y})`}>
      <g
        className={`dot k-${o.kind}${on ? " on" : ""}${many > 1 ? " many" : ""}`}
        style={{ animationDelay: `${200 + (k / of) * 450}ms` }}
        role="button"
        tabIndex={0}
        aria-label={`${dayText(log[o.from]?.at.slice(0, 10) ?? "")} ${many > 1 ? `${many} commit` : KIND[o.kind]} ${fmt(log[o.to]?.lines ?? 0)} บรรทัด`}
        onClick={pick}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          pick();
        }}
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
}

/** เส้นกับจุด และป้ายที่ตามเมาส์ */
function Plot({
  log,
  plan,
  w,
  h,
  sel,
  onSel,
}: Pick & { log: Step[]; plan: ReturnType<typeof layout>; w: number; h: number }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const { d, dots, top, find } = plan;
  const track = (e: PointerEvent<SVGSVGElement>) => {
    const px = Math.min(w - 8, Math.max(8, e.clientX - e.currentTarget.getBoundingClientRect().left)),
      o = dots.find((v) => Math.abs(v.x - px) < PULL);
    if (o && (sel < o.from || sel > o.to)) onSel(o.from);
    setSpot(o ? spotOf(log, o) : find(px));
  };
  return (
    <div className="fc-plot" onPointerLeave={() => setSpot(null)}>
      <svg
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
        {dots.map((o, k) => (
          <Ball key={o.from} o={o} k={k} of={dots.length} log={log} sel={sel} onSel={onSel} />
        ))}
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
  );
}

/** ลูกศรเลื่อนทีละ commit มีทุกไฟล์ ความสูงจึงไม่เปลี่ยน */
function Pager({ log, here, sel, onSel }: Pick & { log: Step[]; here: Dot }) {
  const many = here.to - here.from + 1;
  return (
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
        disabled={sel >= log.length - 1}
        onClick={() => onSel(sel + 1)}
      >
        <IbNext size={14} />
      </button>
      <span>{many > 1 ? `ครั้งที่ ${sel - here.from + 1} จาก ${many} ในจุดนี้` : "จุดนี้มี commit เดียว"}</span>
      <b>{fmt(log[sel]?.lines ?? 0)} บรรทัด</b>
    </div>
  );
}

/** จอใหญ่มีที่ว่างใต้กราฟ บอกทุก commit ของจุดที่ชี้ ข้อความเต็มไม่ตัด */
function DotList({ log, here, sel, onSel }: Pick & { log: Step[]; here: Dot }) {
  return (
    <div className="fc-dotlist" data-fc-dotlist>
      {log.slice(here.from, here.to + 1).map((s, k) => {
        const i = here.from + k,
          on = i === sel;
        return (
          <button
            key={s.hash}
            type="button"
            aria-pressed={on}
            className={on ? "on" : undefined}
            ref={on ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
            onClick={() => onSel(i)}
          >
            <StepRow s={s} slim />
          </button>
        );
      })}
    </div>
  );
}

/** ความกว้างจริงของช่อง จอใหญ่เส้นยาวขึ้นแต่จุดกับเลขขนาดเดิม */
function useSize() {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 300, h: 100 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = () =>
      setSize({ w: Math.round(el.clientWidth) || 300, h: Math.round(Math.min(innerHeight, 1500) * TALL) });
    see();
    const ro = new ResizeObserver(see);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

/** วาดใหม่ทั้งชิ้นเมื่อเปลี่ยนไฟล์ (key ที่ผู้เรียก) เส้นจึงวิ่งใหม่และเลือก commit ล่าสุดให้ */
export default function Growth({ c }: { c: Card }) {
  const { log } = c,
    { ref, w, h } = useSize();
  const [sel, setSel] = useState(log.length - 1),
    [now] = useState(() => Date.now());
  const none = !log.length ? "ไฟล์นี้ยังไม่ได้ commit จึงยังไม่มีเส้นทาง" : !log.some((s) => s.lines > 0) && "ไฟล์นี้ไม่มีจำนวนบรรทัด";
  const plan = none ? null : layout(log, w, h, now),
    here = plan?.dots.find((o) => sel >= o.from && sel <= o.to),
    pick = { sel, onSel: setSel },
    step = log[sel];
  return (
    <div className="fc-growbox">
      <figure className="fc-grow" ref={ref}>
        {none && <p className="fc-none">{none}</p>}
        {plan && here && (
          <>
            <Plot log={log} plan={plan} w={w} h={h} {...pick} />
            <figcaption className="small">
              <span>{dayText(log[0]?.at.slice(0, 10) ?? "")}</span>
              <span>ยาวสุด {fmt(plan.top)} บรรทัด</span>
              <span>ตอนนี้ {fmt(log.at(-1)?.lines ?? 0)} บรรทัด</span>
            </figcaption>
            <Pager log={log} here={here} {...pick} />
            <DotList log={log} here={here} {...pick} />
          </>
        )}
      </figure>
      {step && <StepRow s={step} slim />}
    </div>
  );
}
