/* ค่ากับงานของหน้าต่างส่งออก (แยกจาก OcrExportDialog.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useRef, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { listen } from "@tauri-apps/api/event";
import type { OcrRow } from "../../../lib/ocrJob";
import {
  BASE_FMTS,
  countLines,
  expRows,
  fmtCache,
  hasTop,
  type HtmlRun,
  KEY,
  load,
  loadExpFormats,
  nameOf,
  type Run,
  type Saved,
} from "./expShared";
import { api, ocrApi, type OcrExpFormat, type OcrExpReq, pickFolder, pickSave, subDocApi } from "../../../lib/api";

export type ExportDialogProps = {
  open: boolean;
  onClose: () => void;
  rows: OcrRow[];
  canvas: [number, number];
  base: string;
  source: string;
};
/** ค่าที่จำไว้ ชนิดไฟล์ ที่เก็บ ตัวอย่างไฟล์ และสถานะงาน */
function useExpBase({ open, onClose, rows, canvas, base, source }: ExportDialogProps) {
  const [cfg, setCfgState] = useState<Saved>(load);
  const setCfg = (p: Partial<Saved>) =>
    setCfgState((c) => {
      const n = { ...c, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(n));
      } catch {
        /* จำไม่ได้ก็ใช้รอบนี้ */
      }
      return n;
    });
  const [fmts, setFmts] = useState<OcrExpFormat[] | null>(fmtCache);
  useEffect(() => {
    if (open && !fmts) void loadExpFormats().then(setFmts);
  }, [open, fmts]);
  // ชนิดที่จำไว้ยังไม่อยู่ในรายชื่อที่โหลด ใช้ SubRip · ระหว่างโหลดรายชื่อไม่เดา ปุ่มส่งออกรอ
  const list = fmts ?? BASE_FMTS;
  const fmt =
    list.find((f) => f.id === cfg.fmt) ??
    (fmts || BASE_FMTS.some((f) => f.id === cfg.fmt) ? list[0] : { id: cfg.fmt, name: cfg.fmt, ext: "" });
  const fmtReady = !!fmts || BASE_FMTS.some((f) => f.id === cfg.fmt);
  // ที่เก็บ · ตั้งต้นข้างไฟล์ซับหรือไฟล์หนัง ชื่อเดียวกัน นามสกุลตามชนิด · เลือกเองแล้วเปลี่ยนชนิด เปลี่ยนแค่นามสกุล
  const [picked, setPicked] = useState<string | null>(null);
  // ที่อยู่แสดงด้วยทับแบบ Windows แบบเดียว (ชื่อที่ตั้งใหม่ต่อเลขท้ายได้ทับอีกแบบปนมา)
  const target = ((picked ?? base) + fmt.ext).replace(/\//g, String.fromCharCode(92));
  const [run, setRun] = useState<Run>({ s: "idle" });
  const [html, setHtml] = useState<HtmlRun>({ s: "idle" });
  // การ์ดผลที่ขึ้นใหม่เลื่อนเข้ามาให้เห็นในคอลัมน์ตั้งค่า (การ์ดผลบันทึกภาพอยู่ท้ายคอลัมน์ เดิมต้องเลื่อนลงเอง)
  const left = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (run.s === "idle" && html.s === "idle") return;
    const el = left.current?.querySelector<HTMLElement>(
      html.s === "done" || html.s === "failed"
        ? "[data-ocr-html-done], [data-ocr-html-err]"
        : "[data-ocr-exp-done], [data-ocr-exp-exists], [data-ocr-exp-err]",
    );
    const box = left.current;
    if (!el || !box) return;
    const r = el.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 4;
    else if (r.top < b.top) box.scrollTop -= b.top - r.top + 4;
  }, [run.s, html.s]);
  // เปิดหน้าต่างทุกครั้งอ่านค่าที่จำไว้ใหม่ (หน้า OCR ของซับอื่นอาจเปลี่ยนไว้)
  useOnChange([open], () => {
    if (!open) return;
    setRun({ s: "idle" });
    setHtml({ s: "idle" });
    setCfgState(load());
  });
  // ผลสำเร็จหายเองหลัง 8 วินาที ผิดพลาดค้างไว้จนกดปิด (สกิล save-status)
  useEffect(() => {
    if (run.s !== "done") return;
    const t = setTimeout(() => setRun({ s: "idle" }), 8000);
    return () => clearTimeout(t);
  }, [run]);
  useEffect(() => {
    if (html.s !== "done") return;
    const t = setTimeout(() => setHtml({ s: "idle" }), 8000);
    return () => clearTimeout(t);
  }, [html]);

  const req = useMemo<OcrExpReq>(
    () => ({ rows: expRows(rows), fmt: fmt.id, top: cfg.top, italic: cfg.italic, enc: cfg.enc, canvas }),
    [rows, fmt.id, cfg.top, cfg.italic, cfg.enc, canvas],
  );
  const [prev, setPrev] = useState<{ text: string | null; err: string | null }>({ text: null, err: null });
  useEffect(() => {
    if (!open || !fmtReady) return;
    let live = true;
    const t = setTimeout(() => {
      ocrApi.exportPreview(req).then(
        (text) => {
          if (live) setPrev({ text, err: null });
        },
        (e) => {
          if (live) setPrev({ text: null, err: String(e) });
        },
      );
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, req, fmtReady]);

  const tops = rows.filter((r) => r.state === "done" && r.text.trim() && hasTop(r)).map((r) => r.item.n);
  const unread = rows.filter((r) => r.state !== "done").length;
  const empty = rows.filter((r) => r.state === "done" && !r.text.trim()).length;
  // ภาพที่ชื่อไฟล์ไม่บอกเวลา ทุกบรรทัดจะกองอยู่ที่วินาทีแรก (BUGS ข้อ 1509)
  const untimed = rows.filter((r) => r.state === "done" && r.text.trim() && r.item.start === 0 && !r.item.end).length;
  const lines = countLines(
    rows.filter((r) => r.state === "done"),
    cfg.top,
  );
  return {
    target,
    fmt,
    setPicked,
    setRun,
    run,
    lines,
    req,
    html,
    setHtml,
    rows,
    source,
    fmtReady,
    open,
    onClose,
    left,
    setCfg,
    list,
    fmts,
    tops,
    cfg,
    unread,
    empty,
    untimed,
    prev,
  };
}
export type ExpBasePg = ReturnType<typeof useExpBase>;

/** งานส่งออก เลือกที่เก็บ เปิดโฟลเดอร์ และบันทึกภาพ ต่อจากค่าของ useExpBase */
export function useExport(props: ExportDialogProps) {
  const pg = useExpBase(props);
  const {
    target,
    fmt,
    setPicked,
    setRun,
    run,
    lines,
    req,
    html,
    setHtml,
    rows,
    source,
    fmtReady,
    open,
    onClose,
    left,
    setCfg,
    list,
    fmts,
    tops,
    cfg,
    unread,
    empty,
    untimed,
    prev,
  } = pg;

  const changeTarget = async () => {
    const w = window as unknown as { __ocrExpTarget?: string };
    const p =
      import.meta.env.DEV && w.__ocrExpTarget != null
        ? w.__ocrExpTarget
        : await pickSave(nameOf(target), fmt.ext.replace(/^\./, ""), fmt.name);
    if (p) {
      setPicked(p.replace(/\.[^.\\/]+$/, ""));
      setRun({ s: "idle" });
    }
  };
  const doExport = async (to = target) => {
    if (run.s === "busy" || !lines) return;
    setRun({ s: "busy" });
    try {
      const r = await ocrApi.exportFile(req, to);
      setRun({ s: "done", path: r.path, lines: r.lines, badChar: r.badChar });
    } catch (e) {
      const m = String(e);
      setRun(m === "exists" ? { s: "exists", path: to } : { s: "failed", err: m });
    }
  };
  const renum = async () => {
    if (run.s !== "exists") return;
    const free = await subDocApi.freeName(run.path).catch(() => null);
    if (!free) return;
    setPicked(free.slice(0, free.length - fmt.ext.length));
    void doExport(free);
  };
  const reveal = (p: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry ไว้ จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) {
      (w.__openDryLog ??= []).push(p);
      return;
    }
    void api.revealMovie(p).catch(() => {});
  };
  const saveHtml = async () => {
    if (html.s === "busy") return;
    const w = window as unknown as { __ocrHtmlFolder?: string };
    const folder =
      import.meta.env.DEV && w.__ocrHtmlFolder != null
        ? w.__ocrHtmlFolder
        : await pickFolder("เลือกโฟลเดอร์ที่จะเก็บภาพพร้อมหน้า HTML");
    if (!folder) return;
    setHtml({ s: "busy", pct: 0 });
    const un = listen<number>("ocr-html-progress", (e) =>
      setHtml((h) => (h.s === "busy" ? { s: "busy", pct: e.payload } : h)),
    );
    try {
      const r = await ocrApi.saveHtml(
        rows.map((x) => (x.state === "done" ? x.text : "")),
        folder,
        source,
      );
      setHtml({ s: "done", folder: r.html, images: r.images });
    } catch (e) {
      setHtml({ s: "failed", err: String(e) });
    }
    void un.then((f) => f());
  };
  const busy = run.s === "busy";
  const why = busy
    ? "กำลังส่งออก"
    : !fmtReady
      ? "กำลังอ่านรายชื่อชนิดไฟล์"
      : !lines
        ? "ยังไม่มีบรรทัดที่อ่านแล้วและมีข้อความ"
        : undefined;
  return {
    open,
    busy,
    html,
    onClose,
    why,
    target,
    doExport,
    left,
    fmt,
    setCfg,
    setRun,
    list,
    fmts,
    changeTarget,
    tops,
    cfg,
    unread,
    untimed,
    empty,
    run,
    reveal,
    renum,
    saveHtml,
    setHtml,
    lines,
    prev,
  };
}
export type ExportDialogPg = ReturnType<typeof useExport>;
