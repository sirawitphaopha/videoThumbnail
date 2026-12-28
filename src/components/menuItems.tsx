/* ข้อในเมนูคลิกขวาที่ซ้ำกันหลายหน้า ตัวกลางตัวเดียว ชื่อ ไอคอน รหัสเหมือนกันทุกจุด แก้ที่นี่ที่เดียวแล้วเปลี่ยนทุกหน้า
   (BUGS ข้อ 203.53 พี่กันสั่ง "รวมตัวกลางเลย" · ข้อบันทึกภาพอยู่ saveMenu.tsx ข้อ 203.49)
   ใช้ที่ ตารางเฟรมกับภาพขยาย (GrabParts) ส่วนเลือกช่วง (RestPeek) หน้าคลังภาพ (GalleryPage) หน้าดูหนัง (WatchMenu) และข้อเปิดโฟลเดอร์ของหน้าตรวจไฟล์ กราฟเสียง จับคู่ปก
   ชื่อเปลี่ยนเฉพาะที่ได้ด้วย label เช่น กดหัวใจทุกภาพที่เลือก · รหัส id คงเดิม ตัวซ่อนข้อในหน้าตั้งค่า (ctxMenus.ts) ยังใช้ได้ */
import type { ReactNode } from "react";
import type { CtxItem } from "./CtxMenu";
import { IcCopy, IcExpand, IcFolder, IcLike, IcPoster, LIKE_PINK } from "./icons";
import { L } from "../lib/ctxLabels";

type Base = { run?: () => void; why?: string | null; hint?: string; label?: string; id?: string };
const item = (id: string, label: string, icon: ReactNode, o: Base): CtxItem => ({
  id: o.id ?? id,
  label: o.label ?? label,
  icon,
  hint: o.hint,
  why: o.why ?? null,
  run: o.run,
});

/** ดูภาพเต็มจอ ไอคอนลูกศรขยาย ไม่ใช่ดวงตา (BUGS ข้อ 203.59 "เปลี่ยน icon เป้นอย่างอื่นที่ไม่ใช่ดวงตา" ชื่อเดียวกันทุกจุด) */
export const openItem = (o: Base): CtxItem => item("open", L("open4"), <IcExpand size={15} />, o);
/** คัดลอกภาพลงคลิปบอร์ด */
export const copyItem = (o: Base): CtxItem => item("copy", L("copy2"), <IcCopy size={15} />, o);
/** ส่งภาพไปเป็นปกที่หน้าใส่โปสเตอร์ */
export const coverItem = (o: Base): CtxItem => item("cover", L("cover2"), <IcPoster size={15} />, o);
/** กดหัวใจ หรือเลิกหัวใจ หัวใจที่กดแล้วสีชมพู (LIKE_PINK BUGS ข้อ 188.1) */
export const likeItem = (o: Base & { liked: boolean }): CtxItem =>
  item(
    "like",
    o.liked ? L("unlike2") : L("like5"),
    <IcLike size={15} fill={o.liked} stroke={o.liked ? LIKE_PINK : undefined} />,
    o,
  );
/** เปิดโฟลเดอร์ · ค่าตั้งต้นของภาพ เปิดโฟลเดอร์ที่เก็บภาพ */
export const revealItem = (o: Base): CtxItem => item("reveal", L("reveal3"), <IcFolder size={15} />, o);
