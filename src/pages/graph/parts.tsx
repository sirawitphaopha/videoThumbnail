/* หน้ากราฟเสียง ชิ้นส่วนที่ทุกมุมมองใช้ · ปุ่มตัวเลือกกราฟ ช่วงแนวตั้งกับแถบเลื่อน ตัวจับลาก ลำโพง แถบช่อง เส้นเล็ง ป้ายจุดสังเกต
   แยกจาก GraphPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 1.4) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { useRef, useState } from "react";
import { SlidersHorizontal as LuSlidersHorizontal } from "lucide-react";
import { dropStyle, sideStyle, useDropPlacement, useSideFit } from "../../lib/popupFit";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { Swap } from "../../components/icons";
import { Switch } from "../../components/ui";

export function GraphOptions({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const place = useDropPlacement(open, wrap, panel);
  const side = useSideFit(open, wrap, panel, "right");
  useEscClose(open, () => setOpen(false));
  useClickOutside(open, wrap, () => setOpen(false));
  return (
    <div ref={wrap} style={{ position: "relative", flex: "none" }}>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (open ? " pressed" : "")}
        title="ตัวเลือกกราฟ"
        aria-label="ตัวเลือกกราฟ"
        style={{ width: 32, padding: 0, flex: "none" }}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-graphopts
      >
        <Swap
          L={LuSlidersHorizontal}
          c={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
          }
        />
      </button>
      {open && (
        <div
          ref={panel}
          className="menu pop-in"
          role="dialog"
          aria-label="ตัวเลือกกราฟ"
          style={{
            position: "absolute",
            ...sideStyle(side, "right"),
            width: 320,
            padding: "6px 14px",
            zIndex: "var(--z-menu)" as unknown as number,
            ...dropStyle(place),
          }}
        >
          <div className="setrow" style={{ borderTop: 0 }}>
            <div className="lbl">ซูมเหมือนกันทุกกราฟ</div>
            <span data-zoomall style={{ display: "inline-flex" }}>
              <Switch on={on} onChange={onChange} label="ซูมเหมือนกันทุกกราฟ" />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
