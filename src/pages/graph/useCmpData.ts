/* ไฟล์ที่เทียบ ภาพรวมของแต่ละไฟล์ แท็บ ซูม ช่องที่ซ่อน ผลต่าง และการเพิ่มไฟล์
   แยกจาก CompareView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { useMemo } from "react";
import { useCmpRead } from "./cmp/useCmpRead";
import { useCmpZoom } from "./cmp/useCmpZoom";
import { diffOf, type DiffResult } from "../../lib/graphDiff";
import { pickFile } from "../../lib/api";

export type CmpProps = {
  files: string[];
  tracks?: Record<string, number>;
  note?: string;
  free?: boolean;
  onFiles: (files: string[], freed?: boolean) => void;
  onSingle: (p: string) => void;
  onBack: () => void;
  onClose: () => void;
};

type Side = Parameters<typeof diffOf>[0];
/** ผลเทียบของแต่ละคู่ จำผูกกับภาพรวมของไฟล์ เพิ่มไฟล์แล้วไม่คิดคู่เดิมซ้ำ ภาพรวมถูกทิ้งเมื่อไหร่ผลหายตาม */
const diffMem = new WeakMap<Side["ov"], WeakMap<Side["ov"], DiffResult>>();
function diffOnce(a: Side, b: Side): DiffResult {
  const mem = diffMem.get(a.ov) ?? new WeakMap<Side["ov"], DiffResult>();
  diffMem.set(a.ov, mem);
  const got = mem.get(b.ov) ?? diffOf(a, b);
  mem.set(b.ov, got);
  return got;
}

export function useCmpData(p: CmpProps) {
  const { files, tracks, note, free, onFiles, onSingle, onBack, onClose } = p;
  const g1 = { ...p, ...useCmpRead(p) };
  const {
    n,
    trOf,
    allTxt,
    toast,
    sides,
    setSides,
    tab,
    setTab,
    zoom,
    setZoom,
    center,
    setCenter,
    hidden,
    setHidden,
    cmpCh,
    setCmpCh,
    psdCh,
    setPsdCh,
    psdSpan,
    setPsdSpan,
    psd,
    setPsd,
    psdF,
    setPsdF,
    wide,
    setWide,
    plotRef,
    paneH,
    setPaneH,
    readDone,
    filesKey,
  } = g1;
  const g2 = { ...g1, ...useCmpZoom(g1) };
  const {
    S,
    T,
    NM,
    union,
    vis,
    lens,
    dur,
    span,
    t0,
    t1,
    resetN,
    setResetN,
    vz,
    setVz,
    vrSpec,
    vrLoud,
    vrCmp,
    vrSpek,
    vrPsd,
    hrPsd,
    vrNow,
    panT,
    setSpan,
    zoomReset,
    settings,
    zoomOf,
    switchTab,
  } = g2;
  const nyq = T.map((t) => (t?.rate ?? 48000) / 2),
    maxNyq = Math.max(...nyq);
  const common = NM[0].filter((c) => NM.every((x) => x.includes(c)));
  // ไฟล์ยาวไม่เท่ากัน เช่นตั้งความเร็วเสียงตอนแปลง เทียบตามเวลาตรง ๆ ไม่ได้ (ผู้ช่วยตรวจขั้น 10 ข้อ 24)
  const known = lens.filter((x) => x > 0);
  const lenDiff = known.length > 1 && Math.max(...known) - Math.min(...known) > Math.max(1, Math.max(...known) * 0.01);
  const cmpUse = common.includes(cmpCh) ? cmpCh : (common[0] ?? "");
  const ready = S.every((s) => !!s.ov) && T.every((t) => !!t);
  // ทุกไฟล์เทียบกับไฟล์แรก
  const diffs = useMemo(() => {
    if (!ready) return null;
    const side = (i: number) => ({ ov: S[i].ov!, names: NM[i], rate: T[i]!.rate });
    return files.slice(1).map((_, k) => diffOnce(side(0), side(k + 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesKey, ready]);
  const nameOf = (p: string) => p.split(/[\\/]/).pop() ?? p;
  const toggleCh = (c: string) =>
    setHidden((h) => (h.includes(c) ? h.filter((x) => x !== c) : vis.length > 1 ? [...h, c] : h));
  // เพิ่มไฟล์เทียบได้สูงสุด 4 ไฟล์ (พี่กันเคาะ 9 พ.ย. 2569 "ตามนั้น")
  const addFile = async () => {
    const f = await pickFile("media");
    if (!f) return;
    if (files.some((p) => p.toLowerCase() === f.toLowerCase())) {
      toast({ kind: "warn", ms: 6000, key: "graph-pick", title: "ไฟล์นี้อยู่ในการเทียบแล้ว" });
      return;
    }
    onFiles([...files, f]);
  };

  return {
    n,
    trOf,
    allTxt,
    toast,
    sides,
    setSides,
    tab,
    setTab,
    zoom,
    setZoom,
    center,
    setCenter,
    hidden,
    setHidden,
    cmpCh,
    setCmpCh,
    psdCh,
    setPsdCh,
    psdSpan,
    setPsdSpan,
    psd,
    setPsd,
    psdF,
    setPsdF,
    wide,
    setWide,
    plotRef,
    paneH,
    setPaneH,
    readDone,
    filesKey,
    S,
    T,
    NM,
    union,
    vis,
    lens,
    dur,
    span,
    t0,
    t1,
    resetN,
    setResetN,
    vz,
    setVz,
    vrSpec,
    vrLoud,
    vrCmp,
    vrSpek,
    vrPsd,
    hrPsd,
    vrNow,
    panT,
    setSpan,
    zoomReset,
    settings,
    zoomOf,
    switchTab,
    nyq,
    maxNyq,
    common,
    known,
    lenDiff,
    cmpUse,
    ready,
    diffs,
    nameOf,
    toggleCh,
    addFile,
    files,
    tracks,
    note,
    free,
    onFiles,
    onSingle,
    onBack,
    onClose,
  };
}
