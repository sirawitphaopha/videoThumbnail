/* ปุ่มกลับหน้าที่พามา วางบนแถบชื่อโปรแกรม ขึ้นเฉพาะตอนหน้านั้นเปิดอยู่ ใช้ร่วมกันทุกหน้า
   (BUGS ข้อ 268 พี่กันสั่ง "เรากดมาจากหน้าเล่นหนัง มันควรกดกลับได้" · ข้อ 872 หน้าใส่โปสเตอร์ · ข้อ 903 ทุกปุ่มในแผงรายละเอียด) */
import { useState } from "react";
import { createPortal } from "react-dom";
import { usePageActive } from "../lib/pageActive";
import { IbBack } from "./icons";

export default function PageBack({ label, onBack }: { label: string; onBack: () => void }) {
  const active = usePageActive();
  const [ttl] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]"));
  if (!active || !ttl) return null;
  return createPortal(
    <span className="ttl-sub" data-page-bar>
      <span className="sv-sep" aria-hidden />
      <button type="button" className="btn btn-ghost" onClick={onBack} data-page-back>
        <IbBack size={14} />
        {label}
      </button>
      <span className="ttl-gap" data-tauri-drag-region />
    </span>,
    ttl,
  );
}
