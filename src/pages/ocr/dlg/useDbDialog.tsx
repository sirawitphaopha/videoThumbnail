/* ค่ากับงานของหน้าต่างฐานตัวอักษร (แยกจาก OcrDbDialog.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useRef, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { listen } from "@tauri-apps/api/event";
import { inApp, ocrApi, type OcrDbChars, type OcrDbKind } from "../../../lib/api";
import { setOcrCfg, useOcrJob } from "../../../lib/ocrJob";

export const EXT: Record<OcrDbKind, string> = { nocr: "nocr", binary: "db", own: "nocr" };
const DB_KEY = { nocr: "nocrDb", binary: "binDb", own: "ownDb" } as const;
const ZOOM_KEY = "ms.ocrDbZoom";

type Ask =
  null | { kind: "new" | "rename"; value: string } | { kind: "delete" } | { kind: "delItem" } | { kind: "optimize" };

export type DbDialogProps = { open: boolean; onClose: () => void };
/** ฐานที่เปิดอยู่ ตัวที่เลือก และซูม */
function useDbBase({ open, onClose }: DbDialogProps) {
  const { cfg, running } = useOcrJob();
  const kind = (cfg.engine === "binary" ? "binary" : cfg.engine === "own" ? "own" : "nocr") as OcrDbKind;
  const name = cfg[DB_KEY[kind]];
  const [db, setDb] = useState<OcrDbChars | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ch, setCh] = useState("");
  const [key, setKey] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [italic, setItalic] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const [hist, setHist] = useState(false);
  const [train, setTrain] = useState(false);
  const [opt, setOpt] = useState<[number, number] | null>(null);
  /** กดหยุดย่อฐานแล้ว รอรอบที่วาดอยู่จบ */
  const [optStop, setOptStop] = useState(false);
  const [dbList, setDbList] = useState<string[]>([]);
  useEffect(() => {
    if (open)
      ocrApi.dbs().then(
        (l) => setDbList(kind === "own" ? l.own : kind === "binary" ? l.binary : l.nocr),
        () => {},
      );
  }, [open, kind, train]);
  useEffect(() => {
    if (!inApp) return;
    const un = listen<[number, number]>("ocr-optimize-progress", (e) => setOpt(e.payload));
    return () => {
      void un.then((f) => f());
    };
  }, []);
  // ซูม 0 คือพอดีกรอบ (ค่าตั้งต้น แคลร์ตั้ง) · กดย่อขยายแล้วจำเป็นจำนวนเท่า แบบ NOcrZoomFactor ของ Subtitle Edit
  const [zoom, setZoom] = useState(() => {
    try {
      return Math.max(0, Math.min(20, Number(localStorage.getItem(ZOOM_KEY)) || 0));
    } catch {
      return 0;
    }
  });
  const canvas = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<[number, number]>([400, 200]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const nameBox = useRef<HTMLInputElement>(null);
  const why = running ? "หยุดอ่านก่อนจึงจะแก้ฐานได้" : undefined;

  const read = (keep?: string) => {
    ocrApi.dbChars(kind, name).then(
      (d) => {
        setDb(d);
        const chars = [...new Set(d.items.map((i) => i.text).filter((t) => t.trim()))].sort();
        setCh((c) => (keep && chars.includes(keep) ? keep : chars.includes(c) ? c : (chars[0] ?? "")));
      },
      (e) => {
        setDb(null);
        setErr(String(e));
      },
    );
  };
  const load = (keep?: string) => {
    setErr(null);
    read(keep);
  };
  useOnChange([open, kind, name], () => {
    if (!open) return;
    setAsk(null);
    setMsg(null);
    setErr(null);
  });
  useEffect(() => {
    if (open) read();
  }, [open, kind, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const chars = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of db?.items ?? []) if (i.text.trim()) m.set(i.text, (m.get(i.text) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }, [db]);
  const vars = useMemo(() => (db?.items ?? []).filter((i) => i.text === ch), [db, ch]);
  useOnChange([vars], () => setKey(vars[0]?.key ?? null));
  const cur = vars.find((v) => v.key === key) ?? null;
  useOnChange([cur], () => {
    setText(cur?.text ?? "");
    setItalic(!!cur?.italic);
  });
  useEffect(() => {
    if (ask && (ask.kind === "new" || ask.kind === "rename")) setTimeout(() => nameBox.current?.select(), 0);
  }, [ask]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3000);
    return () => clearTimeout(t);
  }, [msg]);
  const zoomTo = (z: number) => {
    const v = Math.max(0, Math.min(20, z));
    setZoom(v);
    try {
      localStorage.setItem(ZOOM_KEY, String(v));
    } catch {
      /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
    }
  };
  return {
    setErr,
    setMsg,
    ask,
    kind,
    setAsk,
    name,
    cur,
    text,
    italic,
    load,
    onClose,
    setOpt,
    cfg,
    ch,
    box,
    zoom,
    db,
    open,
    chars,
    setCh,
    vars,
    key,
    setKey,
    nameBox,
    why,
    setHist,
    setTrain,
    opt,
    optStop,
    setOptStop,
    err,
    msg,
    canvas,
    zoomTo,
    running,
    setText,
    setItalic,
    hist,
    train,
    dbList,
  };
}
export type DbBasePg = ReturnType<typeof useDbBase>;

/** งานกับฐาน ตั้งชื่อ บันทึก ลบ ย่อ ต่อจากค่าของ useDbBase */
export function useDbActs(props: DbDialogProps) {
  const pg = useDbBase(props);
  const {
    setErr,
    setMsg,
    ask,
    kind,
    setAsk,
    name,
    cur,
    text,
    italic,
    load,
    onClose,
    setOpt,
    cfg,
    ch,
    box,
    zoom,
    db,
    open,
    chars,
    setCh,
    vars,
    key,
    setKey,
    nameBox,
    why,
    setHist,
    setTrain,
    opt,
    optStop,
    setOptStop,
    err,
    msg,
    canvas,
    zoomTo,
    running,
    setText,
    setItalic,
    hist,
    train,
    dbList,
  } = pg;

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
  const submitName = () => {
    if (!ask || (ask.kind !== "new" && ask.kind !== "rename")) return;
    const v = ask.value.trim();
    if (!v) return;
    if (ask.kind === "new")
      void run(
        () => ocrApi.dbNew(kind, v),
        `สร้างฐาน ${v}.${EXT[kind]} แล้ว`,
        () => {
          setAsk(null);
          setOcrCfg({ [DB_KEY[kind]]: v });
        },
      );
    else
      void run(
        () => ocrApi.dbRename(kind, name, v),
        `เปลี่ยนชื่อเป็น ${v}.${EXT[kind]} แล้ว`,
        () => {
          setAsk(null);
          setOcrCfg({ [DB_KEY[kind]]: v });
        },
      );
  };
  const save = () => {
    if (cur && text.trim())
      void run(
        () => ocrApi.dbCharUpdate(kind, name, cur.key, cur.text, text, italic),
        `บันทึกตัว ${text} แล้ว`,
        () => load(text),
      );
  };
  const delItem = () => {
    if (cur)
      void run(
        () => ocrApi.dbCharDelete(kind, name, cur.key, cur.text),
        `ลบรูปแบบของตัว ${cur.text} แล้ว`,
        () => {
          setAsk(null);
          load(cur.text);
        },
      );
  };
  const delDb = () =>
    void run(
      () => ocrApi.dbDelete(kind, name),
      `ลบฐาน ${name}.${EXT[kind]} ลงถังขยะแล้ว`,
      () => {
        setAsk(null);
        onClose();
      },
    );
  const optimize = async () => {
    setAsk(null);
    setErr(null);
    setMsg(null);
    setOpt([0, 0]);
    setOptStop(false);
    try {
      const r = await ocrApi.dbOptimize(name, cfg.maxWrong);
      setMsg(
        `ย่อฐานแล้ว เส้นเทียบจาก ${r.linesBefore.toLocaleString("en-US")} เหลือ ${r.linesAfter.toLocaleString("en-US")} เส้น ฐานเดิมสำรองไว้เป็น ${r.backup}`,
      );
      load(ch);
    } catch (e) {
      // กดหยุดเองไม่ใช่เรื่องผิดพลาด ไม่ขึ้นกล่องแดง
      const why = String(e);
      (why.startsWith("หยุดย่อฐาน") ? setMsg : setErr)(why);
    }
    setOpt(null);
  };

  const stopOptimize = () => {
    setOptStop(true);
    void ocrApi.trainCancel();
  };

  const fit = cur
    ? Math.max(
        1,
        Math.min(20, Math.floor(Math.min((box[0] - 18) / Math.max(1, cur.w), (box[1] - 18) / Math.max(1, cur.h)))),
      )
    : 1;
  const z = zoom || fit;
  const label = kind === "binary" ? "Binary OCR" : kind === "own" ? "ตัวสอนเอง" : "nOCR";
  const fileWhy = db?.bundled
    ? "ฐานที่แนบมากับโปรแกรมเปลี่ยนชื่อหรือลบไม่ได้ แก้หรือสอนตัวอักษรแล้วจะได้สำเนาในเครื่องที่เปลี่ยนชื่อและลบได้"
    : db && !db.saved
      ? "ฐานนี้ยังไม่มีไฟล์ สอนตัวอักษรก่อนจึงจะเปลี่ยนชื่อหรือลบได้"
      : undefined;
  const tbtn = (txt: string, onClick: () => void, dis: string | undefined, data: string) => (
    <button
      type="button"
      className={"btn btn-sm " + (dis ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!dis || undefined}
      title={dis}
      onClick={() => {
        if (!dis) onClick();
      }}
      data-db={data}
    >
      {txt}
    </button>
  );
  return {
    open,
    onClose,
    label,
    name,
    kind,
    db,
    chars,
    ch,
    setCh,
    vars,
    key,
    setKey,
    ask,
    nameBox,
    setAsk,
    submitName,
    delDb,
    tbtn,
    why,
    fileWhy,
    setHist,
    setTrain,
    opt,
    optimize,
    optStop,
    stopOptimize,
    err,
    msg,
    cur,
    canvas,
    z,
    zoomTo,
    zoom,
    text,
    running,
    setText,
    italic,
    setItalic,
    delItem,
    save,
    hist,
    load,
    train,
    dbList,
  };
}
export type DbDialogPg = ReturnType<typeof useDbActs>;
