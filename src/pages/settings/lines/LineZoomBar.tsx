/* แถวซูมกราฟบรรทัดโค้ด ปุ่มแว่นขยายกับแถบซูมชุดเดียวกับหน้ากราฟเสียง (BUGS ข้อ 214)
   วางได้สองที่ จอกว้างอยู่ในแถวตัวกรองระหว่างปุ่มชนิดบรรทัดกับปุ่มคัดลอก แถบซูมยืดเต็มที่ว่าง คำอธิบายสั้น
   จอเล็กอยู่บรรทัดของตัวเองเหนือกราฟ คำอธิบายเต็ม · เลือกที่ด้วย @container ใน line-stats.css (BUGS ข้อ 214.3) */
import { HZ_MIN, HZoom } from "../../graph/zoom";
import { IcRefresh } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { fmt } from "./lineCalc";
import { ZOOM_TIP } from "./lineTips";
import { MIN_SPAN, type LineZoom } from "./useLineZoom";

const IcZoom = ({ plus }: { plus?: boolean }) => (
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
    <path d={plus ? "M20 20l-4.8-4.8M7.5 10.5h6M10.5 7.5v6" : "M20 20l-4.8-4.8M7.5 10.5h6"} />
  </svg>
);

export default function LineZoomBar({ z, where }: { z: LineZoom; where: "row" | "above" }) {
  const N = z.full + 1,
    shown = Math.round(z.span) + 1;
  // แถบซูมกลางใช้หน่วยวินาที ปลายสุดคือ HZ_MIN · แปลงหน่วยให้ MIN_SPAN commit ตรงกับปลายสุดพอดี (แบบหน้า PSD)
  const k = HZ_MIN / Math.min(MIN_SPAN, z.full);
  return (
    <div className={"lst-zoom " + (where === "row" ? "lst-zoom-row" : "lst-zoom-above")} data-lines-zoom={where}>
      {/* ข้อความสั้นทุกขนาดจอ วิธีใช้ครบอยู่ในปุ่ม ⓘ (BUGS ข้อ 723.2) */}
      <span className="small lst-zhint">
        {where === "row" ? "Ctrl หมุนล้อ" : "Ctrl หมุนล้อซูม ลากเลื่อน"} <InfoTip title="ซูมกราฟบรรทัดโค้ด" tip={ZOOM_TIP} />
      </span>
      <button
        type="button"
        className="zb"
        onClick={() => z.zoomBy(2)}
        disabled={!z.zoomed}
        aria-label="ซูมออก"
        title="ซูมออก (Ctrl หมุนล้อเมาส์ลง)"
        data-lines-zoomout
      >
        <IcZoom />
      </button>
      <HZoom
        dur={z.full * k}
        span={z.span * k}
        onSpan={(s) => z.setSpan(s / k)}
        name="ซูมกราฟบรรทัดโค้ด"
        text={`เห็น ${fmt(shown)} จาก ${fmt(N)} commit`}
      />
      <button
        type="button"
        className="zb"
        onClick={() => z.zoomBy(0.5)}
        disabled={z.span <= Math.min(MIN_SPAN, z.full) + 0.01}
        aria-label="ซูมเข้า"
        title="ซูมเข้า (Ctrl หมุนล้อเมาส์ขึ้น)"
        data-lines-zoomin
      >
        <IcZoom plus />
      </button>
      {/* ล้างการซูม กลับดูทั้งหมด แนวตั้ง 1 เท่า แบบปุ่มของหน้ากราฟเสียง PsdCmp (BUGS ข้อ 226) */}
      <button
        type="button"
        className="zb"
        onClick={z.reset}
        disabled={!z.zoomed && z.vz === 1}
        aria-label="ล้างการซูม"
        title={!z.zoomed && z.vz === 1 ? "ยังไม่ได้ซูม" : "ล้างการซูม กลับดูทั้งหมด ซูมแนวตั้ง 1 เท่า"}
        data-lines-zoomreset
      >
        <IcRefresh size={15} />
      </button>
    </div>
  );
}
