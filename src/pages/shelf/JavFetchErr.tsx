/* ข้อความตอนดึงข้อมูลไม่สำเร็จในหน้าต่างดึงข้อมูลจากรหัส สรุปบรรทัดเดียว กดกางดูเหตุผลทีละเว็บ
   (BUGS ข้อ 584.1 พี่กัน "เมื่อดึงไม่ได้ คำตอบมันลากยาวเกินไป" · เดิมวางข้อความผิดพลาดดิบจากฝั่ง Rust ทั้งก้อน ลากยาวทับช่องปก)
   ข้อความจากฝั่ง Rust (fetch.rs) รูปแบบ ดึงข้อมูล <รหัส> ไม่สำเร็จ (<เว็บ>: <เหตุผล> · <เว็บ>: <เหตุผล>) · ใช้เวลา <เวลา>
   ข้อความแบบอื่นแสดงบรรทัดเดียวตัดท้าย ชี้แล้วเห็นเต็ม */
import { useState } from "react";
import { IcChevronDown } from "../../components/icons";

/** แยกเหตุผลทีละเว็บ · คั่นด้วย " · " ที่ตามด้วยชื่อเว็บกับโคลอน (เหตุผลของเว็บเดียวมี · ข้างในได้) */
export function splitFetchErr(err: string): { sites: { site: string; why: string }[]; took: string } | null {
  const m = err.match(/^ดึงข้อมูล \S+ ไม่สำเร็จ \(([\s\S]*)\)(?: · ใช้เวลา ([\s\S]*))?$/);
  if (!m) return null;
  const sites = m[1].split(/ · (?=[A-Za-z0-9][\w.\- ]{0,24}: )/).map((s) => {
    const i = s.indexOf(": ");
    return i > 0 ? { site: s.slice(0, i), why: s.slice(i + 2) } : { site: "", why: s };
  });
  return { sites, took: m[2] ?? "" };
}

export default function JavFetchErr({ err }: { err: string }) {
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
