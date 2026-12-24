// แบบที่ทำพังเพื่อพิสูจน์ว่า check-encode-auto.mjs แดงจริง (แผน encode ชั้น 5.4) · ไม่แตะไฟล์จริง · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { proveRed } from "../check-encode/red-mirror.mjs";

const around = (cmd, body) => `({ around }) => {
  around.${cmd} = async (args, go) => ${body};
}`;
export const CASES = [
  {
    name: "ตั้งเวลาแล้วไม่จำ",
    run: around("venc_queue_at", "(await go(), (window.__enc.queue.startAt = null), window.__enc.changed())"),
    scene: "ตั้งเวลา",
    want: "ตั้งแล้วแถบล่างบอกเวลา",
  },
  { name: "จุดพักไม่ถึงคิว", run: around("venc_queue_halt", "null"), scene: "จุดพัก", want: "จบเรื่องที่ติดไว้แล้วพัก" },
  {
    name: "ใส่ไฟล์เก่าให้เองโดยไม่บอก",
    run: around("venc_auto_folder", "go({ ...args, old: true })"),
    scene: "เฝ้าโฟลเดอร์",
    want: "เริ่มจากไฟล์ที่มาใหม่",
  },
  {
    name: "คำสั่งเต็มที่เห็นไม่ใช่ที่รัน",
    run: around("venc_auto_shown", "({ ...(await go()), line: 'notepad.exe' })"),
    scene: "คำสั่งเมื่อเสร็จ",
    want: "คำสั่งเต็มตรงกับที่ตั้ง",
  },
  {
    name: "แม่แบบผิดแล้วไม่บอก",
    run: around("venc_name_check", "null"),
    scene: "ชื่อไฟล์",
    want: "แม่แบบที่ออกนอกที่เก็บถูกบอก",
  },
];
export const redAll = () => proveRed("scripts/check-encode-auto.mjs", CASES);
