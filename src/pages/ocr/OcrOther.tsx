/* ส่วนของหน้า OCR ที่ทำงานแยกตัว แยกจาก OcrPage.tsx ตอนก้อนหลักยาวเกิน 200 บรรทัด (BUGS ข้อ 290 กฎแบ่งไฟล์ข้อ 173) เนื้อโค้ดยกมาทั้งก้อน
   ① ตัวคุมงานมีซับอื่นอ่านอยู่หรืออ่านค้าง ถามก่อนเปิดซับนี้ ② กล่องเตือนข้อผิดพลาดชุดล่างของหน้า */
import { useEffect, useRef, useState } from "react";
import { useOnChange } from "../../lib/useOnChange";
import { CardIcon, Phr } from "../../components/ui";
import { getOcrJob, openSource, stopOcr, clearWordErr, useOcrJob } from "../../lib/ocrJob";
import { cancelPaddleLang, clearPaddleErr, downloadPaddleLang, usePaddleLangs } from "../../lib/paddleLangs";
import { baseName } from "./ocrFrame";
import { ocrApi, type OcrDbList, type OcrTessLang } from "../../lib/api";

/** ฐานตัวอักษรกับชุดภาษาของ Tesseract ที่มีในเครื่อง โหลดใหม่ทุกครั้งที่หน้าต่างย่อยเปลี่ยน (เพิ่มหรือลบฐานในหน้าต่างแล้วรายการตาม) */
/* รายการล่าสุดที่ได้ จำไว้นอกหน้า (BUGS ข้อ 346.1 ⑨) · เดิมหน้า OCR ถูกสร้างใหม่ทุกครั้งที่สลับจากหน้าดูซับ แถวเลือกตัวอ่านเริ่มว่าง
   รอฝั่ง Rust ไล่ไฟล์ฐานตัวอักษรกับชุดภาษาใหม่ ตอนนี้ขึ้นรายการเดิมทันที แล้วอ่านใหม่เฉพาะตอนหน้าต่างย่อยเปลี่ยน (เพิ่มหรือลบฐาน) */
let dbsKeep: OcrDbList | null = null;
let tessKeep: OcrTessLang[] = [];
let dbsAsked = false;
export function useOcrDbs(dlg: unknown) {
  const [dbs, setDbs] = useState<OcrDbList | null>(dbsKeep);
  const [tess, setTess] = useState<OcrTessLang[]>(tessKeep);
  // ครั้งแรกของโปรแกรมอ่านทันที · หลังจากนั้นอ่านใหม่เมื่อหน้าต่างย่อยปิดลง (เพิ่มหรือลบฐานในหน้าต่างแล้ว) ไม่อ่านซ้ำแค่เพราะหน้าถูกสร้างใหม่
  // เดิมนับว่ารอบที่สองของ effect คือหน้าต่างย่อยเปลี่ยน แต่รุ่นพัฒนามี StrictMode รัน effect สองรอบตอนสร้างหน้า กลับหน้า OCR จึงถาม ocr_dbs ocr_tess_langs ใหม่
  // (ตัวนับคำสั่งจริงเจอ BUGS ข้อ 361.3 · ตัวนับเดิมนับไม่ได้ ข้อตรวจนี้เคยผ่านแบบโกหก)
  const wasOpen = useRef(false);
  useEffect(() => {
    const open = !!dlg,
      closedNow = wasOpen.current && !open;
    wasOpen.current = open;
    if (dbsAsked && !closedNow) return;
    dbsAsked = true;
    ocrApi.dbs().then(
      (v) => {
        dbsKeep = v;
        setDbs(v);
      },
      () => {},
    );
    ocrApi.tessLangs().then(
      (v) => {
        tessKeep = v;
        setTess(v);
      },
      () => {},
    );
  }, [dlg]);
  return { dbs, tess };
}

export type OcrOther = { name: string; done: number; total: number; running: boolean };

/** ตัวคุมงานถืออะไรอยู่ · same ซับนี้อยู่แล้ว · free เปิดได้เลย · นอกนั้นคือซับอื่นที่อ่านอยู่หรืออ่านค้าง */
function heldBy(path: string, ff: number): OcrOther | "same" | "free" {
  const j = getOcrJob();
  if (j.path === path && j.ff === ff) return "same";
  const done = j.rows.filter((r) => r.state === "done").length;
  if (!j.running && !done) return "free";
  return { name: baseName(j.path ?? ""), done, total: j.rows.length, running: j.running };
}
/** blank หน้า OCR แบบเปล่า ไม่เปิดซับเข้าตัวคุมงาน */
export function useOcrOther(path: string, ff: number, blank: boolean) {
  // เปิดซับรูปนี้ในตัวคุมงาน · กลับมาที่หน้าเดิม งานเดิมยังอยู่
  // ตัวคุมงานเก็บได้ทีละซับ · ซับอื่นยังอ่านอยู่หรืออ่านไว้แล้ว ไม่เปิดทับเงียบ ๆ ถามก่อน (ผู้ช่วยตรวจทาน U1 U4 · เดิมเปลี่ยนแทร็กแล้วผลที่อ่านกับที่แก้หายทันที และระหว่างอ่านอยู่หน้าค้างเป็นโครงจาง)
  const [other, setOther] = useState<OcrOther | null>(null);
  useOnChange([path, ff, blank], () => {
    const held = blank ? "same" : heldBy(path, ff);
    setOther(typeof held === "string" ? null : held);
  });
  useEffect(() => {
    if (!blank && heldBy(path, ff) === "free") void openSource(path, ff);
  }, [path, ff, blank]);
  const openHere = async () => {
    if (getOcrJob().running) {
      stopOcr();
      for (let k = 0; k < 100 && getOcrJob().running; k++) await new Promise((r) => setTimeout(r, 100));
    }
    if (getOcrJob().running) return;
    setOther(null);
    void openSource(path, ff);
  };
  return { other, openHere };
}

export function OcrOtherCard({ other, onOpen }: { other: OcrOther; onOpen: () => void }) {
  return (
    <section className="card ocr-page" data-ocr-page>
      <div className="stat warn" data-ocr-other>
        <CardIcon kind="warn" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{other.running ? `กำลังอ่าน ${other.name} อยู่` : `ผล OCR ของ ${other.name} ยังค้างอยู่`}</b>
          <Phr>{`${other.running ? "อ่านไปแล้ว" : "อ่านแล้ว"} ${other.done.toLocaleString("en-US")} จาก ${other.total.toLocaleString("en-US")} ภาพ  ตัวคุมงานเก็บผลได้ทีละซับ เปิดซับนี้แล้วผลเดิมจะหาย ถ้ายังไม่ได้ส่งออก ให้เลือกแทร็กเดิมแล้วส่งออกก่อน`}</Phr>
          <div className="minirow">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpen} data-ocr-other-open>
              {other.running ? "หยุดอ่านแล้วเปิดซับนี้" : "เปิดซับนี้ ทิ้งผลเดิม"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

type Lang = { code: string; name: string; mb: number };
export function OcrAlerts({
  editErr,
  clearEditErr,
  needLang,
  impMsg,
  clearImpMsg,
}: {
  editErr: string | null;
  clearEditErr: () => void;
  needLang: Lang | null;
  impMsg: string | null;
  clearImpMsg: () => void;
}) {
  const plang = usePaddleLangs();
  const job = useOcrJob();
  return (
    <>
      {editErr && (
        <div className="stat bad" data-ocr-edit-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>ส่งไปหน้าแก้ซับไม่ได้</b>
            <Phr>{editErr}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearEditErr}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
      {needLang && (
        <div className="stat warn" data-ocr-need-lang>
          <CardIcon kind="warn" />
          <div style={{ flex: 1 }}>
            <b>{`โมเดลภาษา${needLang.name}ยังไม่ได้โหลด`}</b>
            <Phr>{`ภาษานี้ไม่ได้แนบมากับตัวติดตั้ง ต้องโหลดก่อนอ่าน ขนาดราว ${needLang.mb} MB และโหลดครั้งเดียวใช้ได้ตลอด`}</Phr>
            <div className="minirow">
              {plang.dl?.code === needLang.code ? (
                <>
                  <span className="small" data-ocr-need-pct>{`กำลังโหลด ${Math.round(plang.dl.pct)}%`}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={cancelPaddleLang}>
                    หยุดโหลด
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={"btn btn-sm " + (plang.dl ? "btn-wait" : "btn-main")}
                  aria-disabled={!!plang.dl || undefined}
                  title={plang.dl ? "กำลังโหลดภาษาอื่นอยู่ รอให้เสร็จก่อน" : undefined}
                  onClick={() => {
                    if (!plang.dl) void downloadPaddleLang(needLang.code);
                  }}
                  data-ocr-need-get
                >{`โหลดโมเดลภาษา${needLang.name}`}</button>
              )}
            </div>
          </div>
        </div>
      )}
      {plang.err && (
        <div className="stat bad" data-ocr-lang-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>โหลดโมเดลภาษาไม่สำเร็จ</b>
            <Phr>{plang.err}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearPaddleErr}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
      {job.wordErr && (
        <div className="stat bad" data-ocr-word-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>บันทึกรายการคำไม่ได้</b>
            <Phr>{job.wordErr}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearWordErr}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
      {impMsg && (
        <div className="stat bad" data-ocr-import-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>นำข้อความจากไฟล์ซับไม่ได้</b>
            <Phr>{impMsg}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearImpMsg}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
