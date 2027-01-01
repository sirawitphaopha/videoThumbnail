/* ซับที่เปิด ภาพ ตัวเลขสรุป และส่งไปหน้าแก้ซับ ของหน้า OCR (แยกจาก OcrPage.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useRef, useState } from "react";
import type { AvTrack } from "../../lib/avJob";
import { ocrElapsed, rowReasons, useOcrJob } from "../../lib/ocrJob";
import { loadPaddleLangs, usePaddleLangs } from "../../lib/paddleLangs";
import { brokenOf, checkSay } from "../../lib/ocr/broken";
import { expRows, loadExpFormats } from "./dlg/expShared";
import { hasTop, useSubImgs } from "./images";
import { storedVobColors } from "./OcrVobColorDialog";
import { ocrApi } from "../../lib/api";
import type { OcrDlg } from "./OcrDialogs";
import { useOcrDbs, useOcrOther } from "./OcrOther";
import { autosaveStrict, getSubEdit, openDoc } from "../../lib/subEdit";
import { baseName } from "./ocrFrame";

/* ---------- หน้า OCR ---------- */
const VIEW_KEY = "ms.ocrView";
export type OcrPageProps = {
  track: AvTrack;
  movie: string;
  onEdit?: () => void;
  blank?: boolean;
};
/** ซับที่เปิด ภาพ ตัวเลขสรุป และส่งไปหน้าแก้ซับ */
export function useOcrBase({ track, movie, onEdit, blank = false }: OcrPageProps) {
  const job = useOcrJob();
  // โมเดลภาษาของ PaddleOCR ที่ต้องโหลดก่อนอ่าน (BUGS ข้อ 152)
  const plang = usePaddleLangs();
  useEffect(() => {
    void loadPaddleLangs();
  }, []);
  const usesPaddle = job.cfg.engine === "paddle" || job.cfg.helpers.some((h) => h.startsWith("paddle"));
  const needLang = usesPaddle ? (plang.langs.find((x) => x.code === job.cfg.paddle.lang && !x.have) ?? null) : null;
  const path = track.inMovie ? movie : track.src;
  const ff = track.ff ?? track.tid;
  // ชื่อตั้งต้นของไฟล์ที่ส่งออกกับเอกสารของหน้าแก้ซับ แบบ base ของ SubEditor · ซับในหนังต่อรหัสภาษาของแทร็ก
  const expBase = path.replace(/\.[^.\\/]+$/, "") + (track.inMovie && track.lang ? `.${track.lang}` : "");
  const [expOpen, setExpOpen] = useState(false);
  useEffect(() => {
    void loadExpFormats();
  }, []);
  const [editAsk, setEditAsk] = useState(false);
  const { imgs, need, reload } = useSubImgs(path, ff);
  const [vob, setVob] = useState(false);
  // VobSub ที่เปิดใหม่ใช้สีที่จำไว้เอง แบบ ApplyStoredVobSubColors ของ Subtitle Edit
  const vobApplied = useRef("");
  useEffect(() => {
    const k = `${path}|${ff}`;
    if (job.kind !== "vobsub" || !job.rows.length || vobApplied.current === k) return;
    vobApplied.current = k;
    const c = storedVobColors();
    if (c)
      void ocrApi.vobsubRecolor(path, ff, c).then(
        () => reload(),
        () => {},
      );
  }, [job.kind, job.rows.length, path, ff]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(0);
  const [only, setOnly] = useState(false);
  const [forcedOnly, setForcedOnly] = useState(false);
  const [view, setView] = useState<"table" | "one">(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "one" ? "one" : "table";
    } catch {
      return "table";
    }
  });
  const [dlg, setDlg] = useState<OcrDlg>(null);
  const [ask, setAsk] = useState<{ word: string; i: number } | null>(null);
  const { dbs, tess } = useOcrDbs(dlg);
  const [impMsg, setImpMsg] = useState<string | null>(null);
  const [, tick] = useState(0);
  const { other, openHere } = useOcrOther(path, ff, blank);
  useEffect(() => {
    if (!job.running) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [job.running]);
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* จำไม่ได้ก็ไม่เป็นไร */
    }
  }, [view]);
  const rows = !blank && job.path === path && job.ff === ff ? job.rows : [];
  const total = rows.length;
  const done = rows.filter((r) => r.state === "done").length;
  const flagged = rows.filter((r) => rowReasons(r).length).length;
  const tops = rows.filter((r) => r.state === "done" && hasTop(r)).length;
  const forcedCount = rows.filter((r) => r.item.forced).length;
  const allDone = total > 0 && done === total;
  const canvas: [number, number] = rows.find((r) => r.item.canvas[0] > 0)?.item.canvas ?? [1920, 1080];
  // ส่งผล OCR ไปหน้าแก้ซับ (ขั้น 12 ตาม Ok ของ OcrWindow) · เอกสาร ASS ขนาดภาพตามจอของซับรูป บรรทัดบนจอแยกแถวติด {\an8}
  // ยังไม่มีไฟล์ของตัวเอง นับว่ายังไม่บันทึก กดบันทึกในหน้าแก้ซับแล้วถามที่เก็บ · หน้าแก้ซับมีที่แก้ค้างอยู่ ถามก่อนแทนที่
  const [editErr, setEditErr] = useState<string | null>(null);
  const toEditor = async (force = false) => {
    const s = getSubEdit();
    if (!force && s.doc && s.dirty) {
      setEditAsk(true);
      return;
    }
    setEditAsk(false);
    setEditErr(null);
    try {
      const doc = await ocrApi.exportDoc({
        rows: expRows(rows),
        fmt: "AdvancedSubStationAlpha",
        top: "tag",
        italic: true,
        enc: "utf8bom",
        canvas,
      });
      // แทนที่ซับที่แก้ค้างอยู่ เก็บฉบับบันทึกอัตโนมัติไว้ก่อน แบบด่านของหน้าซับไตเติล (ผู้ช่วยตรวจทาน U11 · เดิมที่แก้ไว้หายถาวร)
      if (force && s.doc && s.dirty) await autosaveStrict();
      openDoc(doc, { name: `${baseName(expBase)} OCR`, movie, key: track.key, base: expBase }, { dirty: true });
      onEdit?.();
    } catch (e) {
      setEditErr(String(e instanceof Error ? e.message : e));
    }
  };
  const ms = ocrElapsed();
  const pct = job.runIds.length ? Math.round((job.runDone / job.runIds.length) * 100) : 0;
  const eta = job.runDone > 0 ? (ms / job.runDone) * (job.runIds.length - job.runDone) : null;
  const broken = brokenOf(rows);
  const sum = useMemo(() => {
    if (!allDone) return null;
    return `อ่านครบ ${total.toLocaleString("en-US")} ภาพแล้ว ${checkSay(flagged, broken)}${tops ? ` และ ${tops.toLocaleString("en-US")} ภาพที่ซับอยู่บนจอ` : ""}`;
  }, [allDone, total, flagged, tops, broken]);
  return {
    broken,
    sel,
    rows,
    setSel,
    path,
    ff,
    only,
    forcedOnly,
    dlg,
    job,
    view,
    setImpMsg,
    other,
    blank,
    openHere,
    dbs,
    tess,
    setDlg,
    done,
    flagged,
    sum,
    total,
    forcedCount,
    setForcedOnly,
    setOnly,
    setView,
    movie,
    imgs,
    need,
    setAsk,
    editErr,
    setEditErr,
    needLang,
    impMsg,
    setVob,
    pct,
    ms,
    eta,
    allDone,
    onEdit,
    toEditor,
    setExpOpen,
    expOpen,
    canvas,
    expBase,
    editAsk,
    setEditAsk,
    track,
    vob,
    reload,
    ask,
  };
}
export type OcrBasePg = ReturnType<typeof useOcrBase>;
