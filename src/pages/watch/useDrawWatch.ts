/* ตัวเฝ้าการวาดของหน้าดูหนัง หน้าหยุดวาดเกิน 1.5 วินาทีทั้งที่มองเห็นอยู่ หรือหน้าต่างเปลี่ยนขนาด จดลงบันทึกการใช้งาน
   (BUGS ข้อ 271.2 จอดำรอบหน้าต่าง หน้าเหมือนค้าง) · ฝั่ง Rust เฝ้าอีกชั้น หน้าเงียบไม่ถามเวลาเกิน 3 วินาที จดสถานะหน้าต่าง (mpvwatch.rs start_dog) */
import { useEffect } from "react";
import { uiLog } from "../../lib/uilog";
import { getWatch } from "../../lib/watchJob";

export function useDrawWatch(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let id = 0,
      last = performance.now(),
      live = true;
    const tick = (t: number) => {
      if (!live) return;
      const gap = t - last;
      if (gap > 1500 && document.visibilityState === "visible")
        uiLog(
          "ผิดพลาด",
          "หน้าดูหนังหยุดวาด",
          `${Math.round(gap)} ms · หน้าต่าง ${innerWidth}×${innerHeight} ที่ ${screenX},${screenY} · จอ ${screen.width}×${screen.height} · โฟกัส ${document.hasFocus()} · เต็มจอ ${!!document.fullscreenElement} · กำลังเล่น ${getWatch().playing}`,
        );
      last = t;
      id = requestAnimationFrame(tick);
    };
    // หน้าต่างเปลี่ยนขนาดระหว่างเปิดหน้าดูหนัง จดขนาดใหม่หลังนิ่ง 600 ms (BUGS ข้อ 271.3 ถ้าจอดำมาจากหน้าต่างขยายเองจะเห็นตรงนี้)
    let rz = 0;
    const onResize = () => {
      clearTimeout(rz);
      rz = window.setTimeout(
        () =>
          uiLog(
            "หน้า",
            "หน้าต่างเปลี่ยนขนาด",
            `${innerWidth}×${innerHeight} ที่ ${screenX},${screenY} · จอ ${screen.width}×${screen.height} พื้นที่ใช้ได้ ${screen.availWidth}×${screen.availHeight} · เต็มจอ ${!!document.fullscreenElement}`,
          ),
        600,
      );
    };
    window.addEventListener("resize", onResize);
    // หน้าต่างถูกย่อหรือซ่อน การวาดหยุดตามปกติ เริ่มนับใหม่ตอนกลับมา
    const vis = () => {
      last = performance.now();
    };
    document.addEventListener("visibilitychange", vis);
    id = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(id);
      clearTimeout(rz);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [active]);
}
