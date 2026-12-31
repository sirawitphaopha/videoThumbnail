/* ตรวจทานแบบทีละจุดของหน้า OCR (แยกจาก OcrTable.tsx BUGS ข้อ 1194) */
import HelperText from "./HelperText";
import { useEffect } from "react";
import { type OcrRow, rowReasons, setRowOk, setRowText, useOcrJob } from "../../lib/ocrJob";
import type { OcrReason, SubImg } from "../../lib/api";
import { useFrame } from "./ocrFrame";
import { MATCH } from "./EngineRow";
import { CardIcon, Phr } from "../../components/ui";
import { FlagChips, kinds, REASON_NAME, TEACH_OFF, whyText } from "./tips";
import { ScreenImg } from "./images";
import { IbBack, IbPencil, IbSwap, IbTick } from "../../components/icons";

/* ---------- ตรวจทานแบบทีละจุด ภาพซ้าย คำขวา (⑤) ---------- */
export function ReviewOne({
  rows,
  movie,
  imgs,
  need,
  sel,
  setSel,
  onTeach,
}: {
  rows: OcrRow[];
  movie: string;
  imgs: Map<number, SubImg>;
  need: (n: number) => void;
  sel: number;
  setSel: (i: number) => void;
  onTeach: () => void;
}) {
  const flagged = rows.map((x, k) => ({ x, k })).filter(({ x }) => rowReasons(x).length);
  const at = Math.max(
    0,
    flagged.findIndex(({ k }) => k === sel),
  );
  const cur = flagged[at];
  const r = cur?.x;
  useEffect(() => {
    if (cur && cur.k !== sel) setSel(cur.k);
  }, [cur?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  // ภาพถูกล้างทั้งชุดแล้วขอใหม่ด้วย ไม่งั้นแบบตรวจทีละจุดค้างกล่องโหลดเหมือนตาราง (BUGS ข้อ 500)
  useEffect(() => {
    if (r && !imgs.has(r.item.n)) need(r.item.n);
  }, [r?.item.n, imgs]); // eslint-disable-line react-hooks/exhaustive-deps
  const frame = useFrame(movie, r, true);
  const canTeach = MATCH.includes(useOcrJob().cfg.engine);
  if (!r || !cur)
    return (
      <div className="ocr-onebody" data-ocr-one>
        <div className="stat ok">
          <CardIcon kind="ok" />
          <div>
            <b>ไม่มีจุดที่ต้องตรวจแล้ว</b>
            <Phr>ทุกบรรทัดไม่มีจุดสงสัย หรือกดว่าถูกแล้วครบ ดูทุกภาพได้จากแบบตาราง</Phr>
          </div>
        </div>
      </div>
    );
  const helper = r.line?.reasons.find((x) => x.kind === "disagree") as
    Extract<OcrReason, { kind: "disagree" }> | undefined;
  const go = (d: number) => {
    const nx = flagged[at + d];
    if (nx) setSel(nx.k);
  };
  return (
    <div className="ocr-onebody" data-ocr-one>
      <div className="ocr-onelist">
        {flagged.map(({ x, k }, n) => (
          <button key={k} type="button" className={"ocr-eitem" + (k === cur.k ? " on" : "")} onClick={() => setSel(k)}>
            <b>
              {n + 1}. ภาพ {x.item.n}
            </b>
            <span>
              {kinds(rowReasons(x))
                .map((f) => REASON_NAME[f])
                .join(" และ ")}
            </span>
          </button>
        ))}
      </div>
      <div className="ocr-onemain">
        <div className="ocr-fitbox">
          <ScreenImg img={imgs.get(r.item.n)} n={r.item.n} frame={frame} />
        </div>
        <div className="ocr-onefields">
          <div className="ocr-onerow">
            <span className="ocr-onelbl">ตัวหลักอ่านได้</span>
            <textarea
              className="inp ocr-ta"
              value={r.text}
              spellCheck={false}
              onChange={(e) => setRowText(cur.k, e.target.value)}
              data-ocr-onetext
            />
          </div>
          <div className="ocr-onerow">
            <span className="ocr-onelbl">ตัวช่วยตรวจ</span>
            <div className="ocr-onechk">
              {helper ? <HelperText main={r.text} helper={helper.text} /> : (r.line?.helpers[0]?.[1] ?? "—")}
            </div>
          </div>
          <div className="ocr-onerow">
            <span className="ocr-onelbl">เหตุที่สงสัย</span>
            <div className="ocr-why">
              <FlagChips rs={rowReasons(r)} />
              <span className="small">{whyText(rowReasons(r))}</span>
            </div>
          </div>
        </div>
        <div className="ocr-oneact">
          <button
            type="button"
            className={"btn btn-sm " + (at > 0 ? "btn-ghost" : "btn-wait")}
            aria-disabled={at <= 0 || undefined}
            title={at > 0 ? undefined : "นี่คือจุดแรก"}
            onClick={() => go(-1)}
          >
            <IbBack size={14} />
            จุดก่อน
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (canTeach ? "btn-ghost" : "btn-wait")}
            aria-disabled={!canTeach || undefined}
            title={canTeach ? "อ่านภาพนี้ใหม่แล้วหยุดสอนทุกตัวที่ฐานไม่รู้จัก" : TEACH_OFF}
            onClick={() => {
              if (canTeach) onTeach();
            }}
          >
            <IbPencil size={14} />
            สอนตัวอักษร
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className={"btn ocr-w " + (helper ? "btn-ghost" : "btn-wait")}
            aria-disabled={!helper || undefined}
            title={helper ? "แทนข้อความของตัวหลักด้วยข้อความที่ตัวช่วยตรวจอ่านได้" : "ตัวช่วยตรวจอ่านได้ตรงกับตัวหลัก"}
            onClick={() => {
              if (helper) setRowText(cur.k, helper.text);
            }}
          >
            <IbSwap size={15} />
            ใช้คำของตัวช่วยตรวจ
          </button>
          <button
            type="button"
            className="btn btn-main ocr-w"
            onClick={() => {
              setRowOk(cur.k, true);
              const nx = flagged[at + 1] ?? flagged[at - 1];
              if (nx) setSel(nx.k);
            }}
            data-ocr-oknext
          >
            <IbTick size={15} />
            ถูกแล้ว ไปจุดถัดไป
          </button>
        </div>
      </div>
    </div>
  );
}
