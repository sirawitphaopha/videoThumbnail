/* ดรอปดาวน์ที่ทำเอง ใช้แทนช่องเลือกของระบบทุกที่ที่มีข้อความไทย (form-input 6.12 ⑧)
   ✓ วัดที่ว่างก่อนกางด้วยตัววัดกลาง ล่างไม่พอพลิกขึ้น (popup-fit)
   ✓ ลูกศรขึ้นลงเลื่อน Enter เลือก Esc ปิด กดข้างนอกปิด (เมนูเลือกค่า ไม่มีงานค้าง)
   ✓ ตัวหนังสือในปุ่มไม่มีอะไรตัด ตัดที่ขอบปุ่มที่เดียว หัว ไ ใ โ ไม่โดนเฉือน
   ✓ ปุ่มกว้างเท่าตัวเลือกที่ยาวที่สุด ไม่หดกระตุกตอนเปลี่ยนค่า */
import { createPortal } from "react-dom";
import DdFace from "./dropdown/DdFace";
import DdMenu from "./dropdown/DdMenu";
import type { DdProps } from "./dropdown/types";
import { useDropdown } from "./dropdown/useDropdown";

export type { DdOption } from "./dropdown/types";

export default function Dropdown<T extends string>(p: DdProps<T>) {
  const dd = useDropdown(p),
    { open, setOpen, show, wrap, btn, text, shown, onKey } = dd;
  const menu = open && <DdMenu p={p} dd={dd} />;
  return (
    <div ref={wrap} style={{ position: "relative", flex: p.stretch ? 1 : "none", minWidth: 0 }}>
      <button
        ref={btn}
        type="button"
        className={"dd" + (p.disabled ? " off" : "")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${p.label}: ${text}`}
        aria-disabled={p.disabled ? true : undefined}
        title={p.disabled || undefined}
        onClick={() => {
          if (p.disabled) return;
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={onKey}
        style={{ width: p.stretch ? "100%" : p.cap }}
      >
        <DdFace p={p} text={text} shown={shown} />
      </button>
      {menu && p.portal ? createPortal(menu, document.body) : menu}
    </div>
  );
}
