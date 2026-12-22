/* แถบปีขอบขวาของคลังที่แบ่งตามวันวางขาย แบบ Google Photos (BUGS ข้อ 1024.1)
   เลื่อนคลังแล้วขึ้น หยุดเลื่อนสักพักจางหาย · กดเลขปีหรือจุดเดือนไปที่นั่น ลากขึ้นลงเลื่อนทั้งคลัง · ป้ายบอกเดือนที่กำลังดูอยู่
   ตำแหน่งอ่านจากตัวปิดแถวของ ShelfRows (bookParts.tsx) ซึ่งมีครบทุกแถวรวมแถวที่ยังไม่วาดการ์ด */
import { useEffect, useRef, useState, type RefObject } from "react";
import { byHand, seenRight, wasQuiet } from "../../components/ovbar/ovCalc";
import { railMarks, type RailDay, type RailMark } from "../../lib/railMarks";
import { monthLabel } from "../../lib/shelfDays";

/** หยุดเลื่อนนานเท่านี้แล้วหาย */
const REST = 1300;
/** ห่างขอบขวา พ้นแถบเลื่อน */
const EDGE = 14;

function readDays(wrap: HTMLElement): RailDay[] {
  const run = wrap.scrollHeight - wrap.clientHeight,
    zero = wrap.getBoundingClientRect().top - wrap.scrollTop,
    out: RailDay[] = [];
  let top = wrap.querySelector("[data-shelf]")?.getBoundingClientRect().top ?? zero;
  for (const e of wrap.querySelectorAll<HTMLElement>("[data-shelf] > [data-rowend]")) {
    if (e.dataset.day !== undefined) out.push({ day: e.dataset.day, at: run > 0 ? (top - zero) / run : 0 });
    top = e.getBoundingClientRect().bottom;
  }
  return out;
}

export default function YearRail({ wrap }: { wrap: RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null),
    now = useRef<HTMLSpanElement>(null),
    days = useRef<RailDay[]>([]),
    hold = useRef(false);
  const [marks, setMarks] = useState<RailMark[]>([]);

  useEffect(() => {
    const w = wrap.current,
      el = box.current;
    if (!w || !el) return;
    let timer = 0,
      size = 0;
    const rest = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => (hold.current ? rest() : el.classList.remove("on")), REST);
    };
    const scroll = () => {
      // โปรแกรมเลื่อนให้เอง ไม่ใช่คนเลื่อน แถบไม่ต้องโผล่
      if (wasQuiet(w) || !w.querySelector("[data-rowend][data-day]")) return;
      if (!el.classList.contains("on") || size !== w.scrollHeight) {
        size = w.scrollHeight;
        days.current = readDays(w);
        el.style.right = `${w.getBoundingClientRect().right - seenRight(w) + EDGE}px`;
        setMarks(railMarks(days.current, el.clientHeight));
      }
      const at = w.scrollTop / Math.max(1, w.scrollHeight - w.clientHeight),
        // วันที่หัวข้อเลยขอบบนไปแล้วล่าสุด
        day = days.current.filter((d) => d.at <= at + 0.0005).at(-1) ?? days.current[0];
      if (now.current && day) {
        now.current.textContent = monthLabel(day.day);
        now.current.style.translate = `0 ${at * el.clientHeight}px`;
      }
      el.classList.add("on");
      rest();
    };
    w.addEventListener("scroll", scroll, { passive: true });
    return () => {
      w.removeEventListener("scroll", scroll);
      window.clearTimeout(timer);
    };
  }, [wrap]);

  const go = (at: number) => {
    const w = wrap.current;
    if (!w) return;
    byHand();
    w.scrollTo({ top: Math.min(1, Math.max(0, at)) * (w.scrollHeight - w.clientHeight), behavior: "instant" });
  };
  const drag = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (hold.current && r) go((e.clientY - r.top) / r.height);
  };
  return (
    <div
      ref={box}
      className="yrail"
      aria-hidden="true"
      data-yrail
      onPointerDown={(e) => {
        hold.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = (e.target as HTMLElement).dataset.at;
        if (at) go(+at);
        else drag(e);
      }}
      onPointerMove={drag}
      onPointerUp={() => (hold.current = false)}
      onPointerCancel={() => (hold.current = false)}
    >
      <i className="yrail-grip" />
      {marks.map((m) =>
        m.year ? (
          <span key={m.key} className="yrail-y" style={{ top: m.y }} data-at={m.at}>
            {m.year}
          </span>
        ) : (
          <i key={m.key} className="yrail-m" style={{ top: m.y }} />
        ),
      )}
      <span ref={now} className="yrail-now" />
    </div>
  );
}
