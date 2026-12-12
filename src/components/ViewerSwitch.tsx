/* ปุ่มสลับภาพมุมซ้ายบน ลอยเหนือตัวดูรูปเต็มจอ เช่น ภาพครอป กับ ภาพจริง หรือ ปกกล่องดีวีดี กับ ปกจากเว็บ (BUGS ข้อ 403 406)
   แยกจาก ImageViewer.tsx เพราะตัวดูรูปยกจากต้นฉบับกลางของทุกเว็บ ห้ามแก้ให้ต่างจากต้นฉบับ (สกิล image-viewer) และไฟล์นั้นเต็ม 600 บรรทัดแล้ว
   วางคู่กับ ImageViewer ชั้นสูงกว่าตัวดูรูปหนึ่งชั้น กดแล้วไม่ปิดตัวดูรูป */
export default function ViewerSwitch(p: { options: string[]; index: number; onChange: (i: number) => void }) {
  if (p.options.length < 2) return null;
  return (
    <div role="group" aria-label="สลับภาพ" data-ivw-switch className="ivw-switch">
      {p.options.map((o, i) => (
        <button key={o} type="button" className={"ivw-sw" + (i === p.index ? " on" : "")} aria-pressed={i === p.index} title={i === p.index ? "แสดงอยู่" : `ดู${o}`}
          onClick={(e) => { e.stopPropagation(); if (i !== p.index) p.onChange(i); }}>{o}</button>
      ))}
    </div>
  );
}
