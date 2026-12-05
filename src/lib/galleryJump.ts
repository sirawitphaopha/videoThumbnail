/* คำขอให้หน้าคลังภาพเลื่อนไปหาภาพแล้วกะพริบบอก ไม่เปิดภาพใหญ่ (BUGS ข้อ 203.57 ข้อเปิดในคลังภาพของการ์ดเฟรมที่ชอบ)
   หน้าที่ส่งเรียก requestGalleryJump(รหัสภาพ) แล้วพาไปหน้าคลังภาพ · หน้าคลังภาพอ่านด้วย useGalleryJump แล้วรับไปด้วย takeGalleryJump
   รหัสภาพคือ <ที่อยู่ไฟล์หนัง>|<เลขเฟรม> ตรงกับ key ของ GalItem และ data-gal-cell */
import { useSyncExternalStore } from "react";

let pending: string | null = null;
const subs = new Set<() => void>();
export function requestGalleryJump(key: string) { pending = key; subs.forEach((f) => f()); }
export const useGalleryJump = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => pending);
/** รับคำขอไปแล้ว ล้างทิ้ง ไม่กระโดดซ้ำตอนกลับมาหน้านี้อีก */
export function takeGalleryJump() { const k = pending; pending = null; subs.forEach((f) => f()); return k; }
