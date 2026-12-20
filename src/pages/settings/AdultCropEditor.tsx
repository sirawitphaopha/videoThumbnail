/* หน้าครอปละเอียดระดับจุดภาพ (BUGS ข้อ 662 · แนวคิดสำคัญจาก D:\งาน claude\ครอปปกเอง.html)
   หน้าต่างใหญ่ตามจอ รูปแนวนอนเต็มพื้นที่ รูปแนวตั้งอยู่กลางช่อง · ตัวครอปอยู่ PixelCropStage.tsx ใช้ร่วมกับหน้าต่างตั้งค่าปก (BUGS ข้อ 741)
   บันทึกแล้วยืนยันและจับคู่ปกเหมือนเดิม */
import { CodeText } from "../../components/JavCode";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { IbSave, IcClose } from "../../components/icons";
import PixelCropStage from "./PixelCropStage";
import type { Size } from "./pixelStage";
import type { Turn } from "./pixelTurn";
import { usePixelCrop } from "./usePixelCrop";
import { isTurned } from "./coverParts";

export const CROP_HINT =
  "ลากขอบปรับกรอบ ลากในกรอบย้ายกรอบ ลากนอกกรอบหรือคลิกขวาลากเลื่อนภาพ ล้อเมาส์ซูม ลูกศรขยับ 1 จุด Shift 5 จุด";

type Props = {
  code: string;
  src: string | string[];
  /** ไฟล์รูป ให้ตัวช่วยหาสันเปิดดู · ว่างคือไม่ใช่ปกกาง ไม่ขึ้นตัวช่วย */
  path: string | null;
  /** คำบนปุ่มบันทึก หน้าที่ไม่ได้จับคู่ปกบอกเอง */
  saveLabel?: string;
  x: number;
  w: number;
  y?: number;
  h?: number;
  width?: number;
  height?: string;
  onClose: () => void;
  /** หมุน พลิก เอียง ที่ตั้งไว้แล้ว หน้านี้แสดงรูปตามนั้น กรอบนับบนรูปที่หมุนแล้ว (BUGS ข้อ 682.4) */
  turn?: Turn;
  /** หน้านี้กำลังจะขึ้นจอในเฟรมนี้ หน้าต่างที่เปิดมาซ่อนตัวตอนนี้ ไม่ใช่ตอนกด ไม่งั้นเห็นหน้าข้างหลังแวบหนึ่งระหว่างรอรูป (BUGS ข้อ 896) */
  onReady?: () => void;
  /** กรอบนี้ยังไม่เคยบันทึกหรือยังไม่ยืนยัน กดบันทึกได้เลยโดยไม่ต้องขยับ */
  fresh?: boolean;
  /** คืน false คือไม่สำเร็จ หน้านี้ยังเปิดอยู่ให้ลองใหม่ (BUGS ข้อ 682.5) */
  onSave: (x: number, w: number, y: number, h: number) => Promise<boolean>;
};

/** ปกกางเต็มใบขนาดมาตรฐาน · รูปแนวตั้งใช้หน้าต่างขนาดนี้ รูปอยู่กลางช่อง หน้าต่างไม่แคบลงตามรูป (BUGS ข้อ 742.1 พี่กัน "ใช้ตัวเดียวกันกับเเนวนอนนะ") */
const WIDE: Size = { w: 800, h: 538 };

/** ขนาดหน้าต่างที่ใหญ่สุดในจอ ที่ช่องภาพได้สัดส่วนเดียวกับรูปพอดี */
function fitSize(dlg: HTMLElement, view: HTMLElement, n: Size): Size | null {
  const extraW = dlg.clientWidth - view.clientWidth,
    extraH = dlg.clientHeight - view.clientHeight;
  const maxW = Math.max(600, window.innerWidth - 48),
    maxH = Math.max(420, window.innerHeight - 48);
  const s = Math.min((maxW - extraW) / n.w, (maxH - extraH) / n.h);
  if (s <= 0) return null;
  return { w: Math.min(maxW, Math.round(n.w * s + extraW)), h: Math.min(maxH, Math.round(n.h * s + extraH)) };
}

/** ขนาดครั้งล่าสุด เปิดครั้งถัดไปขึ้นขนาดนี้ตั้งแต่ยังรอรูป ปกส่วนใหญ่ได้สัดส่วนเดียวกัน */
let lastSize: Size | null = null;

export default function AdultCropEditor(p: Props) {
  const crop = usePixelCrop({ src: p.src, start: { x: p.x, w: p.w, y: p.y, h: p.h }, turn: p.turn, fit: "auto" });
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState<Size | null>(lastSize);
  const { nat, part, viewerRef, failed } = crop;
  // วัดก่อนหน้าจอวาด หน้าต่างขึ้นขนาดจริงตั้งแต่เฟรมแรก เดิมขึ้นเล็กแวบหนึ่งแล้วค่อยขยาย (BUGS ข้อ 860)
  useLayoutEffect(() => {
    if (!nat) return;
    const fit = () => {
      const view = viewerRef.current,
        dlg = view?.closest<HTMLElement>(".dlg");
      const next = view && dlg ? fitSize(dlg, view, nat.w >= nat.h ? nat : WIDE) : null;
      if (!next) return;
      lastSize = next;
      setSize((prev) => (prev && Math.abs(prev.w - next.w) < 2 && Math.abs(prev.h - next.h) < 2 ? prev : next));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [nat, viewerRef]);
  /** ยังไม่ขยับกรอบ ไม่มีอะไรให้บันทึก (BUGS ข้อ 882) */
  const same = !p.fresh && !crop.changed;
  const save = async () => {
    if (!part || busy || same) return;
    setBusy(true);
    try {
      if (await p.onSave(part.x, part.w, part.y, part.h)) p.onClose();
    } finally {
      setBusy(false);
    }
  };
  // รูปยังไม่พร้อม ยังไม่ขึ้นหน้าต่างเปล่า เดิมเห็นหน้าว่างแวบหนึ่งก่อนรูปมา (BUGS ข้อ 876.1) · เปิดนานเกินครึ่งวินาทีค่อยขึ้นบอกว่ากำลังเปิด
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (nat) return;
    const t = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(t);
  }, [nat]);
  const up = !!nat || failed || slow;
  const readyRef = useRef(p.onReady);
  useLayoutEffect(() => {
    readyRef.current = p.onReady;
  });
  useLayoutEffect(() => {
    if (up) readyRef.current?.();
  }, [up]);
  const wait = busy || !nat;
  if (!up) return null;
  return (
    <Dialog
      open
      onClose={p.onClose}
      kind="work"
      width={size?.w ?? p.width ?? 1600}
      height={size ? `${size.h}px` : (p.height ?? "calc(100vh - 48px)")}
      title={
        <>
          ครอปละเอียด <CodeText text={p.code} />
        </>
      }
      actions={
        <>
          <span className="small pxc-hintbar">{CROP_HINT}</span>
          <div className="pxc-acts">
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) p.onClose();
              }}
            >
              <IcClose size={14} />
              ยกเลิก
            </button>
            <button
              type="button"
              className={"btn " + (wait ? "btn-wait" : same ? "btn-ghost pxc-idle" : "btn-main")}
              aria-disabled={wait || same || undefined}
              title={
                failed ? "เปิดรูปนี้ไม่ได้" : !nat ? "กำลังเปิดรูป" : same ? "ยังไม่ได้ขยับกรอบ ขยับหรือครอปใหม่แล้วจะกดได้" : undefined
              }
              onClick={() => void save()}
              data-pxc-save
            >
              <IbSave size={14} />
              {busy ? "กำลังบันทึก…" : (p.saveLabel ?? "บันทึก ยืนยัน และจับคู่")}
            </button>
          </div>
        </>
      }
    >
      {nat ? (
        <PixelCropStage crop={crop} path={isTurned(p.turn) ? null : p.path} />
      ) : failed ? (
        <div className="hint e" role="alert" data-pxc-failed>
          เปิดรูปนี้ไม่ได้ ไฟล์อาจถูกย้าย ถูกลบ หรือเสีย กดยกเลิกแล้วเลือกรูปใหม่
        </div>
      ) : (
        <div className="small">กำลังเปิดรูป…</div>
      )}
    </Dialog>
  );
}
