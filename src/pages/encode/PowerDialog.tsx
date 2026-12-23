/* คิวเสร็จแล้ว นับถอยหลังก่อนให้เครื่องหลับหรือปิด และบอกผลของรอบ (BUGS ข้อ 1069 · รายงานข้อ 18.2.9)
   🔴 ขึ้นได้แม้เปิดหน้าอื่นอยู่ วาดที่ body และบอกหน้าต่างว่าหน้านี้เปิดอยู่เสมอ ไม่งั้นเครื่องดับโดยไม่มีใครเห็นปุ่มยกเลิก */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Dialog from "../../components/Dialog";
import { vencQueueApi, type EncodeFinished } from "../../lib/api";
import { clearFinished, useEncodeQueue } from "../../lib/encode/queue";
import { fmtSize } from "../../lib/format";
import { PageActiveCtx } from "../../lib/pageActive";
import type { EncodeActs } from "./useEncodeActs";
import { IbCross } from "../../components/icons";
import { afterMark, titled } from "./marks";

const SECONDS = 60;

const resultText = (f: EncodeFinished) =>
  [
    f.done ? `แปลงเสร็จ ${f.done} เรื่อง` : "",
    f.damaged ? `ต้นฉบับมีจุดเสีย ${f.damaged} เรื่อง` : "",
    f.failed ? `ไม่สำเร็จ ${f.failed} เรื่อง` : "",
    f.saved ? `${f.saved > 0 ? "เล็กลงรวม" : "ใหญ่ขึ้นรวม"} ${fmtSize(Math.abs(f.saved))}` : "",
  ]
    .filter(Boolean)
    .join(" ");

export default function PowerDialog({ acts }: { acts: EncodeActs }) {
  const { finished } = useEncodeQueue();
  const told = useRef<EncodeFinished | null>(null);
  const { toast } = acts;
  useEffect(() => {
    if (!finished || told.current === finished) return;
    told.current = finished;
    // มีนับถอยหลังอยู่แล้ว ผลของรอบบอกในหน้าต่างนั้น
    if (!finished.after && (finished.done || finished.failed))
      toast({
        kind: finished.failed || finished.damaged ? "warn" : "ok",
        ms: finished.failed || finished.damaged ? undefined : 5000,
        title: "คิว encode จบแล้ว",
        detail: resultText(finished),
      });
    if (!finished.after) clearFinished();
  }, [finished, toast]);
  if (!finished?.after) return null;
  return (
    <PageActiveCtx.Provider value>
      {createPortal(<Countdown f={finished} kind={finished.after} acts={acts} />, document.body)}
    </PageActiveCtx.Provider>
  );
}

function Countdown({ f, kind, acts }: { f: EncodeFinished; kind: "sleep" | "shutdown"; acts: EncodeActs }) {
  const [end] = useState(() => Date.now() + SECONDS * 1000);
  const [left, setLeft] = useState(SECONDS);
  const sent = useRef(false);
  const name = kind === "sleep" ? "ให้เครื่องหลับ" : "ปิดเครื่อง";
  const go = () => {
    if (sent.current) return;
    sent.current = true;
    clearFinished();
    vencQueueApi.power(kind).catch((e: unknown) => acts.bad(e, `${name}ไม่ได้`));
  };
  const act = useRef(go);
  useEffect(() => {
    act.current = go;
  });
  // นับจากเวลาจริง หน้าต่างย่ออยู่ตัวตั้งเวลาเดินช้าลง นับทีละหนึ่งแล้วจะไม่ใช่ 60 วินาที
  useEffect(() => {
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (!s) act.current();
    }, 250);
    return () => window.clearInterval(t);
  }, [end]);
  return (
    <Dialog
      open
      confirm
      splitActions
      onClose={clearFinished}
      title={titled(afterMark(kind, 17), `คิวเสร็จแล้ว จะ${name}ในอีก ${left} วินาที`)}
      actions={
        <>
          <button type="button" className="btn btn-danger" onClick={go} data-enc-power-now>
            {afterMark(kind, 15)}
            {name}เลย
          </button>
          <button type="button" className="btn btn-main" onClick={clearFinished} data-enc-power-x>
            <IbCross size={14} />
            ยกเลิก ใช้เครื่องต่อ
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="power" data-kind={kind}>
        <div className="enc-count60" data-enc-left={left} aria-hidden="true">
          <b>{left}</b>
          <progress max={SECONDS} value={left} />
        </div>
        <p>{resultText(f)}</p>
      </div>
    </Dialog>
  );
}
