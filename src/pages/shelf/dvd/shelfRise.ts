/* กล่องเกิดขึ้นบนชั้นทีละกล่องตอนเปิดชั้น (BUGS ข้อ 1401.1)
   กล่องที่รูปสันมาถึงแล้วเข้าแถวรอเกิดตามลำดับบนชั้น ที่ยังไม่มาถึงยังไม่ขึ้น ชั้นจึงไม่มีสันขาวค้าง
   แถวนอกจอไม่เล่นท่า เลื่อนไปถึงแล้วอยู่ครบ */

/** กล่องหนึ่งใบโตเต็มในเท่านี้วินาที · ทั้งจอเกิดครบในราวเท่านี้วินาที ไม่ว่ามีกี่ใบ */
const GROW = 0.28,
  ALL = 1.1;

/** สูงกี่ส่วนที่เวลา t 0 ถึง 1 เลยความสูงจริงนิดเดียวแล้วกลับมาพอดี */
export function rise(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = t - 1;
  return 1 + 2.1 * u * u * u + 1.1 * u * u;
}

export class Rise {
  private clock = 0;
  /** ใบถัดไปเริ่มเกิดได้ตอนไหน */
  private tail = 0;
  private from = new Map<number, number>();

  /** cells กล่องที่รูปพร้อมแล้ว เรียงตามชั้น · onScreen ใบไหนอยู่บนจอ total จำนวนใบบนจอทั้งหมด · คืนจริงเมื่อมีใบที่ต้องเล่นท่า */
  add(cells: Iterable<number>, onScreen: (cell: number) => boolean, total: number): boolean {
    let any = false;
    for (const c of cells) {
      if (this.from.has(c)) continue;
      if (onScreen(c)) {
        this.tail = Math.max(this.tail, this.clock) + ALL / Math.max(60, total);
        this.from.set(c, this.tail);
        any = true;
      } else this.from.set(c, -GROW);
    }
    return any;
  }
  /** ใบนี้สูงกี่ส่วนตอนนี้ */
  tall(cell: number): number {
    const at = this.from.get(cell);
    return at === undefined ? 0 : rise((this.clock - at) / GROW);
  }
  /** เดินเวลา คืนเท็จเมื่อทุกใบโตเต็มแล้ว */
  step(dt: number): boolean {
    this.clock += dt;
    return this.clock < this.tail + GROW;
  }
}
