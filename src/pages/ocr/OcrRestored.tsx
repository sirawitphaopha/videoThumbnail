/* บอกว่าผลที่ทำค้างไว้ถูกนำกลับมา พร้อมทางเริ่มใหม่ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 172) */
import { useState } from "react";
import { CardIcon, Phr } from "../../components/ui";
import { IbUndo, IcClose } from "../../components/icons";
import { fmtDateTime } from "../../lib/format";
import { dropKept } from "../../lib/ocrJob";

export default function OcrRestored({ n, at, busy }: { n: number; at: number; busy: boolean }) {
  const [closed, setClosed] = useState<number | null>(null);
  if (closed === at) return null;
  return (
    <div className="stat info ocr-restored" data-ocr-restored={n}>
      <CardIcon kind="info" />
      <div className="grow">
        <b>{`นำผลที่ทำค้างไว้กลับมา ${n.toLocaleString("en-US")} ภาพ`}</b>
        <Phr>{`เก็บไว้เมื่อ ${fmtDateTime(Math.floor(at / 1000))}  กดอ่านต่อได้เลย ภาพที่มีข้อความแล้วไม่ถูกอ่านทับ`}</Phr>
      </div>
      <button
        type="button"
        className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
        aria-disabled={busy || undefined}
        title={busy ? "กำลังอ่านอยู่ หยุดก่อน" : "ล้างข้อความทุกภาพ แล้วอ่านใหม่ตั้งแต่ต้น"}
        onClick={dropKept}
        data-ocr-restored-drop
      >
        <IbUndo size={15} />
        ล้างแล้วเริ่มใหม่
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClosed(at)} data-ocr-restored-close>
        <IcClose size={15} />
        ปิด
      </button>
    </div>
  );
}
