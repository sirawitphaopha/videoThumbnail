/* หน้าต่างคำที่ไม่รู้จักของหน้า OCR (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import {
  answerWord,
  forgetWord,
  getOcrJob,
  __ocrJobLib,
  type OcrRow,
  saveWord,
  setRowText,
  useOcrJob,
} from "../../../lib/ocrJob";
import { ocrApi, type SubImg } from "../../../lib/api";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "./dlgSize";
import { IbJump, IbNext, IbSwap, IbTick, IcClose } from "../../../components/icons";
import { LineImg } from "../images";
import ThaiInput from "../../../components/ThaiInput";

/* ---------- คำที่ไม่รู้จัก ---------- */
/** ระหว่างอ่าน (job.ask) ตอบกลับให้ตัวคุมงาน · กดจากรายการคำที่ไม่รู้จักหลังอ่าน (manual) แก้ข้อความของบรรทัดนั้นเอง */
export function UnknownDialog({
  manual,
  onClose,
  rows,
  imgs,
  need,
}: {
  manual: { word: string; i: number } | null;
  onClose: () => void;
  rows: OcrRow[];
  imgs: Map<number, SubImg>;
  need: (n: number) => void;
}) {
  const { ask } = useOcrJob();
  const cur = ask
    ? { word: ask.word, i: ask.index, sugg: ask.suggestions }
    : manual
      ? { word: manual.word, i: manual.i, sugg: null as string[] | null }
      : null;
  const [to, setTo] = useState("");
  const [sugg, setSugg] = useState<string[]>([]);
  const [line, setLine] = useState("");
  useOnChange([cur?.word, cur?.i], () => {
    if (!cur) return;
    setLine(rows[cur.i]?.text ?? "");
    // ช่องเปลี่ยนเป็นตั้งต้นเป็นคำเดิม คำแนะนำแรกของชื่อเฉพาะมักผิด (Bādon ได้ Bordon) กดเลือกคำแนะนำเองได้
    setTo(cur.word);
    if (cur.sugg) setSugg(cur.sugg);
  });
  useEffect(() => {
    if (!cur) return;
    need(rows[cur.i]?.item.n ?? 1);
    if (!cur.sugg) ocrApi.suggest(cur.word).then(setSugg, () => setSugg([]));
  }, [cur?.word, cur?.i]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const r = rows[cur.i];
  const others = rows
    .map((x, k) => ({ x, k }))
    .filter(({ x, k }) => k !== cur.i && x.text.includes(cur.word))
    .slice(0, 30);
  const rep = (t: string, a: string, b: string) => __ocrJobLib.replaceWord(t, a, b);
  const act = async (
    kind: "useOnce" | "changeAll" | "skipOnce" | "skipAll" | "addWord" | "addName" | "editLine" | "stop",
  ) => {
    if (ask) {
      if (kind === "useOnce" || kind === "changeAll") answerWord({ kind, to });
      else if (kind === "editLine") answerWord({ kind, text: line });
      else answerWord({ kind } as Parameters<typeof answerWord>[0]);
      return;
    }
    if (kind === "useOnce") setRowText(cur.i, rep(r.text, cur.word, to));
    if (kind === "changeAll") {
      await saveWord("changeAll", cur.word, to);
      forgetWord(cur.word);
      getOcrJob().rows.forEach((x, k) => {
        if (x.text.includes(cur.word)) setRowText(k, rep(x.text, cur.word, to));
      });
    }
    if (kind === "skipAll" || kind === "addWord" || kind === "addName") {
      await saveWord(kind, cur.word);
      forgetWord(cur.word);
    }
    if (kind === "editLine") setRowText(cur.i, line);
    onClose();
  };
  return (
    <Dialog
      open
      onClose={() => void act("stop")}
      kind="work"
      title={`คำที่ไม่รู้จัก ภาพที่ ${r?.item.n ?? ""}`}
      width={DLG_W}
      height={DLG_H}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => void act("stop")} data-unk-stop>
            <IcClose size={15} />
            {ask ? "หยุดอ่าน" : "ปิด"}
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={() => void act("skipOnce")} data-unk-skip>
            <IbNext size={15} />
            ข้ามคำนี้
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void act("skipAll")}
            title="ไม่ถามคำนี้อีกในงานนี้"
            data-unk-skipall
          >
            <IbJump size={15} />
            ข้ามทุกที่
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void act("changeAll")}
            title={`เปลี่ยน ${cur.word} เป็น ${to} ทุกที่ และจำไว้ในรายการแก้คำของเครื่องนี้`}
            data-unk-changeall
          >
            <IbSwap size={15} />
            เปลี่ยนทุกที่
          </button>
          <button type="button" className="btn btn-main" onClick={() => void act("useOnce")} data-unk-change>
            <IbTick size={15} />
            เปลี่ยน
          </button>
        </>
      }
    >
      <div className="ocr-dlg" data-ocr-unknown-dlg>
        <LineImg img={r ? imgs.get(r.item.n) : undefined} n={r?.item.n ?? 0} />
        <div className="icv-row">
          <span className="icv-lbl">อ่านได้</span>
          <span className="ocr-word">{cur.word}</span>
        </div>
        <div className="icv-row">
          <span className="icv-lbl">เปลี่ยนเป็น</span>
          <ThaiInput
            style={{ width: 240 }}
            value={to}
            onChange={setTo}
            label="เปลี่ยนเป็น"
            inputProps={{ "data-unk-to": "" }}
          />
        </div>
        <div className="icv-row">
          <span className="icv-lbl">คำแนะนำ</span>
          <div className="ocr-sugg">
            {sugg.length ? (
              sugg.slice(0, 8).map((s) => (
                <button key={s} type="button" className="btn btn-ghost btn-sm" onClick={() => setTo(s)}>
                  {s}
                </button>
              ))
            ) : (
              <span className="small">พจนานุกรมไม่มีคำที่ใกล้เคียง</span>
            )}
          </div>
        </div>
        <div className="icv-row">
          <span className="icv-lbl">จำไว้</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void act("addName")} data-unk-name>
            เพิ่มเป็นชื่อเฉพาะ
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void act("addWord")} data-unk-word>
            เพิ่มเข้าพจนานุกรม
          </button>
        </div>
        <div className="ocr-fill ocr-two">
          <div className="ocr-side" style={{ borderLeft: 0, paddingLeft: 0 }}>
            <div className="icv-head">ทั้งบรรทัด</div>
            <textarea
              className="inp ocr-ta"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              spellCheck={false}
              data-unk-line
            />
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void act("editLine")}
                data-unk-editline
              >
                ใช้ข้อความนี้ทั้งบรรทัด
              </button>
            </div>
          </div>
          <div className="ocr-side">
            <div className="icv-head">เจอคำนี้ที่อื่นในไฟล์</div>
            <div className="ocr-elist">
              {others.length ? (
                others.map(({ x, k }) => (
                  <div key={k} className="ocr-eitem">
                    <b>ภาพ {x.item.n}</b>
                    <span>{x.text.replace(/\n/g, " ")}</span>
                  </div>
                ))
              ) : (
                <span className="small">ไม่เจอที่อื่น</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
