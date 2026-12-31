/* ไอคอนชนิดของในคลังภาพ (BUGS ข้อ 1113) สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน components/icons.tsx */
import { Image, ImagePlay } from "lucide-react";
import { IcEncode, IcFilmRoll, IcScene } from "../../components/icons/encode";
import { IcFinish } from "../../components/icons/tagging";
import { make } from "../../components/icons/text";
import type { ShownKind } from "./galleryCalc";
import type { Side } from "./galleryOrigin";

export const IcStill = make("M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.5 9h.01", Image);
export const IcMoving = make("M3 5h18v7M3 5v14h8M3 16l5-5 4 4M15 14l6 3.5-6 3.5z", ImagePlay);
export const KIND_ICON: Record<ShownKind, typeof IcStill> = {
  still: IcStill,
  anim: IcMoving,
  scene: IcScene,
  pin: IcFinish,
};
/** ภาพมาจากไฟล์ไหน ไอคอนเดียวกับหน้าเทียบเฟรม */
export const SIDES: Record<Side, { name: string; Icon: typeof IcStill }> = {
  original: { name: "ต้นฉบับ", Icon: IcFilmRoll },
  encoded: { name: "ไฟล์ที่แปลง", Icon: IcEncode },
  cut: { name: "ฉากที่ตัด", Icon: IcScene },
};
