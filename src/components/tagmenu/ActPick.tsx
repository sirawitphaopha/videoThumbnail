/* การกระทำในช่วงที่เลือก ชิ้นกลางของทุกหน้าที่ติดได้ (BUGS ข้อ 1230 1473 · แผนใหญ่ข้อ 1.65) · ซ้อนท่าได้ หลายอย่างในช่วงเดียวกันได้ กดซ้ำเอาออก
   เรื่องเสร็จไม่อยู่ในนี้ เป็นหมุดเวลาเดียว ไม่ใช่ช่วง (ข้อ 1.81) */
import { memo } from "react";
import { IbTick, IcPlus } from "../icons";
import { ACTIONS } from "../../lib/scene/adultTags";
import "../../styles/tagmenu.css";

const PINS = new Set(["Male Orgasm", "Female Orgasm"]),
  GROUPS = ACTIONS.filter((g) => g.group !== "จบฉาก")
    .map((g) => ({ ...g, tags: g.tags.filter((t) => !PINS.has(t)) }))
    .filter((g) => g.tags.length);

type ActProps = {
  /** ที่ติดไว้แล้วในช่วงนี้พอดี ต่อกันด้วย | ค่าเดิมจึงไม่วาดใหม่ */
  have: string;
  why: string | null;
  onPick: (name: string) => void;
};
export default memo(function ActPick({ have, why, onPick }: ActProps) {
  const on = new Set(have.split("|"));
  return (
    <div className="tg-acts" data-tg-acts>
      {GROUPS.map((g) => (
        <div key={g.group}>
          <small>{g.group}</small>
          {g.tags.map((t) => (
            <button
              key={t}
              type="button"
              className={"tg-word" + (on.has(t) ? " on" : "") + (why ? " off" : "")}
              aria-pressed={on.has(t)}
              aria-disabled={!!why || undefined}
              title={why ?? (on.has(t) ? `เอา ${t} ออกจากช่วงนี้` : `ติด ${t} ในช่วงนี้`)}
              onClick={() => !why && onPick(t)}
              data-tg-act={t}
            >
              {on.has(t) ? <IbTick size={12} /> : <IcPlus size={12} />}
              {t}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
});
