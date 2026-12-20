/* ค่าที่บิตเรตแบบเดิมจำ ไฟล์ วิธีคิด ตัวเลือกกราฟ ซูม เมนู และการวางเมนู
   แยกจาก BitrateClassic.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BrInfo, BrTrack } from "../../lib/api";
import { MODES, Mode, Raw, store } from "./classicParts";
import { useBvListen } from "./useBvListen";
import { useBvMenus } from "./useBvMenus";

export type BvProps = {
  initialPath?: string | null;
  initialTrack?: string | null;
  onConsumed?: () => void;
  onCurrent?: (path: string | null, track: string | null) => void;
};

export function useBvState(p: BvProps) {
  const { initialPath = null, initialTrack = null, onConsumed, onCurrent } = p;
  const [path, setPath] = useState<string | null>(null);
  const [info, setInfo] = useState<BrInfo | null>(null);
  const [modeSel, setModeState] = useState<Mode>(() =>
    MODES.some((m) => m.id === store.get("bv-mode")) ? (store.get("bv-mode") as Mode) : "sec",
  );
  /** แทร็กเสียงคิดได้แบบต่อวินาทีอย่างเดียว (ไม่มีคีย์เฟรมกับชนิดเฟรม) · ค่าที่เลือกไว้ยังจำอยู่ */
  const audio = info?.kind === "audio";
  const mode: Mode = audio ? "sec" : modeSel;
  /** แทร็กที่อ่านอยู่ (v a0 a1 …) · รายชื่อแทร็กที่ให้เลือกก่อนเปิด (ชื่อ track ใช้กับติดตามเมาส์แล้ว) */
  const [stream, setStream] = useState("");
  const [choose, setChoose] = useState<{ path: string; tracks: BrTrack[] } | null>(null);
  const askRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState("");
  const [ver, setVer] = useState(0);
  const [cur, setCur] = useState<number | null>(null);
  const [track, setTrack] = useState(true);
  const [showCur, setShowCur] = useState(true);
  const [auto, setAuto] = useState(false);
  const [grad, setGrad] = useState(true);
  const [gradHead, setGradHead] = useState(true);
  /** เว้นช่องระหว่างแท่ง ค่าตั้งต้นเปิด จำค่าไว้ (BUGS ข้อ 44) */
  const [gaps, setGapsState] = useState(() => store.get("bv-gaps") !== "0");
  const toggleGaps = () =>
    setGapsState((v) => {
      store.set("bv-gaps", v ? "0" : "1");
      return !v;
    });
  const [marks, setMarks] = useState({ avg: false, max: false, min: false });
  const [zoom, setZoom] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [topBand, setTopBand] = useState(false);
  const menus = useBvMenus();
  const raw = useRef<Raw | undefined>(undefined);
  const run = useRef(0);
  /** ตัวฟังเหตุการณ์พร้อมแล้ว · เริ่มอ่านหลังจากนี้ ข้อมูลก้อนแรกไม่หลุด */
  const ready = useRef<Promise<void>>(Promise.resolve());
  const drag = useRef<{ x: number; t: number; moved: boolean } | null>(null);
  /** กระโดดไป I เฟรมแล้ว เคอร์เซอร์ค้างไว้จนกว่าเมาส์จะขยับในกราฟอีกครั้ง */
  const hold = useRef(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  // บอกไฟล์กับแทร็กที่เปิดอยู่ให้แถบปุ่มคู่ด้านบน กดแบบชั้นหนังแล้วตามไปด้วย (BUGS ข้อ 83 85)
  useEffect(() => {
    onCurrent?.(path, info?.track ?? (stream || null));
  }, [path, info, stream]); // eslint-disable-line react-hooks/exhaustive-deps
  const [box, setBox] = useState({ w: 600, h: 300 });

  useLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: Math.max(50, el.clientWidth), h: Math.max(50, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useBvListen({ raw, run, readyRef: ready, setVer, setRunning, setErr });

  return {
    path,
    setPath,
    info,
    setInfo,
    modeSel,
    setModeState,
    audio,
    mode,
    stream,
    setStream,
    choose,
    setChoose,
    askRef,
    running,
    setRunning,
    err,
    setErr,
    ver,
    setVer,
    cur,
    setCur,
    track,
    setTrack,
    showCur,
    setShowCur,
    auto,
    setAuto,
    grad,
    setGrad,
    gradHead,
    setGradHead,
    gaps,
    setGapsState,
    toggleGaps,
    marks,
    setMarks,
    zoom,
    setZoom,
    sel,
    setSel,
    topBand,
    setTopBand,
    raw,
    run,
    ready,
    drag,
    hold,
    plotRef,
    cvRef,
    ...menus,
    box,
    setBox,
    initialPath,
    initialTrack,
    onConsumed,
    onCurrent,
  };
}
