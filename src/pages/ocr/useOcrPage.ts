/* เลือกหลายบรรทัด ลบ เติมข้อความ คีย์ลัด และนำข้อความจากไฟล์ซับ ของหน้า OCR (แยกจาก OcrPage.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import { useOnChange } from "../../lib/useOnChange";
import { type OcrPageProps, useOcrBase } from "./useOcrBase";
import { fillRows, getOcrJob, importRowText, removeRows, rowReasons, startOcr } from "../../lib/ocrJob";
import { infoApi, pickFile, subApi } from "../../lib/api";
import { usePageActiveRef } from "../../lib/pageActive";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { MATCH } from "./EngineRow";

/** เลือกหลายบรรทัด ลบ และเติมข้อความ ต่อจากค่าของ useOcrBase */
function useOcrPick(props: OcrPageProps) {
  const pg = useOcrBase(props);
  const {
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
    broken,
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
  } = pg;
  const teachRow = () => startOcr([sel]);
  const [insp, setInsp] = useState<number | null>(null);
  // เลือกหลายบรรทัด (Ctrl Shift) สำหรับลบบรรทัดกับเติมจากคลิปบอร์ด · ไม่ได้เลือกเพิ่ม ใช้บรรทัดที่เลือกอยู่
  const [multi, setMulti] = useState<Set<number>>(() => new Set());
  const picked = multi.size ? [...multi].sort((a, b) => a - b) : rows.length ? [Math.min(sel, rows.length - 1)] : [];
  const [delAsk, setDelAsk] = useState(false);
  const [clipMsg, setClipMsg] = useState<string | null>(null);
  const doDelete = async () => {
    setDelAsk(false);
    const keep = picked[0];
    await removeRows(picked);
    setMulti(new Set());
    setSel(Math.max(0, Math.min(keep, getOcrJob().rows.length - 1)));
  };
  const fillClip = async () => {
    if (picked.length < 2) return;
    const w = window as unknown as { __ocrClip?: string };
    const t = import.meta.env.DEV && w.__ocrClip != null ? w.__ocrClip : await infoApi.clipboardText().catch(() => "");
    if (!t) {
      setClipMsg("คลิปบอร์ดไม่มีข้อความ");
      return;
    }
    fillRows(picked, t);
    setClipMsg(`ใส่ข้อความจากคลิปบอร์ดแล้ว ${picked.length} บรรทัด`);
  };
  useEffect(() => {
    if (!clipMsg) return;
    const t = setTimeout(() => setClipMsg(null), 3000);
    return () => clearTimeout(t);
  }, [clipMsg]);
  // เปิดซับอื่น หรือเปลี่ยนตัวกรอง ล้างที่เลือกไว้ แถวที่เพิ่งถูกซ่อนไม่ค้างอยู่ในที่เลือก (ผู้ช่วยตรวจทาน U2)
  useOnChange([path, ff, only, forcedOnly], () => {
    setMulti(new Set());
    setDelAsk(false);
  });
  return {
    dlg,
    insp,
    job,
    rows,
    only,
    forcedOnly,
    sel,
    setMulti,
    setSel,
    view,
    setDelAsk,
    picked,
    fillClip,
    setInsp,
    setImpMsg,
    other,
    blank,
    openHere,
    path,
    ff,
    dbs,
    tess,
    setDlg,
    done,
    flagged,
    sum,
    broken,
    total,
    forcedCount,
    setForcedOnly,
    setOnly,
    setView,
    movie,
    imgs,
    need,
    teachRow,
    delAsk,
    doDelete,
    multi,
    setAsk,
    clipMsg,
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
export type OcrPickPg = ReturnType<typeof useOcrPick>;

/** คีย์ลัด และนำข้อความจากไฟล์ซับ ต่อจากค่าของ useOcrPick */
export function useOcrPage(props: OcrPageProps) {
  const pg = useOcrPick(props);
  const {
    dlg,
    insp,
    job,
    rows,
    only,
    forcedOnly,
    sel,
    setMulti,
    setSel,
    view,
    setDelAsk,
    picked,
    fillClip,
    setInsp,
    setImpMsg,
    other,
    blank,
    openHere,
    path,
    ff,
    dbs,
    tess,
    setDlg,
    done,
    flagged,
    sum,
    broken,
    total,
    forcedCount,
    setForcedOnly,
    setOnly,
    setView,
    movie,
    imgs,
    need,
    teachRow,
    delAsk,
    doDelete,
    multi,
    setAsk,
    clipMsg,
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
  } = pg;
  // คีย์ลัดของหน้า OCR ผ่านตัวกลาง useHotkeys · ทำงานเฉพาะตอนหน้านี้เปิดอยู่ ไม่มีหน้าต่างซ้อน และไม่ได้พิมพ์ในช่อง
  // (ผู้ช่วยตรวจทาน U6 · เดิมดักที่หน้าต่างเอง กด Ctrl+Shift+V ในหน้าอื่นแล้วข้อความคลิปบอร์ดทับบรรทัดที่เลือกไว้เงียบ ๆ)
  // Delete ลบบรรทัด (เฉพาะแบบตาราง แถบยืนยันอยู่ในแบบตาราง · U19) · Ctrl+Shift+V เติมจากคลิปบอร์ด · Ctrl+Shift+I ตรวจบรรทัด · ลูกศรขึ้นลงเลือกบรรทัดแบบตารางของ Subtitle Edit (U18)
  const pageOn = usePageActiveRef();
  const free = () => !dlg && insp == null && !job.running && rows.length > 0;
  const seenIdx = () =>
    rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => (!only || rowReasons(r).length) && (!forcedOnly || r.item.forced))
      .map((x) => x.i);
  const moveSel = (d: number) => {
    const v = seenIdx();
    if (!v.length) return;
    const at = v.indexOf(sel);
    const k = at < 0 ? 0 : Math.max(0, Math.min(v.length - 1, at + d));
    setMulti(new Set());
    setSel(v[k]);
  };
  useHotkeys(
    [
      // คีย์มาจากทะเบียนกลาง keymap.ts ตั้งใหม่ได้ในหน้าตั้งค่า (BUGS ข้อ 162.3)
      hk("ocr.delete", () => {
        if (free() && view === "table") setDelAsk(true);
      }),
      hk("ocr.fill", () => {
        if (free() && picked.length > 1) void fillClip();
      }),
      hk("ocr.inspect", () => {
        if (free() && MATCH.includes(job.cfg.engine)) setInsp(Math.min(sel, rows.length - 1));
      }),
      hk("ocr.down", () => {
        if (view === "table" && rows.length) moveSel(1);
      }),
      hk("ocr.up", () => {
        if (view === "table" && rows.length) moveSel(-1);
      }),
    ],
    pageOn,
  );
  useOnChange([view], () => {
    if (view !== "table") setDelAsk(false);
  });
  /** นำข้อความจากไฟล์ซับที่เวลาซ้อนกันมากที่สุดมาใส่แต่ละบรรทัด (Import text with matching time codes ของ Subtitle Edit)
      ไม่ทับบรรทัดที่ไม่มีซับเวลาตรงกัน · ตัวตรวจส่งไฟล์ผ่าน window.__ocrImport ไม่เปิดกล่องเลือกไฟล์ */
  const importText = async () => {
    const w = window as unknown as { __ocrImport?: string };
    const p = import.meta.env.DEV && w.__ocrImport ? w.__ocrImport : await pickFile("subtitle");
    if (!p) return;
    try {
      const t = await subApi.text(p, false, 0, 0);
      rows.forEach((r, k) => {
        const s0 = r.item.start,
          e0 = r.item.end ?? r.item.start + 2;
        let best = -1,
          bo = 0;
        t.cues.forEach((c, ci) => {
          const o = Math.min(e0, c.end) - Math.max(s0, c.start);
          if (o > bo) {
            bo = o;
            best = ci;
          }
        });
        if (best >= 0) importRowText(k, t.cues[best].text);
      });
      setImpMsg(null);
    } catch (e) {
      setImpMsg(String(e));
    }
  };
  return {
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
    flagged,
    sum,
    broken,
    total,
    view,
    forcedCount,
    forcedOnly,
    setForcedOnly,
    only,
    setOnly,
    setView,
    movie,
    imgs,
    need,
    sel,
    setSel,
    teachRow,
    delAsk,
    picked,
    doDelete,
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
    pct,
    ms,
    eta,
    importText,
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
    insp,
    vob,
    reload,
    dlg,
    ask,
  };
}
export type OcrPagePg = ReturnType<typeof useOcrPage>;
