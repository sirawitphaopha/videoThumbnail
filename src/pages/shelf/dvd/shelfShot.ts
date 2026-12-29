/* วาดชั้นสันกล่องทั้งชั้นเป็นรูปนิ่ง ใช้ทั้งภาพตัวอย่างและไฟล์ที่บันทึก (BUGS ข้อ 1399)
   การ์ดจอวาดผืนใหญ่ทีเดียวไม่ไหว จึงวาดทีละช่องด้วยกล้องตัวเดียวกันแล้วต่อเป็นรูป มุมมองจึงต่อกันสนิทไม่มีรอย */
import { exportCanvas } from "../../graph/canvas";
import { makeShelf, type ShelfBox, type ShelfLook, type ShelfTone } from "./dvdShelf";
import type { SpineSheet } from "./dvdSheet";
import type { Frame } from "./shotSize";

/** ช่องละเท่านี้จุด การ์ดจอทุกตัวรับได้ */
const TILE = 2048;

export type Shot = {
  frame: Frame;
  /** ขนาดรูปเป็นจุด */
  w: number;
  h: number;
  boxes: ShelfBox[];
  sheet: SpineSheet;
  look: ShelfLook;
  tone: ShelfTone;
  /** สีกล่อง รหัสใน caseColors.ts */
  color: string;
  /** สีหลังชั้น เห็นตรงที่ชั้นไม่มีแผ่นหลัง */
  back: string;
};

export async function shootShelf(s: Shot): Promise<HTMLCanvasElement> {
  const { frame, w, h } = s,
    room = document.createElement("div");
  // ตัววาดคิดระยะกล้องจากขนาดกล่อง กล่องนี้ใหญ่เท่ารูปจริง ไม่ขึ้นจอและไม่ดันหน้า
  room.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;visibility:hidden;pointer-events:none;contain:strict`;
  document.body.appendChild(room);
  try {
    const shelf = await makeShelf(room, s.look, s.sheet, s.tone, true);
    try {
      const { renderer, scene, camera } = shelf.view,
        out = exportCanvas(w, h),
        c = out.getContext("2d");
      if (!c) throw new Error("เปิดผืนวาดรูปไม่ได้");
      c.fillStyle = s.back;
      c.fillRect(0, 0, w, h);
      renderer.setPixelRatio(1);
      renderer.setSize(Math.min(TILE, w), Math.min(TILE, h), false);
      const { width: tw, height: th } = renderer.domElement;
      shelf.tint(s.color);
      shelf.lay(s.boxes, frame.lay, frame.room, w / frame.wide);
      camera.aspect = w / h;
      for (let y = 0; y < h; y += th)
        for (let x = 0; x < w; x += tw) {
          camera.setViewOffset(w, h, x, y, tw, th);
          renderer.render(scene, camera);
          c.drawImage(renderer.domElement, x, y);
        }
      return out;
    } finally {
      shelf.dispose();
    }
  } finally {
    room.remove();
  }
}
