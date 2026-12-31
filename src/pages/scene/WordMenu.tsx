/* รายการที่กางจากช่องเพิ่มแท็ก ปุ่มเพิ่มท่า และปุ่มเปิดเรื่องอื่น (BUGS ข้อ 1112) · ลอยบนสุดของหน้า แผงรายละเอียดเลื่อนได้จึงตัดของที่กางข้างใน
   วัดที่ว่างก่อนกางด้วยตัวกลาง lib/popupFit.ts · Esc กับกดข้างนอกปิด */
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { useDropPlacement } from "../../lib/popupFit";

type MenuProps = {
  /** กรอบที่ครอบช่องหรือปุ่ม เมนูกว้างเท่ากรอบนี้ */
  from: RefObject<HTMLElement | null>;
  label: string;
  /** กว้างตายตัว ชิดขอบขวาของปุ่ม */
  width?: number;
  /** สูงได้มากสุด */
  most?: number;
  /** ชิดขอบซ้ายของปุ่มแทน */
  fromLeft?: boolean;
  onClose: () => void;
  children: ReactNode;
};
export default function WordMenu({ from, label, width: wish, most = 420, fromLeft, onClose, children }: MenuProps) {
  const width = wish && Math.min(wish, window.innerWidth - 16);
  const panel = useRef<HTMLDivElement>(null),
    place = useDropPlacement(true, from, panel),
    // เปิดแล้วจึงมีเมนูนี้ ปุ่มอยู่บนจอแล้วเสมอ
    [at] = useState(() => from.current?.getBoundingClientRect() ?? null),
    // ปุ่มชิดขอบจอ เมนูถอยเข้ามาให้เห็นทั้งใบ
    left =
      width && at
        ? Math.max(8, Math.min(fromLeft ? at.left : at.right - width, window.innerWidth - width - 8))
        : at?.left;
  useEscClose(true, onClose);
  // กดในเมนูไม่ปิด กดที่ช่องเดิมก็ไม่ปิด
  const inside = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    inside.current = {
      contains: (n: Node) => !!panel.current?.contains(n) || !!from.current?.contains(n),
    } as HTMLElement;
  }, [from]);
  useClickOutside(true, inside, onClose);
  return createPortal(
    <div
      ref={panel}
      className="menu pop-in sp-menu"
      role="listbox"
      aria-label={label}
      style={{
        left,
        width: width ?? at?.width,
        maxHeight: Math.min(place.max, most),
        ...(place.up ? { bottom: at ? window.innerHeight - at.top + 6 : 0 } : { top: at ? at.bottom + 6 : 0 }),
      }}
      // ช่องพิมพ์ไม่เสียโฟกัสตอนกดเลือก
      onMouseDown={(e) => e.preventDefault()}
      data-sp-menu
    >
      {children}
    </div>,
    document.body,
  );
}
