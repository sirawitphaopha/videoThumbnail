/* การ์ดผลส่งออก กับส่วนภาพพร้อมหน้า HTML (แยกจาก OcrExportDialog.tsx BUGS ข้อ 1194) */
import type { ExportDialogPg } from "./useExport";
import { CardIcon, Keep, Phr } from "../../../components/ui";
import { dirOf, HTML_TIP, nameOf } from "./expShared";
import { IcFolder } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";

/** ผลส่งออก สำเร็จ มีไฟล์อยู่แล้ว หรือไม่สำเร็จ */
export function ExpResult({ pg }: { pg: ExportDialogPg }) {
  const { run, reveal, renum, changeTarget, setRun } = pg;
  return (
    <>
      {run.s === "done" && (
        <div className="stat ok" data-ocr-exp-done>
          <CardIcon kind="ok" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{`ส่งออกแล้ว ${run.lines.toLocaleString("en-US")} แถว`}</b>
            <Phr>{nameOf(run.path)}</Phr>
            {run.badChar && <Phr>{`รหัสที่เลือกเก็บตัว ${run.badChar} ไม่ได้ จึงบันทึกเป็น UTF-8`}</Phr>}
            <div className="minirow">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => reveal(run.path)}
                data-ocr-exp-reveal
              >
                <IcFolder size={15} />
                เปิดโฟลเดอร์
              </button>
            </div>
          </div>
        </div>
      )}
      {run.s === "exists" && (
        <div className="stat warn" data-ocr-exp-exists>
          <CardIcon kind="warn" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>ในโฟลเดอร์มีไฟล์ชื่อนี้อยู่แล้ว</b>
            <Phr>{`${nameOf(run.path)}  ตั้งชื่อใหม่โดยต่อเลขท้าย หรือเลือกที่เก็บเอง ไฟล์เดิมไม่ถูกเขียนทับ`}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void renum()} data-ocr-exp-renum>
                ตั้งชื่อใหม่
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void changeTarget()}>
                เลือกที่เก็บเอง
              </button>
            </div>
          </div>
        </div>
      )}
      {run.s === "failed" && (
        <div className="stat bad" data-ocr-exp-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>ส่งออกไม่สำเร็จ</b>
            <Phr>{run.err}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRun({ s: "idle" })}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** ภาพพร้อมหน้า HTML ปุ่มกับผล */
export function ExpHtml({ pg }: { pg: ExportDialogPg }) {
  const { html, saveHtml, reveal, setHtml } = pg;
  return (
    <>
      <div className="icv-head ocr-exphtml">
        ภาพพร้อมหน้า HTML
        <InfoTip title="ภาพพร้อมหน้า HTML" tip={HTML_TIP} />
      </div>
      <div className="ocr-pathrow">
        <span className="small ocr-htmlnote">
          <Phr>{html.s === "busy" ? `กำลังบันทึกภาพ ${html.pct}%` : "ภาพซับทุกภาพคู่กับข้อความ เปิดในเบราว์เซอร์ไว้ตรวจทาน"}</Phr>
        </span>
        <button
          type="button"
          className={"btn " + (html.s === "busy" ? "btn-wait" : "btn-ghost")}
          aria-disabled={html.s === "busy" || undefined}
          onClick={() => void saveHtml()}
          data-ocr-html-go
        >
          <Keep all={["บันทึกภาพ", "กำลังบันทึก…"]} icon={<IcFolder size={15} />}>
            {html.s === "busy" ? "กำลังบันทึก…" : "บันทึกภาพ"}
          </Keep>
        </button>
      </div>
      {html.s === "done" && (
        <div className="stat ok" data-ocr-html-done>
          <CardIcon kind="ok" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{`บันทึกภาพแล้ว ${html.images.toLocaleString("en-US")} ภาพ`}</b>
            <Phr>{nameOf(dirOf(html.folder))}</Phr>
            <div className="minirow">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => reveal(html.folder)}
                data-ocr-html-reveal
              >
                <IcFolder size={15} />
                เปิดโฟลเดอร์
              </button>
            </div>
          </div>
        </div>
      )}
      {html.s === "failed" && (
        <div className="stat bad" data-ocr-html-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>บันทึกภาพไม่สำเร็จ</b>
            <Phr>{html.err}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHtml({ s: "idle" })}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
