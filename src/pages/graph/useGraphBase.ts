/* ค่าหลักของหน้ากราฟเสียง โหมดกราฟกับแปลงเสียง การเทียบ ไฟล์ ข้อมูล ค่าที่จำ ขนาดกรอบ
   แยกจาก GraphPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 4) เนื้อโค้ดยกมาทั้งก้อน */
import { useRef, useState } from "react";
import type { GraphReq } from "./GraphPage";
import { useLibrary } from "../../lib/library";
import { useToast } from "../../components/Toasts";
import type { GInfo, GOverview, GPsd, GWindow } from "../../lib/api";
import { Prefs, View } from "./common";
import { loadPrefs, SPEK_RES_KEY } from "./graphPrefs";
import { useOvFold } from "../../lib/ovFold";
import { useFitClass } from "../../lib/fitSwitch";
import { usePaneFit } from "./usePaneFit";
import { useLatestRef } from "../../lib/useLatestRef";

export type GraphProps = {
  req: GraphReq | null;
  onConsumed: () => void;
  onBitrate?: (path: string, track?: string) => void;
};

/** โหมดของหน้า กับการเทียบที่เปิดอยู่ · จำระดับโปรแกรม ไปหน้าอื่นแล้วกลับมาอยู่ที่เดิม (คิวแปลงเก็บใน convertJob.ts) */
let lastMode: "graph" | "convert" = "graph";
// tracks แทร็กเสียงของแต่ละไฟล์ (ไม่มี = แทร็กแรก) · เดิมหน้าเทียบใช้แทร็กแรกเสมอ ดูเสียง 2 อยู่แล้วกดเทียบ ได้เสียง 1 มาเทียบ (AUDIT 12 พ.ย. 2569 ข้อ 22)
type CmpState = { files: string[]; note?: string; free?: boolean; tracks?: Record<string, number> } | null;
let lastCmp: CmpState = null;
/** การเทียบที่ออกมาดูกราฟเดี่ยว ใช้ปุ่มกลับไปเทียบ */
let lastBack: CmpState = null;

/** ค่าที่หน้าจำ ไฟล์ที่เปิด ซูม และตัวเลือกกราฟ */
export function useGraphKeep() {
  const [mode, setModeRaw] = useState<"graph" | "convert">(lastMode);
  const setMode = (m: "graph" | "convert") => {
    lastMode = m;
    setModeRaw(m);
  };
  const [cmp, setCmpRaw] = useState(lastCmp);
  const setCmp = (c: CmpState) => {
    lastCmp = c;
    setCmpRaw(c);
  };
  const [cmpBack, setCmpBackRaw] = useState<CmpState>(lastBack);
  const setCmpBack = (c: CmpState) => {
    lastBack = c;
    setCmpBackRaw(c);
  };
  const [tagFor, setTagFor] = useState<string | null>(null);
  const modeRef = useLatestRef(cmp ? "graph" : mode);
  const { movies } = useLibrary();
  const toast = useToast();
  /** ตัวรับไฟล์ที่ลากลงทะเบียนครั้งเดียว ใช้ตัวแจ้งเตือนล่าสุดผ่านตัวนี้ */
  const toastRef = useLatestRef(toast);
  const [path, setPath] = useState<string | null>(null);
  const [info, setInfo] = useState<GInfo | null>(null);
  /** รายละเอียด codec ของแต่ละแทร็กเสียง (MediaInfo) เช่น MPEG-1 Layer 3 (LAME 3.99r) · พี่กันถาม 10 พ.ย. 2569 */
  const [codecDetail, setCodecDetail] = useState<(string | null)[]>([]);
  const [track, setTrack] = useState(0);
  /** ภาพรวมพร้อมไฟล์และแทร็กที่อ่านมา · เปลี่ยนแทร็กแล้วหน้าจอวาดหนึ่งรอบก่อนล้างค่า ช่องของแทร็กใหม่ต้องไม่ไปหยิบข้อมูลแทร็กเก่า (เจอตอนเทส 7 พ.ย. 2569 หน้าว่างทั้งโปรแกรม) */
  const [ovRaw, setOvRaw] = useState<{ key: string; o: GOverview } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [readSince, setReadSince] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  /** กดอ่านใหม่ หรือกดกราฟเสียงเรื่องเดิมซ้ำตอนอ่านไม่สำเร็จ */
  const [nonce, setNonce] = useState(0);
  /** เปิดมาพร้อมเวลา (ปุ่มดูกราฟเสียงช่วงนี้) ไม่ต้องย้ายไปกลางเรื่องตอนภาพรวมเสร็จ */
  const jumpedRef = useRef(false);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const view = prefs.view;
  const [ovFold] = useOvFold();
  // หน้าความดัง รวมทุกช่อง (LUFS) · L · R · เทียบซ้ายขวา (dB แบบซ้อนเทียบเดิม)
  const [loudMode, setLoudMode] = useState<"mix" | "FL" | "FR" | "lr">("mix");
  const [swSnap, setSwSnap] = useState<{ theme: string; color: string; old: string } | null>(null);
  const [spekRes, setSpekRes] = useState<"fine" | "coarse">(() => {
    try {
      return localStorage.getItem(SPEK_RES_KEY) === "coarse" ? "coarse" : "fine";
    } catch {
      return "fine";
    }
  });
  const [zoom, setZoom] = useState<number | "all">("all");
  const [center, setCenter] = useState(0);
  const [tip, setTip] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [win, setWin] = useState<GWindow | null>(null);
  const [winFail, setWinFail] = useState<string | null>(null);
  /** นับครั้งที่กดรีเซ็ต หน้าวิเคราะห์เก็บซูมแนวตั้งของตัวเอง ใช้ค่านี้สั่งคืน */
  const [resetN, setResetN] = useState(0);
  // หัวกราฟแคบสลับปุ่มแถวเป็นดรอปดาวน์ตามที่ว่างจริง (BUGS ข้อ 76)
  useFitClass(".ag[data-graph] .plothead");
  const [psd, setPsd] = useState<GPsd | null>(null);
  const [psdCh, setPsdCh] = useState("mix");
  const [psdLog, setPsdLog] = useState(true);
  const [psdSize, setPsdSize] = useState(4096);
  const [psdF, setPsdF] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null);
  const [plotW, setPlotW] = useState(600);
  return {
    mode,
    setModeRaw,
    setMode,
    cmp,
    setCmpRaw,
    setCmp,
    cmpBack,
    setCmpBackRaw,
    setCmpBack,
    tagFor,
    setTagFor,
    modeRef,
    movies,
    toast,
    toastRef,
    path,
    setPath,
    info,
    setInfo,
    codecDetail,
    setCodecDetail,
    track,
    setTrack,
    ovRaw,
    setOvRaw,
    progress,
    setProgress,
    readSince,
    setReadSince,
    error,
    setError,
    nonce,
    setNonce,
    jumpedRef,
    prefs,
    setPrefs,
    view,
    ovFold,
    loudMode,
    setLoudMode,
    swSnap,
    setSwSnap,
    spekRes,
    setSpekRes,
    zoom,
    setZoom,
    center,
    setCenter,
    tip,
    setTip,
    hover,
    setHover,
    hidden,
    setHidden,
    win,
    setWin,
    winFail,
    setWinFail,
    resetN,
    setResetN,
    psd,
    setPsd,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    psdF,
    setPsdF,
    showTable,
    setShowTable,
    boxEl,
    setBoxEl,
    plotW,
    setPlotW,
  };
}
export type GraphKeep = GraphProps & ReturnType<typeof useGraphKeep>;

export function useGraphBase(p: GraphProps) {
  const { req, onConsumed, onBitrate } = p;
  const g1 = { ...p, ...useGraphKeep() };
  const {
    mode,
    setModeRaw,
    setMode,
    cmp,
    setCmpRaw,
    setCmp,
    cmpBack,
    setCmpBackRaw,
    setCmpBack,
    tagFor,
    setTagFor,
    modeRef,
    movies,
    toast,
    toastRef,
    path,
    setPath,
    info,
    setInfo,
    codecDetail,
    setCodecDetail,
    track,
    setTrack,
    ovRaw,
    setOvRaw,
    progress,
    setProgress,
    readSince,
    setReadSince,
    error,
    setError,
    nonce,
    setNonce,
    jumpedRef,
    prefs,
    setPrefs,
    view,
    ovFold,
    loudMode,
    setLoudMode,
    swSnap,
    setSwSnap,
    spekRes,
    setSpekRes,
    zoom,
    setZoom,
    center,
    setCenter,
    tip,
    setTip,
    hover,
    setHover,
    hidden,
    setHidden,
    win,
    setWin,
    winFail,
    setWinFail,
    resetN,
    setResetN,
    psd,
    setPsd,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    psdF,
    setPsdF,
    showTable,
    setShowTable,
    boxEl,
    setBoxEl,
    plotW,
    setPlotW,
  } = g1;
  const g2 = { ...g1, ...usePaneFit(g1) };
  const { plotRef, paneH, setPaneH, exportRef, laneAdj, setLaneAdj } = g2;

  // view กับ zoomOfRef ย้ายขึ้นมาจากชุดมุมมอง เพราะ effect ในชุดนี้กับชุดไฟล์อ่านค่าทั้งสอง (BUGS ข้อ 155 ขั้น 4)
  const zoomOfRef = useRef<Partial<Record<View, { zoom: number | "all"; center: number }>>>({});
  return {
    mode,
    setModeRaw,
    setMode,
    cmp,
    setCmpRaw,
    setCmp,
    cmpBack,
    setCmpBackRaw,
    setCmpBack,
    tagFor,
    setTagFor,
    modeRef,
    movies,
    toast,
    toastRef,
    path,
    setPath,
    info,
    setInfo,
    codecDetail,
    setCodecDetail,
    track,
    setTrack,
    ovRaw,
    setOvRaw,
    progress,
    setProgress,
    readSince,
    setReadSince,
    error,
    setError,
    nonce,
    setNonce,
    jumpedRef,
    prefs,
    setPrefs,
    ovFold,
    loudMode,
    setLoudMode,
    swSnap,
    setSwSnap,
    spekRes,
    setSpekRes,
    zoom,
    setZoom,
    center,
    setCenter,
    tip,
    setTip,
    hover,
    setHover,
    hidden,
    setHidden,
    win,
    setWin,
    winFail,
    setWinFail,
    resetN,
    setResetN,
    psd,
    setPsd,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    psdF,
    setPsdF,
    showTable,
    setShowTable,
    boxEl,
    setBoxEl,
    plotW,
    setPlotW,
    plotRef,
    paneH,
    setPaneH,
    exportRef,
    laneAdj,
    setLaneAdj,
    view,
    zoomOfRef,
    req,
    onConsumed,
    onBitrate,
  };
}
