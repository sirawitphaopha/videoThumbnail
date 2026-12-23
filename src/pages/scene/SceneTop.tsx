/* ชื่อเรื่องกับปุ่มของหน้าฉาก อยู่บนแถบชื่อโปรแกรมแบบเดียวกับหน้าดูหนัง (BUGS ข้อ 1112) */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IcFile, IcWatch } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import { thumbUrl } from "../../lib/api";
import MovieMenu from "./MovieMenu";
import type { ScenePg } from "./useScenePage";

/** 23.976 ไม่มีศูนย์ท้าย */
const rate = (fps: number) => fps.toFixed(3).replace(/\.?0+$/, "");

export default function SceneTop({ pg, onWatch }: { pg: ScenePg; onWatch: () => void }) {
  const { subject, stage, gone } = pg,
    { table } = stage.w,
    [slot] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]")),
    [open, setOpen] = useState(false),
    btn = useRef<HTMLButtonElement>(null),
    rec = stage.movieRec,
    cover = gone ? null : (rec?.thumb ?? rec?.linked?.[0]?.thumb ?? null),
    ext = subject?.path.match(/\.[^.\\/]+$/)?.[0] ?? "";
  if (!slot || !pg.active || !subject) return null;
  return createPortal(
    <div className="wtop wtop-bar" data-sp-top>
      <div className="fchip">
        {cover ? (
          <img className="fthumb" src={thumbUrl(cover) ?? ""} alt="" />
        ) : (
          <div className="fnote">
            <IcScene size={18} />
          </div>
        )}
        <div className="sp-title">
          <div className="nm" title={subject.path}>
            {subject.title}
            <span className="ext">{ext}</span>
          </div>
          <div className="meta" data-sp-meta>
            {gone
              ? "หาไฟล์หนังไม่เจอ"
              : table && `${table.w} × ${table.h}${table.fps ? ` ${rate(table.fps)} เฟรมต่อวินาที` : ""}`}
          </div>
        </div>
      </div>
      <span className="wspace" />
      <button
        type="button"
        className={"btn btn-sm " + (gone ? "btn-ghost sp-off" : "btn-ghost")}
        aria-disabled={gone || undefined}
        title={gone ? "หาไฟล์หนังไม่เจอ" : "ไปหน้าดูหนังที่เวลาเดียวกัน"}
        onClick={() => !gone && onWatch()}
        data-sp-watch
      >
        <IcWatch size={15} />
        ดูหนังต่อ
      </button>
      <button
        ref={btn}
        type="button"
        className="btn btn-ghost btn-sm"
        aria-expanded={open}
        title="เรื่องอื่นที่จำฉากไว้ หรือเลือกไฟล์หนัง"
        onClick={() => setOpen(!open)}
        data-sp-other
      >
        <IcFile size={15} />
        เปิดเรื่องอื่น
      </button>
      {open && <MovieMenu from={btn} pg={pg} onClose={() => setOpen(false)} />}
    </div>,
    slot,
  );
}
