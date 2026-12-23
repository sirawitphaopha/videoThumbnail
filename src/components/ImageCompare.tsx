/* หน้าต่างเทียบรูปเต็มจอ (BUGS ข้อ 406.1 พี่กันสั่ง "สรา้งระะบบเทียบรูปมาเลย")
   สองแบบ วางข้างกัน กับ เลื่อนเทียบ (สองรูปซ้อนกัน ลากเส้นแบ่ง) · ซูมด้วยล้อเมาส์ ลากเลื่อนรูป ทั้งสองรูปขยับพร้อมกัน ดูจุดเดียวกันได้
   รูปขนาดไม่เท่ากันวาดให้กว้างเท่ากันในกรอบ จุดเดียวกันของสองรูปอยู่ตรงกัน · Esc ปิด · 0 พอดีจอ */
import type { ImageInfo } from "./ImageViewer";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FIT, useSplitView } from "./compare/useSplitView";
import Dropdown from "./Dropdown";
import { IcClose } from "./icons";

/** info ข้อมูลรูปในแผงขวาของตัวดูเต็มจอ ชื่อไฟล์จริง ขนาดไฟล์ ฟอร์แมต (BUGS ข้อ 805) */
export type CompareImg = { label: string; src: string; info?: ImageInfo };

type Size = { w: number; h: number };

/** start = แบบที่เปิดมา · "all" วางทุกรูปข้างกัน (BUGS ข้อ 476.2 พี่กันสั่ง "กดเทียบปกจากหลายๆที่ในหน้านั้นเลย เช่นมี 3 ที่ก็แสดง3 อันเลย") */
export default function ImageCompare(p: {
  images: CompareImg[];
  note?: string;
  onClose: () => void;
  a?: number;
  b?: number;
  start?: "side" | "swipe" | "all";
}) {
  const [ai, setAi] = useState(p.a ?? 0);
  const [bi, setBi] = useState(p.b ?? Math.min(1, p.images.length - 1));
  const [mode, setMode] = useState<"side" | "swipe" | "all">(
    p.start === "all" && p.images.length < 3 ? "side" : (p.start ?? "side"),
  );
  const { split, view, setView, paneEvents } = useSplitView();
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const A = p.images[ai],
    B = p.images[bi];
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
      if (e.key === "Escape") {
        e.stopPropagation();
        p.onClose();
      } else if (e.key === "0") setView(FIT);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [p, setView]);
  const tf = { transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` };
  const opts = p.images.map((im, i) => ({ value: String(i), label: im.label }));
  const dim = (im?: CompareImg) => {
    const s = im && sizes[im.src];
    return s ? `${s.w} × ${s.h}` : "…";
  };
  // ป้ายที่บอกขนาดภาพมาแล้ว (ตัวเลือกปกจากทุกเว็บ BUGS ข้อ 476.2) ไม่ต่อขนาดซ้ำ
  const cap = (im: CompareImg) =>
    im.label.includes(" × ") ? (
      <b>{im.label}</b>
    ) : (
      <>
        <b>{im.label}</b> · {dim(im)}
      </>
    );
  if (!A || !B) return null;
  return createPortal(
    <div className="icmp" role="dialog" aria-modal="true" aria-label="เทียบรูป" data-icmp>
      <div className="icmp-bar">
        <b>เทียบรูป</b>
        <div className="icmp-seg" role="group" aria-label="แบบเทียบ">
          <button
            type="button"
            className={"btn btn-sm " + (mode === "side" ? "btn-main" : "btn-ghost")}
            aria-pressed={mode === "side"}
            onClick={() => setMode("side")}
            data-icmp-mode="side"
          >
            วางข้างกัน
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (mode === "swipe" ? "btn-main" : "btn-ghost")}
            aria-pressed={mode === "swipe"}
            onClick={() => setMode("swipe")}
            data-icmp-mode="swipe"
          >
            เลื่อนเทียบ
          </button>
          {p.images.length > 2 && (
            <button
              type="button"
              className={"btn btn-sm " + (mode === "all" ? "btn-main" : "btn-ghost")}
              aria-pressed={mode === "all"}
              onClick={() => setMode("all")}
              data-icmp-mode="all"
            >
              ทั้งหมด {p.images.length} รูป
            </button>
          )}
        </div>
        {p.images.length > 2 && mode !== "all" && (
          <>
            <Dropdown label="รูปซ้าย" value={String(ai)} onChange={(v) => setAi(Number(v))} options={opts} />
            <Dropdown label="รูปขวา" value={String(bi)} onChange={(v) => setBi(Number(v))} options={opts} />
          </>
        )}
        {p.note && (
          <span className="small icmp-note" data-icmp-note>
            {p.note}
          </span>
        )}
        <span className="small icmp-hint">
          ล้อเมาส์ซูม · ลากเลื่อน · ดับเบิลคลิกหรือกด 0 พอดีจอ{mode === "swipe" ? " · ลากเส้นแบ่งเทียบ" : ""}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={p.onClose}
          aria-label="ปิด (Esc)"
          title="ปิด (Esc)"
        >
          <IcClose size={14} />
          ปิด
        </button>
      </div>
      {mode !== "swipe" ? (
        // ทุกรูปซูมและเลื่อนพร้อมกัน จุดเดียวกันอยู่ตรงกันทุกช่อง
        <div
          className={"icmp-side" + (mode === "all" ? " icmp-all" : "")}
          style={
            mode === "all"
              ? { gridTemplateColumns: `repeat(${Math.min(p.images.length, 4)}, minmax(0, 1fr))` }
              : undefined
          }
          data-icmp-count={mode === "all" ? p.images.length : 2}
        >
          {(mode === "all" ? p.images : [A, B]).map((im, i) => (
            <div key={i} className="icmp-pane" {...paneEvents("pan")} data-icmp-pane={i}>
              <div className="icmp-cap small">{cap(im)}</div>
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
          <span className="icmp-split" style={{ left: `${split * 100}%` }}>
            <i />
          </span>
          <div className="icmp-cap small" style={{ left: 10 }}>
            <b>{A.label}</b> · {dim(A)}
          </div>
          <div className="icmp-cap small" style={{ right: 10, left: "auto" }}>
            <b>{B.label}</b> · {dim(B)}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
