/* ความเร็วการเล่นของหน้าดูหนัง เลือกจากเมนูคลิกขวา (BUGS ข้อ 177.8 พี่กันเลือก "เอา" จากข้อเสนอ 0.25 0.5 1 1.5 2 เท่า)
   แยกจาก lib/watchJob.ts เพราะแก้ไฟล์นั้นแล้วหน้าโหลดใหม่ทั้งหน้า · ความเร็วค้างข้ามเรื่องแบบ MPC-HC เปิดหนังใหม่แล้ว useWatch สั่ง mpv ซ้ำ */
import { useSyncExternalStore } from "react";
import { inApp, vidApi } from "../../lib/api";
import { getWatch } from "../../lib/watchJob";
import { getWatchPrefs } from "../../lib/watchPrefs";

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
/** ไล่ดูเร็ว ๆ ในหน้าติดแท็ก (BUGS ข้อ 1229) */
export const FAST = [4, 8, 16] as const;
/** เร็วเกินนี้ฟังไม่รู้เรื่อง ปิดเสียงให้ กลับมาช้าลงแล้วเสียงกลับมาดังเท่าเดิม */
export const isFast = (v: number) => v > 2;
/** เร่งหรือลดทีละเท่าตัวแบบปุ่มของ MPC-HC (BUGS ข้อ 1263) · ช้าสุดหนึ่งในสี่ เร็วสุดสิบหกเท่า */
export const stepSpeed = (v: number, dir: 1 | -1) => Math.min(16, Math.max(0.25, dir > 0 ? v * 2 : v / 2));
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
/** ตั้งความเร็วแล้วสั่ง mpv · ระบบจำลองบนเว็บเก็บค่าอย่างเดียว
    ปิดเสียงที่ตัวเล่นอย่างเดียว ความดังที่ผู้ใช้ตั้งไว้ไม่ถูกแก้ ปิดก่อนเร่งและเปิดหลังช้าลง ไม่ได้ยินเสียงแหลมแวบ */
export function setSpeed(v: number) {
  const was = isFast(speed),
    now = isFast(v);
  speed = v;
  subs.forEach((f) => f());
  if (!inApp) return;
  // กดสลับรัว คำสั่งที่รอคิวอยู่ส่งค่าล่าสุดเสมอ ไม่ย้อนกลับไปค่าที่กดก่อน
  const hush = () => vidApi.mpvVolume(isFast(speed) ? 0 : getWatch().volume).catch(() => {}),
    run = () => vidApi.watchSpeed(speed).catch(() => {});
  if (was === now) void run();
  else void (now ? hush().then(run) : run().then(hush));
}
/** ป้ายความเร็ว 0.25 เท่า หรือ ปกติ */
export const speedLabel = (v: number) => (v === 1 ? "ปกติ" : `${v} เท่า`);
