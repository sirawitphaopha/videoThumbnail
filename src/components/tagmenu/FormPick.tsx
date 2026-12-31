/* แบบย่อยกับชนิดของท่าที่เลือก ชิ้นกลางของทุกหน้าที่ติดท่าได้ (BUGS ข้อ 1230 1473) */
import { partsOf, POSE_KINDS, POSES } from "../../lib/scene/adultTags";
import "../../styles/tagmenu.css";
import { IbTick, IcPlus } from "../icons";

type WordProps = { text: string; on: boolean; title: string; why: string | null; onClick: () => void; id: object };
export const Word = ({ text, on, title, why, onClick, id }: WordProps) => (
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

type FormProps = {
  /** ชื่อท่าที่เก็บ รวมแบบย่อยกับชนิด */
  pose: string;
  why: string | null;
  onForm: (form: string) => void;
  onKind: (kind: string) => void;
};
export default function FormPick({ pose, why, onForm, onKind }: FormProps) {
  const { main, form, kind } = partsOf(pose),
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
          onClick={() => onForm(f.name)}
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
          onClick={() => onKind(k.name)}
          id={{ "data-tg-kind": k.name }}
        />
      ))}
    </div>
  );
}
