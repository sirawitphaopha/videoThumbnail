/* ปกจับคู่มาจากไหน เก็บที่ไหน เป็นข้อความบอกคน · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import type { LinkedCover } from "../../lib/api";
import { baseName } from "./common";

/** ที่เก็บรูป รวมสำเนาในโปรแกรม */
export const whereAll = (c: LinkedCover) => whereText(c) + (c.appCopy ? " และเก็บสำเนาไว้ในโปรแกรมด้วย" : "");
const whereText = (c: LinkedCover) =>
  c.store === "app"
    ? "เก็บสำเนาไว้ในโปรแกรม"
    : c.store === "link"
      ? "จับคู่อย่างเดียว ใช้รูปต้นฉบับ"
      : c.owned
        ? `คัดลอกไว้ข้างไฟล์หนัง ${baseName(c.file ?? "")}`
        : `ใช้ไฟล์ ${baseName(c.file ?? "")} ที่อยู่ข้างหนัง`;

/** ปกที่มาจากเฟรมหนัง อ่านเลขเฟรมกับเวลาจากชื่อรูปต้นทาง (BUGS ข้อ 203.77 "ภาพปกที่มาจากเฟรม จะต้องเขียนบอกรายละเอียดด้วยว่ามาจากเฟรมที่เท่าไหน่")
    เฟรมที่บันทึกจากหน้าเฟรม ชื่อ … 00-06-10.954 frame 8894.png · เฟรมที่ส่งจากส่วนเลือกช่วงหรือคลังภาพ อยู่ในแคช …\grab\…\8894.png ไม่มีเวลา · ไม่ใช่เฟรม คืน null */
export function frameOfSource(src: string): { n: number; time: string | null } | null {
  const sv = /(\d{2})-(\d{2})-(\d{2})\.(\d{3}) frame (\d+)\.[a-z0-9]+$/i.exec(src);
  if (sv) {
    const h = Number(sv[1]);
    return { n: Number(sv[5]), time: `${h ? `${h}:${sv[2]}` : String(Number(sv[2]))}:${sv[3]}.${sv[4]}` };
  }
  const cache = /[\\/]grab[\\/](?:.*[\\/])?(\d+)\.(?:png|jpg|tiff?)$/i.exec(src);
  return cache ? { n: Number(cache[1]), time: null } : null;
}
