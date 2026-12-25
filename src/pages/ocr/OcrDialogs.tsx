/* หน้าต่างซ้อนของหน้า OCR (แผน OCR ขั้น 11) ยกจากมอคอัปที่พี่กันไล่แก้แล้ว · ทุกหน้าต่างขนาดเท่ากัน (พี่กันสั่ง "กรอบ popup ต้องขนาดเท่ากันทั้งหมด")
   สอนตัวอักษร ตาม NOcrCharacterAddWindow ของ Subtitle Edit ปุ่มจำตัวนี้ ใช้ครั้งเดียว ข้ามใส่ * หยุดอ่าน หดขยายกรอบ ตัวที่สอนในรอบนี้ (พี่กันเคาะ "ก็ระบบนี้แหละ")
   คำที่ไม่รู้จัก ตาม PromptUnknownWordWindow · แต่งภาพก่อนอ่าน ตาม PreProcessingWindow · ตัวอ่านและชุดภาษา (โมเดลที่แนบมา ชุดภาษา Tesseract ที่โหลดเพิ่มได้ ฐานตัวอักษร) */
import type { OcrRow } from "../../lib/ocrJob";
import type { SubImg } from "../../lib/api";
import { TeachDialog } from "./dlg/TeachDialog";
import { UnknownDialog } from "./dlg/UnknownDialog";
import { PrepDialog } from "./dlg/PrepDialog";
import { ModelsDialog } from "./dlg/ModelsDialog";
import { FindDialog, OptionsDialog } from "./dlg/OptionsDialog";
import { DbDialog } from "./OcrDbDialog";

/** หน้าต่างซ้อนที่เปิดอยู่ของหน้า OCR */
export type OcrDlg = null | "prep" | "models" | "options" | "find" | "db";

export function OcrDialogs({
  dlg,
  setDlg,
  ask,
  setAsk,
  rows,
  imgs,
  need,
  sel,
}: {
  dlg: OcrDlg;
  setDlg: (d: OcrDlg) => void;
  ask: { word: string; i: number } | null;
  setAsk: (a: null) => void;
  rows: OcrRow[];
  imgs: Map<number, SubImg>;
  need: (n: number) => void;
  sel: number;
}) {
  return (
    <>
      <TeachDialog />
      <UnknownDialog manual={ask} onClose={() => setAsk(null)} rows={rows} imgs={imgs} need={need} />
      <PrepDialog open={dlg === "prep"} onClose={() => setDlg(null)} rows={rows} imgs={imgs} need={need} sel={sel} />
      <ModelsDialog open={dlg === "models"} onClose={() => setDlg(null)} />
      <OptionsDialog open={dlg === "options"} onClose={() => setDlg(null)} />
      <FindDialog open={dlg === "find"} onClose={() => setDlg(null)} rows={rows} />
      <DbDialog open={dlg === "db"} onClose={() => setDlg(null)} />
    </>
  );
}
