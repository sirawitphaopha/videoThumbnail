/* สวิตช์ย่อรูปที่ใหญ่เกินในหน้าครอป (BUGS ข้อ 55 ต่อ · พี่กันสั่ง 12 พ.ย. 2569 "เอาปุ่มตั้งค่าภาพ ไปส่ในนี้เลย ไม่ต้อเปิดที่เมนูตั้ค่า เอาเฉพาะอันสำคัญ")
   รอบแรกทำเป็นปุ่มเปิดกล่องที่มีชนิดไฟล์ คุณภาพ JPG และย่อรูป พี่กันทักว่าซ้ำซ้อน (*"แบบเดิมก็มีบาร์เลือกคุณภาพของ jpg เเล้ว"*) ชนิดกับคุณภาพมีในหน้าครอปอยู่แล้ว
   จึงเหลือแค่สวิตช์ย่อรูป วางมุมซ้ายล่างของหน้าครอป หน้าต่างไม่สูงขึ้น · เปลี่ยนแล้วเป็นค่าตั้งต้นเหมือนหน้าตั้งค่า และหน้าครอปคิดขนาดรูปใหม่ */
import { useSettings } from "../lib/settings";
import { Switch } from "./ui";
import InfoTip from "./InfoTip";
import { tip } from "../lib/tips";

export default function CropSettings() {
  const { settings, update } = useSettings();
  if (!settings) return null;
  return (
    <div className="cropshrink" data-crop-shrink>
      <Switch
        on={settings.shrinkLargePosters}
        onChange={(v) => void update({ shrinkLargePosters: v })}
        label="ย่อรูปโปสเตอร์ที่ใหญ่เกิน 1000 × 1500 px"
      />
      {/* ชื่อเดียวกับสวิตช์ในหน้าตั้งค่า หัวข้อรูปโปสเตอร์ คนเห็นแล้วรู้ว่าเป็นตัวเดียวกัน (BUGS ข้อ 55 ต่อ พี่กัน "จุดนี้ ใส่ในตั้งค่าด้วย") */}
      <span>
        ย่อรูปโปสเตอร์ที่ใหญ่เกิน <span className="nw">1000 × 1500 px</span>
      </span>
      <InfoTip title="ย่อรูปโปสเตอร์ที่ใหญ่เกินคืออะไร" tip={tip("CropSettings.inline")} />
    </div>
  );
}
