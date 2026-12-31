/* กรอบภาพหนังกับแถบล่างตอนเต็มจอ แยกจาก WatchPage.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173) */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { VidTable } from "../../lib/api";
import { nudgeMpv } from "../../lib/mpvView";

/** อัตราส่วนภาพที่แสดง จาก DAR ของไฟล์ ไม่มีใช้กว้างหารสูง */
function aspectOf({ dar, w, h }: Pick<VidTable, "dar" | "w" | "h">) {
  const m = /^(\d+):(\d+)$/.exec(dar),
    v = m ? Number(m[1]) / Number(m[2]) : 0;
  return v > 0.2 && v < 5 ? v : w / Math.max(1, h) || 16 / 9;
}

/** กล่องภาพพอดีกรอบตามอัตราส่วนของหนัง
 * bind วางที่ ref ของกรอบ กรอบถูกสร้างใหม่เมื่อไหร่วัดตัวใหม่ทันที เดิมวัดตัวเก่าที่หลุดจากหน้าไปแล้วได้ขนาดศูนย์
 * ภาพหนังจึงค้างขนาดเดิม ไม่ขยายตามจอ (BUGS ข้อ 1257) */
export function useFrameFit(table: VidTable | null) {
  const frame = useRef<HTMLDivElement | null>(null),
    [el, setEl] = useState<HTMLDivElement | null>(null),
    bind = useCallback(
      (node: HTMLDivElement | null) => {
        frame.current = node;
        setEl(node);
      },
      [setEl],
    ),
    [fit, setFit] = useState({ width: 0, height: 0 }),
    aspect = table ? aspectOf(table) : 16 / 9;
  useLayoutEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(),
        width = Math.min(r.width, r.height * aspect);
      setFit({ width: Math.floor(width), height: Math.floor(width / aspect) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, el]);
  return { frame, bind, fit };
}

/** เต็มจอแล้วแถบล่างซ่อน เมาส์ถึงขอบล่างแถบขึ้นทับบนภาพ ภาพไม่ย่อ ออกจากแถบแล้วหายทันที แบบ MPC-HC (BUGS ข้อ 701)
    เปิดเมนูหรือดรอปดาวน์ค้างอยู่แถบไม่ซ่อน (BUGS ข้อ 175.52 "ฟูลสกรีนบ้านเธอมีเเถบข้างล่าง มันควรหายไปไหม")
    menuOpen เมนูคลิกขวาบนภาพเปิดอยู่ · telling มีข้อความบอกผลในแถบ แถบขึ้นจนข้อความหาย กดคีย์ลัดตอนเต็มจอจึงรู้ผล (BUGS ข้อ 1459) · here หน้านี้เปิดหนังอยู่ · leave ออกจากเต็มจอ */
export function useFullBar(
  full: boolean,
  { menuOpen, telling }: { menuOpen: boolean; telling: boolean },
  here: boolean,
  leave: () => void,
) {
  const [barOn, setBarOn] = useState(false),
    menu = useRef(menuOpen),
    shown = full && (barOn || telling);
  useLayoutEffect(() => {
    menu.current = menuOpen;
  });
  useEffect(() => {
    if (!full) return;
    const busy = () =>
      !!document.querySelector("[data-watch] .wbar :is([role=listbox], [role=menu], .infotip), body > [data-sp-menu]");
    const mv = (e: MouseEvent) => {
      // กดปุ่มเมาส์ค้างอยู่ คือกำลังลากเส้นเวลาหรือความดัง แถบอยู่จนปล่อย
      if (e.buttons) return;
      // เมนูคลิกขวาเปิดอยู่ กำลังเลือกในเมนู ข้อล่างสุดอยู่ชิดขอบจอ แถบไม่ขึ้น (BUGS ข้อ 701.2)
      // ดูจากค่าของหน้านี้เอง หน้าตั้งค่ามีเมนูตัวอย่างป้ายเดียวกัน เคยทำให้แถบไม่ขึ้นเลย (BUGS ข้อ 710)
      if (menu.current) {
        setBarOn(false);
        return;
      }
      // แถบขึ้นตอนเมาส์ลึกเข้ามา 60 จุด หายตอนพ้นขอบบนของแถบจริง สองเส้นห่างกัน เมาส์ขยับช้า ๆ ตรงขอบแถบไม่กระพริบ (BUGS ข้อ 701.1)
      const h = document.querySelector<HTMLElement>("[data-watch] .wbar")?.offsetHeight ?? 0;
      setBarOn(e.clientY >= innerHeight - Math.max(60, h) || busy());
    };
    const out = (e: MouseEvent) => {
      if (!e.relatedTarget && !e.buttons && !busy()) setBarOn(false);
    };
    window.addEventListener("mousemove", mv);
    document.addEventListener("mouseout", out);
    return () => {
      window.removeEventListener("mousemove", mv);
      document.removeEventListener("mouseout", out);
      setBarOn(false);
    };
  }, [full]);
  // แถบขึ้นหรือหาย เจาะหรือปิดช่องในภาพของ mpv ก่อนจอวาด แถบกับภาพจึงเปลี่ยนพร้อมกัน
  useLayoutEffect(() => {
    nudgeMpv();
  }, [full, shown]);
  // ปิดหนังหรือออกจากหน้านี้ทั้งที่เต็มจออยู่ ออกจากเต็มจอด้วย ไม่งั้นเมนูซ้ายกับแถบชื่อหายไปทั้งโปรแกรม (BUGS ข้อ 702)
  const fullHere = useRef(false);
  useEffect(() => {
    if (full && here) {
      fullHere.current = true;
      return;
    }
    if (full && fullHere.current) leave();
    fullHere.current = false;
  }, [full, here]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}
