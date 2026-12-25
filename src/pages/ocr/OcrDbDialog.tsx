/* หน้าต่างฐานตัวอักษรของหน้า OCR (แผน OCR ขั้น 11 ระบบแมนนวล) · หน้าตาตามมอคอัปแก้ฐานที่พี่กันไล่แก้แล้ว
   ปุ่มฐานใหม่ เปลี่ยนชื่อ ลบฐาน ตาม NOcrSettingsWindow BinaryOcrSettingsWindow กับ NOcrDbNewWindow ของ Subtitle Edit
   ส่วนแก้ฐาน ตาม NOcrDbEditWindow BinaryOcrDbEditWindow ซ้ายเลือกตัวอักษร เห็นทุกรูปแบบที่สอนไว้ ขวาแก้รูปแบบที่เลือก (ข้อความ ตัวเอียง ลบ ซูม)
   ปุ่มวาดเส้นของหน้าต่างแก้ฐานใน Subtitle Edit ไม่ได้ทำ เพราะต้นฉบับไม่บันทึกเส้นที่วาด (Update เก็บแค่ข้อความกับตัวเอียง) */
import { type DbDialogProps, EXT, useDbActs } from "./dlg/useDbDialog";
import Dialog from "../../components/Dialog";
import { IcClose } from "../../components/icons";
import { DbChars } from "./dlg/DbChars";
import { DbGlyph } from "./dlg/DbGlyph";
import { HistoryDialog } from "./dlg/HistoryDialog";
import { TrainDialog } from "./OcrTrainDialog";

export const DLG_W = 880,
  DLG_H = "min(640px, calc(100vh - 48px))";

export function DbDialog(props: DbDialogProps) {
  const pg = useDbActs(props);
  const { open, onClose, label, name, kind, ch, setHist, setTrain, hist, load, train, dbList } = pg;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title={`ฐานตัวอักษร ${label} ${name}.${EXT[kind]}`}
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-main" onClick={onClose}>
            <IcClose size={15} />
            ปิด
          </button>
        </>
      }
    >
      <div className="ocr-dlg ocr-db" data-ocr-db-dlg>
        <DbChars pg={pg} />
        <DbGlyph pg={pg} />
      </div>
      <HistoryDialog
        open={hist}
        onClose={() => {
          setHist(false);
          load(ch);
        }}
      />
      <TrainDialog
        open={train}
        onClose={() => {
          setTrain(false);
          load(ch);
        }}
        kind={kind === "own" ? "own" : "nocr"}
        current={name}
        dbs={dbList}
      />
    </Dialog>
  );
}
