/* มีคู่รูปปกที่ยังไม่ยืนยันตอนกดปิดโปรแกรม (พี่กันเคาะ *"แค่ต้องห้ามด้วยถ้าเผลอปิดโปรแกรม"*) · แยกจาก CloseGuard.tsx (BUGS ข้อ 1069)
   ปิดโดยไม่ยืนยันก็ไม่หาย คู่ที่รอจดลงไฟล์ไว้แล้ว เปิดมาครั้งหน้ามีแถบทำต่อ */
import { useState } from "react";
import { runConfirm, useLinkJob } from "../../lib/linkJob";
import Dialog from "../Dialog";
import { CardIcon, Keep } from "../ui";
import { closeNow } from "./closeNow";
import { useFailed } from "./useFailed";

type Props = {
  open: boolean;
  /** กดปิดโปรแกรมครั้งที่เท่าไหร่ กดใหม่แล้วข้อผิดพลาดของรอบก่อนหายไป */
  asked: number;
  onDone: () => void;
  onGoLink: () => void;
};

export default function PairsAsk({ open, asked, onDone, onGoLink }: Props) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useFailed(asked);
  const job = useLinkJob();
  const waiting = job.reply.waiting;
  const ticked = job.reply.rows.filter((r) => r.ticked && r.status !== "saved" && (r.tall || r.wide)).length;
  const prog = job.run.state === "working" ? job.run.progress : null;
  const SIZES = ["กำลังยืนยัน 000 จาก 000 คู่…", "ยืนยัน 000 คู่ที่ติ๊กแล้วปิด"];

  const confirmAndClose = async () => {
    if (saving || ticked === 0) return;
    setSaving(true);
    setFailed(null);
    const r = await runConfirm("ticked");
    setSaving(false);
    if (!r) {
      setFailed("ยืนยันไม่สำเร็จ ยังไม่ปิดโปรแกรม");
      return;
    }
    if (r.failed) {
      setFailed(`ยืนยันแล้ว ${r.done} คู่ ไม่สำเร็จ ${r.failed} คู่ ยังไม่ปิดโปรแกรม เหตุผลอยู่ในตารางตรวจผล`);
      return;
    }
    onDone();
    closeNow();
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onDone();
      }}
      kind="work"
      confirm
      width={560}
      title={
        <span data-closepairs>
          ยังไม่ได้ยืนยัน <span className="nw">{waiting} คู่</span>
        </span>
      }
      actions={
        saving ? (
          <button type="button" className="btn btn-wait" aria-disabled="true" data-closepairs-saving>
            <Keep all={SIZES}>{prog ? `กำลังยืนยัน ${prog.done} จาก ${prog.total} คู่…` : "กำลังยืนยัน…"}</Keep>
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              data-closepairs-skip
              onClick={() => {
                onDone();
                closeNow();
              }}
            >
              ปิดโดยไม่ยืนยัน
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              data-closepairs-back
              onClick={() => {
                onDone();
                onGoLink();
              }}
            >
              กลับไปดูก่อน
            </button>
            <button
              type="button"
              className={"btn " + (ticked ? "btn-main" : "btn-wait")}
              aria-disabled={!ticked || undefined}
              title={ticked ? undefined : "ยังไม่ได้ติ๊กคู่ไหน"}
              data-closepairs-ok
              onClick={() => void confirmAndClose()}
            >
              <Keep all={SIZES}>{`ยืนยัน ${ticked} คู่ที่ติ๊กแล้วปิด`}</Keep>
            </button>
          </>
        )
      }
    >
      <div className="small closeask gap">
        รอยืนยันอยู่ในตารางตรวจผล <span className="nw">{waiting} คู่</span> ติ๊กไว้ <span className="nw">{ticked} คู่</span>{" "}
        ปกยังไม่ขึ้นชั้นวาง
      </div>
      <div className="stat info closeask-note">
        <CardIcon kind="info" />
        <div>
          ปิดโดยไม่ยืนยันก็ไม่หาย โปรแกรมจำทุกคู่ที่รออยู่ ทั้งที่ติ๊กและไม่ได้ติ๊ก เปิดมาครั้งหน้ามีแถบ{" "}
          <b className="nw">ทำต่อ {waiting} คู่ที่ค้างไว้</b>
        </div>
      </div>
      {failed && (
        <div className="hint e closeask-failed" role="alert" data-closepairs-failed>
          {failed}
        </div>
      )}
    </Dialog>
  );
}
