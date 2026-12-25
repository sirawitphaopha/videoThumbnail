/* ปุ่มซูมแกนความถี่ของหน้าความถี่เฉลี่ย (แยกจาก usePsdDraw.tsx BUGS ข้อ 1194) */
import { ZoomIn as LuZoomIn, ZoomOut as LuZoomOut } from "lucide-react";
import type { P1 } from "./usePsdCanvas";
import { IcRefresh, Swap } from "../../../components/icons";
import { HZoom } from "../zoom";
import { PSD_HZ_MAX } from "../psdShared";

/** ปุ่มซูมแกนความถี่กับรีเซ็ต */
export function psdZoomBtns(
  pg: P1 & { hrSpan: number; setHz: (k: number) => void; fL: number; fR: number; khz: (x: number) => string },
) {
  const { hr, khz, fL, fR, setHz, hrSpan, onReset } = pg;
  const hzoomBox = (
    <span className="zbtns" data-psdhzoom>
      <span className="lbl">ซูม</span>
      <span className={"lbl" + (hr.z > 1.01 ? "" : " all")} data-psdhzrange title="ช่วงความถี่ที่เห็นอยู่บนแกนนอน">
        {hr.z > 1.01 ? `${khz(fL)}–${khz(fR)} Hz` : "ทุกความถี่"}
      </span>
      <button
        type="button"
        className="zb"
        onClick={() => setHz(hr.z / 2)}
        disabled={hr.z <= 1}
        aria-label="ซูมแกนความถี่ออก"
        title="ซูมออก (Ctrl หมุนล้อเมาส์ลง)"
      >
        <Swap
          L={LuZoomOut}
          c={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.8-4.8M7.5 10.5h6" />
            </svg>
          }
        />
      </button>
      <HZoom
        dur={hrSpan}
        span={hrSpan / hr.z}
        onSpan={(sp) => setHz(hrSpan / sp)}
        name="ซูมแกนความถี่"
        text={`ซูมแกนความถี่ ${hr.z.toFixed(1)} เท่า`}
      />
      <button
        type="button"
        className="zb"
        onClick={() => setHz(hr.z * 2)}
        disabled={hr.z >= PSD_HZ_MAX}
        aria-label="ซูมแกนความถี่เข้า"
        title="ซูมเข้า (Ctrl หมุนล้อเมาส์ขึ้น)"
      >
        <Swap
          L={LuZoomIn}
          c={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.8-4.8M7.5 10.5h6M10.5 7.5v6" />
            </svg>
          }
        />
      </button>
    </span>
  );
  // แถวขวาของหัวกราฟเรียงแบบเดียวกับมุมมองอื่น คำว่าซูมนำหน้าเส้นเลื่อน เส้นแบ่งกั้นกลุ่ม ปุ่มรีเซ็ตท้ายสุด
  // (เดิมไม่มีคำว่าซูมและเส้นแบ่ง ปุ่มรีเซ็ตอยู่กลางแถว เจอตอนไล่หัวกราฟทุกมุมมองหลังพี่กันทักเรื่องแบ่งกลุ่ม 13 พ.ย. 2569)
  const resetBtn = (
    <button
      type="button"
      className="zb"
      aria-label="รีเซ็ตซูม"
      title="รีเซ็ต กลับทั้งไฟล์ ซูมแนวตั้งกับแนวนอน 1 เท่า"
      data-zoom-reset
      onClick={onReset}
    >
      <IcRefresh size={15} />
    </button>
  );
  return { hzoomBox, resetBtn };
}
