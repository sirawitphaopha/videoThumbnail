/* ตัวช่วยดูท่า ผู้หญิงอยู่ยังไง แล้วดูต่ออีกจุด (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.57 3.18) · จบที่ปุ่มท่าที่กดได้เหมือนในตาราง */
import { useState } from "react";
import { IbBack, IbNext, IcClose, IcInfo, IcUnknown } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { POSES } from "../../lib/scene/adultTags";
import { CAMERA_NOTE, GUIDE } from "../../lib/tagging/poseGuide";
import { tip } from "../../lib/tips";
import { PoseBtn } from "./PosePick";

type HelpProps = { now: string | null; why: string | null; onPick: (name: string) => void; onClose: () => void };
export default function PoseHelp({ now, why, onPick, onClose }: HelpProps) {
  const [at, setAt] = useState<number | null>(null),
    step = at === null ? null : GUIDE[at]!;
  return (
    <div className="tg-help" data-tg-helper={at ?? "start"}>
      <div className="tg-hhead">
        <b>
          <IcUnknown size={15} />
          {step ? "ดูต่อตรงไหน" : "ผู้หญิงอยู่ยังไง"}
        </b>
        {step && <span>{step.how}</span>}
        <InfoTip title="ไม่รู้ว่าท่าอะไร" tip={tip("tagging.HELP")} />
        <i />
        {step && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAt(null)} data-tg-helpback>
            <IbBack size={14} />
            ถามใหม่
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} data-tg-helpclose>
          <IcClose size={14} />
          กลับไปที่ท่าทั้งหมด
        </button>
      </div>
      {step ? (
        <>
          <ul className="tg-looks">
            {step.look.map((l) => (
              <li key={l.pose}>
                <PoseBtn
                  name={l.pose}
                  means={POSES.find((p) => p.name === l.pose)?.means ?? ""}
                  on={now === l.pose}
                  why={why}
                  onPick={onPick}
                />
                <span>{l.see}</span>
              </li>
            ))}
          </ul>
          {step.camera && (
            <p className="tg-camera">
              <IcInfo size={14} />
              {CAMERA_NOTE}
            </p>
          )}
        </>
      ) : (
        <div className="tg-hows">
          {GUIDE.map((g, i) => (
            <button key={g.how} type="button" className="tg-word" onClick={() => setAt(i)} data-tg-how={i}>
              {g.how}
              <IbNext size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
