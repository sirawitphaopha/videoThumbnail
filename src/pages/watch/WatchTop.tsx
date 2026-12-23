/* ชื่อหนังกับปุ่มดูข้างนอก เปิดไฟล์อื่น ปิดหนัง อยู่บนแถบชื่อโปรแกรม ไม่กินแถวของตัวเอง (BUGS ข้อ 175.79 "เอาทั้งหมด ไปอยู่บนบาร์")
   แยกจาก WatchPage.tsx (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173) */
import { useState } from "react";
import { createPortal } from "react-dom";
import { IbPlay, IcClose, IcFile, IcWatch } from "../../components/icons";
import { thumbUrl, type Movie } from "../../lib/api";
import type { WatchSt } from "../../lib/watchJob";

/** ขนาดภาพกับเฟรมต่อวินาที ตารางเฟรมยังไม่มาเว้นว่าง */
function metaOf(w: WatchSt) {
  if (!w.table) return w.load === "err" ? "ใช้ปุ่มทีละเฟรมกับเรื่องนี้ไม่ได้" : "";
  const { w: width, h, fps } = w.table;
  return `${width} × ${h} ${fps ? `${fps.toFixed(3).replace(/\.?0+$/, "")} เฟรมต่อวินาที` : ""}`;
}

export default function WatchTop({
  w,
  name,
  movie,
  onOutside,
  onPick,
  onClose,
}: {
  w: WatchSt;
  /** ชื่อไฟล์รวมนามสกุล */
  name: string;
  /** เรื่องนี้ในคลัง ไฟล์ที่ไม่อยู่บนชั้นเป็น null */
  movie: Movie | null;
  onOutside: () => void;
  onPick: () => void;
  onClose: () => void;
}) {
  /** ช่องเสียบบนแถบชื่อโปรแกรม (TitleBar.tsx) */
  const [slot] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]"));
  if (!slot) return null;
  const cover = movie?.thumb ?? movie?.linked?.[0]?.thumb ?? null;
  return createPortal(
    <div className="wtop wtop-bar" data-wtopbar>
      <div className="fchip">
        {cover ? (
          <img className="fthumb" src={thumbUrl(cover) ?? ""} alt="" />
        ) : (
          <div className="fnote">
            <IcWatch size={22} />
          </div>
        )}
        <div>
          <div className="nm" title={w.movie ?? undefined}>
            {name.replace(/\.[^.]+$/, "")}
            <span className="ext">{/\.[^.]+$/.exec(name)?.[0] ?? ""}</span>
          </div>
          <div className="meta" data-wmeta>
            {metaOf(w)}
          </div>
        </div>
      </div>
      <span className="wspace" />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={onOutside}
        title="เปิดด้วยโปรแกรมเล่นที่ตั้งไว้ในหน้าตั้งค่าหัวข้อเปิดเล่นหนัง คลิกขวาบนภาพเลือกโปรแกรมอื่นได้"
        data-woutside
      >
        <IbPlay size={15} />
        ดูในโปรแกรมข้างนอก
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onPick} data-wopen>
        <IcFile size={15} />
        เปิดไฟล์อื่น
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={onClose}
        title="ปิดหนังเรื่องนี้ กลับหน้าเลือกเรื่อง"
        data-wclose
      >
        <IcClose size={15} />
        ปิดหนัง
      </button>
    </div>,
    slot,
  );
}
