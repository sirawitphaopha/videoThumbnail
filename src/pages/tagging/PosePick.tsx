/* ปุ่มท่าหลัก 17 ท่า (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.80) · มีช่วงที่เลือกแล้วกดได้ช่วงของท่านั้นทันที
   แผงกว้างคำอธิบายอยู่ใต้ชื่อทุกปุ่ม แผงแคบขึ้นช่องท้ายตารางตอนชี้หรือกด Tab ไปถึง */
import { memo, useState } from "react";
import { PoseIcon } from "../../components/icons/poses";
import { IcUnknown } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { POSES } from "../../lib/scene/adultTags";
import { poseColor } from "../../lib/tagging/poseColors";
import { tip } from "../../lib/tips";

type BtnProps = {
  name: string;
  means: string;
  on: boolean;
  /** กดไม่ได้เพราะอะไร */
  why: string | null;
  onPick: (name: string) => void;
};
/** ปุ่มท่า ใช้ทั้งตารางท่ากับตัวช่วยดูท่า */
export const PoseBtn = memo(function PoseBtn({ name, means, on, why, onPick }: BtnProps) {
  return (
    <button
      type="button"
      className={"tg-pose" + (on ? " on" : "") + (why ? " off" : "")}
      style={{ "--c": poseColor(name) } as object}
      aria-pressed={on}
      aria-disabled={!!why || undefined}
      title={why ?? means}
      onClick={() => !why && onPick(name)}
      data-tg-pose={name}
    >
      <i>
        <PoseIcon pose={name} size={14} />
      </i>
      <span>
        <b>{name}</b>
        <small>{means}</small>
      </span>
    </button>
  );
});

type PickProps = {
  /** ท่าหลักของช่วงที่เลือก */
  now: string | null;
  why: string | null;
  onPick: (name: string) => void;
  onHelp: () => void;
  /** กล่อง ⓘ อยู่ท้ายตาราง แผงกว้างมีหัวข้อให้วางอยู่แล้ว */
  about: boolean;
};
export default memo(function PosePick({ now, why, onPick, onHelp, about }: PickProps) {
  const [aim, setAim] = useState<string | null>(null),
    said = POSES.find((p) => p.name === (aim ?? now))?.means,
    seek = (e: React.SyntheticEvent) =>
      setAim((e.target as HTMLElement).closest<HTMLElement>("[data-tg-pose]")?.dataset.tgPose ?? null);
  return (
    <div
      className="tg-poses"
      onPointerOver={seek}
      onPointerLeave={() => setAim(null)}
      onFocus={seek}
      onBlur={() => setAim(null)}
      data-tg-poses
    >
      {POSES.map((p) => (
        <PoseBtn key={p.name} name={p.name} means={p.means} on={now === p.name} why={why} onPick={onPick} />
      ))}
      <button type="button" className="tg-ask" onClick={onHelp} title="ตอบสองคำถามแล้วเหลือท่าให้เลือกไม่กี่ท่า" data-tg-help>
        <IcUnknown size={14} />
        ไม่รู้ว่าท่าอะไร
      </button>
      <div className={"tg-means" + (about ? "" : " bare")}>
        <span data-tg-means>{said}</span>
        {about && <InfoTip title="ติดท่า" tip={tip("tagging.POSES")} />}
      </div>
    </div>
  );
});
