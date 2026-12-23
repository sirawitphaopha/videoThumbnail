/* ภาพเต็มจอของคลังภาพ ลูกศรไปภาพก่อนหน้ากับถัดไป คลิกขวาขึ้นเมนูของภาพที่กำลังดู · แยกจาก GalleryPage.tsx
   ภาพเคลื่อนไหวเล่นจากไฟล์ ฉากเล่นวนจากภาพเล็กของหนัง ตัวดูรูปเดิมเปิดได้เลยเพราะเป็นภาพไฟล์เดียว (galleryReel.ts BUGS ข้อ 1113) */
import { useEffect } from "react";
import FullView from "../../components/FullView";
import type { MenuAction } from "../../components/ImageViewer";
import { L } from "../../lib/ctxLabels";
import { clock1 } from "../../lib/scene/scale";
import { clock } from "../framegrab/grabCalc";
import type { GalItem } from "./galleryCalc";
import type { FileFacts } from "./galleryInfo";
import { thumbOf } from "./galleryThumbs";
import type { GalleryActs } from "./useGalleryActs";

export type GalMenu = { x: number; y: number; it: GalItem; view?: boolean };
export type GalBig = { list: GalItem[]; i: number; rect: DOMRect | null; src: string; facts?: FileFacts | null };

/** ชื่อบนแผงข้อมูลรูป */
function nameOf(it: GalItem): string {
  if (it.kind === "scene") return `${it.m.name} ${it.scene.name || `ฉากที่ ${clock1(it.scene.from * 1000)}`}`;
  return `${it.m.name} ${it.ms >= 0 ? clock(it.ms) : ""} เฟรม ${it.n.toLocaleString("en-US")}`;
}

function menuOf(it: GalItem, acts: GalleryActs, close: () => void): MenuAction[] {
  /** ข้อที่พาไปหน้าอื่น ปิดตัวดูรูปก่อน */
  const leave = (label: string, go: () => unknown): MenuAction => ({
    label,
    onClick: () => {
      close();
      void go();
    },
  });
  if (it.kind === "scene")
    return [leave(L("watchScene"), () => acts.watchScene(it)), leave(L("openScene"), () => acts.openScene(it))];
  const watch = leave(L("watch3"), () => acts.watch(it));
  if (it.kind === "anim") return [watch, { label: L("reveal3"), onClick: () => acts.reveal(it) }];
  return [
    { label: L("save3"), onClick: () => void acts.save(it) },
    { label: L("copy2"), onClick: () => void acts.copy(it) },
    leave(L("cover2"), () => acts.cover(it)),
    watch,
  ];
}

export default function GalViewer(p: {
  big: GalBig;
  acts: GalleryActs;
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
      thumb={thumbOf(cur) ?? undefined}
      originRect={big.rect ?? undefined}
      onClose={onClose}
      info={{
        name: nameOf(cur),
        ...(facts ? { sizeBytes: facts.bytes ?? undefined, format: facts.format, storage: facts.folder } : {}),
        // ฉากไม่มีไฟล์ ขนาดที่ขึ้นเป็นของภาพตัวอย่าง
        ...(cur.kind === "scene" ? { format: "ภาพตัวอย่างของฉาก" } : {}),
        ...(cur.at ? { updatedAt: new Date(cur.at).toISOString() } : {}),
      }}
      hasPrev={big.i > 0}
      hasNext={big.i < big.list.length - 1}
      onPrev={() => p.onShow(big.list, big.i - 1, null)}
      onNext={() => p.onShow(big.list, big.i + 1, null)}
      menuActions={menuOf(cur, acts, onClose)}
    />
  );
}
