/* ปุ่มการแสดงผลท้ายแถวบนของชั้นวาง · แยกจาก ShelfPage.tsx ตอนจัดบรรทัด (BUGS ข้อ 873) */
import { useRef, useState } from "react";
import { SlidersHorizontal as LuSlidersHorizontal } from "lucide-react";
import { Swap } from "../../components/icons";
import { Switch } from "../../components/ui";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { dropStyle, sideStyle, useDropPlacement, useSideFit } from "../../lib/popupFit";
import { useSettings } from "../../lib/settings";

/* ---------- กล่องการแสดงผล (ต้นแบบบรรทัด 497–508) · ค่าเดียวกับหน้าตั้งค่า ---------- */
/** spine ดูเป็นสันกล่องอยู่ ดูแค่รูปใช้ไม่ได้ */
export type OnlyPics = { on: boolean; set: (on: boolean) => void };
export default function DisplayMenu({ spine, only }: { spine?: boolean; only?: OnlyPics }) {
  const { settings, update } = useSettings();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const place = useDropPlacement(open, wrap, panel);
  const side = useSideFit(open, wrap, panel, "right");
  useEscClose(open, () => setOpen(false));
  useClickOutside(open, wrap, () => setOpen(false));
  return (
    <div ref={wrap} style={{ position: "relative" }}>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (open ? " pressed" : "")}
        title="การแสดงผล"
        aria-label="การแสดงผล"
        style={{ width: 32, padding: 0, flex: "none" }}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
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
      {open && settings && (
        <div
          ref={panel}
          className="menu pop-in display-menu"
          role="dialog"
          aria-label="การแสดงผล"
          style={{
            position: "absolute",
            ...sideStyle(side, "right"),
            width: 320,
            padding: "6px 14px",
            zIndex: "var(--z-menu)" as unknown as number,
            ...dropStyle(place),
          }}
        >
          {only && (
            // สันกล่องไม่มีข้อความให้ซ่อน (BUGS ข้อ 1408)
            <div
              className="setrow"
              title={spine ? "ใช้ได้ตอนดูแบบภาพปกหรือตาราง" : "ซ่อนข้อความ แสดงเฉพาะรูปปก"}
              data-only-pics
            >
              <div className="lbl">ดูแค่รูป</div>
              <Switch on={only.on && !spine} disabled={spine} onChange={only.set} label="ดูแค่รูป" />
            </div>
          )}
          <div className="setrow">
            <div className="lbl">ชื่อไฟล์ใต้ปก</div>
            <Switch on={settings.showNames} onChange={(v) => update({ showNames: v })} label="ชื่อไฟล์ใต้ปก" />
          </div>
          <div className="setrow">
            <div className="lbl">ภาพจากหนังในเรื่องที่ยังไม่มีปก</div>
            <span data-showframes>
              <Switch
                on={settings.showFrames}
                onChange={(v) => update({ showFrames: v })}
                label="ภาพจากหนังในเรื่องที่ยังไม่มีปก"
              />
            </span>
          </div>
          <div className="setrow">
            <div className="lbl">จุดสีบอกสภาพไฟล์</div>
            <Switch on={settings.showDots} onChange={(v) => update({ showDots: v })} label="จุดสีบอกสภาพไฟล์" />
          </div>
        </div>
      )}
    </div>
  );
}
