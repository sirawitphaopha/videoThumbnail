/* จอใหญ่ ช่องโฟลเดอร์บนแถบชื่อเริ่มและจบตรงกับช่องกรองปกแถวล่าง (BUGS ข้อ 1406.1 1406.3)
   สองแถวอยู่คนละส่วนของหน้า และช่องกรองกว้างตามจำนวนเรื่อง จึงวัดแล้วบอกผ่านตัวแปรสไตล์ */
import { useEffect, type RefObject } from "react";

export function useFolderEdge(tabs: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = tabs.current;
    if (!el || !on) return;
    const fit = () => {
      // มีตัวกรองต่อท้าย จบตรงเส้นคั่นก่อนตัวกรอง ไม่มีจบตรงช่องสุดท้าย (BUGS ข้อ 1406.2)
      const next = el.parentElement?.nextElementSibling,
        right = next ? next.getBoundingClientRect().left : el.lastElementChild?.getBoundingClientRect().right,
        folder = document.querySelector<HTMLElement>("[data-shelfttl] .shelffolder");
      // หน้าที่ซ่อนอยู่วัดไม่ได้ ใช้ค่าของหน้าที่เห็น
      if (!right || !folder) return;
      const left = el.firstElementChild?.getBoundingClientRect().left ?? 0,
        home = folder.getBoundingClientRect().left - parseFloat(getComputedStyle(folder).marginLeft),
        // เมนูซ้ายพับอยู่ ชื่อโปรแกรมยาวเลยช่องแรกไปแล้ว ช่องโฟลเดอร์อยู่ที่เดิม
        shift = Math.max(0, left - home);
      folder.style.setProperty("--folder-x", `${Math.round(shift)}px`);
      folder.style.setProperty("--folder-w", `${Math.round(right - home - shift)}px`);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    // เมนูซ้ายพับหรือกาง ช่องกรองกว้างเท่าเดิมแต่ย้ายที่ กล่องที่ครอบเปลี่ยนความกว้าง
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [tabs, on]);
}
