/* ค้นแล้วไม่มีแถวให้ดูเพราะอะไร (BUGS ข้อ 1112) · ไม่พบ ยังอ่านซับไม่ครบ ไม่มีซับ ซับเป็นภาพ อ่านซับไม่ได้ เป็นคนละเรื่องกัน บอกแยกและบอกว่าทำอะไรต่อได้ */
import type { ReactNode } from "react";
import { IbJump, IcRefresh, IcSubtitle } from "../../../components/icons";
import { IcNothing, IcWarn, IcWords } from "../../../components/icons/encode";
import { Phr } from "../../../components/ui";
import type { LineFound, LineIndex } from "../../../lib/api";
import { IcOcr, IcWider } from "./findMarks";
import type { LineScope } from "./useLines";

const plenty = (n: number) => n.toLocaleString("en-US");

type NoteProps = { mark: ReactNode; head: string; say: string[]; kind?: string; bad?: boolean; children?: ReactNode };
function Note({ mark, head, say, kind, bad, children }: NoteProps) {
  return (
    <div className={"sp-none sf-note" + (bad ? " bad" : "")} data-sf-state={kind}>
      {mark}
      <b>{head}</b>
      {say.map((s) => (
        <span key={s}>
          <Phr>{s}</Phr>
        </span>
      ))}
      {children}
    </div>
  );
}

/** ยังไม่ได้พิมพ์ */
export const LineHint = () => (
  <Note
    mark={<IcWords size={26} />}
    head="ค้นจากคำที่พูดในหนัง"
    say={["พิมพ์คำที่จำได้ ไม่ต้องครบทั้งประโยค", "เว้นวรรคกับเครื่องหมายไม่ต้องตรง"]}
  />
);

/** อ่านซับไปถึงไหนแล้ว ผลที่เห็นยังเพิ่มได้ · one ค้นเฉพาะเรื่องที่เปิดอยู่ */
export function LineReading({ index, one, none }: { index: LineIndex | null; one: boolean; none: boolean }) {
  const share = index?.total ? index.done / index.total : 0;
  return (
    <div className={"sf-reading" + (none ? " alone" : "")} role="status" data-sf-state="waiting">
      <p>
        <span className="spinner" />
        <b>
          {one || !index
            ? "กำลังอ่านบทพูดของเรื่องนี้"
            : `อ่านบทพูดแล้ว ${plenty(index.done)} จาก ${plenty(index.total)}\u00a0เรื่อง`}
        </b>
      </p>
      {!one && (
        <i>
          <b style={{ width: `${share * 100}%` }} />
        </i>
      )}
      {none &&
        (one ? ["ผลขึ้นเองเมื่ออ่านเสร็จ"] : ["ยังไม่เจอในเรื่องที่อ่านแล้ว", "เจอในเรื่องที่เหลือเมื่อไหร่จะขึ้นให้เอง"]).map((s) => (
          <span key={s}>{s}</span>
        ))}
    </div>
  );
}

type EmptyProps = {
  found: LineFound;
  index: LineIndex | null;
  scope: LineScope;
  onAll: () => void;
  /** ไม่ส่งมาคือหน้านี้ไปหน้าซับไตเติลไม่ได้ */
  onOcr?: () => void;
};
/** อ่านครบแล้วแต่ไม่มีแถว */
export function LineEmpty({ found, index, scope, onAll, onOcr }: EmptyProps) {
  const pictures = index?.image.length ?? 0;
  if (found.state === "image")
    return (
      <Note
        kind="image"
        mark={<IcOcr size={26} />}
        head="เรื่องนี้มีแต่ซับภาพ"
        say={["ซับชนิดนี้เก็บเป็นรูป ต้องแปลงเป็นตัวหนังสือด้วย OCR ก่อนจึงค้นได้", "บันทึกไฟล์ซับไว้ข้างหนังแล้วโปรแกรมอ่านให้เอง"]}
      >
        {onOcr && <OcrBtn onClick={onOcr} />}
      </Note>
    );
  if (found.state === "none")
    return (
      <Note
        kind="none"
        mark={<IcSubtitle size={26} />}
        head="เรื่องนี้ไม่มีซับ"
        say={["วางไฟล์ซับชื่อเดียวกับหนังไว้ข้างกัน แล้วโปรแกรมอ่านให้เอง"]}
      />
    );
  if (found.state === "failed")
    return <Note kind="failed" bad mark={<IcWarn size={26} />} head="อ่านซับของเรื่องนี้ไม่ได้" say={[found.why]} />;
  if (scope === "movie")
    return (
      <Note
        kind="empty"
        mark={<IcNothing size={26} />}
        head="ไม่พบคำนี้ในเรื่องนี้"
        say={["ลองคำที่สั้นลง หรือหาในเรื่องอื่นของคลังเดียวกัน"]}
      >
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAll} data-sf-wider>
          <IcWider size={14} />
          ค้นทุกเรื่อง
        </button>
      </Note>
    );
  return (
    <Note
      kind="empty"
      mark={<IcNothing size={26} />}
      head="ไม่พบคำนี้ในบทพูดของทุกเรื่อง"
      say={["ลองคำที่สั้นลง หรือคำที่สะกดแบบอื่น", ...(pictures ? [`ค้นไม่ได้ ${plenty(pictures)}\u00a0เรื่อง เพราะมีแต่ซับภาพ`] : [])]}
    />
  );
}

export function OcrBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onClick} data-sf-ocr>
      <IbJump size={14} />
      ไปแปลงด้วย OCR
    </button>
  );
}

/** ค้นหรืออ่านไฟล์หนังไม่สำเร็จ ต่างจากไม่พบ */
export function LineError({ head, why, onAgain }: { head: string; why: string; onAgain?: () => void }) {
  return (
    <div className="sf-error" role="alert" data-sf-error>
      <p>
        <IcWarn size={15} />
        <b>{head}</b>
      </p>
      <span>{why}</span>
      {onAgain && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAgain} data-sf-again>
          <IcRefresh size={14} />
          ลองอีกครั้ง
        </button>
      )}
    </div>
  );
}
