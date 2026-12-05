/* คลิกขวาค้างแล้วปล่อยต้องไม่ขึ้นเมนู เมนูคลิกขวาขึ้นเฉพาะคลิกทีเดียว ใช้ทั้งโปรแกรม (BUGS ข้อ 203.52
   พี่กันสั่ง "หน้าขยาย ตอนที่เรากดคลิกขวาค้าง เเล้วเราปล่อย มันจะต้องไม่ขึ้นหน้าเมนูคลิกขวาสิ เมนูคลิกขวาจะขึ้นเฉพาะคลิกทีเดียว เอาไปปรับใช้กับทั้งเว็บ")
   Windows ส่งอีเวนต์เมนูคลิกขวาตอนปล่อยปุ่ม · ตัวดักนี้ลงทะเบียนก่อนตัวอื่นทั้งหมด (main.tsx) ที่ window ขาจับ
   กดค้างนานเกิน HOLD_MS หรือลากไปเกิน MOVE_PX แล้วปล่อย ตัดอีเวนต์ทิ้ง เมนูของทุกหน้าไม่ได้รับ (ตัวที่ฟัง window ขาจับทีหลังก็โดนตัด stopImmediatePropagation) */
export const HOLD_MS = 450;
export const MOVE_PX = 6;
let down: { t: number; x: number; y: number } | null = null;

/** เรียกครั้งเดียวตอนเปิดโปรแกรม ก่อนตัวฟังเมนูคลิกขวาตัวอื่น */
export function startRightClickGuard() {
  window.addEventListener("mousedown", (e) => { if (e.button === 2) down = { t: performance.now(), x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener("contextmenu", (e) => {
    const d = down;
    down = null;
    // ช่องทางทดสอบ ปิดตัวดักชั่วคราว พิสูจน์ว่าตัวตรวจ check-rightclick แดงเมื่อไม่มีตัวดัก
    if (!d || (window as unknown as { __noRightGuard?: boolean }).__noRightGuard) return;
    const held = performance.now() - d.t > HOLD_MS, moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > MOVE_PX;
    if (held || moved) { e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation(); }
  }, true);
}
