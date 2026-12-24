/* บอกก่อนกดว่าไฟล์ที่รวมจะมีกี่เฟรม ยาวเท่าไหร่ และมีอะไรต้องรู้ (BUGS ข้อ 1112) · สองบรรทัดเสมอ
   รายละเอียดของแต่ละฉากอยู่ใต้ชื่อฉากในรายการ ที่นี่สรุปและพาไปหา */
import { IbJump, IcFrames, IcRefresh } from "../../../components/icons";
import { IcOut, IcWarn } from "../../../components/icons/encode";
import { IcLost } from "../../../components/icons/scene";
import { Skel } from "../../../components/ui";
import { seconds2 } from "../../../lib/scene/joinCalc";
import { longText } from "../../../lib/scene/scale";
import type { JoinPg } from "./useJoin";

export default function JoinGain({ jp }: { jp: JoinPg }) {
  const { gain, failed, join } = jp;
  return (
    <div className="sj-gain" aria-live="polite">
      {gain ? (
        <p data-sc-frames>
          <IcFrames size={14} />
          <span>
            {gain.exact ? "จะได้" : "จะได้ราว"} <b>{gain.frames.toLocaleString("en-US")}&nbsp;เฟรม</b>{" "}
            {gain.seconds >= 1 && `ยาว ${longText(gain.frames, gain.seconds * 1000, true)}`}
          </span>
        </p>
      ) : (
        <p>
          <IcFrames size={14} />
          {join.scenes.length < 2 ? "เลือกอย่างน้อย 2 ฉาก" : failed ? "ยังบอกไม่ได้ว่าจะได้กี่เฟรม" : <Skel w={150} h={11} />}
        </p>
      )}
      <Note jp={jp} />
    </div>
  );
}

/** เรื่องสำคัญที่สุดเรื่องเดียว */
function Note({ jp }: { jp: JoinPg }) {
  const { lost, failed, again, odd, copy, cuts, plan, join } = jp,
    /** วินาทีที่แต่ละฉากเกินจากที่เลือก ทั้งต้นและปลาย */
    over = copy
      ? join.scenes.flatMap((s) => {
          const p = cuts.get(s.id),
            more = p ? p.early + Math.max(0, p.end - s.to) : 0;
          return more > 0.001 ? [more] : [];
        })
      : [];
  if (lost.length)
    return (
      <Line kind="warn" icon={<IcLost size={14} />} to="[data-sc-skip]">
        {`หาไฟล์หนังไม่เจอ ${lost.length} ฉาก`}
      </Line>
    );
  if (failed && copy)
    return (
      <p className="bad" role="alert" title={failed} data-sc-failed>
        <IcWarn size={14} />
        <span>ดูไฟล์หนังไม่สำเร็จ</span>
        <button type="button" className="enc-link" onClick={again} data-sc-again>
          <IcRefresh size={12} />
          ลองอีกครั้ง
        </button>
      </p>
    );
  if (odd.length)
    return (
      <Line kind="warn" icon={<IcWarn size={14} />} to="[data-sc-join-row][data-sc-why]">
        {`ต่อตรง ๆ ไม่ได้ ${new Set(odd.map((w) => w.id)).size} ฉาก`}
      </Line>
    );
  if (over.length)
    return (
      <Line kind="warn" icon={<IcWarn size={14} />} to=":is([data-sc-early], [data-sc-late])">
        {`เกินที่เลือก ${over.length} ฉาก รวม ${seconds2(over.reduce((a, b) => a + b, 0))}\u00a0วินาที`}
      </Line>
    );
  if (join.scenes.length < 2 || (copy && !plan)) return <p />;
  return (
    <p className="good">
      <IcOut size={14} />
      {/* ซับของแต่ละเรื่องต่อเป็นแทร็กเดียวกันไม่ได้เสมอไป แบบเข้ารหัสใหม่จึงไม่มีซับ ต้องรู้ก่อนกด */}
      <span>{copy ? "ทุกฉากเริ่มและจบตรงเฟรมที่เลือก" : "ตรงเฟรมทุกฉาก ไฟล์นี้ไม่มีซับกับบท"}</span>
    </p>
  );
}

type LineProps = { kind: "warn"; icon: React.ReactNode; /** ฉากแรกที่มีเรื่องนี้ */ to: string; children: string };
function Line({ kind, icon, to, children }: LineProps) {
  return (
    <p className={kind}>
      {icon}
      <span>{children}</span>
      <button
        type="button"
        className="enc-link"
        title="เลื่อนไปที่ฉากนั้นในรายการ"
        onClick={(e) =>
          e.currentTarget
            .closest("[data-sc-join]")
            ?.querySelector(`[data-sc-rows] ${to}`)
            ?.scrollIntoView({ block: "center", behavior: "smooth" })
        }
        data-sc-find
      >
        <IbJump size={12} />
        ดูฉาก
      </button>
    </p>
  );
}
