/* แถบชื่อที่วาดเอง สูง 34 ตามต้นแบบ · หน้าต่างตั้ง decorations:false ไว้ใน tauri.conf.json
   🔴 ติดป้ายลากหน้าต่างที่ตัวแถบและข้อความชื่อด้วย เพราะป้ายไม่ส่งต่อถึงของข้างใน · ห้ามติดที่ปุ่ม (TECH-REVIEW ข้อ 7)
   ปุ่มปิดเรียก close() ซึ่งผ่านตัวกันปิดฝั่ง Rust ทางเดียวกับ Alt+F4 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { inApp } from "../lib/api";
import { appVersion } from "../lib/appVersion";
import { TbClose, TbMax, TbMin, TbRestore } from "./icons";

/** ไอคอนหน้าชื่อห่างขอบเมนูซ้ายเท่านี้ ตรงกับไอคอนของปุ่มแรกในแถวข้างล่างของชั้นวาง */
const LINE = 31;
/** ชื่อที่หน้าไหนเสียบขึ้นมา เริ่มที่แนวเดียวกันทุกหน้า (BUGS ข้อ 1482.1) · เมนูซ้ายย่อจนแนวไปอยู่ใต้ชื่อโปรแกรม ต่อท้ายชื่อโปรแกรมแทน */
function useTitleLine() {
  const slot = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    let side: Element | null = null;
    const fit = () => {
      // เมนูซ้ายมาหลังแถบชื่อได้ ตอนโปรแกรมเพิ่งเปิด
      if (!side) {
        side = document.querySelector(".sidewrap");
        if (!side) return;
        size.observe(side);
      }
      const mark = [...el.querySelectorAll("svg, img")].find((x) => x.getBoundingClientRect().width > 0),
        now = parseFloat(el.style.paddingLeft) || 0,
        want = mark ? now + side.getBoundingClientRect().right + LINE - mark.getBoundingClientRect().left : 0;
      if (Math.abs(want - now) >= 0.5) el.style.paddingLeft = `${Math.max(0, want)}px`;
    };
    const size = new ResizeObserver(fit),
      kids = new MutationObserver(fit);
    fit();
    size.observe(el);
    kids.observe(el, { childList: true, subtree: true });
    return () => {
      size.disconnect();
      kids.disconnect();
    };
  }, []);
  return slot;
}

export default function TitleBar() {
  const [maxed, setMaxed] = useState(false),
    slot = useTitleLine();

  useEffect(() => {
    if (!inApp) return;
    const w = getCurrentWindow();
    let off: (() => void) | undefined;
    w.isMaximized()
      .then(setMaxed)
      .catch(() => {});
    w.onResized(() => {
      w.isMaximized()
        .then(setMaxed)
        .catch(() => {});
    }).then((u) => {
      off = u;
    });
    return () => off?.();
  }, []);

  const win = () => (inApp ? getCurrentWindow() : null);

  return (
    <header className="titlebar" data-tauri-drag-region>
      {/* เลขรุ่นต่อท้ายชื่อ ตัวเล็กสีจาง (BUGS ข้อ 203.68 "เอาเวอ่์ชั่นต่อท้ายชื่อบนบาร์") */}
      <span className="ttl-text" data-tauri-drag-region>
        Medikammer
        <span className="ttl-ver" data-tauri-drag-region data-ttl-ver>
          v{appVersion}
        </span>
      </span>
      {/* ช่องให้หน้าเสียบของขึ้นแถบชื่อ (หน้าซับไตเติล BUGS ข้อ 149) · ว่างแล้วไม่กินที่ */}
      <span ref={slot} className="ttl-slot" data-ttl-slot data-tauri-drag-region />
      <div className="ctl">
        <button type="button" aria-label="ย่อหน้าต่าง" title="ย่อหน้าต่าง" onClick={() => win()?.minimize()}>
          <TbMin />
        </button>
        <button
          type="button"
          aria-label={maxed ? "คืนขนาดหน้าต่าง" : "ขยายเต็มจอ"}
          title={maxed ? "คืนขนาดหน้าต่าง" : "ขยายเต็มจอ"}
          onClick={() => win()?.toggleMaximize()}
        >
          {maxed ? <TbRestore /> : <TbMax />}
        </button>
        <button type="button" className="close" aria-label="ปิดโปรแกรม" title="ปิดโปรแกรม" onClick={() => win()?.close()}>
          <TbClose />
        </button>
      </div>
    </header>
  );
}
