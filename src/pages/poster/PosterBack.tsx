/* ปุ่มกลับหน้าที่ส่งภาพมาเป็นปก วางบนแถบชื่อโปรแกรมแบบหน้าซับไตเติล ขึ้นเฉพาะตอนหน้านี้เปิดอยู่
   (BUGS ข้อ 268 พี่กันสั่ง "เรากดมาจากหน้าเล่นหนัง มันควรกดกลับได้") */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePageActive } from "../../lib/pageActive";
import { IcWatch } from "../../components/icons";

export default function PosterBack({ label, onBack }: { label: string; onBack: () => void }) {
  const active = usePageActive();
  const [ttl, setTtl] = useState<HTMLElement | null>(null);
  useEffect(() => { setTtl(document.querySelector<HTMLElement>("[data-ttl-slot]")); }, []);
  if (!active || !ttl) return null;
  return createPortal(
    <span className="ttl-sub" data-poster-bar>
      <span className="sv-sep" aria-hidden />
      <button type="button" className="btn btn-ghost" onClick={onBack} data-poster-back><IcWatch size={14} />{label}</button>
      <span className="ttl-gap" data-tauri-drag-region />
    </span>, ttl);
}
