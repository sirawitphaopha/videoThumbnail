/* แผงขวาของหน้าครอปละเอียด ปุ่มมุมมองภาพ ขอบที่เลือกกับปุ่มขยับ ตัวอย่างภาพที่จะได้
   แยกจาก AdultCropEditor.tsx ตอนแก้ BUGS ข้อ 682.3 ถึง 682.5 ตามตัวเฝ้าขนาดไฟล์ เนื้อโค้ดยกมาทั้งก้อน */
import type { RefObject } from "react";
import { IbBack, IbCrop, IbJumpEnd, IbJumpStart, IbNext, IbSnapEnd, IbZoomIn, IbZoomOut, IcExpand, IcToBottom, IcToTop } from "../../components/icons";
import { ADULT_COVER } from "../../lib/coverRatio";

export type Edge = "left" | "right" | "top" | "bottom";
type Set = (v: number) => void;

const NUDGE = [-10, -5, -2, -1, 1, 2, 5, 10];
const edgeLabel: Record<Edge, string> = { left: "ซ้าย", top: "บน", right: "ขวา", bottom: "ล่าง" };

export default function PixelCropSide({ pg }: { pg: {
  nat: { w: number; h: number }; left: number; right: number; top: number; bottom: number;
  setLeft: Set; setRight: Set; setTop: Set; setBottom: Set;
  edge: Edge; setEdge: (e: Edge) => void; adjust: (e: Edge, d: number) => void;
  resetCrop: () => void; fillView: () => void; focusEdge: () => void; zoomBy: (k: number) => void;
  prevRef: RefObject<HTMLCanvasElement | null>;
} }) {
  const { nat, left, right, top, bottom, setLeft, setRight, setTop, setBottom, edge, setEdge, adjust, resetCrop, fillView, focusEdge, prevRef } = pg;
  const edgeValue = edge === "left" ? left : edge === "right" ? right : edge === "top" ? top : bottom;
  return (
    <aside className="pxc-side">
      <div className="pxc-card">
        <div className="pxc-lab">มุมมองภาพ</div>
        <div className="pxc-zrow">
          <button type="button" className="btn btn-sm btn-ghost" title="ซูมออก" data-pxc-zoom="out" onClick={() => pg.zoomBy(1 / 1.5)}><IbZoomOut size={15} /></button>
          <button type="button" className="btn btn-sm btn-ghost" title="ซูมเข้า" data-pxc-zoom="in" onClick={() => pg.zoomBy(1.5)}><IbZoomIn size={15} /></button>
          <button type="button" className="btn btn-sm btn-ghost" title="ขยายภาพให้เต็มพื้นที่" data-pxc-zoom="fill" onClick={fillView}><IcExpand size={14} />เต็ม</button>
          <button type="button" className="btn btn-sm btn-ghost" title="เลื่อนไปขอบที่เลือก (ไม่เปลี่ยนระดับซูม)" data-pxc-zoom="edge" onClick={focusEdge}><IbZoomIn size={14} />ไปขอบ</button>
        </div>
      </div>
      <div className="pxc-card">
        <div className="pxc-lab">ขอบที่เลือก <b>{edgeLabel[edge]}</b></div>
        <div className="pxc-edgebtns">
          {(["left", "top", "right", "bottom"] as Edge[]).map((k) => (
            <button key={k} type="button" className={"btn btn-sm " + (edge === k ? "btn-main" : "btn-ghost")} onClick={() => setEdge(k)} data-pxc-edge={k}>
              {k === "left" ? <IbJumpStart size={13} /> : k === "top" ? <IcToTop size={13} /> : k === "right" ? <IbJumpEnd size={13} /> : <IcToBottom size={13} />}{edgeLabel[k]}
            </button>
          ))}
        </div>
        <div className="pxc-val" data-pxc-val>{edgeValue}</div>
        <div className="pxc-nudges">
          {NUDGE.map((n) => <button key={n} type="button" className="btn btn-sm btn-ghost" onClick={() => adjust(edge, n)} data-pxc-nudge={n}>{n > 0 ? `+${n}` : n}</button>)}
        </div>
        <div className="pxc-actions">
          <button type="button" className="btn btn-sm btn-ghost" title="ขอบขวาชิดสุด" onClick={() => setRight(nat.w)}><IbNext size={14} />ชิดขวา</button>
          <button type="button" className="btn btn-sm btn-ghost" title="สูงเต็มภาพ" onClick={() => { setTop(0); setBottom(nat.h); }}><IbSnapEnd size={14} />เต็มสูง</button>
          <button type="button" className="btn btn-sm btn-ghost" title="กว้างตามสัดส่วนปกดีวีดี" onClick={() => setLeft(Math.max(0, right - Math.round((bottom - top) * ADULT_COVER)))}><IbCrop size={14} />สัดส่วนปก</button>
        </div>
      </div>
      <div className="pxc-card pxc-prevcard">
        <div className="pxc-lab" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          ตัวอย่างภาพที่จะได้
          <button type="button" className="btn btn-sm btn-ghost pxc-resetbtn" onClick={resetCrop} title="คืนกรอบครอปกลับเป็นค่าเดิม"><IbBack size={14} />คืนกรอบเดิม</button>
        </div>
        <div className="pxc-prev"><canvas ref={prevRef} data-pxc-prev /></div>
        <div className="small pxc-stat" data-pxc-stat>กว้าง {right - left} × สูง {bottom - top} จุด · สัดส่วน {((right - left) / Math.max(1, bottom - top)).toFixed(3)} (ปกดีวีดีราว {ADULT_COVER})</div>
      </div>
    </aside>
  );
}
