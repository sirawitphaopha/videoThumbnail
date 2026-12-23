/* มีงานกำลังทำอยู่ตอนกดปิดโปรแกรม · แยกจาก CloseGuard.tsx (BUGS ข้อ 1069)
   กดยืนยัน = สั่ง force_close ให้หยุดทุกงาน รองานลบไฟล์ที่ทำค้างเอง (ไม่เกิน 20 วินาที) แล้วปิด
   ระหว่างรอ ปุ่มเปลี่ยนเป็นกำลังหยุดงาน กดซ้ำหรือกดทำงานต่อไม่ได้ */
import { useEffect, useState } from "react";
import { api, vencQueueApi } from "../../lib/api";
import Dialog from "../Dialog";
import { IbStop } from "../icons";

/** คิว encode ที่เดินอยู่มีกี่เรื่องยังไม่เสร็จ 0 คือไม่ได้เดิน · ถามไม่ได้ก็ไม่บอก หน้าต่างถามต้องขึ้นเสมอ */
function useEncodeLeft(asked: boolean) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    vencQueueApi.get().then(
      (q) => {
        if (live) setLeft(q?.running ? q.items.filter((x) => x.state === "work" || x.state === "wait").length : 0);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [asked]);
  return left;
}

export default function JobsAsk({ jobs, onBack }: { jobs: number; onBack: () => void }) {
  /** กดปิดแล้ว ฝั่ง Rust รองานหยุดเองและลบไฟล์ที่ทำค้างก่อนปิด (ไม่เกิน 20 วินาที) */
  const [closing, setClosing] = useState(false);
  const encodeLeft = useEncodeLeft(jobs > 0);
  return (
    <Dialog
      open={jobs > 0}
      onClose={() => {
        if (!closing) onBack();
      }}
      kind="work"
      confirm
      title={`ยังมีงานที่กำลังทำอยู่ ${jobs} งาน`}
      actions={
        closing ? (
          <button type="button" className="btn btn-wait" aria-disabled="true" data-closing>
            กำลังหยุดงานและลบไฟล์ที่ทำค้าง…
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-main" onClick={onBack}>
              ทำงานต่อ
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setClosing(true);
                void api.forceClose();
              }}
            >
              <IbStop size={15} />
              หยุดงานแล้วปิดโปรแกรม
            </button>
          </>
        )
      }
    >
      <div className="small closeask">
        <div>ถ้าปิดตอนนี้ งานจะหยุดกลางทาง</div>
        <div>โปรแกรมรอลบไฟล์ใหม่ที่ทำค้างไว้ก่อนปิด</div>
        <div>ถ้ากำลังเปลี่ยนรูปแนบ รอให้เขียนเสร็จก่อน ไม่กี่วินาที</div>
        <div>ไฟล์หนังเดิมไม่ถูกแตะ</div>
        {encodeLeft > 0 && (
          <>
            <div data-close-encode={encodeLeft}>คิว encode ที่เหลือ {encodeLeft} เรื่องจำไว้ให้ เปิดมาครั้งหน้ากดทำต่อได้</div>
            <div>เรื่องที่ทำค้างอยู่เริ่มใหม่ตั้งแต่ต้น</div>
          </>
        )}
      </div>
    </Dialog>
  );
}
