/* หน้าต่างฝึกจากฟอนต์ในเครื่อง (แผน OCR ขั้น 11 ระบบแมนนวล) ตาม NOcrTrainWindow ของ Subtitle Edit · หน้าตาตามมอคอัปฝึกจากฟอนต์
   ซ้าย ชื่อฐานที่ได้ ฐานเริ่มต้น ขนาด จำนวนเส้น แบบตัว ตัวอักษรที่ฝึก (คืนค่าตั้งต้น นำจากไฟล์ซับ) คู่ที่มักติดกัน
   ขวา ค้นฟอนต์ รายการฟอนต์ติ๊กได้หลายตัว ฟอนต์ที่ซับมักใช้ ล้าง ตัวอย่างของฟอนต์ที่ชี้ ความคืบหน้า ตัวที่เพิ่มกับตัวที่ข้าม
   ตัวสอนเองของ Medikammer ฝึกพยัญชนะ สระ วรรณยุกต์ไทยครบชุดเอง จึงไม่มีช่องตัวอักษร */
import { type TrainDialogProps, useTrain } from "./dlg/useTrain";
import Dialog from "../../components/Dialog";
import { IbPlay, IbStop, IcClose } from "../../components/icons";
import { ocrApi } from "../../lib/api";
import { TrainForm } from "./dlg/TrainForm";
import { TrainFonts } from "./dlg/TrainFonts";

const DLG_W = 880,
  DLG_H = "min(640px, calc(100vh - 48px))";

export function TrainDialog(props: TrainDialogProps) {
  const pg = useTrain(props);
  const { open, busy, onClose, label, why, s, sizes, start } = pg;
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      kind="work"
      title={`ฝึกฐาน ${label} จากฟอนต์ในเครื่อง`}
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            title={busy ? "หยุดฝึกก่อนจึงจะปิดได้" : undefined}
            onClick={() => {
              if (!busy) onClose();
            }}
          >
            <IcClose size={15} />
            ปิด
          </button>
          <span style={{ flex: 1 }} />
          {busy ? (
            <button type="button" className="btn btn-ghost" onClick={() => void ocrApi.trainCancel()} data-train-stop>
              <IbStop size={15} />
              หยุดฝึก
            </button>
          ) : (
            <button
              type="button"
              className={"btn " + (why ? "btn-wait" : "btn-main")}
              aria-disabled={!!why || undefined}
              title={why ?? `ฝึก ${s.fonts.length} ฟอนต์ ${sizes.length} ขนาด`}
              onClick={() => void start(false)}
              data-train-start
            >
              <IbPlay size={15} />
              เริ่มฝึก
            </button>
          )}
        </>
      }
    >
      <div className="ocr-dlg ocr-train" data-ocr-train-dlg>
        <TrainForm pg={pg} />
        <TrainFonts pg={pg} />
      </div>
    </Dialog>
  );
}
