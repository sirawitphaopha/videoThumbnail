/* กราฟบิตเรตทั้งแผง วางแผงข้อมูล หัวกราฟ แถบภาพรวม รูปคลื่น กราฟ และแถบปักจุด
   แยกจาก BitratePage.tsx (คอมโพเนนต์ BitrateModern) ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 3) เนื้อโค้ดยกมาทั้งก้อน */
import type { BrOpenCtx } from "./brCtx";
import BrCanvas from "./BrCanvas";
import { BrFoot, BrPinBar } from "./BrFoot";
import BrHead from "./BrHead";
import BrSide from "./BrSide";
import BrWave, { FoldBtn, OV_FOLD_KEY, WAVE_FOLD_KEY, useFold } from "./BrWave";

export default function BrPlot({ pg }: { pg: BrOpenCtx }) {
  const {
    L,
    R,
    T,
    audio,
    hover,
    info,
    mode,
    ovH,
    ovRef,
    readPct,
    running,
    setHover,
    span,
    toneVer,
    total,
    track,
    ver,
    z0,
    z1,
    zoom,
    ovDown,
    ovDragMove,
    ovUp,
  } = pg;
  const path = pg.path!;
  // แถบภาพรวมกับรูปคลื่นพับเก็บได้แยกกัน จำไว้ในเครื่อง (BUGS ข้อ 163.6 · หลักเดียวกับ BUGS ข้อ 17)
  const [ovFold, setOvFold] = useFold(OV_FOLD_KEY);
  const [waveFold, setWaveFold] = useFold(WAVE_FOLD_KEY);
  const aTrack = Math.max(0, Number((info?.track ?? track).replace(/^a/, "")) || 0);
  return (
    <>
      <div className="agb brn-body">
        <BrSide pg={pg} />
        <section className="card brn-main">
          <BrHead pg={pg} />
          {running && (
            <div className="brn-prog" data-brnprog>
              <i style={{ width: `${readPct}%` }} />
              <span>
                {mode === "frm" ? "ถอดภาพเพื่อดูชนิดเฟรม" : "กำลังอ่านไฟล์"} {readPct}%
              </span>
            </div>
          )}
          <div className="brn-folds" data-brnfolds>
            <FoldBtn fold={ovFold} onToggle={() => setOvFold(!ovFold)} what="ภาพรวม" data="data-brnovfold" />
            {audio && (
              <FoldBtn
                fold={waveFold}
                onToggle={() => setWaveFold(!waveFold)}
                what="รูปคลื่นเสียง"
                data="data-brnwavefold"
              />
            )}
          </div>
          <div
            className="brn-ov"
            hidden={ovFold}
            onMouseDown={ovDown}
            onMouseMove={ovDragMove}
            onMouseUp={ovUp}
            title={zoom.length ? "ลากกรอบเพื่อเลื่อนช่วงที่ดู" : "ภาพรวมทั้งไฟล์"}
            data-brnov
          >
            <canvas ref={ovRef} style={{ width: "100%", height: ovH, display: "block" }} />
            {zoom.length > 0 && (
              <div
                className="brn-win"
                style={{
                  left: `calc(${L}px + (100% - ${L + R}px) * ${z0 / total})`,
                  width: `calc((100% - ${L + R}px) * ${span / total})`,
                }}
              />
            )}
          </div>
          {audio && !waveFold && path && (
            <BrWave
              key={`${aTrack} ${path}`}
              path={path}
              track={aTrack}
              z0={z0}
              z1={z1}
              L={L}
              R={R}
              hoverT={hover ? hover.t : null}
              onHover={(t, x) => setHover(t == null ? null : { x, y: T + 30, t })}
            />
          )}
          <BrCanvas pg={pg} />
          <BrFoot pg={pg} />
          <BrPinBar pg={pg} />
        </section>
      </div>
      <span hidden>
        {toneVer}
        {ver}
      </span>
    </>
  );
}
