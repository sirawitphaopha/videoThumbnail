/* หน้ากราฟเสียง มุมมองความถี่เฉลี่ย (PsdView) · ช่องซ้ายขวากลาง ความดังตามความถี่ คำอธิบาย Mid Side
   แยกจาก GraphPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 1.8) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน
   จัดโครงตามความหมาย 24 พ.ย. 2569 (BUGS ข้อ 155 ขั้น 7) ข้อมูลอยู่ usePsdData การวาดอยู่ usePsdDraw ของระดับไฟล์อยู่ psdShared ไฟล์นี้เหลือหน้าจอ */
import { type PsdProps } from "./psd/usePsdSeries";
import { usePsdData } from "./usePsdData";
import { usePsdDraw } from "./usePsdDraw";
import { PsdChecks, PsdFoot, PsdHead, PsdRead } from "./psd/PsdBits";
import { PSM } from "./psdShared";
import { VBar } from "./lanes/vrange";
import { FZoom } from "./zoom";
import { TimeScroll } from "./lanes/TimeScroll";
import { spanDigits, tfmtD } from "./common";

export function PsdView(p: PsdProps) {
  const d = usePsdData(p);
  const pg = { ...d, ...usePsdDraw(d) };
  const { H, W, X, Yof, cx, f, fAt, grab, hr, lo, pk, plotRef, psd, ref, setBox, setF, t0, t1, top, topF, vr } = pg;
  return (
    <div className="plot" data-plot ref={plotRef as React.RefObject<HTMLDivElement>}>
      <PsdHead pg={pg} />
      <div style={{ flex: "1 0 300px", marginTop: 8, display: "flex", gap: 8, minHeight: 0 }}>
        <div
          className={grab.cls}
          style={{ position: "relative", flex: 1, minWidth: 0 }}
          ref={setBox}
          data-psdbox
          onWheel={vr.wheel}
          {...grab.props}
          onPointerMove={(e) => {
            if (grab.move(e)) return;
            const r = e.currentTarget.getBoundingClientRect(),
              PW = r.width - PSM.L - PSM.R,
              x = Math.min(PW, Math.max(0, e.clientX - r.left - PSM.L));
            setF(Math.max(1, fAt(x, PW)));
          }}
          onPointerLeave={() => setF(null)}
        >
          <canvas className="cv fillcv" ref={ref} data-psd />
          {/* เส้นตั้งกับวงยอดขึ้นเฉพาะตอนเมาส์ชี้ (พี่กัน *"ต้องให้เเสดงเฉพาะเมาส์ชี้"*) · ช่องบอกค่าใต้กราฟยังอยู่ตลอด */}
          {psd && W > 0 && f != null && (
            <>
              <div className="xh" style={{ left: cx, top: PSM.T, bottom: PSM.B }} />
              {pk && pk[1] >= lo && pk[1] <= top && X(pk[0], W) >= PSM.L && X(pk[0], W) <= W - PSM.R && (
                <div className="psdpk" style={{ left: X(pk[0], W), top: Yof(pk[1], H) }} />
              )}
            </>
          )}
          <VBar v={vr} right={PSM.R + 4} top={PSM.T} bottom={PSM.B} />
        </div>
        <FZoom value={vr.z} onChange={vr.setZ} />
      </div>
      {/* แถบเลื่อนแกนความถี่ตรงกับขอบกราฟ เว้นขวาเท่าแถบซูมแนวตั้ง · ซูมแนวนอนอยู่ท้ายแถวบอกค่า หัวกราฟเต็มแล้ว */}
      <div style={{ marginRight: 30 }} data-psdhscroll>
        <TimeScroll
          dur={1}
          t0={hr.b}
          t1={hr.b + 1 / hr.z}
          left={PSM.L}
          right={PSM.R}
          onPan={(c) => hr.setB(hr.clampB(c - 0.5 / hr.z, hr.z))}
        />
      </div>
      {/* ช่องบอกค่าใต้กราฟ แบบ Cursor กับ Peak ของ Audacity */}
      <PsdRead pg={pg} />
      {/* ผลตรวจ บอกว่าน่าสงสัย ไม่ตัดสินเด็ดขาด ทุกข้อมีปุ่ม ⓘ (BUGS ข้อ 25 พี่กัน "เราคิดว่ามันคือฮัมเพลง ต้อเปลี่ยนคำ" · ตรวจเพิ่ม 4 อย่าง พี่กันเคาะ "ได้") */}
      <PsdChecks pg={pg} />
      {/* ช่วงสั้นกว่าขนาด FFT ฝั่ง Rust คิดแบบเติมศูนย์ บอกแทนบรรทัดเดิม บรรทัดเดียวเท่าเดิม กรอบไม่เปลี่ยนขนาด (AUDIT ข้อ 107) */}
      {psd?.short ? (
        <div
          className="small"
          style={{ marginTop: 6 }}
          data-psdshort
        >{`ช่วงที่เลือกสั้นเกินไป ความละเอียด ${psd.size.toLocaleString("en-US")} ต้องใช้ช่วงอย่างน้อย ${(psd.need ?? 0).toFixed(2)} วินาที เส้นจึงหยาบกว่าปกติ`}</div>
      ) : (
        <div className="small" style={{ marginTop: 6 }}>
          {psd ? `เสียงสูงสุดที่มีราว ${(topF / 1000).toFixed(1)} kHz ใน` : ""}ช่วงที่เลือก {tfmtD(t0, spanDigits(t1 - t0))} ถึง{" "}
          {tfmtD(t1, spanDigits(t1 - t0))} และกดที่แถบบนเพื่อย้ายช่วงได้
        </div>
      )}
      {/* แต่ละตัวเลือกจับคู่กับปุ่ม ⓘ ของมัน ตกบรรทัดแล้วไม่แยกกัน (เจอตอนตรวจภาพ ⓘ ของเส้นตารางหลุดไปต้นบรรทัดใหม่) */}
      <PsdFoot pg={pg} />
    </div>
  );
}
