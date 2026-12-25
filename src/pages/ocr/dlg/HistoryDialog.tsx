/* หน้าต่างตัวที่สอนในงานนี้ (แยกจาก OcrDbDialog.tsx BUGS ข้อ 1194) */
import { useEffect, useRef, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { ocrApi, type OcrTaught } from "../../../lib/api";
import { Phr } from "../../../components/ui";
import Dialog from "../../../components/Dialog";
import { DLG_H, DLG_W } from "../OcrDbDialog";
import { IcClose } from "../../../components/icons";
import { HistGlyph } from "./HistGlyph";

/* ---------- ตัวที่สอนไปแล้ว ตาม NOcrCharacterHistoryWindow ของ Subtitle Edit ----------
   ใหม่สุดก่อน กดเลือกแล้วเห็นภาพที่สอน แก้ข้อความกับตัวเอียง บันทึก บันทึกแล้วปิด ลบออกจากฐาน ซูม
   ตัวที่ถูกลบจากหน้าต่างอื่นไปแล้วไม่ขึ้น (ClearNotInOcrDb) */
export const fmtTime = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
type HistoryDialogProps = { open: boolean; onClose: () => void; pick?: number };
/** รายชื่อตัวที่สอน ตัวที่เลือก ซูม และงานบันทึก */
function useHistory({ open, onClose, pick }: HistoryDialogProps) {
  const [list, setList] = useState<OcrTaught[]>([]);
  const [k, setK] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [italic, setItalic] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [zoom, setZoom] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [bs, setBs] = useState<[number, number]>([400, 200]);
  const [iw, setIw] = useState<[number, number]>([1, 1]);
  const load = (want?: number | null) =>
    ocrApi.history().then(
      (h) => {
        setList(h);
        setK(want != null && want < h.length ? want : h.length ? h.length - 1 : null);
      },
      (e) => setErr(String(e)),
    );
  useOnChange([open], () => {
    if (!open) return;
    setErr(null);
    setMsg(null);
    setDel(false);
  });
  useEffect(() => {
    if (open) void load(pick ?? null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = k != null ? list[k] : undefined;
  useOnChange([cur], () => {
    setText(cur?.text ?? "");
    setItalic(!!cur?.italic);
    setDel(false);
  });
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3000);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBs([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const fit = Math.max(1, Math.min(20, Math.floor(Math.min((bs[0] - 18) / iw[0], (bs[1] - 18) / iw[1]))));
  const z = zoom || fit;
  // แก้ได้ตอนงานหยุดรอสอนด้วย แบบที่ Subtitle Edit เปิดจากหน้าต่างสอนตัวอักษร (ฝั่ง Rust ล็อกงานไว้ ไม่ชนกับการอ่าน)
  const running = false;
  const why: string | undefined = undefined;
  const run = async (f: () => Promise<unknown>, done: string, after?: () => void) => {
    setErr(null);
    setMsg(null);
    try {
      await f();
      setMsg(done);
      after?.();
    } catch (e) {
      setErr(String(e));
    }
  };
  const save = (close: boolean) => {
    if (k == null || !text || why) return;
    void run(
      () => ocrApi.historyUpdate(k, text, italic),
      `บันทึกตัว ${text} แล้ว`,
      () => {
        if (close) onClose();
        else void load(k);
      },
    );
  };
  return {
    open,
    onClose,
    list,
    k,
    setK,
    err,
    msg,
    cur,
    box,
    setIw,
    iw,
    z,
    setZoom,
    zoom,
    italic,
    text,
    running,
    why,
    setText,
    save,
    setItalic,
    del,
    run,
    load,
    setDel,
  };
}
export type HistoryDialogPg = ReturnType<typeof useHistory>;

/** ฝั่งซ้าย ตัวที่สอน ใหม่สุดก่อน */
function HistList({ pg }: { pg: HistoryDialogPg }) {
  const { list, k, setK } = pg;
  return (
    <div className="ocr-dbl">
      <div className="icv-head">ใหม่สุดก่อน</div>
      <div className="ocr-dbvars" data-hist-list>
        {list
          .map((h, i) => ({ h, i }))
          .reverse()
          .map(({ h, i }) => (
            <button
              key={i}
              type="button"
              className={"ocr-lch" + (k === i ? " on" : "")}
              onClick={() => setK(i)}
              data-hist-item={i}
            >
              {h.png ? (
                <img className="ocr-gv ocr-gvimg ocr-histimg" src={h.png} alt={`ภาพของ ${h.text}`} />
              ) : (
                <span className="ocr-histimg" />
              )}
              <b>{h.text || "ไม่ใช่ตัวอักษร"}</b>
              <span className="small">{`${h.engine === "binary" ? "Binary" : h.engine === "own" ? "สอนเอง" : "nOCR"} ${fmtTime(h.at)}`}</span>
            </button>
          ))}
        {!list.length && (
          <span className="small ocr-dbempty">
            <Phr>ยังไม่ได้สอนตัวอักษรในงานนี้ ตัวที่สอนจากหน้าต่างสอนตัวอักษรจะขึ้นที่นี่</Phr>
          </span>
        )}
      </div>
    </div>
  );
}

export function HistoryDialog(props: HistoryDialogProps) {
  const pg = useHistory(props);
  const { open, onClose, list } = pg;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="work"
      title={`ตัวที่สอนในงานนี้ ${list.length.toLocaleString("en-US")} ตัว`}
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
      <div className="ocr-dlg ocr-db" data-ocr-hist-dlg>
        <HistList pg={pg} />
        <HistGlyph pg={pg} />
      </div>
    </Dialog>
  );
}
