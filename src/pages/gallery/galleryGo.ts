/* ปุ่มของหน้าคลังภาพพาไปหน้าไหน ใช้ชุดเดียวกันทั้งสองเมนู (BUGS ข้อ 1113) · AppPages.tsx กับ AppMakePages.tsx */
import type { AppNav } from "../../lib/useAppNav";
import { posterStartOf } from "../poster/PosterPage";
import type { GalleryProps } from "./GalleryPage";

export const galleryGo = (nav: AppNav): Omit<GalleryProps, "adult"> => ({
  onWatch: nav.openWatch,
  onGrab: nav.openGrab,
  onCover: (movie, image) => nav.poster.open(movie, posterStartOf(image)),
  onScene: nav.make.openScene,
  onPage: nav.goPage,
});
