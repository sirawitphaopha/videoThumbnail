/* ชุดเมนูคลิกขวาของภาพในคลังภาพ ใช้ทั้งหน้าคลังภาพ และการ์ดเฟรมที่ชอบในแผงรายละเอียดของชั้นวาง (BUGS ข้อ 203.57
   พี่กันสั่ง "ภาพเล็กๆที่อยู่หน้ารายละเอียดไฟล์ ต้องสามารถคลิกขวาเเล้วได้เมนูเหมือนกับในแกลเลอรี่เลย เเต่เพิ่มเมนูนึง นั่นคือเปิดในแกลเลอรี่")
   แก้ข้อในเมนูที่นี่ที่เดียว สองที่เปลี่ยนตามกัน · ข้อที่ใช้หลายหน้า (ดูภาพ คัดลอก ส่งไปเป็นปก หัวใจ เปิดโฟลเดอร์ บันทึกภาพ) มาจากตัวกลาง components/menuItems.tsx กับ saveMenu.tsx */
import type { CtxItem } from "../../components/CtxMenu";
import { IcFrames, IcInfo, IcWatch } from "../../components/icons";
import { saveMenuItems } from "../../components/saveMenu";
import { copyItem, coverItem, likeItem, openItem, revealItem } from "../../components/menuItems";
import { clock } from "../framegrab/grabCalc";
import type { GalleryActs } from "./useGalleryActs";
import type { GalItem } from "./galleryCalc";
import { L } from "../../lib/ctxLabels";

/** บรรทัดที่สองใต้หัวเมนู เวลาและเฟรมของภาพ (BUGS ข้อ 203.56) */
export const galMenuSub = (it: GalItem) => `${it.ms >= 0 ? `เวลา ${clock(it.ms)}   ` : ""}เฟรม ${it.n.toLocaleString("en-US")}`;

/** close ปิดเมนู · open ข้อดูภาพเต็มจอ ไม่ส่ง = ไม่มีข้อนี้ (เปิดอยู่ในตัวดูรูปแล้ว) · info เปิดหน้าต่างรายละเอียดภาพ · extra ข้อเพิ่มต่อจากข้อดูภาพในกลุ่มเดียวกัน */
export function galleryMenuGroups(it: GalItem, acts: GalleryActs, o: { close: () => void; open?: { why: string | null; run: () => void }; info: () => void; extra?: CtxItem[] }): CtxItem[][] {
  const go = (f: () => void) => () => { o.close(); f(); };
  const gone = acts.goneWhy(it);
  const top = [...(o.open ? [openItem({ why: o.open.why, run: go(o.open.run) })] : []), ...(o.extra ?? [])];
  return [
    ...(top.length ? [top] : []),
    // ดูรายละเอียดภาพ คล้าย MediaInfo (ข้อ 203.47)
    [{ id: "info", label: L("info2"), icon: <IcInfo size={15} />, run: go(o.info) }],
    // ข้อบันทึกภาพตัวกลาง ชนิดที่บันทึกไว้แล้วกดไม่ได้พร้อมเหตุผล (ข้อ 203.36 203.45 203.49)
    [...saveMenuItems({ fi: acts.fi, why: acts.saveWhy(it), fmtWhy: (f) => acts.fmtWhy(it, f), onSave: (f, q) => { o.close(); void acts.saveAs(it, f, q); } }),
      copyItem({ why: gone, run: go(() => void acts.copy(it)) }), coverItem({ why: gone, run: go(() => void acts.cover(it)) })],
    // เลิกหัวใจ หรือกดหัวใจให้ภาพที่บันทึกโดยไม่ได้กดหัวใจ (ข้อ 203.36)
    [likeItem({ liked: it.liked, why: acts.likeOff(it), run: go(() => void acts.like(it, !it.liked)) })],
    [{ id: "watch", label: L("watch3"), icon: <IcWatch size={15} />, why: gone, run: go(() => void acts.watch(it)) },
      { id: "grab", label: L("grab3"), hint: "5 วินาที", icon: <IcFrames size={15} />, why: gone, run: go(() => void acts.grab(it)) },
      revealItem({ why: acts.revealWhy(it), run: go(() => acts.reveal(it)) })],
  ];
}
