/* แถบล่างของหน้า OCR (แยกจาก OcrPage.tsx BUGS ข้อ 1194) */
import type { OcrPagePg } from "./useOcrPage";
import {
  IbCrop,
  IbPlay,
  IbStop,
  IbTable,
  IbWand,
  IcExtract,
  IcFile,
  IcPalette,
  IcRefresh,
  IcSearch,
  IcSettings,
} from "../../components/icons";
import { dur } from "./tips";
import { Keep, Phr } from "../../components/ui";
import { pauseOcr, resumeOcr, startOcr, stopOcr } from "../../lib/ocrJob";

/** ปุ่มแต่งภาพ ตัวอ่าน สี และตัวเลือก */
function FootTools({ pg }: { pg: OcrPagePg }) {
  const { job, setDlg, blank, setVob } = pg;
  return (
    <>
      {!job.running && (
        <>
          <button
            type="button"
            className="btn btn-ghost btn-sm ocr-tool"
            onClick={() => setDlg("prep")}
            title="แต่งภาพก่อนส่งให้ตัวอ่าน"
            aria-label="แต่งภาพ"
            data-ocr-prep-open
          >
            <IbCrop size={14} />
            <span className="ocr-tl">แต่งภาพ</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm ocr-tool"
            onClick={() => setDlg("models")}
            title="ดูโมเดล ชุดภาษา และฐานตัวอักษรที่มี โหลดชุดภาษาเพิ่ม"
            aria-label="ตัวอ่านและชุดภาษา"
            data-ocr-models-open
          >
            <IcSettings size={14} />
            <span className="ocr-tl">ตัวอ่านและชุดภาษา</span>
          </button>
          {job.kind === "vobsub" && !blank && (
            <button
              type="button"
              className="btn btn-ghost btn-sm ocr-tool"
              onClick={() => setVob(true)}
              title="ตั้งสีที่ใช้วาดภาพซับ DVD แทนจานสีของไฟล์"
              aria-label="สีของ VobSub"
              data-ocr-vob-open
            >
              <IcPalette size={14} />
              <span className="ocr-tl">สีของ VobSub</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm ocr-tool"
            onClick={() => setDlg("options")}
            title="แก้คำ OCR ถามคำที่ไม่รู้จัก ตัดบรรทัดเอง หยุดสอน ฐานสำรอง"
            aria-label="ตัวเลือก"
            data-ocr-options-open
          >
            <IbWand size={14} />
            <span className="ocr-tl">ตัวเลือก</span>
          </button>
          <span className="sv-sep" aria-hidden />
        </>
      )}
    </>
  );
}

/** ความคืบหน้าตอนอ่าน หรือข้อความสรุป */
function FootProg({ pg }: { pg: OcrPagePg }) {
  const { job, pct, rows, ms, eta, blank, done, total } = pg;
  return (
    <>
      {job.running ? (
        <div className="ocr-prog" data-ocr-prog>
          <div className="ocr-bar2">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="small">
            {job.teach
              ? `อ่านไป ${job.runDone.toLocaleString("en-US")} จาก ${job.runIds.length.toLocaleString("en-US")} ภาพ หยุดรอสอนตัวอักษรของภาพที่ ${rows[job.teach.index]?.item.n ?? ""}`
              : job.paused
                ? `หยุดชั่วคราวที่ ${job.runDone.toLocaleString("en-US")} จาก ${job.runIds.length.toLocaleString("en-US")} ภาพ ใช้ไป ${dur(ms)}`
                : `อ่านไป ${job.runDone.toLocaleString("en-US")} จาก ${job.runIds.length.toLocaleString("en-US")} ภาพ ${pct}% ใช้ไป ${dur(ms)}${eta != null ? ` เหลือราว ${dur(eta)}` : ""}`}
          </span>
        </div>
      ) : (
        <span className="small" data-ocr-foot-msg>
          <Phr>
            {blank
              ? "ยังไม่มีภาพให้อ่าน กดเปิดไฟล์ซับภาพบนแถบชื่อ เลือกหนังที่มีซับ PGS หรือไฟล์ .sup"
              : done
                ? `อ่าน ${done.toLocaleString("en-US")} ภาพ ใช้เวลา ${dur(job.elapsedMs)}`
                : `ซับรูป ${total.toLocaleString("en-US")} ภาพ ยังไม่ได้อ่าน กดเริ่มอ่านแล้วตรวจทานได้ทีละภาพ`}
          </Phr>
        </span>
      )}
    </>
  );
}

/** ปุ่มหยุดตอนอ่าน หรือปุ่มเริ่มอ่าน แก้ซับ ส่งออก */
function FootBtns({ pg }: { pg: OcrPagePg }) {
  const { job, blank, importText, done, setDlg, sel, rows, allDone, needLang, onEdit, toEditor, setExpOpen } = pg;
  return (
    <>
      {job.running ? (
        <>
          {job.paused ? (
            <button type="button" className="btn btn-ghost" onClick={resumeOcr} data-ocr-resume>
              <Keep all={["อ่านต่อ", "หยุดชั่วคราว"]} icon={<IbPlay size={15} />}>
                อ่านต่อ
              </Keep>
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={pauseOcr} data-ocr-pause>
              <Keep all={["อ่านต่อ", "หยุดชั่วคราว"]} icon={<IbStop size={15} />}>
                หยุดชั่วคราว
              </Keep>
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={stopOcr} data-ocr-stop>
            หยุด
          </button>
        </>
      ) : (
        <>
          {blank ? (
            <button
              type="button"
              className="btn btn-wait ocr-tool"
              aria-disabled="true"
              title="ยังไม่มีภาพให้นำข้อความไปใส่"
              aria-label="นำข้อความจากไฟล์ซับ"
              data-ocr-import
            >
              <IcFile size={15} />
              <span className="ocr-tl">นำข้อความจากไฟล์ซับ</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-ghost ocr-tool"
              onClick={() => void importText()}
              title="นำข้อความจากไฟล์ซับตัวหนังสือที่เวลาตรงกัน แทนการอ่านภาพ"
              aria-label="นำข้อความจากไฟล์ซับ"
              data-ocr-import
            >
              <IcFile size={15} />
              <span className="ocr-tl">นำข้อความจากไฟล์ซับ</span>
            </button>
          )}
          {done > 0 && (
            <button
              type="button"
              className="btn btn-ghost ocr-tool"
              onClick={() => setDlg("find")}
              title="ค้นและแทนที่ข้อความในทุกบรรทัด"
              aria-label="ค้นและแทนที่"
              data-ocr-find-open
            >
              <IcSearch size={15} />
              <span className="ocr-tl">ค้นและแทนที่</span>
            </button>
          )}
          {done > 0 && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void startOcr([sel])}
              title={`อ่านภาพที่ ${rows[sel]?.item.n ?? ""} ใหม่ด้วยค่าที่ตั้งตอนนี้${rows[sel]?.edited ? " ข้อความที่แก้เองจะถูกแทนด้วยผลอ่านใหม่" : ""}`}
              data-ocr-reread
            >
              <IcRefresh size={15} />
              อ่านใหม่เฉพาะที่เลือก
            </button>
          )}
          {blank && (
            <button type="button" className="btn btn-wait" aria-disabled="true" title="ยังไม่มีภาพให้อ่าน" data-ocr-start>
              <Keep all={["อ่านต่อที่เหลือ", "เริ่มอ่าน"]} icon={<IbPlay size={15} />}>
                เริ่มอ่าน
              </Keep>
            </button>
          )}
          {!allDone && !blank && (
            <button
              type="button"
              className={"btn " + (needLang ? "btn-wait" : done ? "btn-ghost" : "btn-main")}
              aria-disabled={!!needLang || undefined}
              title={needLang ? `โหลดโมเดลภาษา${needLang.name}ก่อนจึงจะอ่านได้` : undefined}
              onClick={() => {
                if (!needLang) void startOcr();
              }}
              data-ocr-start
            >
              <Keep all={["อ่านต่อที่เหลือ", "เริ่มอ่าน"]} icon={<IbPlay size={15} />}>
                {done ? "อ่านต่อที่เหลือ" : "เริ่มอ่าน"}
              </Keep>
            </button>
          )}
          {/* อ่านแล้วตรวจทานในหน้านี้ แล้วเลือกไปหน้าแก้ซับหรือส่งออก (ข้อ 143 ㉕) */}
          {done > 0 && (
            <>
              <span className="sv-sep" aria-hidden />
              {onEdit && (
                <button
                  type="button"
                  className="btn btn-ghost ocr-tool"
                  onClick={() => void toEditor()}
                  title="เปิดผลที่อ่านในหน้าแก้ซับกับวิดีโอ แก้เวลาและข้อความต่อ แล้วบันทึกเป็นไฟล์ซับ"
                  aria-label="ไปหน้าแก้ซับ"
                  data-ocr-to-edit
                >
                  <IbTable size={15} />
                  <span className="ocr-tl">ไปหน้าแก้ซับ</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-main"
                onClick={() => setExpOpen(true)}
                title="ส่งออกเป็นไฟล์ซับตัวหนังสือ หรือบันทึกภาพพร้อมหน้า HTML"
                data-ocr-export
              >
                <IcExtract size={15} />
                ส่งออก
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

/** แถบล่าง เครื่องมือ ความคืบหน้า และปุ่มอ่าน */
export function OcrFoot({ pg }: { pg: OcrPagePg }) {
  return (
    <div className="ocr-foot" data-ocr-foot>
      <FootTools pg={pg} />
      <FootProg pg={pg} />
      <span style={{ flex: 1 }} />
      <FootBtns pg={pg} />
    </div>
  );
}
