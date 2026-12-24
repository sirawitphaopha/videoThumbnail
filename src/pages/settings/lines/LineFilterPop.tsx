/* ปุ่มเดียวกดแล้วกางชิปกรองกลุ่มที่นับกับชนิดบรรทัด (BUGS ข้อ 204.1 พี่กันสั่ง "ทำเป้นปุ่มเดียวกดดู")
   แผงวัดที่ว่างบนจอด้วย popupFit กด Esc หรือกดข้างนอกแล้วหุบ */
import { useRef, useState, type ReactNode } from "react";
import { dropStyle, sideStyle, useDropPlacement, useSideFit } from "../../../lib/popupFit";
import { useClickOutside, useEscClose } from "../../../lib/popup";
import { IcFilter, IcLayers } from "../../../components/icons";

export default function LineFilterPop(p: {
  label: ReactNode;
  /** ชื่อปุ่มตอนจอแคบที่เหลือแค่ไอคอน */ name?: string;
  partial?: boolean;
  /** ชิดขอบไหนของปุ่มก่อน ปุ่มอยู่ขวาของหน้าให้ชิดขวา */ align?: "left" | "right";
  /** รูปหน้าปุ่ม กรวยกรอง หรือรายการ */ icon?: "filter" | "list";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const place = useDropPlacement(open, wrap, panel);
  const align = p.align ?? "left";
  const side = useSideFit(open, wrap, panel, align);
  useEscClose(open, () => setOpen(false));
  useClickOutside(open, wrap, () => setOpen(false));
  return (
    <span ref={wrap} className="lst-fpop">
      <button
        type="button"
        className={"btn btn-ghost btn-sm lst-fbtn" + (open ? " pressed" : "") + (p.partial ? " partial" : "")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={p.name}
        title={p.partial ? "นับบางส่วน กดเพื่อดูว่าเลือกอะไรไว้" : p.name}
        onClick={() => setOpen((x) => !x)}
        data-lines-filterbtn
      >
        {p.icon === "list" ? <IcLayers size={14} /> : <IcFilter size={15} />}
        {p.label}
      </button>
      {open && (
        <div
          ref={panel}
          className="menu pop-in lst-fpanel"
          role="dialog"
          aria-label="เลือกกลุ่มและชนิดบรรทัดที่นับ"
          style={{
            position: "absolute",
            ...sideStyle(side, align),
            zIndex: "var(--z-menu)" as unknown as number,
            overflowY: "auto",
            ...dropStyle(place),
          }}
          data-lines-filterpanel
        >
          {p.children}
        </div>
      )}
    </span>
  );
}
