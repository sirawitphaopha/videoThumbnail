/* ชื่อญี่ปุ่นในวงเล็บท้ายชื่อนักแสดง ตัวใหญ่เล็กตามที่ว่างที่เหลือในกล่องของชื่อ
   ใช้ทั้งปุ่มชื่อในแผงหนังและหัวชื่อในแผงนักแสดง (BUGS ข้อ 906 907 910) */
import { useLayoutEffect, useRef } from "react";
import { runFits, watchFit } from "../../lib/fitBatch";

/** ใหญ่สุดยังเล็กกว่าชื่อหลัก 18 จุด · เล็กสุดเท่าครึ่งหนึ่งของชื่อหลัก */
const MAX = 16;
const MIN = 9;

/** ขนาดตัวที่พอดีที่ว่าง ความกว้างของข้อความโตตามขนาดตัวเป็นเส้นตรง */
export function kanjiSize(now: number, width: number, free: number): number {
  if (width <= 0) return now;
  return Math.max(MIN, Math.min(MAX, Math.floor(((now * free) / width) * 2) / 2));
}

export default function ChipKanji({ name }: { name: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const btn = el?.parentElement;
    if (!el || !btn) return;
    const job = function* () {
      const css = getComputedStyle(btn);
      const inner = btn.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const all = document.createRange();
      all.selectNodeContents(btn);
      const mine = el.getBoundingClientRect().width;
      const free = inner - (all.getBoundingClientRect().width - mine) - 1;
      const size = kanjiSize(parseFloat(getComputedStyle(el).fontSize), mine, free);
      yield;
      el.style.fontSize = `${size}px`;
    };
    const off = watchFit(btn, job);
    // ฟอนต์ของชื่อหลักมาทีหลัง ความกว้างเปลี่ยนแต่ปุ่มกว้างเท่าเดิม ต้องวัดใหม่
    let live = true;
    void document.fonts.ready.then(() => live && runFits([job]));
    return () => {
      live = false;
      off();
    };
  }, [name]);
  return (
    <span ref={box} className="javchip-kanji" lang="ja" data-jav-chip-kanji>
      ({name})
    </span>
  );
}
