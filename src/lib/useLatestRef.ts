/* ค่าล่าสุดของสิ่งที่ตัวดักซึ่งติดตั้งครั้งเดียวต้องอ่าน เช่น ลากไฟล์จาก Explorer ล้อเมาส์ ตัวจับเวลา (BUGS ข้อ 1196)
   เดิมแต่ละหน้าเขียน ref.current = ค่า ตอนวาด ซึ่ง React อาจวาดทิ้งโดยไม่ขึ้นจอ ตัวดักจะได้ค่าที่ไม่ได้ใช้จริง */
import { useInsertionEffect, useRef, type RefObject } from "react";

/** อ่านด้วย .current ในตัวดักหรือ effect เท่านั้น ห้ามอ่านตอนวาด · ใส่ค่าใหม่ก่อน useLayoutEffect ทุกตัวของทั้งหน้า ลูกที่อ่านจึงได้ค่าล่าสุดเสมอ */
export function useLatestRef<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useInsertionEffect(() => {
    ref.current = value;
  });
  return ref;
}
