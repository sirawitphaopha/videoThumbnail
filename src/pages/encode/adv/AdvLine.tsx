/* หนึ่งแถวต่อหนึ่งค่า จุดบอกว่าต่างจากชุด ชื่อ ⓘ ช่องปรับ คืนค่า ค่าที่ใช้เมื่อไม่ตั้ง และความหมายหรือเหตุผล (BUGS ข้อ 1075)
   ทุกแถวสูงเท่ากัน เหตุผลขึ้นแทนความหมายในที่เดิม แถวข้างล่างจึงไม่กระโดดตอนพิมพ์ผิด */
import { memo } from "react";
import InfoTip from "../../../components/InfoTip";
import { IbUndo } from "../../../components/icons";
import { IcNothing, IcWarn } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import type { Tip } from "../../../lib/codecAdv";
import type { AdvField } from "../../../lib/encode/advFields";
import { fillTip, tip } from "../../../lib/tips";
import AdvInput, { type AdvActs } from "./AdvInput";
import { sameState, type RowState, type WhyKind } from "./advRowState";

/** กล่อง ⓘ ของค่าในข้อมูล ใช้แม่แบบเดียวจากทะเบียน หัวข้อที่ไม่มีเนื้อไม่ขึ้น · book เล่มในคู่มือที่มีค่านี้ */
function fieldTip(f: AdvField, shown: string, book: string): Tip {
  if (f.tipId) return tip(f.tipId);
  const t = fillTip(tip("encode.adv.field"), { what: f.what, range: f.range, now: shown, how: f.tip });
  // ค่าที่มีค่าย่อย แต่ละตัวทำคนละอย่าง ความหมายอยู่ที่ตัวมันเอง
  const parts = (f.parts ?? []).map((p): [string, string, string, string] => [p.name, p.what, "", ""]);
  return {
    ...t,
    o: [...parts, ...(t.o ?? []).filter(([, text]) => text)],
    ...(!f.own && { guide: [book, f.name] }),
  };
}

const WHY: Record<WhyKind, React.ReactNode> = {
  bad: <CardIcon kind="bad" />,
  off: <IcNothing size={14} />,
  use: <IcNothing size={14} />,
  warn: <IcWarn size={14} />,
};

type Props = { s: RowState; act: AdvActs; book: string; lit: boolean; speed: boolean };
export default memo(
  Line,
  (a, b) => a.act === b.act && a.book === b.book && a.lit === b.lit && a.speed === b.speed && sameState(a.s, b.s),
);

/** แถวไกลจอเป็นกล่องเปล่าสูงเท่ากัน มีชื่อไว้ให้พาไปถึง */
export const rowMark = (f: AdvField) => ({ [f.own ? "data-adv-own" : "data-adv-f"]: f.name });
export const rowClass = (f: AdvField) => "adv-row" + (f.many ? " tall" : "");

function Line({ s, act, book, lit, speed }: Props) {
  const { field: f, depth, changed, off, why, kind, unsettable, text, shown } = s,
    name = f.label ?? f.name,
    usable = f.use === "yes";
  const reason = why && (
    <span className={`adv-why ${kind}`} role={kind === "bad" ? "alert" : undefined} data-adv-why data-kind={kind}>
      {WHY[kind]}
      <span>
        <Phr>{why}</Phr>
      </span>
    </span>
  );
  return (
    <div
      className={rowClass(f) + (off && kind !== "bad" ? " off" : "")}
      role="group"
      aria-label={name}
      data-changed={changed ? "" : undefined}
      data-off={off ?? undefined}
      data-use={f.use}
      data-lit={lit ? "" : undefined}
      {...rowMark(f)}
    >
      <span className={"adv-name" + (f.own ? " own" : name.length > 30 ? " long" : "")} data-depth={depth || undefined}>
        <i className="adv-dot" title={changed ? "ต่างจากชุดที่เลือก" : undefined} />
        <span data-adv-name>{name}</span>
        <InfoTip title={name} tip={fieldTip(f, shown, book)} />
      </span>
      {usable ? <AdvInput s={s} act={act} speed={speed} /> : <span className="adv-ctl">{reason}</span>}
      <span className="adv-back">
        {changed ? (
          <button
            type="button"
            className="icon-btn"
            aria-label={`คืนค่า ${name}`}
            title={unsettable || f.bind ? "คืนเป็นค่าของชุด" : "เลิกตั้ง ให้ตัวเข้ารหัสใช้ค่าของมันเอง"}
            onClick={() => act.reset(f)}
            data-adv-reset
          >
            <IbUndo size={14} />
          </button>
        ) : (
          usable &&
          unsettable &&
          text && (
            <button
              type="button"
              className="icon-btn"
              aria-label={`เลิกตั้ง ${name}`}
              title={`ชุดนี้ตั้งไว้ กดเพื่อเลิกตั้งแล้วใช้ ${shown}`}
              onClick={() => act.unset(f)}
              data-adv-unset
            >
              <IcNothing size={14} />
            </button>
          )
        )}
      </span>
      <span className="adv-def" data-adv-default>
        <Phr>{shown}</Phr>
      </span>
      <span className="adv-say">{(usable && reason) || <Phr>{f.what}</Phr>}</span>
    </div>
  );
}
