/* รูปใหญ่แผ่นเดียวที่รวมสันของทุกเรื่องในคลัง (BUGS ข้อ 1385) แต่ละเรื่องมีช่องประจำ
   เรียงใหม่หรือกรองแล้วช่องไม่เปลี่ยน การ์ดจอไม่ต้องรับรูปใหม่ */
import * as THREE from "three";

/** ขนาดรูปสันจากฝั่ง Rust สัดส่วนเดียวกับสันจริง 1.4 x 18.3 cm */
export const CELL = { w: 72, h: 940 } as const;
/** ในรูปใหญ่เก็บครึ่งขนาด สันบนชั้นสูงสุดราว 320 จุด ทั้งคลังเก้าร้อยเรื่องจึงใช้รูปเดียวกว้างยาวราวสี่พันจุด */
const SLOT = { w: CELL.w / 2, h: CELL.h / 2 } as const;
/** การ์ดจอที่ใช้กับ Windows 11 รับรูปได้ถึงขนาดนี้ */
const LIMIT = 16384;
const PER_ROW = Math.floor(4096 / SLOT.w);
export const SHEET_MAX = PER_ROW * Math.floor(LIMIT / SLOT.h);

export class SpineSheet {
  readonly texture: THREE.CanvasTexture;
  private cv = document.createElement("canvas");
  private c: CanvasRenderingContext2D;

  constructor(count: number, base: string) {
    if (count > SHEET_MAX) throw new Error(`สันเกิน ${SHEET_MAX} อันต่อรูปใหญ่หนึ่งแผ่น`);
    const c = this.cv.getContext("2d");
    if (!c) throw new Error("เปิดผืนรวมสันไม่ได้");
    this.c = c;
    this.cv.width = PER_ROW * SLOT.w;
    this.cv.height = Math.max(1, Math.ceil(count / PER_ROW)) * SLOT.h;
    c.imageSmoothingQuality = "high";
    // สันที่ยังอ่านไม่เสร็จเป็นสีพื้นของชั้น ไม่เห็นเป็นช่องดำ
    c.fillStyle = base;
    c.fillRect(0, 0, this.cv.width, this.cv.height);
    this.texture = new THREE.CanvasTexture(this.cv);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** วาดสันลงช่อง · ยังไม่ขึ้นจอจนกว่าจะเรียก send */
  put(cell: number, img: CanvasImageSource) {
    this.c.drawImage(img, (cell % PER_ROW) * SLOT.w, Math.floor(cell / PER_ROW) * SLOT.h, SLOT.w, SLOT.h);
  }
  /** ส่งรูปใหญ่เข้าการ์ดจอในเฟรมถัดไป ทั้งแผ่นทุกครั้ง จึงรวมหลายสันต่อหนึ่งครั้ง */
  send() {
    this.texture.needsUpdate = true;
  }
  /** ตำแหน่งของช่องในรูปใหญ่ [x, y, กว้าง, สูง] เป็นสัดส่วน */
  at(cell: number): [number, number, number, number] {
    const { width: w, height: h } = this.cv;
    return [((cell % PER_ROW) * SLOT.w) / w, (Math.floor(cell / PER_ROW) * SLOT.h) / h, SLOT.w / w, SLOT.h / h];
  }
  dispose() {
    this.texture.dispose();
    // คืนแรมของผืนวาดทันที ไม่รอเบราว์เซอร์เก็บ
    this.cv.width = this.cv.height = 0;
  }
}
