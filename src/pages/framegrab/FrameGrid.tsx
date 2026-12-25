/* ตารางภาพเล็กของช่วงที่แตก (BUGS ข้อ 170 ขั้น 4 · ROADMAP 28.12 28.13 28.14)
   สามขนาด เล็ก กลาง ใหญ่ แบบชั้นวาง · แสดงทุกเฟรมหรือหาร 2 4 8 · ภาพเล็กไม่มีซับ (28.16)
   คลิกภาพ ขยายดู · Ctrl คลิก เลือกหรือเลิกเลือกทีละภาพ · Shift คลิก เลือกต่อเนื่องจากภาพล่าสุด · ลากบนที่ว่างระหว่างภาพ คลุมเลือกหลายภาพ
   ป้ายหัวใจกับป้ายบันทึกแล้วบนภาพ */
import { useRef, useState } from "react";
import { IcLike, IbTick } from "../../components/icons";
import type { Framerate } from "../../lib/vidFrames";
import { setGrab, type GrabSize } from "../../lib/grabJob";
import { clock, type Range, type Div, shownFrames } from "./grabCalc";

const WIDTH: Record<GrabSize, number> = { s: 150, m: 210, l: 300 };

export default function FrameGrid(p: {
  range: Range;
  div: Div;
  size: GrabSize;
  thumbs: Record<number, string>;
  aspect: number;
  fr: Framerate;
  sel: number[];
  liked: Set<number>;
  saved: Set<number>;
  busy: boolean;
  onOpen: (n: number) => void;
  onMenu: (e: React.MouseEvent, n: number) => void;
}) {
  const frames = shownFrames(p.range, p.div);
  const anchor = useRef<number | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const [band, setBand] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const sel = new Set(p.sel);
  const click = (e: React.MouseEvent, n: number) => {
    if (e.ctrlKey || e.metaKey) {
      const s = new Set(sel);
      if (s.has(n)) s.delete(n);
      else s.add(n);
      anchor.current = n;
      setGrab({ sel: [...s].sort((a, b) => a - b) });
      return;
    }
    if (e.shiftKey && anchor.current != null) {
      const [a, b] = [Math.min(anchor.current, n), Math.max(anchor.current, n)];
      setGrab({ sel: [...new Set([...p.sel, ...frames.filter((f) => f >= a && f <= b)])].sort((x, y) => x - y) });
      return;
    }
    anchor.current = n;
    p.onOpen(n);
  };
  /** ลากคลุมจากที่ว่าง (ไม่ใช่บนภาพ) · กด Ctrl ค้างเพิ่มเข้าของที่เลือกไว้ */
  const down = (e: React.MouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-gcell]")) return;
    const el = box.current!,
      r0 = el.getBoundingClientRect();
    const keep = e.ctrlKey || e.metaKey ? new Set(p.sel) : new Set<number>();
    const x0 = e.clientX - r0.left + el.scrollLeft,
      y0 = e.clientY - r0.top + el.scrollTop;
    const pick = (m: MouseEvent) => {
      const r = el.getBoundingClientRect(),
        x1 = m.clientX - r.left + el.scrollLeft,
        y1 = m.clientY - r.top + el.scrollTop;
      setBand({ x0, y0, x1, y1 });
      const L = Math.min(x0, x1),
        R = Math.max(x0, x1),
        T = Math.min(y0, y1),
        B = Math.max(y0, y1);
      const hit = new Set(keep);
      el.querySelectorAll<HTMLElement>("[data-gcell]").forEach((c) => {
        const cx = c.offsetLeft,
          cy = c.offsetTop;
        if (cx < R && cx + c.offsetWidth > L && cy < B && cy + c.offsetHeight > T) hit.add(Number(c.dataset.gcell));
      });
      setGrab({ sel: [...hit].sort((a, b) => a - b) });
    };
    const up = () => {
      window.removeEventListener("mousemove", pick);
      window.removeEventListener("mouseup", up);
      setBand(null);
    };
    window.addEventListener("mousemove", pick);
    window.addEventListener("mouseup", up);
  };
  const w = WIDTH[p.size];
  return (
    <div
      className="ggrid"
      ref={box}
      onMouseDown={down}
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${w}px, 1fr))` }}
      data-ggrid
      data-gsize={p.size}
      data-gdiv={p.div}
    >
      {frames.map((n) => {
        const u = p.thumbs[n],
          on = sel.has(n);
        return (
          <button
            key={n}
            type="button"
            className={"gcell" + (on ? " on" : "")}
            onClick={(e) => click(e, n)}
            onContextMenu={(e) => {
              e.preventDefault();
              p.onMenu(e, n);
            }}
            aria-pressed={on}
            aria-label={`เฟรม ${n} เวลา ${clock(p.fr.timeAt(n))}`}
            data-gcell={n}
          >
            <span className="gimg" style={{ aspectRatio: String(p.aspect) }}>
              {u ? <img src={u} alt="" draggable={false} /> : <span className="gwait" />}
            </span>
            <span className="gcap">
              <b>{clock(p.fr.timeAt(n))}</b>
              <span>เฟรม {n.toLocaleString("en-US")}</span>
            </span>
            {p.liked.has(n) && (
              <span className="gmark like" title="กดหัวใจไว้" data-gliked>
                <IcLike size={13} fill stroke="#fff" />
              </span>
            )}
            {p.saved.has(n) && (
              <span className="gmark saved" title="บันทึกแล้ว" data-gsaved>
                <IbTick size={12} stroke="#fff" />
              </span>
            )}
            {on && (
              <span className="gsel" aria-hidden="true">
                <IbTick size={12} stroke="#fff" />
              </span>
            )}
          </button>
        );
      })}
      {band && (
        <span
          className="gband"
          style={{
            left: Math.min(band.x0, band.x1),
            top: Math.min(band.y0, band.y1),
            width: Math.abs(band.x1 - band.x0),
            height: Math.abs(band.y1 - band.y0),
          }}
        />
      )}
    </div>
  );
}
