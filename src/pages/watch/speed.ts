/* ความเร็วการเล่นของหน้าดูหนัง เลือกจากเมนูคลิกขวา (BUGS ข้อ 177.8 พี่กันเลือก "เอา" จากข้อเสนอ 0.25 0.5 1 1.5 2 เท่า)
   แยกจาก lib/watchJob.ts เพราะแก้ไฟล์นั้นแล้วหน้าโหลดใหม่ทั้งหน้า · ความเร็วค้างข้ามเรื่องแบบ MPC-HC เปิดหนังใหม่แล้ว useWatch สั่ง mpv ซ้ำ */
import { useSyncExternalStore } from "react";
import { inApp, vidApi } from "../../lib/api";
import { getWatchPrefs } from "../../lib/watchPrefs";

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
// ความเร็วตอนเปิดโปรแกรมตามค่าตั้งการเล่นวิดีโอ (BUGS ข้อ 256.1 เดิมเริ่มที่ 1 เสมอ)
let speed = getWatchPrefs().speed;
const subs = new Set<() => void>();
export const getSpeed = () => speed;
export const useSpeed = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => speed,
  );
/** ตั้งความเร็วแล้วสั่ง mpv · ระบบจำลองบนเว็บเก็บค่าอย่างเดียว */
export function setSpeed(v: number) {
  speed = v;
  subs.forEach((f) => f());
  if (inApp) void vidApi.watchSpeed(v).catch(() => {});
}
/** ป้ายความเร็ว 0.25 เท่า หรือ ปกติ */
export const speedLabel = (v: number) => (v === 1 ? "ปกติ" : `${v} เท่า`);
