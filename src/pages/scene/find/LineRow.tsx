/* หนึ่งประโยคที่ค้นเจอ (BUGS ข้อ 1112) · กดที่ไหนในแถวก็ไปตรงประโยค เว้นปุ่มตั้งเป็นฉาก */
import { memo } from "react";
import { IbJump, IbTick, IcSubtitle } from "../../../components/icons";
import { IcFilmRoll } from "../../../components/icons/encode";
import { IcSceneKeep } from "../../../components/icons/watch";
import { Keep } from "../../../components/ui";
import type { LineHit } from "../../../lib/api";
import { langName } from "../../../lib/langs";
import { clock1 } from "../../../lib/scene/scale";

/** no ยังไม่ได้ตั้ง · busy กำลังอ่านไฟล์หนังหรือบันทึก · yes เป็นฉากแล้ว */
type Kept = "no" | "busy" | "yes";
type RowProps = {
  h: LineHit;
  i: number;
  /** เวลานับจากเฟรมแรกของเรื่อง มิลลิวินาที */
  ms: number;
  /** หนังเดินถึงประโยคนี้อยู่ */
  on: boolean;
  /** ค้นทุกเรื่อง บอกด้วยว่าเรื่องไหน */
  film: boolean;
  lost: boolean;
  kept: Kept;
  onGo: (h: LineHit) => void;
  onKeep: (h: LineHit) => void;
};
const KEEP: Record<Kept, { label: string; title: string }> = {
  no: { label: "ตั้งเป็นฉาก", title: "จำช่วงที่พูดประโยคนี้เป็นฉาก" },
  busy: { label: "กำลังตั้ง", title: "กำลังหาเฟรมของประโยคนี้ในไฟล์หนัง" },
  yes: { label: "เป็นฉากแล้ว", title: "ตั้งเป็นฉากแล้ว กดเพื่อไปตั้งชื่อและติดแท็ก" },
};
const LABELS = Object.values(KEEP).map((k) => k.label);

export default memo(function LineRow({ h, i, ms, on, film, lost, kept, onGo, onKeep }: RowProps) {
  const off = lost ? "หาไฟล์หนังไม่เจอ" : null,
    { label, title } = KEEP[kept],
    from = h.file ? `จากไฟล์ซับข้างหนัง ${h.file.split(/[\\/]/).pop()}` : "จากแทร็กซับในไฟล์หนัง";
  return (
    <div className={"sf-hit" + (on ? " on" : "") + (lost ? " lost" : "")} data-sf-hit={i}>
      <div className="sf-top">
        <b>{clock1(ms)}</b>
        <span className="sf-lang" title={from} data-sf-lang>
          <IcSubtitle size={13} />
          {langName(h.lang)}
        </span>
        <button
          type="button"
          className={"btn btn-sm sf-keep " + (off ? "btn-ghost sp-off" : "btn-ghost") + (kept === "yes" ? " on" : "")}
          aria-disabled={!!off || kept === "busy" || undefined}
          title={off ?? title}
          onClick={() => !off && kept !== "busy" && onKeep(h)}
          data-sf-keep
        >
          <Keep
            all={LABELS}
            icon={
              kept === "busy" ? (
                <span className="spinner" />
              ) : kept === "yes" ? (
                <IbTick size={13} />
              ) : (
                <IcSceneKeep size={13} />
              )
            }
          >
            {label}
          </Keep>
        </button>
      </div>
      <button
        type="button"
        className="sf-go"
        aria-disabled={!!off || undefined}
        title={off ?? "ไปตรงประโยคนี้"}
        onClick={() => !off && onGo(h)}
        data-sf-go
      >
        <IbJump size={13} />
        <span>
          {h.parts.map((p, n) =>
            p.hit ? (
              <mark key={n} className="hl">
                {p.text}
              </mark>
            ) : (
              p.text
            ),
          )}
        </span>
      </button>
      {film && (
        <small className="sf-film" title={h.title}>
          <IcFilmRoll size={12} />
          <span data-elip>{h.title}</span>
        </small>
      )}
    </div>
  );
});
