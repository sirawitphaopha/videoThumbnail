/* อ่านไฟล์ที่เทียบทีละไฟล์ (แยกจาก useCmpData.ts BUGS ข้อ 1194) */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { CmpProps } from "../useCmpData";
import { setLabels } from "../cmpLabels";
import { useFitClass } from "../../../lib/fitSwitch";
import { useToast } from "../../../components/Toasts";
import { EMPTY, Side } from "../compareParts";
import { overviewOnce, View } from "../common";
import { type GProgress, type GPsd, graphApi, inApp } from "../../../lib/api";

/** ไฟล์ที่เทียบ ค่าที่หน้าจำ และการอ่านทีละไฟล์ */
export function useCmpRead(pg: CmpProps) {
  const { files, tracks, free } = pg;
  const n = files.length;
  const trOf = (p: string) => tracks?.[p] ?? 0;
  setLabels(
    files.map((_, i) => (!free && i < 2 ? ["ต้นฉบับ", "หลังแปลง"][i] : `ไฟล์ ${i + 1}`)),
    !free && n === 2,
  );
  const allTxt = n === 2 ? "สองไฟล์" : `ทั้ง ${n} ไฟล์`;
  useFitClass(".ag[data-graph] .plothead");
  const toast = useToast();
  const [sides, setSides] = useState<Record<string, Side>>({});
  const [tab, setTab] = useState<View>("wave");
  const [zoom, setZoom] = useState<number | "all">("all");
  const [center, setCenter] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [cmpCh, setCmpCh] = useState<string>("");
  const [psdCh, setPsdCh] = useState("mix");
  const [psdSpan, setPsdSpan] = useState<number | "all">("all");
  const [psd, setPsd] = useState<{ key: string; list: GPsd[] } | null>(null);
  const [psdF, setPsdF] = useState<number | null>(null);
  const [wide, setWide] = useState(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const [paneH, setPaneH] = useState(0);
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPaneH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });

  // อ่านทีละไฟล์ตามลำดับ (ฝั่ง Rust คำขอใหม่หยุดคำขอเก่า) · ไฟล์ที่อ่านแล้วไม่อ่านซ้ำตอนเพิ่มไฟล์
  const readDone = useRef(new Set<string>());
  const filesKey = files.join("\n");
  useEffect(() => {
    let live = true,
      off: (() => void) | undefined;
    const patch = (p: string, v: Partial<Side>) => setSides((s) => ({ ...s, [p]: { ...(s[p] ?? EMPTY), ...v } }));
    if (inApp)
      listen<GProgress>("graph-progress", (e) => {
        if (live && files.includes(e.payload.path)) patch(e.payload.path, { pct: e.payload.percent });
      }).then((u) => {
        if (live) off = u;
        else u();
      });
    (async () => {
      for (const p of files) {
        if (!live) return;
        if (readDone.current.has(p)) continue;
        try {
          const info = await graphApi.info(p);
          if (!live) return;
          patch(p, { info, pct: 0, since: Date.now() });
          const ov = await overviewOnce(p, trOf(p));
          if (!live) return;
          patch(p, { ov, pct: null, err: ov ? null : "หยุดอ่านเสียงแล้ว" });
        } catch (e) {
          if (live) patch(p, { err: String(e), pct: null });
        }
        if (live) readDone.current.add(p);
      }
    })();
    return () => {
      live = false;
      off?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesKey]);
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
  };
}
export type D1 = CmpProps & ReturnType<typeof useCmpRead>;
