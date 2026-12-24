/* บอกก่อนกดว่าจะได้กี่เฟรม เริ่มเร็วขึ้นกี่วินาที และตัดแบบไม่เข้ารหัสใหม่ไม่ได้เพราะอะไร (BUGS ข้อ 1112)
   กรอบสูงเท่าเดิมทุกคำตอบ สลับวิธีแล้วของข้างล่างไม่ขยับ */
import { IcFrames, IcRefresh } from "../../../components/icons";
import { IcOut, IcWarn } from "../../../components/icons/encode";
import { Phr, Skel } from "../../../components/ui";
import { lateBy, seconds2 } from "../../../lib/scene/joinCalc";
import { longText } from "../../../lib/scene/scale";
import Reason from "../make/Reason";
import type { CutPg } from "./useCut";

export default function CutGain({ pg }: { pg: CutPg }) {
  const { s, plan, copy, frames } = pg,
    span = copy && plan ? plan.end - plan.start : s.to - s.from;
  return (
    <div className="sm-gain" aria-live="polite">
      {frames === null && !pg.failed ? (
        <p>
          <Skel w={210} h={12} />
        </p>
      ) : (
        <p data-sc-frames>
          <IcFrames size={15} />
          {frames === null ? (
            "ยังบอกไม่ได้ว่าจะได้กี่เฟรม"
          ) : (
            <>
              จะได้ <b>{frames.toLocaleString("en-US")}&nbsp;เฟรม</b>
              {span >= 1 && <span>ยาว {longText(frames, span * 1000, true)}</span>}
            </>
          )}
        </p>
      )}
      <Start pg={pg} />
    </div>
  );
}

/** ไฟล์เริ่มกับจบตรงที่เลือกไหม */
function Start({ pg: { s, plan, copy, noCopy, failed, again } }: { pg: CutPg }) {
  if (failed && copy)
    return (
      <p className="bad" role="alert" data-sc-why>
        <IcWarn size={15} />
        <span title={failed}>
          <Phr>{`ดูไฟล์หนังไม่สำเร็จ ${failed}`}</Phr>
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={again} data-sc-again>
          <IcRefresh size={14} />
          ลองอีกครั้ง
        </button>
      </p>
    );
  if (noCopy)
    return (
      <p className="warn" data-sc-why>
        <IcWarn size={15} />
        <span>
          <Reason>{noCopy}</Reason>
        </span>
      </p>
    );
  if (copy && !plan)
    return (
      <p>
        <Skel w="72%" h={12} />
      </p>
    );
  const early = copy ? (plan?.early ?? 0) : 0,
    late = copy && plan ? lateBy(s, plan) : 0;
  if (!early && !late)
    return (
      <p className="good">
        <IcOut size={15} />
        <span>เริ่มและจบตรงเฟรมที่เลือก</span>
      </p>
    );
  return (
    <>
      {early > 0 && (
        <p className="warn" data-sc-early>
          <IcWarn size={15} />
          <span>
            เริ่มเร็วขึ้น <b>{seconds2(early)}&nbsp;วินาที</b> <Phr>เพราะไฟล์ที่ไม่เข้ารหัสใหม่ต้องเริ่มที่คีย์เฟรม</Phr>
          </span>
        </p>
      )}
      {late > 0 && (
        <p className="warn" data-sc-late>
          <IcWarn size={15} />
          <span>
            จบช้าลง <b>{late}&nbsp;เฟรม</b> <Phr>เพราะภาพท้ายฉากต้องใช้เฟรมถัดไปช่วยถอด</Phr>
          </span>
        </p>
      )}
    </>
  );
}
