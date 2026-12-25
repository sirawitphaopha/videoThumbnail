/* ของระดับไฟล์ของมุมมองความถี่เฉลี่ย ขอบกราฟ คำอธิบาย ⓘ ช่วงซูม และตัวคิดเส้นโค้ง
   แยกจาก PsdView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { type Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";

/* ---------- ความถี่เฉลี่ย (แบบ Plot Spectrum ของ Audacity) ---------- */
export const PSM = { L: 52, R: 18, T: 14, B: 30 };
/** หน่วยของหน้าความดัง (BUGS ข้อ 24) */
/** แยกความหมายเป็นหัวข้อละแบบ (พี่กันทัก 13 พ.ย. 2569 "แบ่งความหมายสองออันนี้ด้วย" ที่กล่องละเอียดกับภาพรวม แคลร์ไล่แก้กล่องแบบเดียวกันในหน้านี้) */
export const LOUD_TIP: Tip = tip("psdShared.LOUD_TIP");
/** คำอธิบาย ⓘ ของหน้าความถี่เฉลี่ย (BUGS ข้อ 21 22) */
export const MS_TIP: Tip = tip("psdShared.MS_TIP");
export const PSD_TIPS: Record<string, Tip> = {
  axis: tip("psdShared.PSD_TIPS.axis"),
  size: tip("psdShared.PSD_TIPS.size"),
  range: tip("psdShared.PSD_TIPS.range"),
  grid: tip("psdShared.PSD_TIPS.grid"),
  fill: tip("psdShared.PSD_TIPS.fill"),
};
/** ซูมแกนความถี่ได้สูงสุดกี่เท่า */
export const PSD_HZ_MAX = 32;
/** ค่าบนเส้นโค้งผ่าน 4 จุดที่ตำแหน่ง 0 1 2 3 (พหุนามลากรานจ์ดีกรีสาม) · x คือตำแหน่งระหว่าง 0 ถึง 3 */
export function cubicAt(y0: number, y1: number, y2: number, y3: number, x: number) {
  return (
    (y0 * -(x - 1) * (x - 2) * (x - 3)) / 6 +
    (y1 * x * (x - 2) * (x - 3)) / 2 -
    (y2 * x * (x - 1) * (x - 3)) / 2 +
    (y3 * x * (x - 1) * (x - 2)) / 6
  );
}
