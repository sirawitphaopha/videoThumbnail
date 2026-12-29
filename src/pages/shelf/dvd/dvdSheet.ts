/* รูปใหญ่แผ่นเดียวที่รวมสันของทุกเรื่องในคลัง (BUGS ข้อ 1385) แต่ละเรื่องมีช่องประจำ
   เรียงใหม่หรือกรองแล้วช่องไม่เปลี่ยน การ์ดจอไม่ต้องรับรูปใหม่ */
import * as THREE from "three";

/** ขนาดรูปสันจากฝั่ง Rust สัดส่วนเดียวกับสันจริง 1.4 x 18.3 cm */
export const CELL = { w: 72, h: 940 } as const;
/** การ์ดจอที่ใช้กับ Windows 11 รับรูปได้ถึงขนาดนี้ */
const LIMIT = 16384;
/** บนจอเก็บครึ่งขนาด สันบนชั้นสูงสุดราว 320 จุด ทั้งคลังเก้าร้อยเรื่องจึงใช้รูปเดียวกว้างยาวราวสี่พันจุด */
const ON_SCREEN = 0.5;
/** ช่องหนึ่งช่องเมื่อเก็บสัน k เท่าของรูปจริง กับจำนวนช่องต่อแถว */
function slotOf(k: number) {
  const w = Math.round(CELL.w * k),
    h = Math.round(CELL.h * k);
  return { w, h, row: Math.floor((k > ON_SCREEN ? 8192 : 4096) / w) };
}
/** ละเอียดแค่ไหนพอดีกับรูปที่สันสูงเท่านี้จุด · มีเรื่องเยอะจนรูปใหญ่ไม่พอเก็บ ใช้ขนาดเดียวกับบนจอ */
export function sharpFor(tall: number, count: number): number {
  const k = Math.min(1, Math.max(ON_SCREEN, tall / CELL.h)),
    { h, row } = slotOf(k);
  return count > row * Math.floor(LIMIT / h) ? ON_SCREEN : k;
}

export class SpineSheet {
  readonly texture: THREE.CanvasTexture;
  private cv = document.createElement("canvas");
  private c: CanvasRenderingContext2D;

  private slot: ReturnType<typeof slotOf>;
  /** สันที่ยังไม่ได้ส่งเข้าการ์ดจอ กับตัววาดที่มีรูปใหญ่แผ่นนี้อยู่แล้ว */
  private fresh = new Map<number, ImageBitmap>();
  private on: THREE.WebGLRenderer | null = null;
  /** ช่องที่ส่งสันขึ้นการ์ดจอไปแล้ว */
  readonly ready = new Set<number>();

  constructor(count: number, base: string, k = ON_SCREEN) {
    this.slot = slotOf(k);
    const max = this.slot.row * Math.floor(LIMIT / this.slot.h);
    if (count > max) throw new Error(`สันเกิน ${max} อันต่อรูปใหญ่หนึ่งแผ่น`);
    // เก็บในแรม ไม่กินหน่วยความจำการ์ดจอสองชุด และส่งทั้งแผ่นได้โดยไม่ต้องดึงกลับจากการ์ดจอก่อน
    const c = this.cv.getContext("2d", { willReadFrequently: true });
    if (!c) throw new Error("เปิดผืนรวมสันไม่ได้");
    this.c = c;
    this.cv.width = this.slot.row * this.slot.w;
    this.cv.height = Math.max(1, Math.ceil(count / this.slot.row)) * this.slot.h;
    c.imageSmoothingQuality = "high";
    // สันที่ยังอ่านไม่เสร็จเป็นสีพื้นของชั้น ไม่เห็นเป็นช่องดำ
    c.fillStyle = base;
    c.fillRect(0, 0, this.cv.width, this.cv.height);
    this.texture = new THREE.CanvasTexture(this.cv);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** ขนาดช่อง ย่อรูปมาให้เท่านี้ก่อนส่งให้ put */
  get room(): { w: number; h: number } {
    return this.slot;
  }
  private corner(cell: number) {
    const { w, h, row } = this.slot;
    return new THREE.Vector2((cell % row) * w, Math.floor(cell / row) * h);
  }
  /** วาดสันขนาดเท่าช่องลงช่อง รับรูปไปเป็นเจ้าของ · ยังไม่ขึ้นจอจนกว่าจะเรียก send */
  put(cell: number, img: ImageBitmap) {
    const { x, y } = this.corner(cell);
    this.c.drawImage(img, x, y);
    this.forget(cell);
    this.fresh.set(cell, img);
  }
  private forget(cell: number) {
    this.fresh.get(cell)?.close();
    this.fresh.delete(cell);
  }
  /** ส่งสันที่เพิ่งวาดเข้าการ์ดจอ · เดิมส่งทั้งแผ่นทุกครั้ง แผ่นละราวครึ่งวินาที สันครบช้าไปหลายวินาที (BUGS ข้อ 1401)
      ตัววาดใหม่หรือไม่บอกตัววาด ส่งทั้งแผ่นหนึ่งครั้งตอนวาดเฟรมถัดไป */
  send(to?: THREE.WebGLRenderer) {
    const known = !!to && this.on === to;
    let left = this.fresh.size;
    for (const [cell, img] of this.fresh) {
      if (known) {
        // รูปย่อสำหรับมองไกลทำใหม่ครั้งเดียวตอนใบสุดท้าย
        this.texture.generateMipmaps = --left === 0;
        const one = new THREE.Texture(img);
        to.copyTextureToTexture(one, this.texture, null, this.corner(cell));
      }
      this.forget(cell);
      this.ready.add(cell);
    }
    if (known) return;
    this.texture.needsUpdate = true;
    this.on = to ?? null;
  }
  /** ตำแหน่งของช่องในรูปใหญ่ [x, y, กว้าง, สูง] เป็นสัดส่วน */
  at(cell: number): [number, number, number, number] {
    const { width, height } = this.cv,
      { w, h, row } = this.slot;
    return [((cell % row) * w) / width, (Math.floor(cell / row) * h) / height, w / width, h / height];
  }
  dispose() {
    this.fresh.forEach((img) => img.close());
    this.fresh.clear();
    this.texture.dispose();
    // คืนแรมของผืนวาดทันที ไม่รอเบราว์เซอร์เก็บ
    this.cv.width = this.cv.height = 0;
  }
}
