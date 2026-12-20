/* ถามก่อนเอาปกจับคู่ที่บันทึกแล้วออกจากชั้นวาง (แยกจาก ReviewTable.tsx BUGS ข้อ 856) */
import Dialog from "../../components/Dialog";
import { IbTrash } from "../../components/icons";
import { Keep } from "../../components/ui";

export default function UnsaveDialog(p: {
  /** ชื่อเรื่องที่จะเอาปกออก · null คือไม่ได้ถาม */ title: string | null;
  busy: boolean;
  onClose: () => void;
  onOk: () => void;
}) {
  const close = () => {
    if (!p.busy) p.onClose();
  };
  return (
    <Dialog
      open={p.title !== null}
      onClose={close}
      kind="work"
      confirm
      width={540}
      title={<>เอาปกจับคู่ของ {p.title ?? ""} ออก</>}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={close}>
            ไม่เอาออก
          </button>
          <button
            type="button"
            className={"btn " + (p.busy ? "btn-wait" : "btn-bad")}
            aria-disabled={p.busy || undefined}
            data-link-unsave-ok
            onClick={p.onOk}
          >
            <Keep icon={<IbTrash size={15} />} all={["กำลังเอาออก…", "เอาปกออก"]}>
              {p.busy ? "กำลังเอาออก…" : "เอาปกออก"}
            </Keep>
          </button>
        </>
      }
    >
      <div className="small" style={{ fontSize: 14, color: "var(--txt2)" }} data-link-unsave-text>
        {/* สองประโยค ประโยคละบรรทัด สิ่งที่จะเกิด กับสิ่งที่ไม่ถูกแตะ (พี่กันทัก 15 พ.ย. 2569 "แบ่งแปลกๆ" ตอนเป็นสามบรรทัดยาวไม่เท่ากัน) */}
        <div>ปกนี้จะหายจากชั้นวาง และรูปที่โปรแกรมทำไว้จะย้ายลงถังขยะซึ่งกู้คืนได้</div>
        <div>รูปต้นฉบับกับไฟล์หนังไม่ถูกแตะ แต่ปกที่เรื่องนี้มีก่อนยืนยันจะไม่กลับมา</div>
      </div>
    </Dialog>
  );
}
