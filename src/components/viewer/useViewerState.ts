/* ค่าที่ตัวดูรูปเต็มจอจำไว้ กับการเปิดปิดเมนู · ลำดับ hook ห้ามสลับ ต่อด้วย useViewerKeys.ts */
import { useEffect, useRef, useState } from "react";
import { useEscClose } from "../../lib/popup";
import type { BarPos, ViewerProps } from "./viewerBase";

/** ด้านของแถบควบคุมที่จำไว้รอบก่อน */
const savedBar = (): BarPos => {
  try {
    const v = localStorage.getItem("ms.viewerBar");
    if (v === "top" || v === "left" || v === "right") return v;
  } catch {
    /* เบราว์เซอร์บางเครื่องปิดที่เก็บข้อมูล ใช้ค่าเริ่มต้นไป */
  }
  return "bottom";
};

export function useViewerState({ src, info, onClose }: ViewerProps) {
  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(false); // เปิดเสร็จแล้ว → สลับ transition ซูมให้ไว
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [rot, setRot] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [zoomMenu, setZoomMenu] = useState(false);
  const [renderMenu, setRenderMenu] = useState(false);
  const [actionMenu, setActionMenu] = useState(false);
  const [imgRendering, setImgRendering] = useState<"auto" | "pixelated">("auto");
  const [showHelp, setShowHelp] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);
  const [noteEditing, setNoteEditing] = useState(false);
  const [noteVal, setNoteVal] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null);
  const [bytes, setBytes] = useState<number | null>(info?.sizeBytes ?? null);
  const [curSrc, setCurSrc] = useState(src);
  const [fullLoaded, setFullLoaded] = useState(false);
  // 🆕 ต่างจากต้นฉบับ — ฟังการย่อ/ขยายหน้าต่าง ไม่งั้นขอบเขตลากเพี้ยนหลังย่อจอ
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  // ย้ายแถบควบคุมได้ 4 ด้าน รูปบางรูปมีเนื้อหาสำคัญอยู่ล่าง แถบที่อยู่ล่างจะบังพอดี · จำไว้ในเครื่อง
  const [barPos, setBarPos] = useState<BarPos>(savedBar);
  const [barMenu, setBarMenu] = useState(false);
  // ชี้แถบอยู่หรือเปล่า — ไม่ได้ใช้ก็จางลงให้เห็นรูปข้างหลังชัด (พี่กันสั่ง 29 ส.ค. 2569)
  const [barHover, setBarHover] = useState(false);

  const drag = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const touch = useRef<{
    mode: "pinch" | "pan";
    d?: number;
    s?: number;
    x?: number;
    y?: number;
    tx?: number;
    ty?: number;
  } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // เลื่อนรูป (ลูกศร) → รีเซ็ตซูม/หมุน + โหลดรูปใหม่ (ไม่ remount → สลับลื่น) · ตั้งค่าก่อนวาด ไม่วาดรูปเก่าด้วยค่าที่รีเซ็ตแล้ว
  if (curSrc !== src) {
    setScale(1);
    setTx(0);
    setTy(0);
    setRot(0);
    setFullLoaded(false);
    setCurSrc(src);
    setBytes(info?.sizeBytes ?? null);
    setNoteEditing(false);
  }
  // 🆕 ต่างจากต้นฉบับ — รูปที่โหลดเสร็จทันที (data URL) onLoad ยิงก่อนตัวฟังพร้อมแล้วไม่ยิงอีก
  // รูปเต็มค้างความทึบศูนย์ เห็นแต่รูปย่อเบลอตลอดไป (BUGS ข้อ 175.20 ภาพเฟรมขนาดเต็มจากหน้าต่างเลือกช่วง) · โหลดเสร็จแล้วตั้งเป็นโหลดแล้วเลย
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setDim({ w: el.naturalWidth, h: el.naturalHeight });
      setFullLoaded(true);
    }
  }, [curSrc]);

  const moveBar = (pos: BarPos) => {
    setBarPos(pos);
    setBarMenu(false);
    try {
      localStorage.setItem("ms.viewerBar", pos);
    } catch {
      /* ไม่จำก็ไม่เป็นไร */
    }
  };

  useEffect(() => {
    const read = () => setView({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  const doClose = () => {
    setOpen(false);
    setTimeout(onClose, 320);
  };
  useEscClose(true, doClose);
  /** คลิกที่รูป = ปิด popup ทั้งหมด */
  const closeMenus = () => {
    setShowHelp(false);
    setRenderMenu(false);
    setZoomMenu(false);
    setActionMenu(false);
    setShowInfo(false);
  };
  /** กดฟังก์ชันอื่น = ปิดเมนูที่ค้าง (ไม่แตะแผงข้อมูล) */
  const dismissPopups = () => {
    setShowHelp(false);
    setRenderMenu(false);
    setZoomMenu(false);
    setActionMenu(false);
  };
  const toggleMenu = (which: "help" | "zoom" | "render" | "action") => {
    setShowHelp(which === "help" ? (v) => !v : false);
    setZoomMenu(which === "zoom" ? (v) => !v : false);
    setRenderMenu(which === "render" ? (v) => !v : false);
    setActionMenu(which === "action" ? (v) => !v : false);
  };
  return {
    open,
    setOpen,
    settled,
    setSettled,
    scale,
    setScale,
    tx,
    setTx,
    ty,
    setTy,
    rot,
    setRot,
    dragging,
    setDragging,
    showInfo,
    setShowInfo,
    zoomMenu,
    setZoomMenu,
    renderMenu,
    setRenderMenu,
    actionMenu,
    setActionMenu,
    imgRendering,
    setImgRendering,
    showHelp,
    hintVisible,
    setHintVisible,
    noteEditing,
    setNoteEditing,
    noteVal,
    setNoteVal,
    noteSaving,
    setNoteSaving,
    dim,
    setDim,
    bytes,
    curSrc,
    fullLoaded,
    setFullLoaded,
    view,
    barPos,
    barMenu,
    setBarMenu,
    barHover,
    setBarHover,
    drag,
    touch,
    imgRef,
    moveBar,
    doClose,
    closeMenus,
    dismissPopups,
    toggleMenu,
  };
}

export type ViewerState = ReturnType<typeof useViewerState>;
