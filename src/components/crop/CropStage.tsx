/* ช่องภาพของหน้าต่างครอป ภาพ กรอบครอป จุดจับมุม และแบบเต็มจอ · แยกจาก CropLeft.tsx (BUGS ข้อ 742) */
import type { CSSProperties } from "react";
import { Range } from "../ui";
import { IbTick, IcExpand } from "../icons";
import { SW, SH, layout, clampCenter } from "./cropCalc";
import { ImageLayer } from "./CropPreview";
import type { CrCtx } from "./cropCtx";

export function CropStage({ pg }: { pg: CrCtx }) {
  const { ar, cropping, down, full, info, lay, move, room, sc, setFull, setView, setZoom, up, view } = pg;
  // ช่องกว้างไม่เท่า 520 × 293 ที่ขยายแล้ว วางให้รูปอยู่กลางช่อง ส่วนที่เลยช่องเป็นพื้นว่าง ตัดทิ้งได้
  const mid = `translate(${(room.left - SW * sc) / 2}px, ${(room.stageH - SH * sc) / 2}px) `;
  return (
    <div className="stageroom">
      <div className={full ? "cropfull" : "stagehold"} data-crop-fullview={full || undefined}>
        <div
          className="stage"
          style={
            sc !== 1
              ? ({
                  transform: `${full ? "" : mid}scale(${sc})`,
                  transformOrigin: full ? undefined : "0 0",
                  "--hs": 1 / sc,
                } as CSSProperties)
              : undefined
          }
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => {
            if (cropping) setZoom(view.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
          }}
        >
          <ImageLayer info={info} view={view} k={1} originX={SW / 2} originY={SH / 2} />
          {cropping ? (
            <div
              className="cropbox"
              style={{ left: lay.boxL, top: lay.boxT, width: lay.boxW, height: lay.boxH }}
              onPointerDown={down("move")}
              tabIndex={0}
              role="group"
              aria-label="กรอบครอป ลูกศรเลื่อน บวกลบซูม"
              onKeyDown={(e) => {
                const step = e.shiftKey ? 0.05 : 0.01;
                const mv = (dx: number, dy: number) => {
                  e.preventDefault();
                  setView((v) => ({ ...v, ...clampCenter(v.cx + dx, v.cy + dy, layout(info, v, ar)) }));
                };
                if (e.key === "ArrowLeft") mv(-step, 0);
                if (e.key === "ArrowRight") mv(step, 0);
                if (e.key === "ArrowUp") mv(0, -step);
                if (e.key === "ArrowDown") mv(0, step);
                if (e.key === "+" || e.key === "=") {
                  e.preventDefault();
                  setZoom(view.z * 1.1);
                }
                if (e.key === "-") {
                  e.preventDefault();
                  setZoom(view.z / 1.1);
                }
              }}
            >
              {(["nw", "ne", "sw", "se"] as const).map((k) => (
                <span key={k} className={"hd " + k} onPointerDown={down(k)} />
              ))}
            </div>
          ) : null}
        </div>
        {full ? (
          <div className="cropfullbar">
            <span style={{ whiteSpace: "nowrap" }}>ซูม</span>
            <Range
              value={Math.round(view.z * 100)}
              min={100}
              max={400}
              step={5}
              label="ซูม"
              format={(v) => `${v}%`}
              onChange={(v) => {
                if (cropping) setZoom(v / 100);
              }}
            />
            <span style={{ whiteSpace: "nowrap", minWidth: 40, textAlign: "right" }}>{Math.round(view.z * 100)}%</span>
            <button type="button" className="btn btn-main btn-sm" onClick={() => setFull(false)} data-crop-full-close>
              <IbTick size={15} />
              ตกลง
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="bigbtn stagebig"
            title="ขยายเต็มจอ"
            aria-label="ขยายหน้าครอปเต็มจอ"
            data-crop-full
            onClick={() => setFull(true)}
          >
            <IcExpand size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
