/* แผนที่ย่อของทั้งไฟล์ กดหรือลากแล้วโค้ดเลื่อนตาม ลากขอบซ้ายปรับความกว้างได้ (BUGS ข้อ 1225.7) */
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { ic } from "../cardIcons";
import { LOOK } from "./codeLook";
import type { Ink } from "./ink";
import type { Line } from "./rows";

const MAP_MIN = 44,
  MAP_MAX = 420;
export const mapFit = (v: number) => Math.round(Math.min(MAP_MAX, Math.max(MAP_MIN, v)));

/** ขอบซ้าย กดสองครั้งคืนค่าเดิม ใช้ลูกศรซ้ายขวาก็ได้ */
function MapEdge({ width, onWidth }: { width: number; onWidth: (w: number) => void }) {
  const from = useRef<{ x: number; w: number } | null>(null);
  const drop = () => {
    from.current = null;
  };
  return (
    <div
      className="fc-mapedge"
      role="separator"
      aria-orientation="vertical"
      aria-label="ความกว้างของแผนที่ย่อ"
      aria-valuenow={width}
      aria-valuemin={MAP_MIN}
      aria-valuemax={MAP_MAX}
      tabIndex={0}
      title="ลากเพื่อปรับความกว้าง"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (from.current) onWidth(mapFit(from.current.w + from.current.x - e.clientX));
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onDoubleClick={() => onWidth(LOOK.mapW)}
      onKeyDown={(e) => {
        const d = { ArrowLeft: 12, ArrowRight: -12 }[e.key];
        if (d) onWidth(mapFit(width + d));
      }}
      data-fc-mapedge
    />
  );
}

const INKS: Ink[] = ["c", "s", "n", "k", "t", "f", ""];
/** วาดทุกบรรทัดเป็นขีดสีเล็ก ๆ · tall สูงต่อบรรทัด wide กว้างต่อตัวอักษร */
function draw(el: HTMLCanvasElement, lines: Line[], tall: number, wide: number) {
  const g = el.getContext("2d");
  // ซ่อนอยู่ไม่มีขนาด คงภาพเดิมไว้
  if (!g || !el.clientHeight) return;
  const w = el.clientWidth,
    h = el.clientHeight;
  el.width = w * devicePixelRatio;
  el.height = h * devicePixelRatio;
  g.scale(devicePixelRatio, devicePixelRatio);
  const css = getComputedStyle(el),
    inks = Object.fromEntries(INKS.map((k) => [k, css.getPropertyValue(k ? `--cd-${k}` : "--cd-ink")])),
    step = Math.min(tall, h / lines.length);
  g.globalAlpha = 0.75;
  lines.forEach(([, bits], i) => {
    let x = 4;
    for (const [k, s] of bits) {
      const gap = s.length - s.trimStart().length,
        len = s.trim().length;
      if (len) {
        g.fillStyle = inks[k] ?? "";
        g.fillRect(x + gap * wide, i * step, Math.min(len * wide, w), Math.max(0.6, step * 0.6));
      }
      x += s.length * wide;
      if (x > w) break;
    }
  });
}

type Props = {
  lines: Line[];
  /** ช่องโค้ดที่เลื่อน */ box: RefObject<HTMLDivElement | null>;
  /** หน้าตาของช่องโค้ด เปลี่ยนเมื่อไหร่วาดใหม่ */ dress: string;
  width: number;
  onWidth: (w: number) => void;
};
export default function MiniMap({ lines, box, dress, width, onWidth }: Props) {
  /** กว้างขึ้นเท่าไหร่ ตัวหนังสือย่อใหญ่ขึ้นเท่านั้น ไฟล์ยาวยังต้องเห็นครบในช่อง */
  const zoom = width / LOOK.mapW,
    tall = 3 * zoom;
  const cv = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ top: 0, h: 1 });
  useEffect(() => {
    if (cv.current) draw(cv.current, lines, tall, 0.7 * zoom);
  }, [lines, dress, tall, zoom]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const see = () =>
      el.clientHeight && setView({ top: el.scrollTop / el.scrollHeight, h: el.clientHeight / el.scrollHeight });
    see();
    el.addEventListener("scroll", see, { passive: true });
    return () => el.removeEventListener("scroll", see);
  }, [box, lines, dress, width]);
  /** จุดที่จับอยู่ห่างจากขอบบนของกรอบที่ดูเท่าไหร่ คิดเป็นสัดส่วนของทั้งไฟล์ · null คือไม่ได้จับ */
  const grab = useRef<number | null>(null);
  const spot = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (e.clientY - r.top) / Math.min(r.height, lines.length * tall);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (grab.current != null) el?.scrollTo({ top: (spot(e) - grab.current) * el.scrollHeight });
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = spot(e),
      inside = at >= view.top && at <= view.top + view.h;
    // จับในกรอบ ลากต่อจากตรงนั้น · กดนอกกรอบ ไปตรงนั้นก่อนแล้วลากต่อได้
    grab.current = inside ? at - view.top : view.h / 2;
    move(e);
  };
  const up = () => {
    grab.current = null;
  };
  return (
    <div
      className="fc-map"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      // แผนที่ไม่ได้อยู่ในกล่องที่เลื่อน ล้อเมาส์จึงต้องส่งไปให้โค้ดเอง
      onWheel={(e) => box.current?.scrollBy({ top: e.deltaY })}
      title="กดหรือลากเพื่อเลื่อนโค้ด"
      style={{ width }}
      data-fc-map
    >
      <MapEdge width={width} onWidth={onWidth} />
      <canvas ref={cv} />
      <div className="fc-mapused" style={{ height: `min(100%, ${lines.length * tall}px)` }}>
        <i style={{ top: `${view.top * 100}%`, height: `${view.h * 100}%` }} />
      </div>
      {width !== LOOK.mapW && (
        <button
          type="button"
          className="fc-mapreset"
          title="คืนความกว้างเดิม"
          aria-label="คืนความกว้างเดิมของแผนที่ย่อ"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onWidth(LOOK.mapW)}
          data-fc-mapreset
        >
          <ic.reset size={12} />
        </button>
      )}
    </div>
  );
}
