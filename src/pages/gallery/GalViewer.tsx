/* ภาพเต็มจอของคลังภาพ ลูกศรไปภาพก่อนหน้ากับถัดไป คลิกขวาขึ้นเมนูของภาพที่กำลังดู · แยกจาก GalleryPage.tsx */
import { useEffect } from "react";
import FullView from "../../components/FullView";
import { clock } from "../framegrab/grabCalc";
import type { useGalleryActs } from "./useGalleryActs";
import { thumbOf } from "./galleryThumbs";
import type { FileFacts } from "./galleryInfo";
import type { GalItem } from "./galleryCalc";

export type GalMenu = { x: number; y: number; it: GalItem; view?: boolean };
export type GalBig = { list: GalItem[]; i: number; rect: DOMRect | null; src: string; facts?: FileFacts | null };

export default function GalViewer(p: {
  big: GalBig;
  acts: ReturnType<typeof useGalleryActs>;
  onShow: (list: GalItem[], i: number, rect: DOMRect | null) => unknown;
  onClose: () => void;
  onMenu: (m: GalMenu) => void;
}) {
  const { big, acts, onClose, onMenu } = p;
  const cur = big.list[big.i] ?? null;
  // เมนูลอยทับตัวดูรูป แบบส่วนเลือกช่วงของหน้าเฟรม RestPeek (BUGS ข้อ 203.39 "ขยายเเล้ว ขอคลิกขวาได้ด้วย")
  useEffect(() => {
    if (!cur) return;
    const on = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.(".mm")) return;
      e.preventDefault();
      onMenu({ x: e.clientX, y: e.clientY, it: cur, view: true });
    };
    window.addEventListener("contextmenu", on, true);
    return () => window.removeEventListener("contextmenu", on, true);
  }, [cur, onMenu]);
  if (!cur || !big.src) return null;
  const { facts } = big;
  return (
    <FullView
      src={big.src}
      thumb={thumbOf(cur.key) ?? undefined}
      originRect={big.rect ?? undefined}
      onClose={onClose}
      info={{
        name: `${cur.m.name} ${cur.ms >= 0 ? clock(cur.ms) : ""} เฟรม ${cur.n.toLocaleString("en-US")}`,
        ...(facts ? { sizeBytes: facts.bytes ?? undefined, format: facts.format, storage: facts.folder } : {}),
        ...(cur.at ? { updatedAt: new Date(cur.at).toISOString() } : {}),
      }}
      hasPrev={big.i > 0}
      hasNext={big.i < big.list.length - 1}
      onPrev={() => p.onShow(big.list, big.i - 1, null)}
      onNext={() => p.onShow(big.list, big.i + 1, null)}
      menuActions={[
        { label: "บันทึกภาพ", onClick: () => void acts.save(cur) },
        { label: "คัดลอกภาพ", onClick: () => void acts.copy(cur) },
        {
          label: "ส่งไปเป็นปก",
          onClick: () => {
            onClose();
            void acts.cover(cur);
          },
        },
        {
          label: "ไปดูหนังตรงเฟรมนี้",
          onClick: () => {
            onClose();
            void acts.watch(cur);
          },
        },
      ]}
    />
  );
}
