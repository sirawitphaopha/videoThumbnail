/* แถวบนของชั้นวางขึ้นไปอยู่บนแถบชื่อโปรแกรมตอนหน้าชั้นวางเปิดอยู่ แบบหัวหน้าดูหนัง (BUGS ข้อ 178 "เธอสามารถลองย้ายเเถวบน ไปบาร์ได้ไหม")
   คืนช่องบนแถบชื่อ (data-ttl-slot) เมื่อหน้าชั้นวางเปิดอยู่ ให้ ShelfPage เสียบแถวบนด้วย createPortal
   ช่องค้นหาตรงแนวปุ่มภาพปกกับตาราง ปุ่มเรียงตรงแนวปุ่มเล็ก กลาง ใหญ่ ซ้ายขวาตรงและกว้างเท่ากัน (BUGS ข้อ 178.5)
   แถบชื่อกับแถวล่างเริ่มคนละจุด จึงวัดปุ่มในแถวล่างแล้วตั้งความกว้างคอลัมน์ของแถบชื่อ วัดใหม่ทุกครั้งที่ขนาดเปลี่ยน (หน้าต่าง เมนูซ้าย แผงขวา)
   แยกจาก ShelfPage.tsx ตอนตัวเฝ้าขนาดไฟล์เตือนก้อนยาวเกิน 200 บรรทัด (BUGS ข้อ 173) */
import { useEffect, useLayoutEffect, useState } from "react";
import { usePageActive } from "../../lib/pageActive";
import { liveAll } from "../../lib/liveDom";

/** ช่องบนแถบชื่อที่เสียบแถวบนได้ · null = หน้าชั้นวางไม่ได้เปิดอยู่หรือยังหาช่องไม่เจอ · again วัดใหม่เมื่อค่านี้เปลี่ยน (จำนวนหนัง) */
export function useTtlAlign(again: number): HTMLElement | null {
  const active = usePageActive();
  const [ttl, setTtl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- ช่องบนแถบชื่ออยู่นอกหน้านี้ มีให้หาหลังวาดครั้งแรก
    setTtl(document.querySelector<HTMLElement>("[data-ttl-slot]"));
  }, []);
  useLayoutEffect(() => {
    if (!active || !ttl) return;
    const findHead = () => liveAll(".shelfhead.solo").find((el) => el.getBoundingClientRect().width > 0) ?? null;
    const fit = () => {
      const row = ttl.querySelector<HTMLElement>("[data-shelfttl]"),
        head = findHead();
      // ช่องค้นหายาวครอบกลุ่มภาพปก/ตารางถึงกลุ่มเล็ก/กลาง/ใหญ่ ปุ่มเรียงชิดขวาสุดตรงกลุ่มปกตั้ง/ปกนอน (BUGS ข้อ 203.31 "ย้ายอันนี้ขยับไปขวาสุดหน่อย เเละขยายเเถบค้นหาห้ยาวขึ้น เเต่ก็ต้องยังเรียงเป็นเเนวด้วย")
      const view = head?.children[1] as HTMLElement | undefined,
        size = head?.children[2] as HTMLElement | undefined,
        orient = head?.children[3] as HTMLElement | undefined;
      if (!row || !view || !size || !orient) return;
      const v = view.getBoundingClientRect(),
        z = size.getBoundingClientRect(),
        o = orient.getBoundingClientRect(),
        r = row.getBoundingClientRect();
      const gap = Math.max(0, Math.round(o.left - z.right));
      row.style.setProperty("--ttl-sw", `${Math.round(z.right - v.left)}px`);
      row.style.setProperty("--ttl-zw", `${Math.max(120, Math.round(r.right - gap - o.left))}px`);
      row.style.setProperty("--ttl-gap", `${gap}px`);
      row.style.setProperty("--ttl-tail", "0px");
    };
    fit();
    const ro = new ResizeObserver(fit);
    const head = findHead(),
      row = ttl.querySelector("[data-shelfttl]");
    if (head) ro.observe(head);
    if (row) ro.observe(row);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [active, ttl, again]);
  return active ? ttl : null;
}
