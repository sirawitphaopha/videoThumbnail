/* ล็อกขนาดเล็กสุดของหน้าต่างตามสวิตช์ในหน้าตั้งค่า · แยกจาก App.tsx ตอนจัดบรรทัด (BUGS ข้อ 872) */
import { useEffect } from "react";
import { inApp } from "./api";

/** null ยังไม่รู้ค่าตั้ง ไม่แตะหน้าต่าง */
export function useWindowMinLock(minLock: boolean | null) {
  useEffect(() => {
    if (minLock === null || !inApp) return;
    // กดสลับเร็ว ๆ รอบเก่าที่ยังรอคำตอบหยุดก่อนสั่งหน้าต่าง ค่าที่ใช้จริงตรงกับสวิตช์ล่าสุดเสมอ (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 21)
    let live = true;
    // บวกขอบลากที่มองไม่เห็นแบบเดียวกับฝั่ง Rust (lib.rs) พื้นที่ด้านในจึงได้ขนาดที่ล็อกพอดี
    void import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow, LogicalSize }) => {
        const w = getCurrentWindow();
        const [o, i, s] = await Promise.all([w.outerSize(), w.innerSize(), w.scaleFactor()]);
        if (!live) return;
        const dw = Math.max(0, o.width - i.width) / s,
          dh = Math.max(0, o.height - i.height) / s;
        await w.setMinSize(minLock ? new LogicalSize(1280 + dw, 800 + dh) : new LogicalSize(1024 + dw, 640 + dh));
        // เปิดล็อกตอนหน้าต่างเล็กอยู่ ขยายเป็นขนาดล็อกทันที แม้จอเล็กกว่าก็ไม่สน (พี่กันสั่ง "พอเปิด lock หน้าจอ คือ lock เลย เเม้จอจะเล็กก็ตาม ไม่สน")
        const iw = i.width / s,
          ih = i.height / s;
        if (!live || !minLock || (iw >= 1280 && ih >= 800)) return;
        if (!(await w.isMaximized()) && live) await w.setSize(new LogicalSize(Math.max(iw, 1280), Math.max(ih, 800)));
      })
      .catch(() => {
        /* สั่งหน้าต่างไม่ได้ ค่าตอนเปิดโปรแกรมยังใช้อยู่ */
      });
    return () => {
      live = false;
    };
  }, [minLock]);
}
