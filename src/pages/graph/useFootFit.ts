/* หน้าความถี่ วัดที่ว่างของแถบล่างให้คำสั้นของผลตรวจซ่อนเมื่อไม่พอ
   แยกจาก SpekView.tsx เพราะก้อน SpekView ยาวเกิน 200 บรรทัดตอนแตะไฟล์ (BUGS ข้อ 173 · 174.12) เนื้อโค้ดยกมาทั้งก้อน */
import { useLayoutEffect, useRef, useState } from "react";

/** คำสั้นของผลตรวจแสดงเมื่อแถบล่างมีที่พอ ไม่พอ (เช่นไฟล์หนังที่มีปุ่มเปิดเล่นเพิ่ม) ซ่อนคำ เหลือไอคอนสีกับปุ่ม ⓘ แถบล่างบรรทัดเดียวเสมอ
    วัดที่ว่างจริงทุกครั้งที่แถบหรือปุ่มเปลี่ยนขนาด · คำที่ซ่อนยังอยู่ในหน้าแบบมองไม่เห็น จึงวัดความกว้างได้ ไม่สลับไปมา
    deps ค่าที่เปลี่ยนแล้วคำในแถบเปลี่ยน (ผลตรวจ) */
export function useFootFit(deps: unknown[]) {
  const footRef = useRef<HTMLDivElement>(null);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const foot = footRef.current;
    if (!foot) return;
    const fit = () => {
      const chip = foot.querySelector<HTMLElement>("[data-spekverdict]");
      const word = chip?.querySelector<HTMLElement>(":scope > b");
      const rest = foot.children[1] as HTMLElement | undefined;
      if (!chip || !word || !rest) return;
      const cs = getComputedStyle(foot),
        chipGap = parseFloat(getComputedStyle(chip).columnGap) || 0;
      const room =
        foot.clientWidth -
        parseFloat(cs.paddingLeft) -
        parseFloat(cs.paddingRight) -
        rest.getBoundingClientRect().width -
        (parseFloat(cs.columnGap) || 0);
      const wordW = word.getBoundingClientRect().width;
      const hidden = word.classList.contains("hid");
      const need = chip.getBoundingClientRect().width + (hidden ? wordW + chipGap : 0);
      const next = need > room + 0.5;
      if (next !== hidden) setTight(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(foot);
    if (foot.children[1]) ro.observe(foot.children[1]);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { footRef, tight };
}
