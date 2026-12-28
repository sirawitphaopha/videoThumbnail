/* แถบปุ่มของหน้าโชว์ฟอนต์ กดแล้วค่อย ๆ เลื่อนไปส่วนนั้น และบอกว่ากำลังดูส่วนไหน (BUGS ข้อ 1316 1324)
   ส่วนท้ายสูงอย่างน้อยเท่าช่องที่เห็น เลื่อนถึงได้ทุกส่วน และหน้าไม่ขยับเองเมื่อตารางอักษรเตี้ยลง (BUGS ข้อ 1323) */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { glideBox } from "../../../lib/glide";

export function usePartSpy(root: RefObject<HTMLElement | null>, ready: boolean) {
  const [at, setAt] = useState(""),
    /** ระหว่างเลื่อนไปส่วนที่กด ไม่เปลี่ยนสีผ่านส่วนที่ผ่านทาง */ pin = useRef(false);
  /** กล่องเลื่อน แถบปุ่ม และแนวใต้แถบตอนตรึง นับจากบนสุดของกล่องเลื่อน */
  const frame = useCallback(() => {
    const sc = root.current?.closest<HTMLElement>("[data-settingsscroll]"),
      bar = root.current?.querySelector<HTMLElement>(".fs-jump");
    // คิดจากตำแหน่งตอนแถบตรึงแล้ว อยู่บนสุดแถบยังไม่ขึ้นไปตรึง ใช้ตำแหน่งตอนนั้นแล้วเลื่อนไม่ถึง (BUGS ข้อ 1036.5)
    return sc && bar ? { sc, line: (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight - 1 } : null;
  }, [root]);

  useEffect(() => {
    const el = root.current,
      sc = frame()?.sc;
    if (!ready || !el || !sc) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const now = frame();
      if (pin.current || !now) return;
      const line = sc.getBoundingClientRect().top + now.line + 8;
      let cur = "";
      for (const e of el.querySelectorAll<HTMLElement>("[data-fs-part]")) {
        if (e.getBoundingClientRect().top > line) break;
        cur = e.dataset.fsPart ?? "";
      }
      setAt(cur);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(look);
    };
    const free = () => {
      pin.current = false;
    };
    const ro = new ResizeObserver(() => {
      const now = frame();
      if (now && sc.clientHeight) el.style.setProperty("--fs-room", `${sc.clientHeight - now.line}px`);
      on();
    });
    ro.observe(sc);
    sc.addEventListener("scroll", on, { passive: true });
    sc.addEventListener("wheel", free, { passive: true });
    sc.addEventListener("touchstart", free, { passive: true });
    window.addEventListener("keydown", free);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sc.removeEventListener("scroll", on);
      sc.removeEventListener("wheel", free);
      sc.removeEventListener("touchstart", free);
      window.removeEventListener("keydown", free);
    };
  }, [root, frame, ready]);

  const go = (part: string) => {
    const el = root.current?.querySelector<HTMLElement>(`[data-fs-part="${part}"]`),
      now = frame();
    if (!el || !now) return;
    const { sc, line } = now;
    pin.current = true;
    setAt(part);
    glideBox(sc, sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - line, () => {
      pin.current = false;
    });
  };
  return { at, go };
}
