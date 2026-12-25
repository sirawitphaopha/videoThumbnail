/* ค่ากับงานของหน้าต่างตรวจบรรทัด (แยกจาก OcrInspectDialog.tsx BUGS ข้อ 1194) */
import { useEffect, useRef, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { getOcrJob, teachOnce, useOcrJob } from "../../../lib/ocrJob";
import { ocrApi, type OcrInspView } from "../../../lib/api";

type L4 = [number, number, number, number];
type Lines = { fg: L4[]; bg: L4[] };

export type InspectDialogProps = { open: boolean; index: number; onClose: () => void };
/** บรรทัดที่ตรวจ ตัวที่เลือก เส้นที่วาด และคีย์ลัด */
function useInspBase({ open, index, onClose }: InspectDialogProps) {
  const { cfg } = useOcrJob();
  const [v, setV] = useState<OcrInspView | null>(null);
  const [li, setLi] = useState(-1);
  const [text, setText] = useState("");
  const [italic, setItalic] = useState(false);
  const [lines, setLines] = useState<Lines>({ fg: [], bg: [] });
  const [undo, setUndo] = useState<Lines[]>([]);
  const [redo, setRedo] = useState<Lines[]>([]);
  const [mode, setMode] = useState<"fg" | "bg">("fg");
  const [nLines, setNLines] = useState(cfg.lines);
  const [zoom, setZoom] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [drag, setDrag] = useState<L4 | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [bs, setBs] = useState<[number, number]>([240, 200]);

  const pickFirst = (view: OcrInspView, keep: number) => {
    const ok = (k: number) => k >= 0 && k < view.letters.length && !view.letters[k].special && !view.letters[k].cont;
    setLi(ok(keep) ? keep : view.letters.findIndex((_, k) => ok(k)));
  };
  useOnChange([open, index], () => {
    if (!open) return;
    setV(null);
    setErr(null);
    setMsg(null);
    setDel(false);
    setNLines(getOcrJob().cfg.lines);
  });
  useEffect(() => {
    if (!open) return;
    // ผลของบรรทัดเก่าที่มาช้าไม่เขียนทับบรรทัดที่เลือกใหม่ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 20)
    let live = true;
    ocrApi.inspect(index, getOcrJob().cfg).then(
      (view) => {
        if (live) {
          setV(view);
          pickFirst(view, -1);
        }
      },
      (e) => {
        if (live) setErr(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [open, index]);
  const cur = v && li >= 0 ? v.letters[li] : null;
  const m = cur?.m ?? null;
  const hasLines = v?.engine !== "binary";
  useOnChange([cur], () => {
    setText(m?.text ?? "");
    setItalic(!!m?.italic);
    setLines({ fg: m?.fg ?? [], bg: m?.bg ?? [] });
    setUndo([]);
    setRedo([]);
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
  const changeLines = (n: Lines) => {
    setUndo((u) => [...u, lines]);
    setRedo([]);
    setLines(n);
  };
  // Ctrl+I ตัวเอียง Ctrl+Z ย้อนเส้น Ctrl+Y ทำซ้ำ แบบ KeyDown ของ NOcrInspectViewModel
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "i") {
        e.preventDefault();
        setItalic((x) => !x);
      } else if (k === "z" && hasLines && undo.length && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        setRedo((r) => [...r, lines]);
        setLines(undo[undo.length - 1]);
        setUndo((u) => u.slice(0, -1));
      } else if (k === "y" && hasLines && redo.length && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        setUndo((u) => [...u, lines]);
        setLines(redo[redo.length - 1]);
        setRedo((r) => r.slice(0, -1));
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, undo, redo, lines, hasLines]);
  return {
    setErr,
    setMsg,
    setV,
    pickFirst,
    li,
    m,
    lines,
    text,
    italic,
    hasLines,
    cur,
    bs,
    zoom,
    svg,
    v,
    open,
    drag,
    setDrag,
    onClose,
    setLi,
    err,
    setText,
    setItalic,
    del,
    setDel,
    msg,
    mode,
    setMode,
    nLines,
    setNLines,
    changeLines,
    undo,
    setRedo,
    setLines,
    setUndo,
    redo,
    box,
    setZoom,
  };
}
export type InspBasePg = ReturnType<typeof useInspBase>;

/** งานบันทึก สอน วาดเส้น และซูม ต่อจากค่าของ useInspBase */
export function useInspect(props: InspectDialogProps) {
  const pg = useInspBase(props);
  const {
    setErr,
    setMsg,
    setV,
    pickFirst,
    li,
    m,
    lines,
    text,
    italic,
    hasLines,
    cur,
    bs,
    zoom,
    svg,
    v,
    open,
    drag,
    setDrag,
    onClose,
    setLi,
    err,
    setText,
    setItalic,
    del,
    setDel,
    msg,
    mode,
    setMode,
    nLines,
    setNLines,
    changeLines,
    undo,
    setRedo,
    setLines,
    setUndo,
    redo,
    box,
    setZoom,
  } = pg;

  const run = async (f: () => Promise<OcrInspView | void>, done: string) => {
    setErr(null);
    setMsg(null);
    try {
      const r = await f();
      if (r) {
        setV(r);
        pickFirst(r, li);
      }
      setMsg(done);
    } catch (e) {
      setErr(String(e));
    }
  };
  const linesChanged =
    !!m && (JSON.stringify(lines.fg) !== JSON.stringify(m.fg) || JSON.stringify(lines.bg) !== JSON.stringify(m.bg));
  const save = () => {
    if (m && text)
      void run(
        () => ocrApi.inspectUpdate(li, text, italic, hasLines && linesChanged ? lines : null, getOcrJob().cfg),
        `บันทึกตัว ${text} แล้ว`,
      );
  };
  const better = async () => {
    setErr(null);
    try {
      const req = await ocrApi.inspectTeach(li, getOcrJob().cfg);
      const a = await teachOnce(req);
      if (a.kind === "learn") {
        const r = await ocrApi.inspectReload(getOcrJob().cfg);
        setV(r);
        pickFirst(r, li);
        setMsg("เพิ่มคู่ลงฐานแล้ว");
      }
    } catch (e) {
      setErr(String(e));
    }
  };
  const fit = cur
    ? Math.max(
        1,
        Math.min(20, Math.floor(Math.min((bs[0] - 16) / Math.max(1, cur.w), (bs[1] - 16) / Math.max(1, cur.h)))),
      )
    : 1;
  const z = zoom || fit;
  const toPx = (e: React.PointerEvent): [number, number] | null => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !cur) return null;
    return [
      Math.max(0, Math.min(cur.w - 1, Math.floor((e.clientX - r.left) / z))),
      Math.max(0, Math.min(cur.h - 1, Math.floor((e.clientY - r.top) / z))),
    ];
  };
  const canDraw = hasLines && !!m;
  const lineEls = (arr: L4[], cls: string) =>
    arr.map(([a, b, c, d], i) => (
      <line key={cls + i} x1={a + 0.5} y1={b + 0.5} x2={c + 0.5} y2={d + 0.5} className={cls} />
    ));

  // ปุ่มทีละตัวแบ่งแถวตามตัวขึ้นบรรทัด · ตัวที่ถูกตัวขยายจับกินไปไม่แสดง
  const rowsOf: { k: number }[][] = [[]];
  v?.letters.forEach((l, k) => {
    if (l.special === "\n") rowsOf.push([]);
    else if (!l.cont) rowsOf[rowsOf.length - 1].push({ k });
  });
  const title = v
    ? `ตรวจบรรทัด ภาพที่ ${getOcrJob().rows[v.index]?.item.n ?? v.index + 1} ${v.engine === "binary" ? "Binary OCR" : v.engine === "own" ? "ตัวสอนเอง" : "nOCR"} ${v.db}`
    : "ตรวจบรรทัด";
  const numBtn = (
    dis: boolean,
    why: string,
    label: string,
    onClick: () => void,
    child: React.ReactNode,
    data?: string,
  ) => (
    <button
      type="button"
      className={"btn btn-sm " + (dis ? "btn-wait" : "btn-ghost")}
      aria-disabled={dis || undefined}
      title={dis ? why : label}
      aria-label={label}
      onClick={() => {
        if (!dis) onClick();
      }}
      data-insp={data}
    >
      {child}
    </button>
  );
  return {
    open,
    drag,
    setDrag,
    onClose,
    title,
    rowsOf,
    v,
    li,
    setLi,
    err,
    cur,
    hasLines,
    m,
    italic,
    text,
    setText,
    save,
    setItalic,
    del,
    setDel,
    run,
    numBtn,
    linesChanged,
    better,
    msg,
    mode,
    setMode,
    nLines,
    setNLines,
    changeLines,
    setErr,
    lines,
    undo,
    setRedo,
    setLines,
    setUndo,
    redo,
    box,
    svg,
    canDraw,
    z,
    toPx,
    lineEls,
    setZoom,
    zoom,
  };
}
export type InspectDialogPg = ReturnType<typeof useInspect>;
