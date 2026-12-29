/* ท่าของกล่องที่เลื่อนออกจากชั้น กับกติกาไม่ให้กล่องทะลุกัน (BUGS ข้อ 1403.1)
   เลื่อนตรงออกมาจนพ้นกล่องข้าง ๆ ก่อนแล้วค่อยเอียง · ใบใหม่ใกล้ใบที่กำลังกลับ รอใบเก่าหลบก่อน
   เดิมเอียงตั้งแต่ท้ายกล่องยังอยู่ในแถว เนื้อกล่องจึงผ่านกัน */
import { MathUtils } from "three";
import { CASE } from "./dvdModel";

const SIDE = Math.PI / 2;
/** หันโชว์หน้าปกเท่านี้ ยังเห็นสันอยู่ */
export const TILT = 0.62;
/** เลื่อนออกมาเท่านี้ ท้ายกล่องพ้นหน้าแถวพอดี */
const OUT = CASE.w + 0.2;
/** เลื่อนถึงส่วนนี้แล้วจึงเริ่มเอียง */
const TURN = 0.55;
const ease = MathUtils.smoothstep;

/** t 0 เสียบอยู่ 1 ดึงออกสุด · x z เยื้องจากที่เสียบอยู่กี่เซนติเมตร yaw มุมที่หัน · สันอยู่ที่เดิมใต้เมาส์ */
export function pullPose(t: number): { x: number; z: number; yaw: number } {
  const yaw = SIDE - (SIDE - TILT) * ease(t, TURN, 1);
  return { x: (CASE.w / 2) * Math.cos(yaw), z: OUT * ease(t, 0, TURN), yaw };
}

/** ใบที่กำลังออกไปได้ถึงไหน · away ห่างจากอีกใบกี่เซนติเมตรบนแถวเดียวกัน other อีกใบที่กำลังกลับอยู่ที่ส่วนไหน */
export function capOf(away: number, other: number): number {
  if (Math.abs(away) > CASE.w + CASE.d) return 1;
  // อีกใบยังเอียงขวางอยู่ รอในแถว · ตรงแล้วเลื่อนขนานกันได้ แต่ยังเอียงไม่ได้จนกว่าอีกใบเข้าแถว
  return other > TURN ? 0 : other > 0.035 ? TURN : 1;
}
