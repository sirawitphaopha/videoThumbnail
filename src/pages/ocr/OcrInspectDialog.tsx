/* หน้าต่างตรวจบรรทัดของหน้า OCR (แผน OCR ขั้น 11 ระบบแมนนวล) ตาม NOcrInspectWindow BinaryOcrInspectWindow ของ Subtitle Edit
   บนสุด ปุ่มทีละตัวของบรรทัด (ตัวที่ฐานไม่รู้จักเป็น ?) กับภาพบรรทัดที่มีกรอบแดงรอบตัวที่เลือก
   ล่าง ตัวที่เลือก (ขนาดของภาพกับของตัวในฐาน ข้อความ ตัวเอียง บันทึก ลบ เพิ่มคู่ที่ดีกว่า)
   เส้นที่วาด (ล้าง จำนวนเส้น วาดใหม่ วาดเส้นผ่านเนื้อตัวหรือผ่านที่ว่าง) ตัวอย่าง (ภาพตัวพร้อมเส้น ลากวาดเส้นเอง ซูม Ctrl+Z Ctrl+Y)
   ฐาน Binary OCR ไม่มีเส้น ซ่อนส่วนเส้น · ตัวสอนเองของ Medikammer จับคู่ทีละก้อนหมึก */
import { type InspectDialogPg, type InspectDialogProps, useInspect } from "./dlg/useInspect";
import Dialog from "../../components/Dialog";
import { IcClose } from "../../components/icons";
import { CardIcon, Phr } from "../../components/ui";
import { InspGrid } from "./dlg/InspGrid";
import type { OcrInspView } from "../../lib/api";

const DLG_W = 880,
  DLG_H = "min(640px, calc(100vh - 48px))";

/** ปุ่มทีละตัวของบรรทัด กับภาพทั้งบรรทัด */
function InspTop({ pg }: { pg: InspectDialogPg }) {
  const { rowsOf, v, li, setLi, err, cur } = pg;
  return (
    <div className="ocr-insptop">
      <div className="ocr-insplets" data-insp-letters>
        {rowsOf.map((r, ri) => (
          <div key={ri} className="ocr-insprow">
            {r.map(({ k }) => {
              const l = v!.letters[k];
              if (l.special) return <span key={k} className="ocr-inspgap" title="เว้นวรรค" />;
              return (
                <button
                  key={k}
                  type="button"
                  className={"ocr-insplet" + (k === li ? " on" : "") + (l.m ? "" : " miss")}
                  onClick={() => setLi(k)}
                  title={l.m ? `จับคู่กับ ${l.m.text} ในฐาน` : "ฐานไม่รู้จักตัวนี้"}
                  data-insp-let={k}
                >
                  {l.m ? (l.m.text === " " ? "␣" : l.m.text || "∅") : "?"}
                </button>
              );
            })}
          </div>
        ))}
        {!v && !err && <span className="small">กำลังแยกบรรทัด…</span>}
      </div>
      {v && (
        <div className="ocr-inspsent" data-insp-sentence>
          <img src={v.sentence} alt={`ภาพบรรทัดของภาพที่ ${v.index + 1}`} />
          {cur && (
            <span
              className="ocr-insprect"
              style={{
                left: `${(cur.x / Math.max(1, imgW(v))) * 100}%`,
                top: `${(cur.y / Math.max(1, imgH(v))) * 100}%`,
                width: `${(cur.w / Math.max(1, imgW(v))) * 100}%`,
                height: `${(cur.h / Math.max(1, imgH(v))) * 100}%`,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function InspectDialog(props: InspectDialogProps) {
  const pg = useInspect(props);
  const { open, drag, setDrag, onClose, title, err, cur } = pg;
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (drag) setDrag(null);
        else onClose();
      }}
      kind="work"
      title={title}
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
      <div className="ocr-dlg ocr-insp" data-ocr-insp-dlg>
        <InspTop pg={pg} />
        {err && !cur && (
          <div className="stat bad" data-insp-err>
            <CardIcon kind="bad" />
            <div style={{ flex: 1 }}>
              <b>ตรวจบรรทัดไม่สำเร็จ</b>
              <Phr>{err}</Phr>
            </div>
          </div>
        )}
        <InspGrid pg={pg} />
      </div>
    </Dialog>
  );
}

const imgW = (v: OcrInspView) => Math.max(1, v.sentW);
const imgH = (v: OcrInspView) => Math.max(1, v.sentH);
