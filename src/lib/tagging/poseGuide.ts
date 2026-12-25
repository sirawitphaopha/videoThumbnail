/* ตัวช่วยดูท่า ตอบสองคำถามแล้วเหลือท่าให้เลือกไม่กี่ท่า (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.57)
   ข้อมูลอยู่ poseGuide.json ยกจากตารางข้อ 3.18 · how ผู้หญิงอยู่ยังไง look ดูต่อตรงไหนกับท่าที่ได้ camera มุมกล้องหลอกตาได้ */
import list from "./poseGuide.json";

export type GuideStep = { how: string; look: { see: string; pose: string }[]; camera: boolean };
export const GUIDE: GuideStep[] = list.map(({ how, look, camera }) => ({
  how,
  look: look.map(([see, pose]) => ({ see: see!, pose: pose! })),
  camera: !!camera,
}));
export const CAMERA_NOTE = "เห็นหน้าเธอไม่ได้แปลว่าหันหาผู้ชาย ใกล้กล้องเป็นท้องผู้ชายคือ Cowgirl เป็นเข่าคือ Reverse Cowgirl";
