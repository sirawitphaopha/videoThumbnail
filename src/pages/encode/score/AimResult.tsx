/* ผลของการลองหา crf ใต้ปุ่ม ทีละรอบระหว่างหา แล้วเป็น crf คะแนน ขนาด และเวลาเมื่อเสร็จ (แผน encode ชั้น 4.3)
   แก้ค่าหลังหาแล้วเลขเดิมหายไปทั้งก้อน เหลือแค่บอกว่าใช้ไม่ได้แล้ว */
import { IbTick, IcClock, IcInfo, IcRefresh } from "../../../components/icons";
import { IcDrive, IcMinus, IcWarn } from "../../../components/icons/encode";
import { Phr } from "../../../components/ui";
import type { EncodeEstimate, EncodeItem } from "../../../lib/api";
import type { CrfFound, CrfRound, ScoreAim } from "../../../lib/api/aim";
import { gotText, lowText, offText, type AimView } from "../../../lib/encode/aim";
import { longText } from "../../../lib/encode/describe";
import { useCrfRounds, useEncodeStep } from "../../../lib/encode/queue";
import { fmtSize } from "../../../lib/format";
import { kindMark } from "../lab/labMarks";
import { phaseMark, stateMark } from "../marks";
import { savedText } from "../RowStatus";

/** name คำเรียกเลขที่หา ตัวของการ์ดจอไม่ได้เรียกว่า crf */
type Props = { item: EncodeItem; view: AimView; name: string; onUse: (crf: number) => void };
export default function AimResult({ item, view, name, onUse }: Props) {
  return (
    <div className="aim-out" data-enc-aim data-state={view.state}>
      {view.state === "idle" && <Say icon={<IcInfo size={14} />}>ไม่ลองก็ได้ เริ่มคิวแล้วโปรแกรมหาให้เป็นขั้นแรกของเรื่องนี้</Say>}
      {view.state === "old" && (
        <Say why icon={<IcRefresh size={14} />}>
          แก้ค่าหลังหาแล้ว ผลเดิมใช้ไม่ได้แล้ว ลองหาใหม่ได้ หรือให้โปรแกรมหาให้ตอนแปลง
        </Say>
      )}
      {view.state === "work" && <Work id={item.id} aim={view.aim} name={name} />}
      {view.state === "stop" && (
        <>
          <Say icon={stateMark("stop", 13)}>หยุดแล้ว ยังไม่ได้ {name} ลองหาใหม่ได้</Say>
          <Rounds rounds={view.rounds} aim={view.aim} name={name} />
        </>
      )}
      {view.state === "fail" && (
        <Say why bad icon={<IcWarn size={14} />}>
          {view.why}
        </Say>
      )}
      {view.state === "cannot" && <Cannot found={view.found} name={name} />}
      {view.state === "done" && <Done found={view.found} item={item} name={name} onUse={onUse} />}
    </div>
  );
}

/** หนึ่งบรรทัดมีไอคอนนำ · why คือเหตุที่ไม่มีผลให้ใช้ */
type SayProps = { icon: React.ReactNode; why?: boolean; bad?: boolean; children: React.ReactNode };
const Say = ({ icon, why, bad, children }: SayProps) => (
  <p
    className={"aim-say" + (bad ? " bad" : "")}
    role={bad ? "alert" : undefined}
    data-enc-aim-why={why ? "" : undefined}
  >
    {icon}
    <span>{typeof children === "string" ? <Phr>{children}</Phr> : children}</span>
  </p>
);

function Work({ id, aim, name }: { id: string; aim: ScoreAim; name: string }) {
  const step = useEncodeStep(id),
    rounds = useCrfRounds(id);
  return (
    <>
      <progress className="encbar" max={100} value={step?.pct ?? 0} aria-label="ความคืบหน้าของการหา" />
      <p className="aim-now" role="status">
        <span className="enc-iconed">
          {phaseMark(step?.phase, 14)}
          {step?.phase ?? "กำลังเริ่มหา"}
        </span>
        {step?.eta != null && (
          <span className="enc-iconed">
            <IcClock size={12} />
            เหลือราว {longText(step.eta)}
          </span>
        )}
      </p>
      <Rounds rounds={rounds} aim={aim} name={name} />
    </>
  );
}

type RoundsProps = { rounds: CrfRound[]; aim: ScoreAim; name: string; chosen?: number };
function Rounds({ rounds, aim, name, chosen }: RoundsProps) {
  if (!rounds.length) return null;
  return (
    <ol className="aim-rounds">
      {rounds.map((r) => {
        const reached = r.got >= aim.value;
        return (
          <li
            key={r.round}
            className={(reached ? "ok" : "low") + (r.crf === chosen ? " on" : "")}
            title={lowText(aim.kind, r.low1)}
            data-enc-aim-round={r.round}
          >
            {reached ? <IbTick size={12} /> : <IcMinus size={12} />}
            <span>รอบที่ {r.round}</span>
            <b>{`${name} ${r.crf}`}</b>
            <span>{gotText(aim.kind, r.got)}</span>
            <small>{offText(r.got, aim.value)}</small>
          </li>
        );
      })}
    </ol>
  );
}

function Cannot({ found, name }: { found: CrfFound; name: string }) {
  return (
    <>
      <Say why bad icon={<IcWarn size={14} />}>
        {found.why}
      </Say>
      <Say icon={<IcInfo size={14} />}>ลดคะแนนที่ตั้งก่อนเริ่มคิว มิฉะนั้นเรื่องนี้จะไม่ถูกแปลง</Say>
      <Rounds rounds={found.rounds} aim={{ kind: found.kind, value: found.target }} name={name} />
    </>
  );
}

const between = ({ low, high }: EncodeEstimate) => `อยู่ระหว่าง ${fmtSize(low)} ถึง ${fmtSize(high)}`;
type DoneProps = Omit<Props, "view"> & { found: CrfFound };
function Done({ found, item, name, onUse }: DoneProps) {
  const { crf, kind, got, low1, estimate: est, scenes, rounds, notes } = found,
    count = scenes.length;
  if (crf === null) return null;
  return (
    <>
      <div className="aim-head">
        <strong data-enc-aim-crf>
          <IbTick size={15} />
          {`${name} ${crf}`}
        </strong>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          title={`เปลี่ยนมาตั้ง ${name} ${crf} เอง แล้วปรับต่อได้ ไม่กดก็ได้ เริ่มคิวแล้วใช้ค่านี้อยู่แล้ว`}
          onClick={() => onUse(crf)}
          data-enc-aim-use
        >
          <IbTick size={13} />
          ใช้ {name} นี้
        </button>
      </div>
      <p className="aim-fact">
        <b title="ค่าเฉลี่ยของทุกเฟรมในฉากที่ลอง" data-enc-aim-got>
          {kindMark(kind)}
          {gotText(kind, got)}
        </b>
        <small title="ค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่งในฉากที่ลอง">{lowText(kind, low1)}</small>
      </p>
      {est && (
        <>
          <p className="aim-fact">
            <b title={`คาดจากฉากที่ลอง ${between(est)}`} data-enc-aim-size>
              <IcDrive size={14} />
              ราว {fmtSize(est.bytes)}
            </b>
            <small>
              {item.source && !item.job.cut ? `${savedText(item.source.size, est.bytes)} ` : ""}
              {between(est)}
            </small>
          </p>
          <p className="aim-fact">
            <span data-enc-aim-time>
              <IcClock size={14} />
              แปลงทั้งเรื่องราว {longText(est.seconds)}
            </span>
          </p>
        </>
      )}
      <Rounds rounds={rounds} aim={{ kind, value: found.target }} name={name} chosen={crf} />
      <Say icon={<IcInfo size={14} />}>
        {[count > 1 ? `ลองกับ ${count} ฉากที่กระจายทั้งเรื่อง` : "", item.state === "done" ? "" : "เริ่มคิวแล้วใช้ค่านี้เลย ไม่หาซ้ำ"]
          .filter(Boolean)
          .join(" ")}
      </Say>
      {notes.map((note) => (
        <Say key={note} icon={<IcInfo size={14} />}>
          {note}
        </Say>
      ))}
    </>
  );
}
