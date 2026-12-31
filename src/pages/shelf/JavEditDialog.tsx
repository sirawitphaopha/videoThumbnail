/* หน้าต่างแก้ข้อมูลหนังผู้ใหญ่รายเรื่อง (แยกจาก JavParts.tsx BUGS ข้อ 856) */
import Dialog from "../../components/Dialog";
import { IbTick, IbTrash, IcClose, IcFile } from "../../components/icons";
import JavEditDelete from "./JavEditDelete";
import JavEditFields from "./JavEditFields";
import { useJavEdit, type JavEditProps } from "./useJavEdit";

export default function JavEditDialog(p: JavEditProps) {
  const e = useJavEdit(p);
  const { busy, said, setAskDel, setDelPick, readNfo, submit } = e;
  return (
    <>
      {/* หน้าต่างกว้าง 960 ชื่อเรื่องกับเรื่องย่อยาวอ่านได้ในช่อง (BUGS ข้อ 582 พี่กันทัก "ปุ่มแก้ไข popup จะเเคบไปไหน" · เดิมกว้าง 440) */}
      <Dialog
        open={p.open}
        onClose={p.onClose}
        kind="work"
        width={960}
        title="แก้ไขข้อมูลหนังผู้ใหญ่"
        said={said}
        actions={
          <>
            {/* ระหว่างบันทึกหรืออ่าน ปุ่มจางและบอกเหตุผล (BUGS ข้อ 369.6) */}
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
              style={{ marginRight: "auto" }}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined}
              onClick={() => {
                if (!busy) void readNfo();
              }}
            >
              <IcFile size={14} />
              อ่านจาก .nfo
            </button>
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : "ลบข้อมูลที่ดึงมาทั้งก้อนของเรื่องนี้ ไฟล์หนังไม่หาย"}
              onClick={() => {
                if (!busy) {
                  setDelPick([]);
                  setAskDel(true);
                }
              }}
              data-jav-meta-del
            >
              <IbTrash size={13} />
              ลบข้อมูล
            </button>
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined}
              onClick={() => {
                if (!busy) p.onClose();
              }}
            >
              <IcClose size={14} />
              ยกเลิก
            </button>
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-main")}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังบันทึก รอสักครู่" : undefined}
              onClick={() => {
                if (!busy) void submit();
              }}
            >
              <IbTick size={14} />
              {busy ? "กำลังบันทึก…" : "บันทึก"}
            </button>
          </>
        }
      >
        <JavEditFields e={e} />
      </Dialog>
      <JavEditDelete e={e} />
    </>
  );
}
