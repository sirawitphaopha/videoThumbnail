/* ภาพขยายของหน้าเฟรม (BUGS ข้อ 170 ขั้น 5 · ROADMAP 28.13 28.16 28.19 28.24.4 28.27.6 28.27.7)
   ภาพเต็ม PNG ขนาดจริง ไม่ย่อ · ลูกศรซ้ายขวาเดินทีละเฟรมจริงแม้ตารางหาร 2 4 8 อยู่ · ระหว่างรอภาพเต็มขยายภาพเล็กขึ้นก่อน (เบลอ) พร้อมวงบอกวินาทีที่เหลือ
   เปิดซับได้ เลือกแทร็ก · ปุ่มบันทึกบอกชนิดไฟล์ คัดลอก ส่งไปเป็นปก หัวใจ อยู่แถบบน · คลิกขวาบนภาพได้เมนูเดียวกัน · Esc กลับตาราง */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Dropdown from "../../components/Dropdown";
import {
  IbBack,
  IbFrameNext,
  IbFramePrev,
  IbSave,
  IcCopy,
  IcLike,
  LIKE_PINK,
  IcPoster,
  IcClose,
} from "../../components/icons";
import { thumbUrl } from "../../lib/api";
import { useEscClose } from "../../lib/popup";
import type { Framerate } from "../../lib/vidFrames";
import { clock } from "./grabCalc";
import SaveFormat from "./SaveFormat";
import type { SubOpt } from "./useGrabSubs";

export type ViewerProps = {
  n: number;
  fr: Framerate;
  aspect: number;
  natW: number;
  natH: number;
  thumb: string | null;
  full: string | null;
  left: number | null;
  /** ถอดภาพเต็มของเฟรมนี้ไม่ได้ เหตุผลจากฝั่ง Rust (BUGS ข้อ 194.1) · มีค่าแล้วไม่ขึ้นวงหมุน */
  fail?: string | null;
  liked: boolean;
  saved: boolean;
  likeWhy: string | null;
  fmt: string;
  subOpts: SubOpt[];
  subId: string | null;
  overlay: string | null;
  subErr: string;
  first: number;
  last: number;
  onStep: (d: 1 | -1) => void;
  onClose: () => void;
  onSub: (id: string | null) => void;
  onSave: () => void;
  onCopy: () => void;
  onCover: () => void;
  onLike: () => void;
  onMenu: (e: React.MouseEvent) => void;
  onSize: (w: number, h: number) => void;
};

export default function FrameViewer(p: ViewerProps) {
  useEscClose(true, p.onClose);
  const stage = useRef<HTMLDivElement | null>(null);
  // เปิดแล้วรับโฟกัสไว้ที่ภาพขยาย ลูกศรซ้ายขวาเดินเฟรมได้ทันที (โฟกัสค้างที่ภาพเล็กในตาราง คีย์ลัดข้ามลูกศรตอนโฟกัสอยู่ที่ปุ่ม)
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const w = Math.floor(Math.min(r.width, r.height * p.aspect)),
        h = Math.floor(w / p.aspect);
      setBox({ w, h });
      p.onSize(Math.round(w * (devicePixelRatio || 1)), Math.round(h * (devicePixelRatio || 1)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [p.aspect]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = p.full ? thumbUrl(p.full) : p.thumb;
  const opts = [
    { value: "", label: "ไม่มีซับ" },
    ...p.subOpts.map((o) => ({ value: o.id, label: o.label, note: o.image ? "ซับภาพ" : undefined })),
  ];
  return (
    <div className="gview" ref={root} tabIndex={-1} data-gview={p.n}>
      <div className="gvtop">
        <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose} title="กลับตาราง (Esc)" data-gvback>
          <IbBack size={15} />
          ตาราง
        </button>
        <button
          type="button"
          className="btn btn-ghost gvicon"
          onClick={() => p.onStep(-1)}
          aria-disabled={p.n <= p.first}
          title={p.n <= p.first ? "อยู่เฟรมแรกของเรื่องแล้ว" : "เฟรมก่อนหน้า (ลูกศรซ้าย)"}
          aria-label="เฟรมก่อนหน้า"
          data-gvstep="-1"
        >
          <IbFramePrev />
        </button>
        <span className="gvwhere" data-gvwhere>
          <b>{clock(p.fr.timeAt(p.n))}</b> เฟรม {p.n.toLocaleString("en-US")}
        </span>
        <button
          type="button"
          className="btn btn-ghost gvicon"
          onClick={() => p.onStep(1)}
          aria-disabled={p.n >= p.last}
          title={p.n >= p.last ? "อยู่เฟรมสุดท้ายของเรื่องแล้ว" : "เฟรมถัดไป (ลูกศรขวา)"}
          aria-label="เฟรมถัดไป"
          data-gvstep="1"
        >
          <IbFrameNext />
        </button>
        <span className="gvsize small" data-gvsize>
          {p.full ? `ภาพเต็ม ${p.natW} × ${p.natH}` : "ภาพเล็ก กำลังโหลดภาพเต็ม"}
        </span>
        <span className="gvspace" />
        {p.subOpts.length > 0 && (
          <Dropdown label="ซับ" value={p.subId ?? ""} options={opts} onChange={(v) => p.onSub(v || null)} />
        )}
        <button
          type="button"
          className={"btn btn-ghost btn-sm" + (p.liked ? " on" : "")}
          onClick={p.onLike}
          aria-pressed={p.liked}
          aria-disabled={!!p.likeWhy}
          title={p.likeWhy ?? (p.liked ? "เลิกหัวใจ (H)" : "กดหัวใจ (H)")}
          aria-label={p.liked ? "ชอบแล้ว" : "หัวใจ"}
          data-gvlike
        >
          <IcLike size={15} fill={p.liked} stroke={p.liked ? LIKE_PINK : undefined} />
          <span className="gvlbl">{p.liked ? "ชอบแล้ว" : "หัวใจ"}</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={p.onCopy}
          title="คัดลอกภาพเต็มลงคลิปบอร์ด (Ctrl+C)"
          aria-label="คัดลอก"
          data-gvcopy
        >
          <IcCopy size={15} />
          <span className="gvlbl">คัดลอก</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={p.onCover}
          title="ใช้เฟรมนี้เป็นปกของหนัง ไปหน้าใส่โปสเตอร์เพื่อครอปก่อน"
          aria-label="เป็นปก"
          data-gvcover
        >
          <IcPoster size={15} />
          <span className="gvlbl">เป็นปก</span>
        </button>
        <SaveFormat />
        <button
          type="button"
          className="btn btn-main btn-sm"
          onClick={p.onSave}
          title={p.saved ? "เฟรมนี้บันทึกไว้แล้ว กดแล้วโปรแกรมบอกที่อยู่ไฟล์เดิม" : `บันทึกเป็นไฟล์ ${p.fmt} (Ctrl+S)`}
          data-gvsave
        >
          <IbSave size={15} />
          {p.saved ? "บันทึกแล้ว" : `บันทึก ${p.fmt}`}
        </button>
        <button
          type="button"
          className="btn btn-ghost gvicon"
          onClick={p.onClose}
          aria-label="ปิดภาพขยาย"
          title="ปิดภาพขยาย (Esc)"
        >
          <IcClose />
        </button>
      </div>
      <div
        className="gvstage"
        ref={stage}
        onContextMenu={(e) => {
          e.preventDefault();
          p.onMenu(e);
        }}
      >
        <div className="gvbox" style={{ width: box.w, height: box.h }}>
          {src && (
            <img
              src={src}
              alt=""
              className={"gvimg" + (p.full ? "" : " blur")}
              draggable={false}
              data-gvimg={p.full ? "full" : "thumb"}
            />
          )}
          {p.overlay && <img src={p.overlay} alt="" className="gvsub" draggable={false} data-gvsub />}
          {!p.full && !p.fail && p.left != null && (
            <span
              className="gvring"
              role="status"
              aria-label={`อีกราว ${Math.ceil(p.left / 1000)} วินาที`}
              data-gvring={Math.ceil(p.left / 1000)}
            >
              <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
                <circle cx="27" cy="27" r="23" fill="rgba(0,0,0,.55)" stroke="rgba(255,255,255,.25)" strokeWidth="4" />
                <circle
                  cx="27"
                  cy="27"
                  r="23"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="4"
                  strokeDasharray="36 108"
                  className="gvspin"
                />
              </svg>
              <b>{p.left < 1000 ? "เกือบเสร็จ" : `${Math.ceil(p.left / 1000)} วิ`}</b>
            </span>
          )}
          {!p.full && !p.fail && p.left == null && (
            <span className="gvring" role="status" aria-label="กำลังโหลดภาพเต็ม" data-gvring="0">
              <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
                <circle
                  cx="27"
                  cy="27"
                  r="23"
                  fill="rgba(0,0,0,.55)"
                  stroke="#fff"
                  strokeWidth="4"
                  strokeDasharray="36 108"
                  className="gvspin"
                />
              </svg>
            </span>
          )}
        </div>
        {p.subErr && (
          <div className="gvwarn small" data-gvsuberr>
            เปิดซับไม่ได้ {p.subErr}
          </div>
        )}
        {!p.full && p.fail && (
          <div className="gvwarn small" style={p.subErr ? { bottom: 40 } : undefined} title={p.fail} data-gvfullerr>
            ถอดภาพเต็มของเฟรมนี้ไม่ได้ ภาพที่เห็นเป็นภาพเล็กขยาย ไฟล์หนังช่วงนี้อาจเสีย
          </div>
        )}
      </div>
    </div>
  );
}
