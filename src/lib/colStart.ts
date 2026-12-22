/* กล่องรายละเอียดสองคอลัมน์แบบหน้า MediaInfo หมวดที่ขึ้นต้นคอลัมน์ขวาซ่อนเส้นแบ่งบนหัว (ทำสีใส ความสูงเท่าเดิม)
   พี่กันสั่ง 12 พ.ย. 2569 "ขอเส้นแบ่งให้เราที" "แบ่งแนวนอนด้วย" · ใช้ร่วมกันสองหน้า MediaInfo กับโชว์ฟอนต์ (BUGS ข้อ 1036.6) */
import { useLayoutEffect, type RefObject } from "react";

/** ติด data-colstart ให้หมวดแรกของคอลัมน์ถัดไป · of เปลี่ยนแล้วดูใหม่ */
export function useColStart(box: RefObject<HTMLElement | null>, of: unknown) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const mark = () => {
      let prev = -1;
      for (const d of Array.from(el.children)) {
        const l = Math.round(d.getBoundingClientRect().left);
        d.toggleAttribute("data-colstart", prev >= 0 && l > prev + 20);
        prev = l;
      }
    };
    mark();
    const ro = new ResizeObserver(mark);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box, of]);
}
