/* รายการท่าให้เลือก ท่าหลัก แบบย่อย และชนิด (BUGS ข้อ 1112) · คำอธิบายขึ้นใต้ชื่อ ไม่ต้องจำคำอังกฤษ
   เลือกชนิดไว้ก่อน ท่าที่กดหลังจากนั้นได้ชนิดนั้นต่อท้าย ท่าที่ใช้กับชนิดนั้นไม่ได้กดไม่ได้ */
import { useState, type RefObject } from "react";
import { IbTick } from "../../components/icons";
import type { SceneWord } from "../../lib/api";
import { mainPose, POSE_KINDS, poseOf, POSES } from "../../lib/scene/adultTags";
import WordMenu from "./WordMenu";

type PoseProps = {
  from: RefObject<HTMLElement | null>;
  used: SceneWord[];
  have: string[];
  onPick: (pose: string) => void;
  onClose: () => void;
};
export default function PoseMenu({ from, used, have, onPick, onClose }: PoseProps) {
  const [kind, setKind] = useState<string | null>(null),
    of = POSE_KINDS.find((k) => k.name === kind)?.of,
    times = (main: string) => used.filter((w) => mainPose(w.name) === main).reduce((n, w) => n + w.used, 0),
    // ท่าที่ใช้บ่อยขึ้นก่อน ที่เหลือตามลำดับในตาราง
    list = [...POSES].sort((x, y) => times(y.name) - times(x.name));
  return (
    <WordMenu from={from} label="ท่าที่เลือกได้" onClose={onClose}>
      <div className="sp-mkinds">
        <span>ชนิด</span>
        {POSE_KINDS.map((k) => (
          <button
            key={k.name}
            type="button"
            className={"sp-word" + (kind === k.name ? " hi" : "")}
            aria-pressed={kind === k.name}
            onClick={() => setKind(kind === k.name ? null : k.name)}
            data-sp-kind={k.name}
          >
            {k.name}
          </button>
        ))}
      </div>
      {list.map((p) => {
        const off = !!of && !of.includes(p.name),
          full = poseOf(p.name, undefined, kind ?? undefined),
          n = times(p.name);
        return (
          <div key={p.name} className="sp-pose">
            <button
              type="button"
              role="option"
              className={"opt" + (off ? " off" : "")}
              aria-selected={have.includes(full)}
              aria-disabled={off || undefined}
              title={off ? `${kind} ใช้กับท่านี้ไม่ได้` : p.means}
              onClick={() => !off && onPick(full)}
              data-sp-option={full}
            >
              <span>
                <b>{p.name}</b>
                <small>{p.means}</small>
              </span>
              {have.includes(full) ? <IbTick size={14} /> : !!n && <span className="note">{n}</span>}
            </button>
            {p.forms && !off && (
              <div className="sp-mwords">
                {p.forms.map((f) => {
                  const word = poseOf(p.name, f.name, kind ?? undefined);
                  return (
                    <button
                      key={f.name}
                      type="button"
                      role="option"
                      aria-selected={have.includes(word)}
                      className={"sp-word" + (have.includes(word) ? " hi" : "")}
                      title={f.means}
                      onClick={() => onPick(word)}
                      data-sp-option={word}
                    >
                      {f.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </WordMenu>
  );
}
