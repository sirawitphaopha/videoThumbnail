/* ค่าในการ์ดนักแสดง ค่าย วางขาย ของหน้าต่างดึงข้อมูล อยู่บรรทัดเดียวใต้หัวเสมอ
   ไม่พอดีช่องย่อตัวอักษรลง เล็กสุดแล้วยังไม่พอค่อยตัดท้าย ชี้แล้วเห็นเต็ม
   (BUGS ข้อ 1420 พี่กัน "ถ้ามันเป็น3บรรทัดต้องย่อตัวอักษรลงให้มันเหลือแค่2บรรทัด") */
import { useLayoutEffect, useRef } from "react";
import { refitAfterFonts, watchFit } from "../../lib/fitBatch";
import { fitSize } from "./ChipKanji";

const MAX = 14;
const MIN = 10;

export default function FitValue({ text, none }: { text: string; none: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const job = function* () {
      const all = document.createRange();
      all.selectNodeContents(el);
      const now = parseFloat(getComputedStyle(el).fontSize);
      const size = fitSize(now, all.getBoundingClientRect().width, el.clientWidth - 1, MIN, MAX);
      yield;
      el.style.fontSize = `${size}px`;
    };
    const off = watchFit(el, job);
    refitAfterFonts(el);
    return off;
  }, [text]);
  return (
    <span ref={box} className="jinfo-v" title={text || undefined}>
      {text || <span className="jinfo-none">{none}</span>}
    </span>
  );
}
