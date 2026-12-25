/* สีของท่า ท่าหลักละสี ใช้ทั้งแถวท่า แผนที่ภาพ และปุ่ม (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.43) · ที่เดียวทั้งโปรแกรม
   เป็น oklch จึงสว่างใกล้กันทุกสี ตัวหนังสือขาวอ่านออกทั้งโทนสว่างและมืด และตัวแปลงโทนไม่ไปแปลงสี */
import { mainPose, POSES } from "../scene/adultTags";

const N = POSES.length,
  /** ก้าวที่หารจำนวนท่าไม่ลง ท่าที่อยู่ติดกันในรายการจึงสีห่างกัน แต่ครบทุกช่องไม่ซ้ำ */
  STEP = 7;
/** ช่องสีบนวงล้อ ช่องคู่กับคี่สว่างต่างกันเล็กน้อย สีข้างกันแยกออกง่ายขึ้น */
const tint = (slot: number) => {
  const hue = Math.round((slot * 360) / N + 8) % 360;
  return `oklch(${slot % 2 ? 0.47 : 0.54} 0.13 ${hue})`;
};
const TABLE = new Map(POSES.map((p, i) => [p.name, tint((i * STEP) % N)]));

/** ท่าที่ไม่อยู่ในรายการได้สีจากชื่อ ชื่อเดิมสีเดิมเสมอ */
const other = (name: string) => tint([...name].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7) % N);

/** ใส่ชื่อแบบมีแบบย่อยต่อท้ายได้ */
export const poseColor = (pose: string) => TABLE.get(mainPose(pose)) ?? other(mainPose(pose));
