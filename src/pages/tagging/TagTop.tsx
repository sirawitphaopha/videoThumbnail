/* ชื่อเรื่องกับปุ่มของหน้าติดแท็ก อยู่บนแถบชื่อโปรแกรมแบบเดียวกับหน้าดูหนังและหน้าฉาก (BUGS ข้อ 1229) */
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IbBack } from "../../components/icons";
import { IcTag } from "../../components/icons/guide";
import { IcAllDone } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import { CodeText } from "../../components/JavCode";
import { Keep } from "../../components/ui";
import { thumbUrl, type FilmTags, type Movie } from "../../lib/api";
import { minutes } from "../../lib/tagging/mapCalc";
import { tip } from "../../lib/tips";
import type { OpenFilm } from "./useDock";
import type { Saves } from "./useSaves";

type TopProps = {
  film: OpenFilm;
  rec: Movie | null;
  tags: FilmTags | null;
  /** วินาที ยังไม่รู้เป็น 0 */
  length: number;
  /** แก้ไม่ได้เพราะอะไร */
  locked: string | null;
  saves: Saves;
  onOther: () => void;
  /** ปุ่มของ AI */
  children?: ReactNode;
};
export default function TagTop({ film, rec, tags, length, locked, saves, onOther, children }: TopProps) {
  const [slot] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]")),
    cover = rec?.thumb ?? rec?.linked?.[0]?.thumb ?? null,
    done = !!tags?.done,
    [busy, setBusy] = useState(false);
  if (!slot) return null;
  const flip = async () => {
    setBusy(true);
    await saves.change(done ? "เอาเครื่องหมายติดครบออก" : "ใส่เครื่องหมายติดครบ", (now) => ({ ...now, done: !done }));
    setBusy(false);
  };
  return createPortal(
    <div className="wtop wtop-bar" data-tg-top>
      <div className="fchip">
        {cover ? (
          <img className="fthumb" src={thumbUrl(cover) ?? ""} alt="" />
        ) : (
          <div className="fnote">
            <IcTag size={18} />
          </div>
        )}
        <div className="sp-title">
          <div className="nm" title={film.path}>
            <CodeText text={film.title} />
          </div>
          <div className="meta">{length > 0 && minutes(length)}</div>
        </div>
      </div>
      <span className="wspace" />
      {children}
      <button
        type="button"
        className={"btn btn-sm " + (locked ? "btn-ghost sp-off" : done ? "btn-ghost tg-done" : "btn-ghost")}
        aria-pressed={done}
        aria-disabled={!!locked || busy || undefined}
        title={locked ?? (done ? "เรื่องนี้ติดแท็กครบทั้งเรื่องแล้ว กดเพื่อเอาเครื่องหมายออก" : "กดเมื่อติดแท็กครบทั้งเรื่องแล้ว")}
        onClick={() => !locked && !busy && void flip()}
        data-tg-done={done}
      >
        {busy ? <span className="spinner" /> : <IcAllDone size={15} />}
        <Keep all={["กำลังบันทึก", "ติดครบแล้ว"]}>{busy ? "กำลังบันทึก" : "ติดครบแล้ว"}</Keep>
      </button>
      <InfoTip title="ติดครบแล้ว" tip={tip("tagging.DONE")} />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        title="ปิดเรื่องนี้ กลับไปรายชื่อหนัง แท็กที่ติดไว้ยังอยู่"
        onClick={onOther}
        data-tg-other
      >
        <IbBack size={15} />
        กลับหน้าเลือกเรื่อง
      </button>
    </div>,
    slot,
  );
}
