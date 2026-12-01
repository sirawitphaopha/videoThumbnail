/* แถวบนของชั้นวางขึ้นไปอยู่บนแถบชื่อโปรแกรมตอนหน้าชั้นวางเปิดอยู่ แบบหัวหน้าดูหนัง (BUGS ข้อ 178 "เธอสามารถลองย้ายเเถวบน ไปบาร์ได้ไหม")
   คืนช่องบนแถบชื่อ (data-ttl-slot) เมื่อหน้าชั้นวางเปิดอยู่ ให้ ShelfPage เสียบแถวบนด้วย createPortal
   ช่องค้นหาตรงแนวปุ่มภาพปกกับตาราง ปุ่มเรียงตรงแนวปุ่มเล็ก กลาง ใหญ่ ซ้ายขวาตรงและกว้างเท่ากัน (BUGS ข้อ 178.5)
   แถบชื่อกับแถวล่างเริ่มคนละจุด จึงวัดปุ่มในแถวล่างแล้วตั้งความกว้างคอลัมน์ของแถบชื่อ วัดใหม่ทุกครั้งที่ขนาดเปลี่ยน (หน้าต่าง เมนูซ้าย แผงขวา)
   แยกจาก ShelfPage.tsx ตอนตัวเฝ้าขนาดไฟล์เตือนก้อนยาวเกิน 200 บรรทัด (BUGS ข้อ 173) */
import { useEffect, useLayoutEffect, useState } from "react";
import { usePageActive } from "../../lib/pageActive";

/** ช่องบนแถบชื่อที่เสียบแถวบนได้ · null = หน้าชั้นวางไม่ได้เปิดอยู่หรือยังหาช่องไม่เจอ · again วัดใหม่เมื่อค่านี้เปลี่ยน (จำนวนหนัง) */
export function useTtlAlign(again: number): HTMLElement | null {
  const active = usePageActive();
  const [ttl, setTtl] = useState<HTMLElement | null>(null);
  useEffect(() => { setTtl(document.querySelector<HTMLElement>("[data-ttl-slot]")); }, []);
  useLayoutEffect(() => {
    if (!active || !ttl) return;
    const fit = () => {
      const row = ttl.querySelector<HTMLElement>("[data-shelfttl]"), head = document.querySelector<HTMLElement>(".shelfhead.solo");
      const view = head?.children[1] as HTMLElement | undefined, size = head?.children[2] as HTMLElement | undefined;
      if (!row || !view || !size) return;
      const v = view.getBoundingClientRect(), z = size.getBoundingClientRect(), r = row.getBoundingClientRect(), gap = Math.max(0, Math.round(z.left - v.right));
      row.style.setProperty("--ttl-sw", `${Math.round(v.width)}px`);
      row.style.setProperty("--ttl-zw", `${Math.round(z.width)}px`);
      row.style.setProperty("--ttl-gap", `${gap}px`);
      row.style.setProperty("--ttl-tail", `${Math.max(30, Math.round(r.right - z.right - gap))}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    const head = document.querySelector(".shelfhead.solo"), row = ttl.querySelector("[data-shelfttl]");
    if (head) ro.observe(head);
    if (row) ro.observe(row);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [active, ttl, again]);
  return active ? ttl : null;
}
