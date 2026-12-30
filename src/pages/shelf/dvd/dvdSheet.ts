/* รูปใหญ่แผ่นเดียวที่รวมสันของชั้น (BUGS ข้อ 1385) บนจอเก็บเฉพาะแถวใกล้จอ เรื่องที่ไม่ได้ใช้นานสุดคืนช่องให้เรื่องใหม่ (ข้อ 1434.1)
  เดิมเก็บทั้งคลัง 1,833 เรื่องราว 180 MB */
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
  readonly texture: THREE.Texture;
  /** ผืนรวมในแรม มีเฉพาะแผ่นที่ใช้กับตัววาดหลายตัว บนจอไม่เก็บ รูปอยู่บนการ์ดจอชุดเดียว */
  private c: CanvasRenderingContext2D | null = null;
  private width: number;
  private height: number;

  private slot: ReturnType<typeof slotOf>;
  /** สันที่ยังไม่ได้ส่งเข้าการ์ดจอ กับตัววาดที่มีรูปใหญ่แผ่นนี้อยู่แล้ว */
  private fresh = new Map<number, ImageBitmap>();
  private on: THREE.WebGLRenderer | null = null;
  /** ช่องที่ส่งสันขึ้นการ์ดจอไปแล้ว */
  private ready = new Set<number>();
  /** เรื่องไหนนั่งช่องไหน เรื่องที่ใช้ล่าสุดอยู่ท้าย */
  private seats = new Map<string, number>();

  /** keep สีพื้นของแผ่นที่เก็บผืนรวมไว้ในแรมด้วย ใช้ตอนบันทึกชั้นเป็นรูปซึ่งเปลี่ยนตัววาดหลายรอบ
      ไม่ส่งมาคือแผ่นบนจอ เดิมเก็บสองชุดทั้งในแรมและบนการ์ดจอ คลัง 1,833 เรื่องเปลืองชุดละ 131 MB (BUGS ข้อ 1424.2) */
  constructor(
    private count: number,
    keep: string | null = null,
    k = ON_SCREEN,
  ) {
    this.slot = slotOf(k);
    const max = this.slot.row * Math.floor(LIMIT / this.slot.h);
    if (count > max) throw new Error(`สันเกิน ${max} อันต่อรูปใหญ่หนึ่งแผ่น`);
    this.width = this.slot.row * this.slot.w;
    this.height = Math.max(1, Math.ceil(count / this.slot.row)) * this.slot.h;
    if (keep === null) {
      // จองที่บนการ์ดจอเปล่า ๆ สันแต่ละอันส่งขึ้นไปวางเองทีหลัง ช่องที่ยังไม่มีสันชั้นยังไม่วาดกล่อง
      this.texture = new THREE.Texture({ width: this.width, height: this.height });
      this.texture.source.dataReady = false;
      this.texture.needsUpdate = true;
    } else {
      const cv = document.createElement("canvas"),
        c = cv.getContext("2d", { willReadFrequently: true });
      if (!c) throw new Error("เปิดผืนรวมสันไม่ได้");
      [cv.width, cv.height] = [this.width, this.height];
      c.imageSmoothingQuality = "high";
      // สันที่อ่านไม่ได้เป็นสีพื้น ไม่เห็นเป็นช่องดำ
      c.fillStyle = keep;
      c.fillRect(0, 0, cv.width, cv.height);
      this.c = c;
      this.texture = new THREE.CanvasTexture(cv);
    }
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** ขนาดช่อง ย่อรูปมาให้เท่านี้ก่อนส่งให้ put */
  get room(): { w: number; h: number } {
    return this.slot;
  }
  /** ขอช่องให้เรื่องพวกนี้ ที่มีอยู่แล้วนั่งที่เดิม · คืนช่องที่เปลี่ยนเจ้าของ ต้องวาดสันใหม่ */
  claim(ids: readonly string[]): number[] {
    const fresh: number[] = [],
      want = new Set(ids);
    for (const id of want) {
      const had = this.seats.get(id);
      let cell = had ?? this.seats.size;
      if (had === undefined && cell >= this.count) {
        const old = this.seats.keys().next().value;
        // ทุกช่องเป็นของเรื่องที่ขอมารอบนี้ ที่เกินไม่ได้ช่อง
        if (old === undefined || want.has(old)) break;
        cell = this.seats.get(old)!;
        this.seats.delete(old);
        this.forget(cell);
        this.ready.delete(cell);
      }
      if (had === undefined) fresh.push(cell);
      this.seats.delete(id);
      this.seats.set(id, cell);
    }
    return fresh;
  }
  /** ช่องของเรื่องนี้ ยังไม่มีเป็นลบหนึ่ง */
  cellOf(id: string): number {
    return this.seats.get(id) ?? -1;
  }
  /** สันของเรื่องนี้อยู่บนการ์ดจอแล้ว */
  shows(id: string): boolean {
    return this.ready.has(this.cellOf(id));
  }
  private corner(cell: number) {
    const { w, h, row } = this.slot;
    return new THREE.Vector2((cell % row) * w, Math.floor(cell / row) * h);
  }
  /** วาดสันขนาดเท่าช่องลงช่อง รับรูปไปเป็นเจ้าของ · ยังไม่ขึ้นจอจนกว่าจะเรียก send */
  put(cell: number, img: ImageBitmap) {
    const { x, y } = this.corner(cell);
    this.c?.drawImage(img, x, y);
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
    // แผ่นบนจอไม่มีผืนในแรมให้ส่งทั้งแผ่น ต้องรู้ตัววาดก่อน
    if (!to && !this.c) return;
    if (to && !this.c && this.on !== to) {
      to.initTexture(this.texture);
      this.on = to;
    }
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
    const { width, height } = this,
      { w, h, row } = this.slot;
    return [((cell % row) * w) / width, (Math.floor(cell / row) * h) / height, w / width, h / height];
  }
  dispose() {
    this.fresh.forEach((img) => img.close());
    this.fresh.clear();
    this.texture.dispose();
    // คืนแรมของผืนวาดทันที ไม่รอเบราว์เซอร์เก็บ
    if (this.c) this.c.canvas.width = this.c.canvas.height = 0;
  }
}
