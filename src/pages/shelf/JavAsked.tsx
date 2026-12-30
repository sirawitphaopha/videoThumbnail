/* บอกว่าเรื่องที่ดึงได้แล้ว เว็บไหนให้ข้อมูล เว็บไหนไม่ได้เพราะอะไร (BUGS ข้อ 1424.3 ข้อ 23 ของรายงานชุด 881)
   เว็บที่ถามไม่ได้ เช่น JavDB ครบโควตา ขึ้นชื่อให้เห็นเลย ดึงซ้ำทีหลังได้ข้อมูลเพิ่ม เว็บที่ตอบว่าไม่มีเรื่องนี้อยู่ในรายการที่กดกาง */
import { useState } from "react";
import { IcChevronDown } from "../../components/icons";
import type { AskedSite } from "../../lib/api";
import { askedSplit, cantAsk, whySay } from "./fetchErr";

/** เหตุผลทีละเว็บ บรรทัดละเว็บ ชี้แล้วเห็นเต็ม */
export function SiteWhys({ sites }: { sites: { site: string; why: string }[] }) {
  return (
    <span className="jerr-list" data-jav-err-list>
      {sites.map((s, i) => (
        <span key={i} className="jerr-row" title={s.why}>
          <b>{s.site}</b>
          <span>{whySay(s.why)}</span>
        </span>
      ))}
    </span>
  );
}

export default function JavAsked({ asked }: { asked: AskedSite[] }) {
  const [open, setOpen] = useState(false);
  const { got, failed } = askedSplit(asked);
  if (!failed.length) return null;
  const blocked = failed.filter((a) => cantAsk(a.why)).map((a) => a.site);
  return (
    <span className="jerr jasked" data-jav-asked>
      <span className="jerr-head">
        <span className="small">
          ได้จาก {got} เว็บ ไม่ได้ {failed.length} เว็บ
        </span>
        {blocked.length > 0 && (
          <span className="javpill warn" data-jav-cant-ask>
            ถามไม่ได้ {blocked.join(" ")}
          </span>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          data-jav-asked-more
        >
          <IcChevronDown size={12} />
          {open ? "ซ่อนเหตุผล" : "ดูเหตุผลทีละเว็บ"}
        </button>
      </span>
      {open && <SiteWhys sites={failed} />}
    </span>
  );
}
