/* ข้อความตอนดึงข้อมูลไม่สำเร็จในหน้าต่างดึงข้อมูลจากรหัส สรุปบรรทัดเดียว กดกางดูเหตุผลทีละเว็บ
   (BUGS ข้อ 584.1 พี่กัน "เมื่อดึงไม่ได้ คำตอบมันลากยาวเกินไป" · เดิมวางข้อความผิดพลาดดิบจากฝั่ง Rust ทั้งก้อน ลากยาวทับช่องปก)
   ข้อความแบบอื่นแสดงบรรทัดเดียวตัดท้าย ชี้แล้วเห็นเต็ม */
import { useState } from "react";
import { IbPencil, IcChevronDown } from "../../components/icons";
import { splitFetchErr } from "./fetchErr";
import { notFound } from "./javMiss";

export default function JavFetchErr({ err, onRename }: { err: string; onRename?: () => void }) {
  const [open, setOpen] = useState(false);
  const p = splitFetchErr(err);
  if (!p)
    return (
      <span className="toolbad jerr-one" title={err} data-jav-err>
        {err}
      </span>
    );
  return (
    <span className="jerr" data-jav-err>
      <span className="jerr-head">
        <span className="toolbad">ไม่พบข้อมูล ลองแล้ว {p.sites.length} เว็บ</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          data-jav-err-more
        >
          <IcChevronDown size={12} />
          {open ? "ซ่อนเหตุผล" : "ดูเหตุผลทีละเว็บ"}
        </button>
        {onRename && notFound(err) && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRename} data-jav-miss-open="notfound">
            <IbPencil size={12} />
            เปลี่ยนชื่อไฟล์
          </button>
        )}
      </span>
      {open && (
        <span className="jerr-list" data-jav-err-list>
          {p.sites.map((s, i) => (
            <span key={i} className="jerr-row" title={s.why}>
              <b>{s.site}</b>
              <span>{s.why}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
