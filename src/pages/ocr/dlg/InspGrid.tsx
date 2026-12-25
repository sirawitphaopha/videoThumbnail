/* สามคอลัมน์ของหน้าต่างตรวจบรรทัด (แยกจาก OcrInspectDialog.tsx BUGS ข้อ 1194) */
import type { InspectDialogPg } from "./useInspect";
import { CardIcon, Phr, Switch } from "../../../components/ui";
import { ocrApi, type OcrInspView } from "../../../lib/api";
import { getOcrJob } from "../../../lib/ocrJob";
import { IbPencil, IbTick, IcClose } from "../../../components/icons";
import ThaiInput from "../../../components/ThaiInput";
import { InspLines, InspView } from "./InspLines";

/** ปุ่มบันทึก ลบ เพิ่มคู่ หรือคำถามก่อนลบ */
function InspBtns({ pg }: { pg: InspectDialogPg }) {
  const { del, m, setDel, run, li, numBtn, text, italic, linesChanged, save, v, better } = pg;
  return (
    <>
      {del ? (
        <div className="ocr-dbask" data-insp-ask>
          <Phr>{`ลบตัว ${m?.text ?? ""} นี้ออกจากฐาน`}</Phr>
          <div className="ocr-dbtools">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setDel(false);
                void run(() => ocrApi.inspectDelete(li, getOcrJob().cfg), "ลบออกจากฐานแล้ว");
              }}
              data-insp-del-ok
            >
              ลบออกจากฐาน
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel(false)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <div className="ocr-inspbtns">
          {numBtn(
            !m || !text || (m.text === text && m.italic === italic && !linesChanged),
            !m ? "ตัวนี้ยังไม่มีในฐาน" : !text ? "ข้อความของตัวว่างไม่ได้" : "ยังไม่ได้แก้อะไร",
            "บันทึกลงฐาน",
            save,
            <>
              <IbTick size={14} />
              บันทึก
            </>,
            "save",
          )}
          {numBtn(
            !m || (v?.engine === "binary" && !m.inDb),
            !m ? "ตัวนี้ยังไม่มีในฐาน" : "ตัวนี้มาจากการเดาตามรูปร่าง ไม่ได้อยู่ในฐาน",
            "ลบออกจากฐาน",
            () => setDel(true),
            <>
              <IcClose size={14} />
              ลบ
            </>,
            "del",
          )}
          {numBtn(
            false,
            "",
            "สอนตัวนี้ใหม่เพิ่มเป็นอีกรูปแบบในฐาน",
            () => void better(),
            <>
              <IbPencil size={14} />
              เพิ่มคู่ที่ดีกว่า
            </>,
            "better",
          )}
        </div>
      )}
    </>
  );
}

/** คอลัมน์ตัวที่เลือก */
function InspChar({ pg, cur }: { pg: InspectDialogPg; cur: OcrInspView["letters"][number] }) {
  const { m, italic, text, setText, save, setItalic, err, msg } = pg;
  return (
    <div className="ocr-inspcol">
      <div className="icv-head">ตัวที่เลือก</div>
      <div className="small" data-insp-info>{`ภาพ ${cur.w} × ${cur.h} จุด ระยะบน ${cur.top} จุด`}</div>
      <div className="small">
        {m
          ? `ตัวในฐาน ${m.w} × ${m.h} จุด ระยะบน ${m.top} จุด${m.expand > 1 ? ` ประกอบจาก ${m.expand} ชิ้น` : ""}`
          : "ฐานไม่รู้จักตัวนี้ กดเพิ่มคู่เพื่อสอน"}
      </div>
      <div className="icv-row">
        <span className="icv-lbl" style={{ width: 64 }}>
          ตัวนี้คือ
        </span>
        <ThaiInput
          style={{ width: 80 }}
          fontSize={18}
          italic={italic}
          value={text}
          disabled={!m}
          title={m ? undefined : "ตัวนี้ยังไม่มีในฐาน กดเพิ่มคู่ที่ดีกว่าเพื่อสอน"}
          label="ข้อความของตัวนี้"
          onChange={setText}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
          }}
          inputProps={{ "data-insp-text": "" }}
        />
      </div>
      <div className="icv-row">
        <span className="icv-lbl" style={{ width: 64 }}>
          ตัวเอียง
        </span>
        <Switch
          on={italic}
          onChange={(x) => {
            if (m) setItalic(x);
          }}
          label="ตัวเอียง Ctrl+I"
        />
      </div>
      <InspBtns pg={pg} />
      {/* ผลอยู่ใต้ปุ่มในคอลัมน์นี้ ไม่ดันส่วนล่างทั้งแถบให้ขยับ */}
      {err && (
        <div className="stat bad" data-insp-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>ทำกับฐานไม่สำเร็จ</b>
            <Phr>{err}</Phr>
          </div>
        </div>
      )}
      {msg && !err && (
        <div className="stat ok" data-insp-msg>
          <CardIcon kind="ok" />
          <Phr>{msg}</Phr>
        </div>
      )}
    </div>
  );
}

/** สามคอลัมน์ ตัวที่เลือก เส้นที่วาด ตัวอย่าง */
export function InspGrid({ pg }: { pg: InspectDialogPg }) {
  const { cur, hasLines } = pg;
  return (
    <>
      {cur && (
        <div className={"ocr-inspgrid" + (hasLines ? "" : " nolines")}>
          <InspChar pg={pg} cur={cur} />
          <InspLines pg={pg} />
          <InspView pg={pg} cur={cur} />
        </div>
      )}
    </>
  );
}
