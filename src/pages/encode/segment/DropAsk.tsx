/* ยืนยันก่อนลบท่อนที่เก็บไว้ ลบแล้วงานหลายชั่วโมงต้องทำใหม่ (แผน encode ชั้น 5.1) */
import Dialog from "../../../components/Dialog";
import { IbCross, IbTrash } from "../../../components/icons";
import type { EncodeItem } from "../../../lib/api";
import { heldBytes, keptOf } from "../../../lib/encode/segments";
import { fmtSize } from "../../../lib/format";
import { titled } from "../marks";
import type { EncodePg } from "../useEncodePage";

export default function DropAsk({ pg: { acts, setDlg }, item }: { pg: EncodePg; item: EncodeItem }) {
  const kept = keptOf(item),
    busy = acts.busy === "segments";
  const close = () => {
    if (!busy) setDlg(null);
  };
  const go = async () => {
    if (busy) return;
    await acts.dropSegments(item);
    setDlg(null);
  };
  return (
    <Dialog
      open
      confirm
      onClose={close}
      title={titled(<IbTrash size={17} />, "ลบท่อนที่เก็บไว้")}
      actions={
        <>
          <button type="button" className="btn btn-ghost" aria-disabled={busy || undefined} onClick={close}>
            <IbCross size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => void go()}
            data-seg-drop-go
          >
            <IbTrash size={15} />
            {busy ? "กำลังลบ…" : "ลบท่อน"}
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="segdrop">
        <b className="brk">{item.title}</b>
        <p>
          ลบ {kept?.done ?? 0} ท่อนที่เสร็จแล้ว ได้ที่คืน {fmtSize(kept ? heldBytes(kept) : 0)}
        </p>
        <p className="small">ครั้งหน้าต้องเข้ารหัสใหม่ตั้งแต่ต้น เอาคืนไม่ได้ ต้นฉบับไม่ถูกแตะ</p>
      </div>
    </Dialog>
  );
}
