/* หน้ากราฟเสียง มุมมองความถี่แบบโปรแกรม Spek (SpekView) · ขอบความถี่สูงสุดที่มีเสียง ผลตรวจไฟล์ไม่เสียคุณภาพ แกนความถี่
   แยกจาก GraphPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 1.7) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { type SpekProps, useSpekAxis, useSpekPan } from "./spek/useSpekPan";
import { useSpekData, useSpekDraw } from "./spek/useSpekDraw";
import { useSpekProbe } from "./spek/useSpekProbe";
import { SpekFoot, SpekHead, SpekThumb, SpekTip } from "./spek/SpekBits";
import { PlayHead } from "./playBar";
import { SPK } from "./spek/spekEdge";
import { FZoom } from "./zoom";

// SPEK_RES_TIP (ละเอียด กับ ภาพรวม) อยู่ lib/graphTips.ts หน้าตั้งค่าใช้ด้วย

export function SpekView(pg: SpekProps) {
  const { tools, light, scroller, t0, t1, plotRef } = pg;
  const s1 = { ...pg, ...useSpekAxis(pg) };
  const { toolBox, areaRef, fz, setFz, canPan } = s1;
  const s2 = { ...s1, ...useSpekPan(s1) };
  const { dragging, panDown, setHov, panMove, panEnd } = s2;
  const s3 = { ...s2, ...useSpekData(s2) };

  const s4 = { ...s3, ...useSpekDraw(s3) };
  const { ref } = s4;
  const s5 = { ...s4, ...useSpekProbe(s4) };

  return (
    <div className="plot" data-plot ref={plotRef as React.RefObject<HTMLDivElement>}>
      <SpekHead pg={s5} />
      <div className="spekarea">
        <div ref={areaRef} className="spekbox" onPointerLeave={() => setHov(null)}>
          <PlayHead t0={t0} t1={t1} left={SPK.L} right={SPK.R} top={SPK.T} bottom={SPK.B} />
          <canvas
            className={
              "cv fillcv" + (light ? " spekcv-light" : "") + (canPan ? " spekpan" : "") + (dragging ? " dragging" : "")
            }
            style={{ borderRadius: 8 }}
            ref={ref}
            data-spek
            onPointerDown={panDown}
            onPointerMove={panMove}
            onPointerUp={panEnd}
            onPointerCancel={panEnd}
          />
          <div ref={toolBox} className="spektools" style={{ right: SPK.R }}>
            {tools}
          </div>
          <SpekTip pg={s5} />
          <SpekThumb pg={s5} />
        </div>
        <FZoom value={fz} onChange={setFz} />
      </div>
      {scroller?.(0, 0)}
      <SpekFoot pg={s5} />
    </div>
  );
}
