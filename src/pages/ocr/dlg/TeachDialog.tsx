/* หน้าต่างสอนตัวอักษรของหน้า OCR (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useRef, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { answerTeach, useOcrJob } from "../../../lib/ocrJob";
import { ocrApi, type OcrTaught } from "../../../lib/api";
import ThaiInput from "../../../components/ThaiInput";
import { Keep, Phr, Switch } from "../../../components/ui";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "./dlgSize";
import { IbNext, IbStop, IbTick, IcClock } from "../../../components/icons";
import { HistoryDialog } from "./HistoryDialog";

/** ค่ากับงานของหน้าต่างสอนตัวอักษร ไม่มีตัวให้สอนได้ null */
function useTeach() {
  const { teach: req, cfg, rows } = useOcrJob();
  const [text, setText] = useState("");
  const [italic, setItalic] = useState(false);
  const [expand, setExpand] = useState(0);
  const [hist, setHist] = useState<OcrTaught[]>([]);
  const [histPick, setHistPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useOnChange([req], () => {
    if (!req) return;
    setText(req.guess);
    setItalic(false);
    setExpand(0);
    setBusy(false);
  });
  useEffect(() => {
    if (!req) return;
    ocrApi.history().then(setHist, () => {});
    setTimeout(() => input.current?.select(), 0);
  }, [req]);
  const img = useMemo(() => req?.image ?? "", [req]);
  if (!req) return null;
  const sel = req.boxes
    .slice(req.letter, req.letter + expand + 1)
    .filter((b): b is [number, number, number, number] => !!b);
  const x0 = Math.min(...sel.map((b) => b[0])),
    y0 = Math.min(...sel.map((b) => b[1]));
  const x1 = Math.max(...sel.map((b) => b[0] + b[2])),
    y1 = Math.max(...sel.map((b) => b[1] + b[3]));
  // ภาพทั้งบรรทัดย่อให้พอดีกว้างหน้าต่าง ภาพเล็กขยายได้ถึงสามเท่า
  const k = Math.min(3, 820 / Math.max(1, req.width), 150 / Math.max(1, req.height));
  const zc = Math.min(130 / Math.max(1, x1 - x0), 130 / Math.max(1, y1 - y0));
  const nth = req.boxes.slice(0, req.letter + 1).filter(Boolean).length,
    all = req.boxes.filter(Boolean).length;
  const row = rows[req.index];
  const send = (a: Parameters<typeof answerTeach>[0]) => {
    if (busy) return;
    setBusy(true);
    answerTeach(a);
  };
  const learn = () => send({ kind: "learn", text, italic, expand });
  return {
    send,
    row,
    req,
    nth,
    all,
    text,
    expand,
    learn,
    k,
    img,
    x0,
    x1,
    y0,
    y1,
    zc,
    input,
    setText,
    italic,
    setItalic,
    setExpand,
    cfg,
    hist,
    setHistPick,
    rows,
    histPick,
    setHist,
  };
}
export type TeachDialogPg = NonNullable<ReturnType<typeof useTeach>>;

/** ตัวที่เลือกขยายใหญ่ ช่องพิมพ์ ตัวเอียง และปุ่มหดขยายกรอบ */
function TeachForm({ pg }: { pg: TeachDialogPg }) {
  const { x1, x0, zc, y1, y0, img, req, input, text, setText, learn, italic, setItalic, expand, setExpand, cfg, row } =
    pg;
  return (
    <div className="ocr-teachrow">
      <div className="ocr-teachchar">
        <div className="ocr-crop" style={{ width: (x1 - x0) * zc, height: (y1 - y0) * zc }}>
          <img
            src={img}
            alt="ตัวที่เลือก"
            draggable={false}
            style={{ width: req.width * zc, marginLeft: -x0 * zc, marginTop: -y0 * zc }}
          />
        </div>
      </div>
      <div className="ocr-teachf">
        <div className="icv-row">
          <span className="icv-lbl">ตัวนี้คือ</span>
          <ThaiInput
            inputRef={input}
            style={{ width: 110 }}
            fontSize={18}
            value={text}
            onChange={setText}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                learn();
              }
            }}
            label="ตัวอักษรของรูปนี้"
            inputProps={{ "data-select-all": "", "data-teach-text": "" }}
          />
          <span className="small">{req.guess ? `ตัวในฐานที่ใกล้ที่สุดคือ ${req.guess}` : "ฐานยังไม่มีตัวที่ใกล้เคียง"}</span>
        </div>
        <div className="icv-row">
          <span className="icv-lbl">ตัวเอียง</span>
          <Switch on={italic} onChange={setItalic} label="ตัวเอียง" />
        </div>
        <div className="icv-row">
          <span className="icv-lbl">กรอบตัวอักษร</span>
          <span className="small">{expand ? `รวม ${expand + 1} ชิ้น` : "ชิ้นเดียว"}</span>
          <button
            type="button"
            className={"btn btn-sm " + (expand > 0 ? "btn-ghost" : "btn-wait")}
            aria-disabled={expand <= 0 || undefined}
            title={expand > 0 ? "เอาชิ้นสุดท้ายออกจากกรอบ" : "กรอบเหลือชิ้นเดียวแล้ว"}
            onClick={() => setExpand((e) => Math.max(0, e - 1))}
            data-teach-shrink
          >
            หดกรอบ
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (expand < req.expandMax ? "btn-ghost" : "btn-wait")}
            aria-disabled={expand >= req.expandMax || undefined}
            title={expand < req.expandMax ? "รวมชิ้นถัดไปเข้ากรอบ" : "ไม่มีชิ้นที่ติดกันให้รวมแล้ว"}
            onClick={() => setExpand((e) => Math.min(req.expandMax, e + 1))}
            data-teach-expand
          >
            ขยายกรอบ
          </button>
        </div>
        <div className="icv-row">
          <span className="icv-lbl">ฐานตัวอักษร</span>
          <span className="small">{`${req.db} เส้นที่ใช้เทียบ ${cfg.lines} เส้นต่อตัว`}</span>
        </div>
        {row?.text && (
          <div className="icv-row">
            <span className="icv-lbl">อ่านได้ก่อนหน้า</span>
            <span className="small">{row.text.replace(/\n/g, " ")}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** ตัวที่สอนไปแล้วในรอบนี้ กดเพื่อแก้หรือลบ */
function TeachHist({ pg }: { pg: TeachDialogPg }) {
  const { hist, setHistPick, rows } = pg;
  return (
    <div className="ocr-fill">
      <div className="icv-head">
        ตัวที่สอนในรอบนี้
        <span className="small" style={{ fontWeight: 400 }}>
          {hist.length ? `${hist.length} ตัว` : "ยังไม่ได้สอน"}
        </span>
      </div>
      <div className="ocr-learned">
        {hist
          .map((h, i) => ({ h, i }))
          .slice(-40)
          .reverse()
          .map(({ h, i }) => (
            <button
              key={i}
              type="button"
              className="ocr-lch"
              onClick={() => setHistPick(i)}
              title="แก้หรือลบตัวที่สอนนี้"
              data-teach-hist={i}
            >
              {h.png && <img className="ocr-gv ocr-gvimg ocr-histimg" src={h.png} alt={`ภาพของ ${h.text}`} />}
              <b>{h.text || "ไม่ใช่ตัวอักษร"}</b>
              <span className="small">{`ภาพ ${rows[h.index]?.item.n ?? h.index + 1}${h.italic ? " ตัวเอียง" : ""}`}</span>
            </button>
          ))}
      </div>
    </div>
  );
}

/* ---------- สอนตัวอักษร ---------- */
export function TeachDialog() {
  const pg = useTeach();
  if (!pg) return null;
  const { send, row, req, nth, all, text, expand, learn, k, img, x0, x1, y0, y1, setHistPick, histPick, setHist } = pg;
  return (
    <Dialog
      open
      onClose={() => send({ kind: "stop" })}
      kind="work"
      width={DLG_W}
      height={DLG_H}
      title={`สอนตัวอักษร ภาพที่ ${row?.item.n ?? req.index + 1} ตัวที่ ${nth} จาก ${all} ฐาน ${req.db}`}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => send({ kind: "stop" })} data-teach-stop>
            <IbStop size={15} />
            หยุดอ่าน
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => send({ kind: "skip" })}
            title="ใส่ * แทนตัวนี้ แล้วอ่านต่อ ไม่จำลงฐาน"
            data-teach-skip
          >
            <IbNext size={15} />
            ข้าม ใส่ *
          </button>
          <button
            type="button"
            className={"btn " + (text ? "btn-ghost" : "btn-wait")}
            aria-disabled={!text || undefined}
            title={text ? "ใช้ข้อความนี้กับตัวนี้ครั้งเดียว ไม่จำลงฐาน" : "พิมพ์ว่าตัวนี้คือตัวอะไรก่อน"}
            onClick={() => {
              if (text) send({ kind: "once", text, expand });
            }}
            data-teach-once
          >
            <IcClock size={15} />
            ใช้ครั้งเดียว
          </button>
          <button
            type="button"
            className="btn btn-main"
            onClick={learn}
            title={text ? `จำรูปร่างนี้เป็น ${text} ลงฐาน ${req.db}` : "จำว่ารูปร่างนี้ไม่ใช่ตัวอักษร ตอนอ่านจะข้ามไป"}
            data-teach-learn
          >
            <IbTick size={15} />
            <Keep all={["จำตัวนี้แล้วอ่านต่อ", "จำว่าไม่ใช่ตัวอักษร"]}>{text ? "จำตัวนี้แล้วอ่านต่อ" : "จำว่าไม่ใช่ตัวอักษร"}</Keep>
          </button>
        </>
      }
    >
      <div className="ocr-dlg" data-ocr-teach-dlg>
        <div className="small">
          <Phr>
            ตัวอ่านไม่รู้จักตัวในกรอบ พิมพ์ว่าเป็นตัวอะไร โปรแกรมจะจำรูปร่างนี้ไว้ แล้วอ่านเองครั้งต่อไป ตัวที่แยกเป็นหลายชิ้น เช่นเครื่องหมายคำพูด
            กดขยายกรอบให้คลุมทุกชิ้น
          </Phr>
        </div>
        <div className="ocr-teachimg" style={{ width: req.width * k + 16 }}>
          <img
            src={img}
            alt="ภาพที่ตัวอ่านเห็น"
            draggable={false}
            style={{ width: req.width * k, height: req.height * k, imageRendering: "pixelated" }}
          />
          {req.boxes.map(
            (b, n) =>
              b &&
              n !== req.letter && (
                <span
                  key={n}
                  className="ocr-pbox"
                  style={{ left: 8 + b[0] * k, top: 8 + b[1] * k, width: b[2] * k, height: b[3] * k }}
                />
              ),
          )}
          <span
            className="ocr-teachbox"
            style={{
              left: x0 * k,
              width: (x1 - x0) * k,
              top: 8 + y0 * k - 2,
              height: (y1 - y0) * k + 4,
              bottom: "auto",
            }}
          />
        </div>
        <TeachForm pg={pg} />
        <TeachHist pg={pg} />
        <HistoryDialog
          open={histPick != null}
          pick={histPick ?? undefined}
          onClose={() => {
            setHistPick(null);
            ocrApi.history().then(setHist, () => {});
          }}
        />
      </div>
    </Dialog>
  );
}
