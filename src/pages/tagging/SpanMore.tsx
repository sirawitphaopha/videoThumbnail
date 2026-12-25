/* รายละเอียดของช่วงที่เลือก แบบย่อย ชนิด และนักแสดง (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.11 1.33 1.58) · ไม่เลือกก็ได้ */
import { memo } from "react";
import { IbTick, IcPlus } from "../../components/icons";
import { IcMouse } from "../../components/icons/scene";
import { IcPeople } from "../../components/icons/guide";
import type { TagSpan } from "../../lib/api";
import { aliasKey } from "../../lib/actressAlias";
import { POSE_KINDS, POSES } from "../../lib/scene/adultTags";
import { isIn } from "../../lib/tagging/cast";
import type { Star } from "./useFilmCast";
import { partsOf, type TagEdit } from "./useTagEdit";

type WordProps = { text: string; on: boolean; title: string; why: string | null; onClick: () => void; id: object };
const Word = ({ text, on, title, why, onClick, id }: WordProps) => (
  <button
    type="button"
    className={"tg-word" + (on ? " on" : "") + (why ? " off" : "")}
    aria-pressed={on}
    aria-disabled={!!why || undefined}
    title={why ?? title}
    onClick={() => !why && onClick()}
    {...id}
  >
    {on ? <IbTick size={12} /> : <IcPlus size={12} />}
    {text}
  </button>
);

type MoreProps = { cur: TagSpan | null; draft: boolean; why: string | null; acts: TagEdit["acts"] };
/** แบบย่อยกับชนิดของท่า · ยังไม่ได้เลือกช่วงบอกว่าเริ่มยังไง */
export const Forms = memo(function Forms({ cur, draft, why, acts }: MoreProps) {
  if (why && !cur) return <span className="tg-tellme">{why}</span>;
  if (!cur)
    return (
      <span className="tg-tellme" data-tg-tell={draft ? "pose" : "drag"}>
        <IcMouse size={14} />
        {draft ? "กดท่าหรือการกระทำของช่วงนี้" : "ลากบนเส้นเวลาหรือแผนที่ภาพเพื่อเลือกช่วง แล้วกดท่า"}
      </span>
    );
  if (cur.kind === "act") return <span className="tg-tellme">การกระทำในช่วงนี้ กดท่าเพื่อใส่ท่าให้ช่วงเดียวกันได้</span>;
  const { main, form, kind } = partsOf(cur.name),
    forms = POSES.find((p) => p.name === main)?.forms ?? [];
  return (
    <div className="tg-chips" data-tg-forms={main}>
      {forms.map((f) => (
        <Word
          key={f.name}
          text={f.name}
          on={form === f.name}
          title={f.means}
          why={why}
          onClick={() => acts.form(f.name)}
          id={{ "data-tg-form": f.name }}
        />
      ))}
      {POSE_KINDS.filter((k) => !k.of || k.of.includes(main)).map((k) => (
        <Word
          key={k.name}
          text={k.name}
          on={kind === k.name}
          title={`ช่วงนี้เป็น ${k.name}`}
          why={why}
          onClick={() => acts.kind(k.name)}
          id={{ "data-tg-kind": k.name }}
        />
      ))}
    </div>
  );
});

type CastProps = { cur: TagSpan | null; film: Star[]; why: string | null; acts: TagEdit["acts"] };
/** ใครอยู่ในช่วง · ชื่อที่ติดไว้แล้วแต่ไม่อยู่ในรายชื่อเรื่องยังขึ้นให้เอาออกได้ */
export const Cast = memo(function Cast({ cur, film, why, acts }: CastProps) {
  if (!cur) return null;
  const extra = cur.cast.filter((n) => !film.some((s) => aliasKey(s.name) === aliasKey(n))),
    list = [...film, ...extra.map((name) => ({ name, label: name }))];
  return (
    <div className="tg-chips" data-tg-cast={cur.cast.join("|")}>
      <span className="tg-who" title="นักแสดงในช่วงนี้">
        <IcPeople size={14} />
      </span>
      {list.length ? (
        list.map((s) => {
          const on = isIn(cur.cast, s.name, aliasKey);
          return (
            <Word
              key={s.name}
              text={s.label}
              on={on}
              title={on ? `เอา ${s.label} ออกจากช่วงนี้` : `${s.label} อยู่ในช่วงนี้`}
              why={why}
              onClick={() => acts.cast(s.name)}
              id={{ "data-tg-star": s.name }}
            />
          );
        })
      ) : (
        <span className="tg-tellme">เรื่องนี้ยังไม่มีชื่อนักแสดงในข้อมูลหนัง</span>
      )}
    </div>
  );
});
