/* ชื่อข้อของเมนูคลิกขวาทั้งโปรแกรม ที่เดียว (BUGS ข้อ 491.2 491.4)
   พี่กันสั่ง 13 ธ.ค. 2569 "ควรรวมเเค่หัวข้อของคลิกขวามารวมกันเลย ถ้าจะแก้คำก็เเก้ที่จุดนี้เเล้วมันจะแก้หมด เช่น หัวข้อ mediainfor ถ้าแก้เป้น มิเดียอินโฟ มันก็จะไปเปลี่ยนในทุกเมนูคลิกขวาเลย
   เเละพอรวมเฉพาะเมนู เราจะได้เห้นว่าอาจจะมีเมนูที่เหมือนกันเเต่เขียนไม่เหมือนกัน" แล้วสั่ง "สร้างเป็นอีกแทบเเยกในหน้าคลิกขวานั้นเเหละ"
   ชื่อเก็บใน ctxLabels.json ข้างไฟล์นี้ · หน้าตั้งค่าเมนูคลิกขวา แท็บชื่อข้อ แก้ได้ในโหมดพัฒนาแล้วเขียนกลับไฟล์นั้น (คำสั่ง ctx_labels_save) ตัวติดตั้งดูได้อย่างเดียว
   ทุกเมนู (MovieMenu WatchMenu graphMenus linkMenu checkMenu galleryMenu GrabParts RestPeek DetailFrames saveMenu menuItems FolderMenu SortMenu JavActressesView)
   และทะเบียนหน้าตั้งค่าเมนูคลิกขวา (lib/ctxMenus.ts) เรียก L("รหัส") ชื่อเดียวกันใช้รหัสเดียว แก้ที่เดียวเปลี่ยนทุกเมนูพร้อมกัน
   รหัสตั้งจาก id ของข้อ ข้อ id เดียวกันที่เขียนต่างกันต่อเลขท้าย (watch watch2 watch3) เรียงติดกัน เห็นว่าข้อไหนความหมายเดียวกันแต่เขียนต่างกัน
   ป้าย {ชื่อ} คือส่วนที่เปลี่ยนตามเรื่องหรือจำนวน โปรแกรมเติมให้ · ตัวตรวจ scripts/check-ctx-labels.mjs ฟ้องชื่อข้อที่เขียนในเมนูตรง ๆ */
import RAW from "./ctxLabels.json";

export type CtxLabel = keyof typeof RAW;
/** ชื่อที่ใช้อยู่ตอนนี้ หลังบันทึกในหน้าตั้งค่าเปลี่ยนทันที ไม่ต้องรอโหลดหน้าใหม่ */
const CUR: Record<string, string> = { ...RAW };
export const CTX_LABELS: Readonly<Record<CtxLabel, string>> = CUR as Record<CtxLabel, string>;

/** ชื่อข้อ เติมค่าลงป้าย {ชื่อ} ถ้ามี */
export function L(k: CtxLabel, v?: Record<string, string | number>): string {
  const s = CUR[k] ?? k;
  return v ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in v ? String(v[n]) : m)) : s;
}

const subs = new Set<() => void>();
let ver = 0;
/** เปลี่ยนชื่อที่โหลดอยู่หลังเขียนไฟล์สำเร็จ เมนูที่เปิดครั้งถัดไปใช้ชื่อใหม่ */
export function setCtxLabels(next: Record<string, string>) {
  for (const k of Object.keys(next)) CUR[k] = next[k];
  ver++;
  subs.forEach((f) => f());
}
export const onCtxLabelsChange = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const ctxLabelsVersion = () => ver;
/** ข้อความทั้งไฟล์แบบเดียวกับที่เก็บในโฟลเดอร์ (ย่อหน้าสองช่อง ขึ้นบรรทัดท้ายไฟล์) */
export const ctxLabelsText = (d: Record<string, string>) => JSON.stringify(d, null, 2) + "\n";
