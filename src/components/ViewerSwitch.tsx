/* ปุ่มสลับภาพมุมซ้ายบน ลอยเหนือตัวดูรูปเต็มจอ เช่น ภาพครอป กับ ภาพจริง หรือ ปกกล่องดีวีดี กับ ปกจากเว็บ (BUGS ข้อ 403 406)
   แยกจาก ImageViewer.tsx เพราะตัวดูรูปยกจากต้นฉบับกลางของทุกเว็บ ห้ามแก้ให้ต่างจากต้นฉบับ (สกิล image-viewer) และไฟล์นั้นเต็ม 600 บรรทัดแล้ว
   วางคู่กับ ImageViewer ชั้นสูงกว่าตัวดูรูปหนึ่งชั้น กดแล้วไม่ปิดตัวดูรูป */
import { useEffect, useState } from "react";

/** ปุ่มขึ้นหลังภาพขึ้นเต็มจอ และหายพร้อมภาพ (BUGS ข้อ 747 747.1)
    ดูจากตัวดูรูปเอง เพราะไฟล์นั้นต้องเหมือนต้นฉบับกลาง · เปิดอยู่คือพื้นหลังไม่ใส กดปิดแล้วใสทันที ตัวมันถูกถอดออกหลังจากนั้น 320 มิลลิวินาที
    ยังโหลดรูปไม่เสร็จมีแถบโหลด .ivw-bar รอเฉพาะรูปแรก กดสลับรูปแล้วปุ่มไม่หายระหว่างโหลด */
function useViewerShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const root = [...document.querySelectorAll<HTMLElement>("body > div")]
      .reverse()
      .find((e) => e.style.zIndex === "var(--z-viewer)");
    if (!root) {
      const soon = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(soon);
    }
    let ready = false;
    const read = () => {
      ready ||= !root.querySelector(".ivw-bar");
      setShown(ready && !root.style.backgroundColor.endsWith(", 0)"));
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ["style"], childList: true });
    return () => watch.disconnect();
  }, []);
  return shown;
}

export default function ViewerSwitch(p: {
  options: string[];
  index: number;
  onChange: (i: number) => void;
  counter?: boolean;
}) {
  const shown = useViewerShown();
  if (p.options.length < 2) return null;
  if (p.counter)
    return (
      <div data-ivw-switch className={"ivw-switch" + (shown ? "" : " off")}>
        <span className="ivw-sw on">
          {p.index + 1} / {p.options.length}
        </span>
      </div>
    );
  return (
    <div role="group" aria-label="สลับภาพ" data-ivw-switch className={"ivw-switch" + (shown ? "" : " off")}>
      {p.options.map((o, i) => (
        <button
          key={o}
          type="button"
          className={"ivw-sw" + (i === p.index ? " on" : "")}
          aria-pressed={i === p.index}
          title={i === p.index ? "แสดงอยู่" : `ดู${o}`}
          onClick={(e) => {
            e.stopPropagation();
            if (i !== p.index) p.onChange(i);
          }}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
