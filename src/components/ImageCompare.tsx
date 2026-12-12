/* หน้าต่างเทียบรูปเต็มจอ (BUGS ข้อ 406.1 พี่กันสั่ง "สรา้งระะบบเทียบรูปมาเลย")
   สองแบบ วางข้างกัน กับ เลื่อนเทียบ (สองรูปซ้อนกัน ลากเส้นแบ่ง) · ซูมด้วยล้อเมาส์ ลากเลื่อนรูป ทั้งสองรูปขยับพร้อมกัน ดูจุดเดียวกันได้
   รูปขนาดไม่เท่ากันวาดให้กว้างเท่ากันในกรอบ จุดเดียวกันของสองรูปอยู่ตรงกัน · Esc ปิด · 0 พอดีจอ */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Dropdown from "./Dropdown";
import { IcClose } from "./icons";

export type CompareImg = { label: string; src: string };

type Size = { w: number; h: number };

export default function ImageCompare(p: { images: CompareImg[]; note?: string; onClose: () => void; a?: number; b?: number }) {
  const [ai, setAi] = useState(p.a ?? 0);
  const [bi, setBi] = useState(p.b ?? Math.min(1, p.images.length - 1));
  const [mode, setMode] = useState<"side" | "swipe">("side");
  const [split, setSplit] = useState(0.5);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; what: "pan" | "split" } | null>(null);
  const A = p.images[ai], B = p.images[bi];
  useEffect(() => {
    for (const im of p.images) {
      if (sizes[im.src]) continue;
      const i = new Image();
      i.onload = () => setSizes((s) => ({ ...s, [im.src]: { w: i.naturalWidth, h: i.naturalHeight } }));
      i.src = im.src;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.images]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); p.onClose(); }
      else if (e.key === "0") setView({ k: 1, x: 0, y: 0 });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [p]);
  const zoomAt = (e: React.WheelEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2;
    setView((v) => {
      const k = Math.max(1, Math.min(16, v.k * (e.deltaY < 0 ? 1.25 : 0.8)));
      const f = k / v.k;
      return k === 1 ? { k: 1, x: 0, y: 0 } : { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  };
  const tf = { transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` };
  const opts = p.images.map((im, i) => ({ value: String(i), label: im.label }));
  const dim = (im?: CompareImg) => { const s = im && sizes[im.src]; return s ? `${s.w} × ${s.h}` : "…"; };
  // กรอบรูปเดียว ใช้ทั้งแบบวางข้างกัน (สองกรอบ) และแบบเลื่อนเทียบ (สองรูปในกรอบเดียว)
  const paneEvents = (what: "pan" | "split") => ({
    onWheel: (e: React.WheelEvent<HTMLDivElement>) => zoomAt(e, e.currentTarget),
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const r = e.currentTarget.getBoundingClientRect();
      const nearSplit = what === "split" && Math.abs(e.clientX - (r.left + r.width * split)) < 14;
      drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, what: nearSplit ? "split" : "pan" };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d) return;
      if (d.what === "split") { const r = e.currentTarget.getBoundingClientRect(); setSplit(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }
      else setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
    },
    onPointerUp: () => { drag.current = null; },
    onDoubleClick: () => setView({ k: 1, x: 0, y: 0 }),
  });
  if (!A || !B) return null;
  return createPortal(
    <div className="icmp" role="dialog" aria-modal="true" aria-label="เทียบรูป" data-icmp>
      <div className="icmp-bar">
        <b>เทียบรูป</b>
        <div className="icmp-seg" role="group" aria-label="แบบเทียบ">
          <button type="button" className={"btn btn-sm " + (mode === "side" ? "btn-main" : "btn-ghost")} aria-pressed={mode === "side"} onClick={() => setMode("side")} data-icmp-mode="side">วางข้างกัน</button>
          <button type="button" className={"btn btn-sm " + (mode === "swipe" ? "btn-main" : "btn-ghost")} aria-pressed={mode === "swipe"} onClick={() => setMode("swipe")} data-icmp-mode="swipe">เลื่อนเทียบ</button>
        </div>
        {p.images.length > 2 && (
          <>
            <Dropdown label="รูปซ้าย" value={String(ai)} onChange={(v) => setAi(Number(v))} options={opts} />
            <Dropdown label="รูปขวา" value={String(bi)} onChange={(v) => setBi(Number(v))} options={opts} />
          </>
        )}
        {p.note && <span className="small icmp-note" data-icmp-note>{p.note}</span>}
        <span className="small icmp-hint">ล้อเมาส์ซูม · ลากเลื่อน · ดับเบิลคลิกหรือกด 0 พอดีจอ{mode === "swipe" ? " · ลากเส้นแบ่งเทียบ" : ""}</span>
        <button type="button" className="btn btn-sm btn-ghost" onClick={p.onClose} aria-label="ปิด (Esc)" title="ปิด (Esc)"><IcClose size={14} />ปิด</button>
      </div>
      {mode === "side" ? (
        <div className="icmp-side">
          {[A, B].map((im, i) => (
            <div key={i} className="icmp-pane" {...paneEvents("pan")} data-icmp-pane={i}>
              <div className="icmp-cap small"><b>{im.label}</b> · {dim(im)}</div>
              <img src={im.src} alt={im.label} draggable={false} style={tf} />
            </div>
          ))}
        </div>
      ) : (
        <div className="icmp-pane icmp-swipe" {...paneEvents("split")} data-icmp-swipe>
          <img src={B.src} alt={B.label} draggable={false} style={tf} />
          <div className="icmp-clip" style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }}>
            <img src={A.src} alt={A.label} draggable={false} style={tf} />
          </div>
          <span className="icmp-split" style={{ left: `${split * 100}%` }}><i /></span>
          <div className="icmp-cap small" style={{ left: 10 }}><b>{A.label}</b> · {dim(A)}</div>
          <div className="icmp-cap small" style={{ right: 10, left: "auto" }}><b>{B.label}</b> · {dim(B)}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}
