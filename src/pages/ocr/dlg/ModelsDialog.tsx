/* หน้าต่างตัวอ่านและชุดภาษาของหน้า OCR (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp, ocrApi, type OcrDbList, type OcrTessLang, type TessEdition } from "../../../lib/api";
import { cancelPaddleLang, downloadPaddleLang, loadPaddleLangs, usePaddleLangs } from "../../../lib/paddleLangs";
import { EDITIONS, tessName, V5_TH } from "./langNames";
import { IbTick, IcClose } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import Dropdown from "../../../components/Dropdown";
import { CardIcon, Phr } from "../../../components/ui";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "./dlgSize";
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";

type ModelsDialogProps = { open: boolean; onClose: () => void };
/** รายชื่อโมเดล ชุดภาษา ฐานตัวอักษร และงานโหลดเพิ่ม */
function useModels({ open, onClose }: ModelsDialogProps) {
  const [models, setModels] = useState<string[]>([]);
  const [tess, setTess] = useState<OcrTessLang[]>([]);
  const [dbs, setDbs] = useState<OcrDbList | null>(null);
  const [dl, setDl] = useState<{ code: string; pct: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [want, setWant] = useState<TessEdition>("best");
  const plang = usePaddleLangs();
  const [ppick, setPpick] = useState("");
  const load = () => {
    ocrApi.paddleModels().then(setModels, () => {});
    ocrApi.tessLangs().then(setTess, () => {});
    ocrApi.dbs().then(setDbs, () => {});
    void loadPaddleLangs();
  };
  useEffect(() => {
    if (open) load();
  }, [open]);
  // โหลดโมเดลภาษาเสร็จแล้วอ่านรายชื่อโมเดลใหม่ ให้แถว PP-OCRv5 นับภาษาที่โหลดด้วย
  useEffect(() => {
    if (open && !plang.dl) ocrApi.paddleModels().then(setModels, () => {});
  }, [plang.dl, open]);
  const pmore = plang.langs.filter((l) => !l.have);
  useEffect(() => {
    if (!inApp) return;
    const un = listen<{ code: string; percent: number }>("ocr-tess-progress", (e) =>
      setDl({ code: e.payload.code, pct: e.payload.percent }),
    );
    return () => {
      void un.then((f) => f());
    };
  }, []);
  const get = async (code: string, edition: TessEdition) => {
    setErr(null);
    setDl({ code, pct: 0 });
    try {
      await ocrApi.tessDownload(code, edition);
      setPick("");
      load();
    } catch (e) {
      setErr(String(e));
    }
    setDl(null);
  };
  const v6 = ["tiny", "small", "medium"].filter((z) => models.includes(`PP-OCRv6_${z}_rec`));
  const v5 = models
    .filter((m) => m.endsWith("_PP-OCRv5_mobile_rec"))
    .map((m) => V5_TH[m.replace("_PP-OCRv5_mobile_rec", "")] ?? m);
  const ori = models.some((m) => m.includes("textline_ori")),
    det = models.some((m) => m.endsWith("_det"));
  const have = tess.filter((l) => l.have),
    more = tess.filter((l) => l.packs.length);
  const ok = (
    <span className="ocr-ok">
      <IbTick size={13} />
      มีแล้ว
    </span>
  );
  const row = (k: string, name: string, note: string, end: React.ReactNode = ok) => (
    <div key={k} className="ocr-mrow">
      <span>{name}</span>
      <span className="small">{note}</span>
      {end}
    </div>
  );
  return {
    open,
    onClose,
    err,
    row,
    v6,
    v5,
    ok,
    ppick,
    setPpick,
    pmore,
    plang,
    det,
    ori,
    have,
    pick,
    setPick,
    want,
    setWant,
    more,
    dl,
    get,
    dbs,
  };
}
export type ModelsDialogPg = ReturnType<typeof useModels>;

/** การ์ด PaddleOCR กับแถวโหลดภาษาเพิ่ม */
function PaddleCard({ pg }: { pg: ModelsDialogPg }) {
  const { row, v6, v5, ok, ppick, setPpick, pmore, plang, det, ori } = pg;
  return (
    <div className="ocr-mcard">
      <div className="ocr-mhead">
        <b>
          PaddleOCR
          <InfoTip title="PaddleOCR" tip={PADDLE_TIP} />
        </b>
        <span className="small">ตัวรัน ONNX Runtime แนบมากับโปรแกรม</span>
      </div>
      {row("v6", "PP-OCRv6 อังกฤษ ญี่ปุ่น จีน", v6.join(" "))}
      {/* ชื่อภาษาอยู่ในแถวเดียวกับจำนวน แถวโหลดเพิ่มข้างล่างจะได้ไม่ดันการ์ดอื่นจนหน้าต่างต้องเลื่อน (BUGS ข้อ 152) · มีเกินสี่ภาษาบอกจำนวน ชี้ดูชื่อ */}
      <div className="ocr-mrow" title={`ภาษาที่มี ${v5.join(" ")}`} data-paddle-v5={v5.join(" ")}>
        <span>PP-OCRv5 ภาษาอื่น</span>
        <span className="small">{v5.length <= 4 ? v5.join(" ") : `${v5.length} ภาษา`}</span>
        {ok}
      </div>
      {/* ภาษาที่ไม่ได้แนบมา กดโหลดเพิ่ม (BUGS ข้อ 152) */}
      <div className="ocr-mrow ocr-mdl" data-paddle-dl>
        <Dropdown
          label="โมเดลภาษาที่โหลดเพิ่มได้"
          value={ppick}
          onChange={setPpick}
          stretch
          display={(o) => o?.label ?? (pmore.length ? `เลือกจาก ${pmore.length} ภาษา` : "โหลดครบทุกภาษาแล้ว")}
          options={pmore.map((l) => ({ value: l.code, label: `${l.name} ${l.mb} MB` }))}
        />
        <span className="small">{plang.dl ? `${Math.round(plang.dl.pct)}%` : ""}</span>
        {plang.dl ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancelPaddleLang} data-paddle-cancel>
            หยุดโหลด
          </button>
        ) : (
          <button
            type="button"
            className={"btn btn-sm " + (ppick ? "btn-ghost" : "btn-wait")}
            aria-disabled={!ppick || undefined}
            title={ppick ? "โหลดจาก Hugging Face ของ PaddlePaddle แล้วตรวจค่า SHA-256" : "เลือกภาษาก่อน"}
            onClick={() => {
              if (ppick) {
                const c = ppick;
                setPpick("");
                void downloadPaddleLang(c);
              }
            }}
            data-paddle-get
          >
            โหลด
          </button>
        )}
      </div>
      {plang.err && (
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div>
            <b>โหลดโมเดลภาษาไม่สำเร็จ</b>
            <Phr>{plang.err}</Phr>
          </div>
        </div>
      )}
      {row("det", "ตัวหาบรรทัดของซับแนวตั้ง", "", det ? ok : <span />)}
      {row("ori", "ตัวหมุนบรรทัดที่กลับหัว", "", ori ? ok : <span />)}
    </div>
  );
}

/** การ์ด Tesseract กับแถวโหลดชุดภาษาเพิ่ม เลือกภาษาแล้วเลือกรุ่น (BUGS ข้อ 1528) */
function TessCard({ pg }: { pg: ModelsDialogPg }) {
  const { have, row, pick, setPick, want, setWant, more, dl, get } = pg;
  const lang = more.find((l) => l.code === pick);
  const packs = lang?.packs ?? [];
  // บางภาษาไม่มีรุ่นที่เลือกค้างไว้ ใช้รุ่นแรกที่มี
  const edition = packs.some((p) => p.edition === want) ? want : (packs[0]?.edition ?? want);
  const why = lang ? (lang.edition === edition ? "มีรุ่นนี้ในเครื่องแล้ว" : "") : "เลือกภาษาก่อน";
  const editions: { edition: TessEdition; size?: number }[] = lang
    ? packs
    : [{ edition: "best" }, { edition: "standard" }, { edition: "fast" }];
  return (
    <div className="ocr-mcard">
      <div className="ocr-mhead">
        <b>
          Tesseract 5.5.3
          <InfoTip title="ชุดภาษาของ Tesseract" tip={TESS_TIP} />
        </b>
        <span className="small">ชุดภาษาที่มีในเครื่อง</span>
      </div>
      {have.map((l) => {
        const from = l.have === "bundled" ? "แนบมา" : "โหลดแล้ว";
        return row(l.code, `${tessName(l)} ${l.code}`, l.edition ? `${from} ${EDITIONS[l.edition].row}` : from);
      })}
      <div className="ocr-mrow ocr-mdl ocr-mwide" data-tess-lang>
        <Dropdown
          label="ชุดภาษาที่โหลดเพิ่มได้"
          value={pick}
          onChange={setPick}
          search
          stretch
          hint="พิมพ์ชื่อภาษา"
          display={(o) => o?.label ?? `เลือกจาก ${more.length} ภาษา`}
          options={more.map((l) => ({
            value: l.code,
            label: `${tessName(l)} ${l.code}`,
            note: l.have ? "มีแล้ว" : undefined,
          }))}
        />
      </div>
      <div className="ocr-mrow ocr-mdl ocr-mnext" data-tess-edition>
        <Dropdown
          label="รุ่นของชุดภาษา"
          value={edition}
          onChange={setWant}
          stretch
          options={editions.map((p) => ({
            value: p.edition,
            label: EDITIONS[p.edition].pick + (p.size ? ` ${(p.size / 1048576).toFixed(1)} MB` : ""),
            note: lang?.edition === p.edition ? "มีแล้ว" : undefined,
          }))}
        />
        <span className="small">{dl ? `${Math.round(dl.pct)}%` : ""}</span>
        {dl ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void ocrApi.tessCancel()}
            data-tess-cancel
          >
            หยุดโหลด
          </button>
        ) : (
          <button
            type="button"
            className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!why || undefined}
            title={why || `โหลดชุดภาษา ${pick} ${EDITIONS[edition].row} จาก GitHub ของ Tesseract`}
            onClick={() => {
              if (!why) void get(pick, edition);
            }}
            data-tess-get
          >
            โหลด
          </button>
        )}
      </div>
    </div>
  );
}

export function ModelsDialog(props: ModelsDialogProps) {
  const pg = useModels(props);
  const { open, onClose, err, row, dbs } = pg;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title="ตัวอ่านและชุดภาษา"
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
      <div className="ocr-dlg ocr-models" data-ocr-models-dlg>
        <div className="small">
          <Phr>ทุกตัวทำงานในเครื่อง โมเดลกับชุดภาษาหลักแนบมากับโปรแกรมแล้ว ปุ่มโหลดออกเน็ตเฉพาะตอนกด</Phr>
        </div>
        {err && (
          <div className="stat bad">
            <CardIcon kind="bad" />
            <div>
              <b>โหลดชุดภาษาไม่สำเร็จ</b>
              <Phr>{err}</Phr>
            </div>
          </div>
        )}
        <div className="ocr-mgrid">
          <div className="ocr-mcol">
            <PaddleCard pg={pg} />
            <div className="ocr-mcard">
              <div className="ocr-mhead">
                <b>nOCR และ Binary OCR</b>
                <span className="small">ฐานตัวอักษรจาก Subtitle Edit และฐานที่สอนเอง</span>
              </div>
              {row("n", "ฐาน nOCR", `${dbs?.nocr.length ?? 0} ฐาน`)}
              <div className="small ocr-mlist">{(dbs?.nocr ?? []).map((d) => `${d}.nocr`).join(" ")}</div>
              {row("b", "ฐาน Binary OCR", `${dbs?.binary.length ?? 0} ฐาน`)}
              <div className="small ocr-mlist">{(dbs?.binary ?? []).map((d) => `${d}.db`).join(" ")}</div>
            </div>
          </div>
          <div className="ocr-mcol">
            <TessCard pg={pg} />
            <div className="ocr-mcard">
              <div className="ocr-mhead">
                <b>ตัวสอนเองของ Medikammer</b>
                <span className="small">ฐานที่สอนหรือฝึกจากฟอนต์</span>
              </div>
              {dbs?.own.length
                ? dbs.own.map((d) => row(d, `${d}.nocr`, ""))
                : row("none", "ยังไม่มีฐาน", "สอนจากหน้าต่างสอนตัวอักษร", <span />)}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

const PADDLE_TIP: Tip = tip("OcrDialogs.PADDLE_TIP");
const TESS_TIP: Tip = tip("OcrDialogs.TESS_TIP");
