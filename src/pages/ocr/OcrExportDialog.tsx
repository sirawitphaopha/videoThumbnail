/* หน้าต่างส่งออกผล OCR (แผน OCR ขั้น 12) ตาม ExportTextAsSubtitle กับ SaveAllImagesWithHtmlIndex ของ Subtitle Edit
   ซ้ายตั้งค่า ขวาเลื่อนดูไฟล์ที่จะได้ทั้งไฟล์ (พี่กันสั่งตอนดูมอคอัป "แบ่งสองส่วน ฝั่งนึงเลื่อนดูซับ ฝั่งนึงตั้งค่า")
   ชนิดไฟล์ SubRip กับ Advanced SubStation เขียนเอง ชนิดอื่นตามที่ SeConv ของ Subtitle Edit เขียนได้ (ข้อ 143 ㉕)
   ซับที่อยู่บนจอเตือนและเลือกได้ว่าแยกแถวเก็บไว้บนจอหรือรวมไว้ล่างจอ (ข้อ 143 ⑭) · ไม่เขียนทับไฟล์เดิม ชื่อชนให้ตั้งชื่อใหม่
   ภาพทุกภาพพร้อมหน้า HTML ลงโฟลเดอร์ใหม่ เปิดในเบราว์เซอร์ไว้ตรวจทาน */
import { type ExportDialogPg, type ExportDialogProps, useExport } from "./dlg/useExport";
import { CardIcon, Keep, Phr } from "../../components/ui";
import Dialog from "../../components/Dialog";
import { IcClose, IcExtract } from "../../components/icons";
import { nameOf } from "./dlg/expShared";
import { ExpSettings } from "./dlg/ExpSettings";

const DLG_W = 880,
  DLG_H = "min(640px, calc(100vh - 48px))";

/** ตัวอย่างไฟล์ที่จะได้ */
function ExpPreview({ pg }: { pg: ExportDialogPg }) {
  const { lines, prev } = pg;
  return (
    <div className="ocr-expr" data-ocr-exp-prev>
      <div className="icv-head">
        ไฟล์ที่จะได้
        <span className="small" style={{ fontWeight: 400 }}>{`${lines.toLocaleString("en-US")} แถว เลื่อนดูได้ทั้งไฟล์`}</span>
      </div>
      {prev.err ? (
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>ทำตัวอย่างไม่ได้</b>
            <Phr>{prev.err}</Phr>
          </div>
        </div>
      ) : (
        <pre className="ocr-pre" data-ocr-exp-text>
          {prev.text ?? "กำลังทำตัวอย่าง…"}
        </pre>
      )}
    </div>
  );
}

export function ExportDialog(props: ExportDialogProps) {
  const pg = useExport(props);
  const { open, busy, html, onClose, why, target, doExport } = pg;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy && html.s !== "busy") onClose();
      }}
      kind="work"
      title="ส่งออกเป็นซับตัวหนังสือ"
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy || html.s === "busy" ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || html.s === "busy" || undefined}
            title={busy ? "กำลังส่งออก รอให้เสร็จก่อน" : html.s === "busy" ? "กำลังบันทึกภาพ รอให้เสร็จก่อน" : undefined}
            onClick={() => {
              if (!busy && html.s !== "busy") onClose();
            }}
          >
            <IcClose size={15} />
            ปิด
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? `เขียน ${nameOf(target)} ไม่ทับไฟล์เดิม`}
            onClick={() => {
              if (!why) void doExport();
            }}
            data-ocr-exp-go
          >
            <Keep all={["ส่งออก", "กำลังส่งออก…"]} icon={<IcExtract size={15} />}>
              {busy ? "กำลังส่งออก…" : "ส่งออก"}
            </Keep>
          </button>
        </>
      }
    >
      <div className="ocr-exp" data-ocr-exp>
        <ExpSettings pg={pg} />
        <ExpPreview pg={pg} />
      </div>
    </Dialog>
  );
}
