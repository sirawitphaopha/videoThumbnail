/* หน้าต่างครอปปกตั้งเอง แม่นระดับ 1 จุดภาพ (BUGS ข้อ 382)
   พี่กันสั่ง "ให้เธอสร้างระบบที่เราจะครอปเองได้ แบบสามารถซุมเยอะๆได้เลย เราจะครอปเเม่น 1 พิดเซลได้ เเละข้อมูลการครอปนี้เธอสามารถเอาไปเรียรู้ได้"
   บนสุดเป็นรูปเต็มกับกรอบ ล่างเป็นแว่นขยายขอบซ้ายกับขอบขวา ซูม 2 ถึง 32 เท่า แสดงทีละจุดภาพไม่เบลอ
   ขอบคือเส้นแบ่งระหว่างจุดภาพ กดในแว่นขยายตั้งขอบตรงจุดที่กด · ลูกศรซ้ายขวาขยับขอบที่เลือก 1 จุด กด Shift ค้าง 10 จุด
   บันทึกแล้วยืนยันและจับคู่ปก ระบบจดเป็นคำตอบที่ถูกของค่ายนี้ (ที่จำตามค่าย กับไฟล์คำตอบที่ถูก jav_crop_truth.json) */
import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { IbBack, IbNext, IbSave, IbZoomIn, IbZoomOut } from "../../components/icons";
/** สัดส่วนกว้างต่อสูงของปกหน้าดีวีดี (เท่ากับ FRONT_ASPECT ใน app/javmeta/autocrop.rs) */
const FRONT_RATIO = 0.705;
/** แว่นขยายลอยระหว่างลาก ขยายจากจุดภาพจริง 4 เท่า */
const LOUPE = 4;

type Edge = "left" | "right";
/** ขอบบนล่าง ครอปแบบกรอบเล็กได้ ไม่ต้องสูงเต็มภาพ (BUGS ข้อ 404.1 พี่กัน "ครอปแบบกรอบเล็กด้วย") */
type VEdge = "top" | "bottom";
type Grip = Edge | VEdge | "move";

function Magnifier(p: { src: string; natW: number; natH: number; edge: number; cy: number; zoom: number; active: boolean; label: string; onPick: (px: number) => void; onFocus: () => void; onWheelZoom: (dz: number) => void }) {
  const W = 420, H = 230;
  const ref = useRef<HTMLDivElement>(null);
  const bgX = W / 2 - p.edge * p.zoom;
  const bgY = H / 2 - p.cy * p.zoom;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); p.onWheelZoom(e.deltaY < 0 ? 1 : -1); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [p]);
  return (
    <div className={"jce-mag" + (p.active ? " on" : "")} data-jce-mag={p.label}>
      <div className="small jce-mag-t">{p.label} · จุดที่ {p.edge}</div>
      <div ref={ref} className="jce-mag-view" style={{ width: W, height: H, backgroundImage: `url("${p.src}")`, backgroundSize: `${p.natW * p.zoom}px ${p.natH * p.zoom}px`, backgroundPosition: `${bgX}px ${bgY}px` }}
        onMouseDown={(e) => {
          p.onFocus();
          const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          // ขอบอยู่ระหว่างจุดภาพ ปัดไปเส้นแบ่งที่ใกล้ที่สุด
          const px = Math.round((e.clientX - r.left - bgX) / p.zoom);
          p.onPick(Math.max(0, Math.min(p.natW, px)));
        }}>
        <span className="jce-line" />
      </div>
    </div>
  );
}

export default function AdultCropEditor(p: { code: string; src: string; x: number; w: number; y?: number; h?: number; onClose: () => void; onSave: (x: number, w: number, y: number, h: number) => Promise<void> }) {
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(0);
  const [top, setTop] = useState(0);
  const [bottom, setBottom] = useState(0);
  const [cy, setCy] = useState(0);
  const [zoom, setZoom] = useState(8);
  const [edge, setEdge] = useState<Edge>("left");
  const [busy, setBusy] = useState(false);
  // ลากบนภาพรวมแบบแอปถ่ายเอกสาร จับจุดจับขอบซ้ายขวาลาก จับกลางกรอบลากเลื่อนทั้งกรอบ แว่นขยายลอยตามเมาส์ระหว่างลาก (BUGS ข้อ 404)
  const overRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: Grip; startPx: number; startPy: number; l: number; r: number; t: number; b: number } | null>(null);
  const [hover, setHover] = useState<Grip | null>(null);
  const [loupe, setLoupe] = useState<{ cx: number; cy: number; px: number; py: number } | null>(null);
  useEffect(() => {
    const i = new Image();
    i.onload = () => {
      setNat({ w: i.naturalWidth, h: i.naturalHeight });
      setLeft(Math.round(p.x * i.naturalWidth));
      setRight(Math.round((p.x + p.w) * i.naturalWidth));
      setTop(Math.round((p.y ?? 0) * i.naturalHeight));
      setBottom(Math.round(((p.y ?? 0) + (p.h ?? 1)) * i.naturalHeight));
      setCy(Math.round(i.naturalHeight / 2));
    };
    i.src = p.src;
  }, [p.src, p.x, p.w, p.y, p.h]);
  const move = (e: Edge, d: number) => {
    if (!nat) return;
    if (e === "left") setLeft((v) => Math.max(0, Math.min(right - 10, v + d)));
    else setRight((v) => Math.max(left + 10, Math.min(nat.w, v + d)));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); move(edge, (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 1)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  /** ตำแหน่งเมาส์บนภาพรวม เป็นจุดภาพจริง กับระยะบนจอ */
  const pointAt = (e: React.PointerEvent) => {
    const el = overRef.current;
    if (!el || !nat) return null;
    const r = el.getBoundingClientRect();
    const sx = Math.max(0, Math.min(r.width, e.clientX - r.left)), sy = Math.max(0, Math.min(r.height, e.clientY - r.top));
    return { sx, sy, px: Math.round((sx / r.width) * nat.w), py: Math.round((sy / r.height) * nat.h) };
  };
  /** ชี้ตรงไหน จับอะไรได้ ห่างขอบไม่เกิน 10 จุดบนจอจับขอบ อยู่ในกรอบจับทั้งกรอบ */
  const modeAt = (sx: number, sy: number): Grip | null => {
    const el = overRef.current;
    if (!el || !nat) return null;
    const k = el.getBoundingClientRect().width / nat.w, ls = left * k, rs = right * k, ts = top * k, bs = bottom * k;
    const inX = sx > ls - 10 && sx < rs + 10, inY = sy > ts - 10 && sy < bs + 10;
    if (inY && Math.abs(sx - ls) <= 10) return "left";
    if (inY && Math.abs(sx - rs) <= 10) return "right";
    if (inX && Math.abs(sy - ts) <= 10 && top > 0) return "top";
    if (inX && Math.abs(sy - bs) <= 10 && bottom < nat.h) return "bottom";
    // ขอบบนล่างที่ชิดขอบรูป จับได้ในแถบ 10 จุดด้านใน
    if (inX && top === 0 && sy <= 10) return "top";
    if (inX && bottom === nat.h && sy >= bs - 10) return "bottom";
    return sx > ls && sx < rs && sy > ts && sy < bs ? "move" : null;
  };
  const setToV = (e: VEdge, py: number) => {
    if (!nat) return py;
    if (e === "top") { const v = Math.max(0, Math.min(bottom - 10, py)); setTop(v); return v; }
    const v = Math.max(top + 10, Math.min(nat.h, py)); setBottom(v); return v;
  };
  const setTo = (e: Edge, px: number) => {
    if (!nat) return px;
    if (e === "left") { const v = Math.max(0, Math.min(right - 10, px)); setLeft(v); return v; }
    const v = Math.max(left + 10, Math.min(nat.w, px)); setRight(v); return v;
  };
  const zoomBy = (dz: number) => setZoom((z) => Math.max(2, Math.min(32, dz > 0 ? z * 2 : z / 2)));
  const width = right - left;
  const ratio = nat ? width / Math.max(1, bottom - top) : 0;
  const btn = (icon: React.ReactNode, label: string, on: () => void, title?: string) => (
    <button type="button" className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังบันทึก" : title} onClick={() => { if (!busy) on(); }}>{icon}{label}</button>
  );
  const save = async () => {
    if (!nat || busy) return;
    setBusy(true);
    try { await p.onSave(left / nat.w, width / nat.w, top / nat.h, (bottom - top) / nat.h); p.onClose(); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={p.onClose} kind="work" width={940} title={`ครอปปกตั้งเอง · ${p.code}`} actions={
      <>
        <span className="small" style={{ marginRight: "auto", color: "var(--txt2)" }}>ลากจุดจับบนภาพ หรือลากกลางกรอบเลื่อนทั้งกรอบ · ลูกศรซ้ายขวาขยับขอบที่เลือก 1 จุด กด Shift ค้าง 10 จุด · หมุนล้อเมาส์บนแว่นขยายเพื่อซูม</span>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} onClick={() => { if (!busy) p.onClose(); }}>ยกเลิก</button>
        <button type="button" className={"btn " + (busy || !nat ? "btn-wait" : "btn-main")} aria-disabled={busy || !nat || undefined} title={!nat ? "กำลังเปิดรูป" : undefined} onClick={() => void save()} data-jce-save>
          <IbSave size={14} />{busy ? "กำลังบันทึก…" : "บันทึก ยืนยัน และจับคู่"}
        </button>
      </>
    }>
      {!nat ? <div className="small">กำลังเปิดรูป…</div> : (
        <div className="jce" data-jce>
          <div ref={overRef} className={"jce-over" + (hover ? " h-" + hover : "")} data-jce-over
            onPointerDown={(e) => {
              const at = pointAt(e);
              if (!at) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              // ใกล้ขอบไหนจับขอบนั้น อยู่ในกรอบจับทั้งกรอบ นอกกรอบขอบที่ใกล้กว่ากระโดดมาแล้วลากต่อ
              let mode = modeAt(at.sx, at.sy);
              if (!mode) { mode = Math.abs(at.px - left) < Math.abs(at.px - right) ? "left" : "right"; setTo(mode, at.px); }
              drag.current = { mode, startPx: at.px, startPy: at.py, l: mode === "left" ? at.px : left, r: mode === "right" ? at.px : right, t: top, b: bottom };
              if (mode === "left" || mode === "right") setEdge(mode);
              if (mode === "top" || mode === "bottom") { const v = setToV(mode, at.py); setLoupe({ cx: e.clientX, cy: e.clientY, px: at.px, py: v }); return; }
              setCy(at.py);
              setLoupe({ cx: e.clientX, cy: e.clientY, px: mode === "move" ? at.px : mode === "left" ? Math.min(at.px, right - 10) : Math.max(at.px, left + 10), py: at.py });
            }}
            onPointerMove={(e) => {
              const at = pointAt(e);
              if (!at) return;
              const d = drag.current;
              if (!d) { setHover(modeAt(at.sx, at.sy)); return; }
              if (d.mode === "top" || d.mode === "bottom") { const v = setToV(d.mode, at.py); setLoupe({ cx: e.clientX, cy: e.clientY, px: at.px, py: v }); return; }
              setCy(at.py);
              if (d.mode === "move") {
                const w = d.r - d.l, nl = Math.max(0, Math.min(nat.w - w, d.l + at.px - d.startPx));
                const hh = d.b - d.t, nt = Math.max(0, Math.min(nat.h - hh, d.t + at.py - d.startPy));
                setLeft(nl); setRight(nl + w); setTop(nt); setBottom(nt + hh);
                setLoupe({ cx: e.clientX, cy: e.clientY, px: nl, py: at.py });
              } else {
                const v = setTo(d.mode, at.px);
                setLoupe({ cx: e.clientX, cy: e.clientY, px: v, py: at.py });
              }
            }}
            onPointerUp={() => { drag.current = null; setLoupe(null); }}
            onPointerCancel={() => { drag.current = null; setLoupe(null); }}
            onPointerLeave={() => { if (!drag.current) setHover(null); }}>
            <img src={p.src} alt="" draggable={false} />
            <span className="jcov-box" style={{ left: `${(left / nat.w) * 100}%`, width: `${(width / nat.w) * 100}%`, top: `${(top / nat.h) * 100}%`, bottom: `${(1 - bottom / nat.h) * 100}%` }} />
            {(["left", "right"] as const).map((k) => (
              <span key={k} className={"jce-h" + (edge === k ? " on" : "")} style={{ left: `${((k === "left" ? left : right) / nat.w) * 100}%`, top: `${(top / nat.h) * 100}%`, bottom: `${(1 - bottom / nat.h) * 100}%` }} data-jce-handle={k}><i /></span>
            ))}
            {(["top", "bottom"] as const).map((k) => (
              <span key={k} className="jce-hv" style={{ top: `${((k === "top" ? top : bottom) / nat.h) * 100}%`, left: `${(left / nat.w) * 100}%`, width: `${(width / nat.w) * 100}%` }} data-jce-handle={k}><i /></span>
            ))}
            <span className="jce-cy" style={{ top: `${(cy / nat.h) * 100}%` }} />
          </div>
          {loupe && (
            <div className="jce-loupe" data-jce-loupe style={{ left: loupe.cx - 70, top: loupe.cy - 170, backgroundImage: `url("${p.src}")`, backgroundSize: `${nat.w * LOUPE}px ${nat.h * LOUPE}px`, backgroundPosition: `${70 - loupe.px * LOUPE}px ${70 - loupe.py * LOUPE}px` }}>
              <span className="jce-line" />
              {/* เส้นนอนสั้นกลางแว่น เป็นเครื่องหมาย + บอกจุดที่เมาส์ชี้ (BUGS ข้อ 404.4) */}
              <span className="jce-cross" />
            </div>
          )}
          <div className="jce-read small" data-jce-read>
            รูป {nat.w} × {nat.h} จุด · ขอบซ้าย <b>{left}</b> · ขอบขวา <b>{right}</b> · กว้าง <b>{width}</b> จุด · ขอบบน <b>{top}</b> · ขอบล่าง <b>{bottom}</b> · สูง <b>{bottom - top}</b> จุด · สัดส่วน {ratio.toFixed(3)} (ปกดีวีดีราว {FRONT_RATIO}) · ซูม {zoom} เท่า
          </div>
          <div className="jce-row">
            {btn(<IbZoomOut size={13} />, "ซูมออก", () => zoomBy(-1))}
            {btn(<IbZoomIn size={13} />, "ซูมเข้า", () => zoomBy(1))}
            {btn(<IbNext size={13} />, "ขอบขวาชิดสุด", () => setRight(nat.w), "ปกหน้าอยู่ชิดขวาของรูป")}
            {btn(<IbZoomOut size={13} />, "สูงเต็มภาพ", () => { setTop(0); setBottom(nat.h); }, "เอาขอบบนล่างกลับไปชิดขอบรูป")}
            {btn(<IbBack size={13} />, "กว้างตามสัดส่วนปกดีวีดี", () => setLeft(Math.max(0, right - Math.round(nat.h * FRONT_RATIO))), "ตั้งขอบซ้ายให้กว้างเท่าปกดีวีดี นับจากขอบขวา")}
          </div>
          <div className="jce-mags">
            {(["left", "right"] as const).map((e) => (
              <div key={e}>
                <Magnifier src={p.src} natW={nat.w} natH={nat.h} edge={e === "left" ? left : right} cy={cy} zoom={zoom} active={edge === e} label={e === "left" ? "ขอบซ้าย" : "ขอบขวา"}
                  onFocus={() => setEdge(e)} onPick={(px) => (e === "left" ? setLeft(Math.min(px, right - 10)) : setRight(Math.max(px, left + 10)))} onWheelZoom={zoomBy} />
                {/* ปุ่มเลื่อนพิกเซลอยู่กึ่งกลางใต้แว่นขยาย (BUGS ข้อ 416) */}
                <div className="jce-row jce-nudge" data-jce-nudge={e}>
                  {btn(<IbBack size={13} />, "10", () => { setEdge(e); move(e, -10); })}
                  {btn(<IbBack size={13} />, "1", () => { setEdge(e); move(e, -1); })}
                  {btn(<IbNext size={13} />, "1", () => { setEdge(e); move(e, 1); })}
                  {btn(<IbNext size={13} />, "10", () => { setEdge(e); move(e, 10); })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}
