/* ขนาดของกราฟบรรทัดโค้ด กว้างเต็มกล่อง สูงถึงขอบล่างหน้าต่าง (แยกจาก LineChart.tsx BUGS ข้อ 726) */
import { useLayoutEffect, useRef, useState } from "react";

/** เตี้ยสุดของกราฟ */
const H0 = 284;

export function useChartSize() {
  const box = useRef<HTMLDivElement>(null);
  const svgBox = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(760);
  const [H, setH] = useState(H0);
  /** ระยะจากขอบบนของกล่องถึงขอบบนของกราฟ ใช้วางแถบซูมแนวตั้งกับกล่องตัวเลข */
  const [svgTop, setSvgTop] = useState(0);
  // วัดก่อนจอวาด เดิมวัดหลังขึ้นจอ ครั้งแรกเห็นกราฟกว้าง 760 แวบหนึ่งแล้วเด้ง (BUGS ข้อ 723)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // สูงยาวถึงขอบล่างหน้าต่างตอนเลื่อนอยู่บนสุด ไม่เตี้ยกว่า 284 เดิม (BUGS ข้อ 207 พี่กันสั่ง "ขยายกราฟให้เต็มจอ")
    const fit = () => {
      // หน้าซ่อนอยู่กว้างเป็น 0 คงขนาดเดิมไว้ เดิมหดเหลือ 320 กลับเข้ามาเห็นกราฟแคบก่อนแล้วค่อยเด้งเต็ม
      if (!el.clientWidth) return;
      setW(Math.max(320, Math.round(el.clientWidth)));
      const sv = svgBox.current;
      if (!sv) return;
      // กล่องที่เลื่อนจริงคือกล่องแรกที่ครอบอยู่และเลื่อนแนวตั้งได้ (.setcard ไม่ได้เลื่อนเอง BUGS ข้อ 207.1)
      let sc: HTMLElement | null = el.parentElement;
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const r = sv.getBoundingClientRect();
      const top = r.top + (sc?.scrollTop ?? 0);
      setSvgTop(r.top - el.getBoundingClientRect().top);
      // เผื่อที่ให้หัวคอลัมน์ตารางโผล่ที่ขอบล่าง (BUGS ข้อ 207.1) วัดจากขอบล่างกราฟถึงขอบล่างหัวคอลัมน์
      const th = el
        .closest(".setcard")
        ?.querySelector("[data-peek], [data-lines-table] thead")
        ?.getBoundingClientRect();
      const below = th ? Math.max(0, th.bottom - r.bottom) : 0;
      setH(Math.max(H0, Math.round(window.innerHeight - top - below - 8)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return { box, svgBox, w, H, svgTop };
}
