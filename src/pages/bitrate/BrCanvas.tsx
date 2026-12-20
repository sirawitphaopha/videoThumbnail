/* พื้นที่กราฟบิตเรต แคนวาส กรอบลากเลือก กล่องบอกค่า ข้อความตอนอ่านไม่ได้ และแถบขยายแนวตั้ง
   แยกจาก BrPlot.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import { IcFile } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { fillTip, tip } from "../../lib/tips";
import type { BrOpenCtx } from "./brCtx";
import { clock, clockMs, rate } from "./common";
import { BrVZoom } from "./zoom";

/** กล่องบอกค่าตรงที่ชี้ */
function HoverTip({ pg, hover }: { pg: BrOpenCtx; hover: NonNullable<BrOpenCtx["hover"]> }) {
  const { S, T, box, group, hb, hi, hv, mode, pct, tipLeft, typeName } = pg;
  return (
    <div
      className="brn-tip"
      style={{ left: tipLeft, top: Math.max(T, Math.min(hover.y - 30, box.h - 120)) }}
      data-brntip
    >
      <div className="small">{clockMs(hover.t)}</div>
      <b>{rate(hv)}</b>
      <div className={"small " + (pct(hv) > 0 ? "up" : "down")}>
        {pct(hv) > 0 ? "สูงกว่า" : "ต่ำกว่า"}ค่าเฉลี่ย {Math.abs(pct(hv))}%
      </div>
      {mode === "frm" && hi >= 0 && (
        <div className="brn-tipft">
          <span className={"brn-ft t" + S.typ[hi]}>{S.typ[hi]}</span>
          {typeName[S.typ[hi]] ?? "ไม่รู้ชนิด"}
        </div>
      )}
      {group > 1 && <div className="small">แท่งนี้รวม {hb ? hb.i1 - hb.i0 + 1 : group} ช่วง</div>}
    </div>
  );
}

export default function BrCanvas({ pg }: { pg: BrOpenCtx }) {
  const {
    B,
    L,
    S,
    T,
    cutAt,
    cvRef,
    err,
    hover,
    hv,
    info,
    onDown,
    onMove,
    onUp,
    onWheel,
    ph,
    pick,
    plotRef,
    pw,
    resetZoom,
    running,
    sel,
    setVz,
    vz,
    xOf,
    z0,
    endDrag,
    setHover,
    setSel,
  } = pg;
  return (
    <div className="brn-plotrow">
      <div
        ref={plotRef}
        className="brn-plot"
        onMouseDown={onDown}
        onMouseMove={onMove}
        onMouseUp={onUp}
        onMouseLeave={() => {
          setHover(null);
          endDrag();
          setSel(null);
        }}
        onWheel={onWheel}
        onDoubleClick={resetZoom}
        data-brnplot
      >
        <canvas ref={cvRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        {cutAt != null && (
          <div
            className="brn-cut"
            style={{
              left: Math.max(L + 6, Math.min(xOf(Math.max(cutAt, z0)) + 6, L + pw - 230)),
              top: T + ph - 34,
            }}
            data-brncut
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            อ่านได้ถึง {clock(cutAt)} จาก {clock(info?.duration ?? 0)}
            <InfoTip
              title="อ่านไม่ถึงท้ายไฟล์"
              tip={fillTip(tip("BrPlot.inline"), { readTo: clock(cutAt), duration: clock(info?.duration ?? 0) })}
            />
          </div>
        )}
        {sel && (
          <div
            className="brn-sel"
            style={{ left: xOf(sel[0]), width: Math.max(1, xOf(sel[1]) - xOf(sel[0])), top: T, height: ph }}
          >
            <span>
              {clock(sel[0])} – {clock(sel[1])}
            </span>
          </div>
        )}
        {hover && !sel && hv > 0 && <HoverTip pg={pg} hover={hover} />}
        {!S.n && !running && (
          <div className="brn-empty" data-brnerr>
            {err ? (
              <>
                <b>อ่านไฟล์นี้ไม่ได้</b>
                <span>{err}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={pick}>
                  <IcFile size={15} />
                  เปิดไฟล์อื่น
                </button>
              </>
            ) : (
              "ยังไม่มีข้อมูล"
            )}
          </div>
        )}
      </div>
      <BrVZoom value={vz} onChange={setVz} top={T} bottom={B} />
    </div>
  );
}
