/* หน้าต่างแต่งภาพก่อนอ่านของหน้า OCR (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import { type OcrRow, setOcrCfg, useOcrJob } from "../../../lib/ocrJob";
import { ocrApi, type OcrPrep, type SubImg } from "../../../lib/api";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "./dlgSize";
import { IbBack, IbNext, IbTick, IcClose, IcRefresh } from "../../../components/icons";
import { Phr, Switch } from "../../../components/ui";
import InfoTip from "../../../components/InfoTip";
import { LineImg, ScreenImg } from "../images";

const PREP_TIP: Tip = tip("OcrDialogs.PREP_TIP");

/* ---------- แต่งภาพก่อนอ่าน ---------- */
export function PrepDialog({
  open,
  onClose,
  rows,
  imgs,
  need,
  sel,
}: {
  open: boolean;
  onClose: () => void;
  rows: OcrRow[];
  imgs: Map<number, SubImg>;
  need: (n: number) => void;
  sel: number;
}) {
  const { cfg, running } = useOcrJob();
  const [p, setP] = useState<OcrPrep>(cfg.prep);
  const [pi, setPi] = useState(sel);
  const [prev, setPrev] = useState<string | null>(null);
  useOnChange([open], () => {
    if (!open) return;
    setP(cfg.prep);
    setPi(sel);
  });
  useEffect(() => {
    if (!open || !rows[pi]) return;
    need(rows[pi].item.n);
    let live = true;
    ocrApi.prepPreview(pi, p).then(
      (u) => {
        if (live) setPrev(u);
      },
      () => {
        if (live) setPrev(null);
      },
    );
    return () => {
      live = false;
    };
  }, [open, pi, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const sw: [keyof OcrPrep, string][] = [
    ["cropTransparent", "ครอปส่วนใส"],
    ["invert", "กลับสีเป็นตัวดำพื้นขาว"],
    ["removeBorders", "ลบขอบ"],
    ["toOneColor", "ทำเป็นสีเดียว"],
    ["binarize", "ทำเป็นขาวดำ"],
  ];
  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, parseInt(v, 10) || 0));
  const r = rows[pi];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title="แต่งภาพก่อนอ่าน"
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              setP({
                cropTransparent: false,
                invert: false,
                binarize: false,
                removeBorders: false,
                borderSize: 2,
                toOneColor: false,
                oneColorThreshold: 128,
                upscaleTo: 0,
              })
            }
            title="กลับเป็นไม่แต่งภาพ"
          >
            <IcRefresh size={15} />
            ค่าตั้งต้น
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <IcClose size={15} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (running ? "btn-wait" : "btn-main")}
            aria-disabled={running || undefined}
            title={running ? "หยุดอ่านก่อนจึงจะเปลี่ยนได้" : "ใช้ค่านี้กับภาพที่อ่านต่อจากนี้"}
            onClick={() => {
              if (running) return;
              setOcrCfg({ prep: p });
              onClose();
            }}
            data-prep-apply
          >
            <IbTick size={15} />
            ใช้ค่านี้
          </button>
        </>
      }
    >
      <div className="ocr-dlg ocr-prep" data-ocr-prep-dlg>
        <div className="ocr-prepl">
          <div className="small">
            <Phr>แต่งภาพก่อนส่งให้ตัวอ่าน ภาพต้นฉบับไม่ถูกแก้</Phr> <InfoTip title="แต่งภาพก่อนอ่าน" tip={PREP_TIP} />
          </div>
          {sw.map(([k, l]) => (
            <div key={k} className="icv-row">
              <Switch on={!!p[k]} onChange={(v) => setP({ ...p, [k]: v })} label={l} />
              <span>{l}</span>
            </div>
          ))}
          <div className="icv-row">
            <span className="icv-lbl">ความหนาขอบ</span>
            <input
              className="inp"
              style={{ width: 60 }}
              value={p.borderSize}
              inputMode="numeric"
              onChange={(e) => setP({ ...p, borderSize: num(e.target.value, 1, 20) })}
            />
            <span className="small">จุด</span>
          </div>
          <div className="icv-row">
            <span className="icv-lbl">เกณฑ์ความมืด</span>
            <input
              className="inp"
              style={{ width: 60 }}
              value={p.oneColorThreshold}
              inputMode="numeric"
              onChange={(e) => setP({ ...p, oneColorThreshold: num(e.target.value, 0, 255) })}
            />
            <span className="small">0 ถึง 255 ใช้กับสีเดียว</span>
          </div>
          <div className="icv-row">
            <span className="icv-lbl">ขยายภาพจนสูง</span>
            <input
              className="inp"
              style={{ width: 60 }}
              value={p.upscaleTo}
              inputMode="numeric"
              onChange={(e) => setP({ ...p, upscaleTo: num(e.target.value, 0, 200) })}
            />
            <span className="small">จุดต่อบรรทัด ใส่ 0 คือไม่ขยาย</span>
          </div>
        </div>
        <div className="ocr-prepr">
          <div className="icv-pick">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setPi(Math.max(0, pi - 1))}
              title="ภาพก่อนหน้า"
              aria-label="ภาพก่อนหน้า"
            >
              <IbBack size={14} />
            </button>
            <span className="small">{`ภาพตัวอย่างที่ ${r?.item.n ?? ""} จาก ${rows.length.toLocaleString("en-US")}`}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setPi(Math.min(rows.length - 1, pi + 1))}
              title="ภาพถัดไป"
              aria-label="ภาพถัดไป"
            >
              <IbNext size={14} />
            </button>
          </div>
          <figure className="icv-fig">
            <figcaption>ภาพบนจอ</figcaption>
            <ScreenImg img={r ? imgs.get(r.item.n) : undefined} n={r?.item.n ?? 0} />
          </figure>
          <figure className="icv-fig">
            <figcaption>ภาพต้นฉบับ</figcaption>
            <LineImg img={r ? imgs.get(r.item.n) : undefined} n={r?.item.n ?? 0} />
          </figure>
          <figure className="icv-fig">
            <figcaption>ภาพที่ส่งให้ตัวอ่าน</figcaption>
            {prev ? (
              <div className="ocr-line" data-prep-preview>
                <img src={prev} alt="ภาพที่แต่งแล้ว" />
              </div>
            ) : (
              <div className="ocr-line" style={{ height: 46 }} aria-busy="true" />
            )}
          </figure>
        </div>
      </div>
    </Dialog>
  );
}
