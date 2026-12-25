/* ชุดเมนูคลิกขวาของภาพในส่วนเลือกช่วงแตกเฟรม แยกจาก RestPeek.tsx ให้หน้าตั้งค่าเรียกตัวเดียวกันได้ (BUGS ข้อ 286.3 พี่กันสั่ง "ก็ทำไป" · "ควรสร้างตั้งนานละ")
   ดูภาพขนาดเต็ม บันทึก คัดลอก หัวใจ ส่งไปเป็นปก เปิดโฟลเดอร์ · ข้อในเมนูแก้ที่นี่ที่เดียว */
import type { CtxItem } from "../../components/CtxMenu";
import { copyItem, coverItem, likeItem, openItem, revealItem } from "../../components/menuItems";

export function rangePeekGroups(o: {
  /** เปิดในตัวดูรูปเต็มจออยู่ ไม่มีข้อดูภาพขนาดเต็ม */ view: boolean;
  size: string;
  imgReady: boolean;
  saveItems: CtxItem[];
  liked: boolean;
  likeWhy: string | null;
  cover: boolean;
  coverBusy: boolean;
  onOpen: () => void;
  onCopy: () => void;
  onLike: () => void;
  onCover: () => void;
  onReveal: () => void;
}): CtxItem[][] {
  return [
    // ในตัวดูรูปเต็มจอไม่มีข้อดูภาพขนาดเต็ม เปิดอยู่แล้ว
    ...(o.view ? [] : [[openItem({ hint: o.size, why: o.imgReady ? null : "ภาพยังโหลดไม่เสร็จ", run: o.onOpen })]]),
    // คัดลอก หัวใจ ส่งไปเป็นปก เปิดโฟลเดอร์ ตัวกลาง components/menuItems.tsx (BUGS ข้อ 203.53)
    [...o.saveItems, copyItem({ hint: o.size, run: o.onCopy })],
    [likeItem({ liked: o.liked, why: o.likeWhy, run: o.onLike })],
    ...(o.cover ? [[coverItem({ hint: o.size, why: o.coverBusy ? "กำลังเตรียมภาพเต็ม" : null, run: o.onCover })]] : []),
    // เปิดโฟลเดอร์ที่เก็บภาพ บันทึกไปแล้วเลือกไฟล์นั้นให้ (BUGS ข้อ 182)
    [revealItem({ run: o.onReveal })],
  ];
}
