/* ค่ากับงานของหน้าต่างฝึกจากฟอนต์ (แยกจาก OcrTrainDialog.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useState } from "react";
import { useOnChange } from "../../../lib/useOnChange";
import { listen } from "@tauri-apps/api/event";
import { inApp, ocrApi, type OcrDbKind, type OcrTrainDone, pickFile, subApi } from "../../../lib/api";
import { setOcrCfg } from "../../../lib/ocrJob";

/** ชุดตัวอักษรที่ฝึกตั้งต้น · ตรงกับ DEFAULT_CHARS ใน nocr_train.rs (NOcrTrainer.DefaultTrainingCharacters) */
export const DEFAULT_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\"'()[]:;-+/%&$#@*=æøåäöüßéèêëáàâíìîóòôúùûñçÆØÅÄÖÜÉÈÊËÁÀÂÍÌÎÓÒÔÚÙÛÑÇ";
/** ฟอนต์ที่ซับมักใช้ · ตาม SubtitleFontPreset */
export const PRESET = [
  "Arial",
  "Helvetica",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Arial Narrow",
  "Helvetica Neue",
  "Times New Roman",
  "Liberation Sans",
  "DejaVu Sans",
  "Segoe UI",
];
/** ฟอนต์ที่มีอักษรไทยในตัว ใช้ตั้งต้นให้ตัวสอนเองซึ่งฝึกอักษรไทย */
export const PRESET_THAI = ["Leelawadee UI", "Tahoma", "TH Sarabun New", "Angsana New", "Cordia New", "Browallia New"];
const KEY = "ms.ocrTrain";
type Saved = { fonts: string[]; sizes: string; bold: boolean; italic: boolean; lines: number; merged: string };
const load = (): Saved => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && Array.isArray(v.fonts)) return v;
  } catch {
    /* ใช้ค่าตั้งต้น */
  }
  return { fonts: [], sizes: "30, 40", bold: false, italic: true, lines: 60, merged: "" };
};

export type TrainDialogProps = {
  open: boolean;
  onClose: () => void;
  kind: OcrDbKind;
  current: string;
  dbs: string[];
};
/** ฟอนต์ ขนาด ตัวอักษรที่เลือก และตัวอย่าง */
function useTrainBase({ open, onClose, kind, current, dbs }: TrainDialogProps) {
  const [fontsAll, setFontsAll] = useState<string[]>([]);
  const [s, setS] = useState<Saved>(load);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState("");
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const [chars, setChars] = useState(DEFAULT_CHARS);
  const [prev, setPrev] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState<{
    percent: number;
    font: string;
    size: number;
    text: string;
    learned: number;
    skipped: number;
  } | null>(null);
  const [done, setDone] = useState<OcrTrainDone | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [askOver, setAskOver] = useState(false);
  const own = kind === "own";
  useOnChange([open], () => {
    if (!open) return;
    setErr(null);
    setDone(null);
    setTick(null);
    setAskOver(false);
    setName("");
    setBase("");
  });
  useEffect(() => {
    if (!open) return;
    ocrApi.fontFamilies().then(
      (f) => {
        setFontsAll(f);
        setS((x) =>
          x.fonts.length
            ? x
            : {
                ...x,
                fonts: (own ? PRESET_THAI : PRESET)
                  .filter((p) => f.some((g) => g.toLowerCase() === p.toLowerCase()))
                  .slice(0, 1),
              },
        );
      },
      () => {},
    );
  }, [open, own]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
    }
  }, [s]);
  useEffect(() => {
    if (!inApp) return;
    const un = listen<{ percent: number; font: string; size: number; text: string; learned: number; skipped: number }>(
      "ocr-train-progress",
      (e) => setTick(e.payload),
    );
    return () => {
      void un.then((f) => f());
    };
  }, []);
  // ตัวอย่างของฟอนต์ที่ชี้ หรือฟอนต์แรกที่เลือก
  const show = hi || s.fonts[0] || "";
  useEffect(() => {
    if (!open || !show) return;
    let live = true;
    const t = setTimeout(() => {
      ocrApi
        .trainPreview(
          show,
          36,
          s.bold,
          false,
          own
            ? "กขคงสวัสดี"
            : [...chars]
                .filter((x) => !/\s/.test(x))
                .slice(0, 12)
                .join(""),
        )
        .then(
          (p) => {
            if (live) setPrev(p);
          },
          () => {
            if (live) setPrev(null);
          },
        );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, show, s.bold, chars, own]);
  return {
    q,
    fontsAll,
    s,
    dbs,
    name,
    own,
    chars,
    setS,
    base,
    setAskOver,
    setErr,
    setDone,
    setBusy,
    setTick,
    kind,
    setChars,
    open,
    busy,
    onClose,
    current,
    setName,
    setBase,
    askOver,
    setQ,
    hi,
    setHi,
    prev: open && show ? prev : null,
    show,
    tick,
    done,
    err,
  };
}
export type TrainBasePg = ReturnType<typeof useTrainBase>;

/** งานฝึกกับนำตัวอักษรจากไฟล์ซับ ต่อจากค่าของ useTrainBase */
export function useTrain(props: TrainDialogProps) {
  const pg = useTrainBase(props);
  const {
    q,
    fontsAll,
    s,
    dbs,
    name,
    own,
    chars,
    setS,
    base,
    setAskOver,
    setErr,
    setDone,
    setBusy,
    setTick,
    kind,
    setChars,
    open,
    busy,
    onClose,
    current,
    setName,
    setBase,
    askOver,
    setQ,
    hi,
    setHi,
    prev,
    show,
    tick,
    done,
    err,
  } = pg;
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? fontsAll.filter((f) => f.toLowerCase().includes(k)) : fontsAll;
  }, [fontsAll, q]);
  const sizes = s.sizes
    .split(/[,; ]/)
    .map((x) => parseFloat(x))
    .filter((x, i, a) => x >= 10 && x <= 200 && a.indexOf(x) === i);
  const exists = dbs.includes(name.trim());
  const why = !name.trim()
    ? "ตั้งชื่อฐานที่จะได้ก่อน"
    : !s.fonts.length
      ? "เลือกฟอนต์อย่างน้อยหนึ่งตัว"
      : !sizes.length
        ? "ใส่ขนาดฟอนต์ 10 ถึง 200 อย่างน้อยหนึ่งขนาด"
        : !own && !chars.trim()
          ? "ใส่ตัวอักษรที่จะฝึก"
          : undefined;
  const toggle = (f: string) =>
    setS((x) => ({ ...x, fonts: x.fonts.includes(f) ? x.fonts.filter((y) => y !== f) : [...x.fonts, f] }));
  const start = async (overwrite: boolean) => {
    if (why) return;
    if (exists && !overwrite && base !== name.trim()) {
      setAskOver(true);
      return;
    }
    setAskOver(false);
    setErr(null);
    setDone(null);
    setBusy(true);
    setTick(null);
    try {
      const r = await ocrApi.train({
        kind,
        name: name.trim(),
        base,
        overwrite,
        fonts: s.fonts,
        sizes,
        bold: s.bold,
        italic: s.italic,
        lines: s.lines,
        chars,
        merged: s.merged,
      });
      setDone(r);
      setOcrCfg({ [kind === "own" ? "ownDb" : "nocrDb"]: r.name });
    } catch (e) {
      setErr(String(e));
    }
    setBusy(false);
  };
  const importChars = async () => {
    const w = window as unknown as { __ocrTrainImport?: string };
    const p = import.meta.env.DEV && w.__ocrTrainImport ? w.__ocrTrainImport : await pickFile("subtitle");
    if (!p) return;
    try {
      const t = await subApi.text(p, false, 0, 0);
      const seen = new Set<string>();
      let out = "";
      for (const c of t.cues)
        for (const ch of c.text.replace(/<[^>]+>|\{\\[^}]*\}/g, ""))
          if (!/\s/.test(ch) && !seen.has(ch)) {
            seen.add(ch);
            out += ch;
          }
      if (out) setChars(out);
    } catch (e) {
      setErr(String(e));
    }
  };
  const label = own ? "ตัวสอนเอง" : "nOCR";
  return {
    open,
    busy,
    onClose,
    label,
    why,
    s,
    sizes,
    start,
    name,
    current,
    setName,
    base,
    setBase,
    dbs,
    setS,
    own,
    chars,
    setChars,
    importChars,
    askOver,
    setAskOver,
    q,
    setQ,
    list,
    hi,
    setHi,
    toggle,
    fontsAll,
    prev,
    show,
    tick,
    done,
    err,
  };
}
export type TrainDialogPg = ReturnType<typeof useTrain>;
