/* กล่องเปล่าขึ้นครบก่อน แล้วเติมสันทีละใบ ซ้ายไปขวา บนลงล่าง แบบปกบนชั้นปกติ (BUGS ข้อ 1434.2)
   เดิมกล่องโตขึ้นมาเป็นคลื่น (ข้อ 1401.1) */

/** เติมครบทั้งจอในราวเท่านี้วินาที ไม่ว่ามีกี่ใบ */
const ALL = 0.9;
/** ช้าสุดวินาทีละเท่านี้ใบ ชั้นที่มีไม่กี่ใบไม่ต้องรอ */
const SLOW = 120;

export class Fill {
  private owe = 0;
  /** เฟรมนี้เติมได้กี่ใบ · total จำนวนใบบนจอ */
  take(dt: number, total: number): number {
    this.owe += dt * Math.max(SLOW, total / ALL);
    const n = Math.floor(this.owe);
    this.owe -= n;
    return n;
  }
}
