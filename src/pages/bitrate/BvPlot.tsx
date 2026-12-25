/* กราฟ ป้ายแกน แผงข้อมูล และแถบล่างของบิตเรตแบบเดิม
   แยกจาก BitrateClassic.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import type { BvCtx } from "./bvCtx";
import { BvAxis, BvSide } from "./BvSides";
import { BvBar, BvChoose, BvEmpty, BvSel } from "./BvOver";
import { btn, C, hms, kb } from "./classicParts";

export default function BvPlot({ pg }: { pg: BvCtx }) {
  const {
    S,
    audio,
    close,
    cutAt,
    cvRef,
    err,
    group,
    info,
    load,
    mode,
    onContext,
    onDown,
    onMove,
    onUp,
    onWheel,
    path,
    plotRef,
    r,
    readPct,
    running,
    setAuto,
    setTopBand,
    stats,
    ver,
  } = pg;
  return (
    <>
      <div style={{ flex: 1, minHeight: 160, display: "flex", gap: 10 }}>
        <BvAxis pg={pg} />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div
            ref={plotRef}
            style={{
              flex: 1,
              minHeight: 0,
              position: "relative",
              cursor: path ? "crosshair" : "pointer",
              userSelect: "none",
            }}
            onMouseDown={onDown}
            onMouseMove={onMove}
            onMouseUp={onUp}
            onMouseLeave={() => setTopBand(false)}
            onContextMenu={onContext}
            onWheel={onWheel}
            onDoubleClick={() => path && setAuto((v) => !v)}
            onClick={() => {
              if (!path) void load();
            }}
            data-bv-plot
          >
            <canvas
              ref={cvRef}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
            />
            <BvSel pg={pg} />
            {path && (
              <div
                style={{ position: "absolute", left: 10, top: 6, color: C.sample, fontSize: 12, pointerEvents: "none" }}
                data-bv-sample
              >
                sample: {group}
                {running ? ` อ่านแล้ว ${readPct}%${mode === "frm" ? " (ถอดภาพ)" : ""}` : ""}
              </div>
            )}
            {/* ไอคอนลากไฟล์รูปเดียวกับจุดลากไฟล์ของโปรแกรมหลัก (.drop) สีม่วงฟ้าของหน้านี้ (BUGS ข้อ 86 · พี่กันสั่ง 13 พ.ย. 2569 "ใส่ icon ให้เหมือนโปรแกรมหลััก") */}
            <BvEmpty pg={pg} />
            <BvChoose pg={pg} />
            {err && (
              <div style={{ position: "absolute", left: 10, bottom: 14, color: C.red }} data-bv-error>
                {err}
              </div>
            )}
            {/* อ่านไม่ถึงท้ายไฟล์ ลอยมุมล่างซ้าย ไม่ดันกรอบ (AUDIT ข้อ 118) */}
            {!err && cutAt != null && (
              <div
                style={{
                  position: "absolute",
                  left: 10,
                  bottom: 14,
                  color: C.red,
                  background: "rgba(255,255,255,.85)",
                  padding: "0 4px",
                }}
                data-bv-cut
              >
                อ่านได้ถึง {hms(cutAt)} จากความยาว {hms(info?.duration ?? 0)} ส่วนท้ายไฟล์อาจเสีย
              </div>
            )}
          </div>
          {/* แถบบอกช่วงที่ซูม · สีส้มคือช่วงที่เห็นอยู่ สีแดงคือช่วงที่ลากเลือก */}
          {/* ลากแถบสีส้มเลื่อนช่วงที่ดู กดร่องข้างแถบกระโดดไปช่วงนั้น · ที่กดได้หนากว่าแถบ หน้าตาเท่าเดิม (BUGS ข้อ 47) */}
          <BvBar pg={pg} />
        </div>
        <BvSide pg={pg} />
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, paddingLeft: 8 }}>
        {/* แถวสถิติลากเลือกแล้ว Ctrl+C คัดลอกได้ (AUDIT ข้อ 123 · ทั้งโปรแกรมตั้งห้ามเลือกข้อความไว้ที่ body เดิมลากเลือกไม่ได้เลย) */}
        <div
          style={{ flex: 1, minWidth: 0, lineHeight: 1.5, userSelect: "text", cursor: "text" }}
          title="ลากเลือกตัวเลขแล้วกด Ctrl+C เพื่อคัดลอก"
          data-bv-stats
        >
          <div>
            {S.n
              ? `MIN = ${kb(stats.min)}  MAX = ${kb(stats.peak)}  AVG = ${kb(stats.avg)}  FRAMES = ${r?.t.length ?? 0}`
              : " "}
          </div>
          <div>
            {info
              ? audio
                ? `${+(info.sample_rate / 1000).toFixed(1)} kHz, ${info.channels} ch${info.bit_depth ? `, ${info.bit_depth} bit` : ""}      (${(info.size / 1048576).toFixed(3)} MiB)`
                : // ตัดศูนย์ท้ายเฉพาะทศนิยม 29.970 เป็น 29.97 · เดิมตัดศูนย์ของเลขจำนวนเต็มด้วย 30 fps ขึ้นเป็น 3 fps (AUDIT ข้อ 25)
                  `${info.width} × ${info.height}, ${info.fps ? +info.fps.toFixed(3) : "n/a"} fps      (${(info.size / 1048576).toFixed(3)} MiB)`
              : " "}
          </div>
        </div>
        <button type="button" className="bv-btn" onClick={() => void load()} data-bv-load style={btn}>
          {running ? "Stop" : "Load"}
        </button>
        <button type="button" className="bv-btn" onClick={close} disabled={!path} data-bv-close style={btn}>
          Close
        </button>
      </div>
      <span hidden>{ver}</span>
    </>
  );
}
