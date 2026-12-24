/* เรื่องที่ค้นบทพูดไม่ได้และเพราะอะไร อยู่ท้ายผลตอนค้นทุกเรื่อง (BUGS ข้อ 1112) · กดดูรายชื่อ ซับภาพพาไปแปลงได้ทีละเรื่อง */
import { memo, useState } from "react";
import { IcChevronDown, IcSubtitle } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import { Phr } from "../../../components/ui";
import type { LineFilm, LineIndex } from "../../../lib/api";
import { IcOcr } from "./findMarks";
import { OcrBtn } from "./LineNote";

/** รายชื่อยาวได้เป็นร้อย เห็นเท่านี้ก่อน */
const SEEN = 60;

type BlindProps = { index: LineIndex; onOcr?: (f: LineFilm) => void };
export default memo(function BlindFilms({ index: { image, failed, none }, onOcr }: BlindProps) {
  const [open, setOpen] = useState(false),
    count = image.length + failed.length + none,
    films = [...failed.map((f) => ({ ...f, picture: false })), ...image.map((f) => ({ ...f, picture: true, why: "" }))];
  if (!count) return null;
  return (
    <section className="sf-blind" data-sf-blind={count}>
      <button type="button" className="enc-link" aria-expanded={open} onClick={() => setOpen(!open)} data-sf-blind-open>
        <IcChevronDown size={12} />
        {open ? "ซ่อนเรื่องที่ค้นไม่ได้" : `มี ${count.toLocaleString("en-US")}\u00a0เรื่องที่ค้นไม่ได้`}
      </button>
      {open && (
        <ul>
          {films.slice(0, SEEN).map((f) => (
            <li key={f.path}>
              {f.picture ? <IcOcr size={14} /> : <IcWarn size={14} />}
              <span>
                <b data-elip title={f.title}>
                  {f.title}
                </b>
                <small>
                  <Phr>{f.picture ? "มีแต่ซับภาพ" : f.why}</Phr>
                </small>
              </span>
              {f.picture && onOcr && <OcrBtn onClick={() => onOcr(f)} />}
            </li>
          ))}
          {films.length > SEEN && (
            <li className="rest">และอีก {(films.length - SEEN).toLocaleString("en-US")}&nbsp;เรื่อง</li>
          )}
          {none > 0 && (
            <li>
              <IcSubtitle size={14} />
              <span>ไม่มีซับ {none.toLocaleString("en-US")}&nbsp;เรื่อง</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
});
