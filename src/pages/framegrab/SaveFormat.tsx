/* ดรอปดาวน์ชนิดไฟล์ข้างปุ่มบันทึกของหน้าเฟรม (BUGS ข้อ 170.6 · ROADMAP 28.31.6)
   พี่กันสั่ง "ตอนที่บันทึกภาพ จริงๆมีดรอฟดาวเลือกชนิดได้ก็ดีนะ ถ้า jpeg ก็มีแถบเลื่อนความละเอียด"
   เลือกแล้วจำเป็นค่าตั้งของหน้าตั้งค่าหัวข้อเฟรมทันที (พี่กันเลือก) · แถบเลื่อนคุณภาพขึ้นกับ JPG และ HEIC (พี่กันเลือก) */
import { useEffect, useRef, useState } from "react";
import Dropdown from "../../components/Dropdown";
import { Range } from "../../components/ui";
import { FRAME_IMG_DEFAULT, type FrameImg } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { useOnChange } from "../../lib/useOnChange";

const OPTS: { value: FrameImg["format"]; label: string; note?: string }[] = [
  { value: "png", label: "PNG", note: "ไม่เสียคุณภาพ" },
  { value: "jpg", label: "JPG", note: "ไฟล์เล็ก" },
  { value: "webp", label: "WebP", note: "ไม่เสียคุณภาพ" },
  { value: "heic", label: "HEIC", note: "เก็บ HDR ได้" },
  { value: "tiff", label: "TIFF", note: "ไม่เสียคุณภาพ" },
];

export default function SaveFormat() {
  const { settings, update } = useSettings();
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  const lossy = fi.format === "jpg" || fi.format === "heic";
  // ลากแถบเลื่อนแล้วจำค่าตอนหยุดลาก ไม่เขียนค่าตั้งทุกจุดที่ลากผ่าน
  const [q, setQ] = useState(fi.quality);
  useOnChange([fi.quality], () => setQ(fi.quality));
  const timer = useRef<number | undefined>(undefined);
  const setQuality = (v: number) => {
    setQ(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void update({ frameImg: { ...fi, quality: v } }), 300);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <span className="gfmt" data-gfmt>
      <Dropdown
        label="ชนิดไฟล์ที่บันทึก"
        value={fi.format}
        options={OPTS}
        onChange={(format) => void update({ frameImg: { ...fi, format } })}
      />
      {lossy && (
        <span className="gqual" title={`คุณภาพ ${fi.format.toUpperCase()} ยิ่งสูงภาพยิ่งใกล้ต้นฉบับแต่ไฟล์ใหญ่ขึ้น`} data-gqual>
          <Range
            value={q}
            min={50}
            max={100}
            onChange={setQuality}
            label={`คุณภาพ ${fi.format.toUpperCase()}`}
            format={(v) => `${v}%`}
          />
          <span className="small">{q}%</span>
        </span>
      )}
    </span>
  );
}
