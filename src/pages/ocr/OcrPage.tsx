/* หน้า OCR ซับรูป (แผน OCR ขั้น 11 · BUGS ข้อ 143) ยกโครงจากมอคอัป src/mockups/ocr/OcrMock.tsx ที่พี่กันไล่แก้แล้ว ต่อกับตัวคุมงานจริง (lib/ocrJob.ts ocrjob.rs)
   ไอเดียจากหน้าต่าง OCR ของ Subtitle Edit แถวเลือกตัวอ่านบนสุด ตารางเลข เวลา ภาพ ข้อความ ช่องแก้ข้อความ รายการจุดที่ต้องตรวจ แถบความคืบหน้ากับปุ่มเริ่ม หยุดชั่วคราว
   ของที่ชั้นหนังเพิ่ม ระบบชี้จุดสงสัย (㉝) ตัวช่วยตรวจ ป้ายตำแหน่งบนจอ (⑭) ตรวจทานแบบทีละจุด (⑤ พี่กันเคาะให้มีทั้งสองแบบ สลับได้ จำแบบล่าสุด)
   อ่านอย่างเดียว ไฟล์หนังและไฟล์ซับไม่ถูกแตะ */
import OcrRestored from "./OcrRestored";
import type { OcrPageProps } from "./useOcrBase";
import { useOcrPage } from "./useOcrPage";
import { OcrAlerts, OcrOtherCard } from "./OcrOther";
import { OcrOpenError, OcrOpening } from "./OcrOpening";
import { openSource } from "../../lib/ocrJob";
import { EditArea } from "./EditArea";
import { EngineRow } from "./EngineRow";
import { OcrTable } from "./OcrTable";
import { ReviewOne } from "./ReviewOne";
import { OcrBrokenSay, OcrDelAsk, OcrEditAsk, OcrSum } from "./OcrBits";
import { EmptyEdit } from "./OcrEmptyEdit";
import { OcrFoot } from "./OcrFoot";
import { ExportDialog } from "./OcrExportDialog";
import { InspectDialog } from "./OcrInspectDialog";
import { VobColorDialog } from "./OcrVobColorDialog";
import { OcrDialogs } from "./OcrDialogs";
import "../../styles/ocr.css";

/** blank = ซับภาพใหม่ที่ยังไม่มีภาพ หน้าเดียวกันแบบเปล่า ไม่เปิดซับเข้าตัวคุมงาน (BUGS ข้อ 261.3 พี่กันสั่ง "หน้าที่เราต้องการมันคือหน้า ocr ที่เป้นแบบเปล่า") */
export default function OcrPage(props: OcrPageProps) {
  const pg = useOcrPage(props);
  const {
    other,
    blank,
    openHere,
    job,
    path,
    ff,
    rows,
    dbs,
    tess,
    setDlg,
    done,
    view,
    forcedOnly,
    only,
    movie,
    imgs,
    need,
    sel,
    setSel,
    teachRow,
    picked,
    setDelAsk,
    multi,
    setMulti,
    setAsk,
    setInsp,
    fillClip,
    clipMsg,
    editErr,
    setEditErr,
    needLang,
    impMsg,
    setImpMsg,
    setVob,
    setExpOpen,
    expOpen,
    canvas,
    expBase,
    insp,
    vob,
    reload,
    dlg,
    ask,
  } = pg;

  if (other && !blank) return <OcrOtherCard other={other} onOpen={() => void openHere()} />;
  if (!blank && job.openError && job.path === path)
    return <OcrOpenError error={job.openError} onRetry={() => void openSource(path, ff)} />;
  if (!blank && !rows.length) return <OcrOpening percent={job.openPercent} path={path} ff={ff} />;
  return (
    <section className="card ocr-page" data-ocr-page>
      <EngineRow busy={job.running} dbs={dbs} tess={tess} onDb={() => setDlg("db")} />
      <OcrSum pg={pg} />
      <OcrBrokenSay pg={pg} />
      {job.restored && <OcrRestored n={job.restored.n} at={job.restored.at} busy={job.running} />}
      {view === "one" && done > 0 ? (
        <ReviewOne rows={rows} movie={movie} imgs={imgs} need={need} sel={sel} setSel={setSel} onTeach={teachRow} />
      ) : (
        <>
          <OcrDelAsk pg={pg} />
          <OcrTable
            empty={blank ? "ซับภาพใหม่ยังไม่มีภาพ" : undefined}
            rows={rows}
            sel={sel}
            setSel={setSel}
            onlyFlag={only}
            onlyForced={forcedOnly}
            imgs={imgs}
            need={need}
            current={job.current}
            multi={multi}
            setMulti={setMulti}
          />
          {blank && <EmptyEdit />}
          <EditArea
            i={Math.min(sel, rows.length - 1)}
            rows={rows}
            movie={movie}
            imgs={imgs}
            setSel={setSel}
            onTeach={teachRow}
            onUnknown={(word, i) => setAsk({ word, i })}
            onInspect={() => setInsp(Math.min(sel, rows.length - 1))}
            picked={picked.length}
            onDelete={() => setDelAsk(true)}
            onFill={() => void fillClip()}
            clipMsg={clipMsg}
          />
        </>
      )}
      <OcrAlerts
        editErr={editErr}
        clearEditErr={() => setEditErr(null)}
        needLang={needLang}
        impMsg={impMsg}
        clearImpMsg={() => setImpMsg(null)}
      />
      <OcrFoot pg={pg} />
      <ExportDialog
        open={expOpen}
        onClose={() => setExpOpen(false)}
        rows={rows}
        canvas={canvas}
        base={expBase}
        source={path}
      />
      <OcrEditAsk pg={pg} />
      <InspectDialog open={insp != null} index={insp ?? 0} onClose={() => setInsp(null)} />
      <VobColorDialog
        open={vob}
        onClose={() => setVob(false)}
        path={path}
        ff={ff}
        n={rows[Math.min(sel, rows.length - 1)]?.item.n ?? 1}
        onApplied={reload}
      />
      <OcrDialogs dlg={dlg} setDlg={setDlg} ask={ask} setAsk={setAsk} rows={rows} imgs={imgs} need={need} sel={sel} />
    </section>
  );
}
