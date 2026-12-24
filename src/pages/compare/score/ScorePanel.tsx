/* แผงคะแนนทั้งไฟล์ใต้ภาพ กราฟทั้งเรื่อง สรุปเป็นเลข และจุดที่แย่สุดกดแล้วไปเฟรมนั้น (แผน encode ชั้น 4.2 · รายงานข้อ 10.14.6)
   หนึ่งแบบวัดต่อหนึ่งกราฟ คนละแบบคนละมาตราจึงไม่วางแกนเดียวกัน · แผงสูงเท่าเดิมทุกสภาพ ภาพข้างบนไม่กระโดด */
import "../../../styles/encode/lab.css";
import { IbCross, IbPlay, IbStop, IcClock, IcInfo } from "../../../components/icons";
import { IcCap, IcGauge, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Keep, Phr } from "../../../components/ui";
import type { ScoreRun } from "../../../lib/api/lab";
import { longText } from "../../../lib/encode/describe";
import { SCORE_KINDS, SCORES, scoreText, scoreWord } from "../../../lib/encode/labScore";
import { tip } from "../../../lib/tips";
import { kindMark } from "../../encode/lab/labMarks";
import { clock } from "../../framegrab/grabCalc";
import { count } from "../compareMarks";
import ScoreGraph from "./ScoreGraph";
import type { Scoring } from "./useScore";

type Props = {
  score: Scoring;
  /** เวลาของเฟรมที่ดูอยู่ */
  at: number;
  onGo: (at: number) => void;
};
export default function ScorePanel({ score, at, onGo }: Props) {
  const { file, run, busy, why } = score;
  return (
    <section className="score-panel" aria-label="คะแนนทั้งไฟล์" data-score-panel>
      <Head score={score} />
      <div className="score-body">
        {busy ? (
          <Working score={score} />
        ) : run && !why ? (
          <Result run={run} at={at} onGo={onGo} />
        ) : (
          <p className={"score-say" + (why ? " bad" : "")} role={why ? "alert" : undefined}>
            {why ? <IcWarn size={16} /> : <IcInfo size={16} />}
            <span>
              <Phr>{why || `ยังไม่ได้วัด ${SCORES[score.kind].name} ของ ${file?.label ?? "ไฟล์นี้"}`}</Phr>
            </span>
          </p>
        )}
      </div>
    </section>
  );
}

const GO = ["วัดคะแนน", "วัดใหม่", "หยุดวัด", "กำลังหยุด…"];
function Head({ score }: { score: Scoring }) {
  const { file, kind, setKind, run, busy, off, go, stop, hide } = score;
  return (
    <header className="score-head">
      <span className="score-title">
        <IcGauge size={15} />
        <b>คะแนนทั้งไฟล์</b>
        <InfoTip title="คะแนนภาพ" tip={tip("encode.lab.kinds")} />
        <span data-elip title={file?.path}>
          {file?.label}
        </span>
      </span>
      <div className="seg sm" role="group" aria-label="แบบวัดคะแนน">
        {SCORE_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            className={k === kind ? "on" : ""}
            aria-pressed={k === kind}
            title={SCORES[k].lowerBetter ? `${SCORES[k].name} เลขน้อยดีกว่า` : `ดูคะแนนแบบ ${SCORES[k].name}`}
            onClick={() => setKind(k)}
            data-score-kind={k}
          >
            {kindMark(k, 13)}
            {SCORES[k].name}
          </button>
        ))}
      </div>
      {busy && (
        <button
          type="button"
          className="btn btn-sm btn-bad"
          aria-disabled={busy.stopping || undefined}
          onClick={stop}
          data-score-stop
        >
          <Keep all={GO} icon={<IbStop size={12} />}>
            {busy.stopping ? GO[3] : GO[2]}
          </Keep>
        </button>
      )}
      {!busy && (
        <button
          type="button"
          className={"btn btn-sm " + (off ? "btn-wait" : run ? "btn-ghost" : "btn-main")}
          aria-disabled={!!off || undefined}
          title={off ?? "วัดทั้งไฟล์ ไฟล์หนังไม่ถูกแตะ"}
          onClick={go}
          data-score-go
        >
          <Keep all={GO} icon={<IbPlay size={13} />}>
            {run ? GO[1] : GO[0]}
          </Keep>
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label="ซ่อนกราฟคะแนน"
        title="ซ่อนกราฟคะแนน"
        onClick={hide}
        data-score-close
      >
        <IbCross size={14} />
      </button>
    </header>
  );
}

function Working({ score: { busy, kind } }: { score: Scoring }) {
  const step = busy?.step,
    pct = step?.pct ?? 0;
  return (
    <div className="score-say" role="status" data-score-step>
      <span className="spinner" aria-hidden="true" />
      <progress className="score-bar" max={100} value={pct} aria-label="ความคืบหน้า" />
      <b>{Math.floor(pct)}%</b>
      {step?.phase ?? `กำลังเริ่มวัด ${SCORES[kind].name}`}
      {step?.eta != null && (
        <span className="score-eta">
          <IcClock size={13} />
          เหลือราว {longText(step.eta)}
        </span>
      )}
    </div>
  );
}

type ResultProps = { run: ScoreRun } & Pick<Props, "at" | "onGo">;
function Result({ run, at, onGo }: ResultProps) {
  const { kind, mean, low1, worst, frames, notes } = run,
    { name, lowerBetter } = SCORES[kind];
  return (
    <div className="score-result" data-score-graph={kind}>
      <div className="score-sum">
        <b>
          {kindMark(kind, 14)}
          {name}
        </b>
        <span>
          เฉลี่ย <strong>{scoreText(kind, mean ?? 0)}</strong> {scoreWord(kind, mean ?? 0)}
        </span>
        {low1 !== null && <span>แย่สุด 1% {scoreText(kind, low1)}</span>}
        <small>วัด {count(frames)} เฟรม</small>
        {lowerBetter && <small>เลขน้อยดีกว่า</small>}
        {notes.length > 0 && (
          <small className="score-notes" data-elip title={notes.join(" ")}>
            {notes.join(" ")}
          </small>
        )}
      </div>
      <ScoreGraph run={run} at={at} onGo={onGo} />
      <div className="score-worst">
        <b>
          <IcCap size={14} />
          เฟรมที่แย่สุด
        </b>
        {worst.map((w, i) => (
          <button
            key={w.at}
            type="button"
            title={`ไปเฟรมที่ ${clock(w.at * 1000)} ${name} ${scoreText(kind, w.value)}`}
            onClick={() => onGo(w.at)}
            data-score-worst={i}
          >
            <i>{i + 1}</i>
            <strong>{scoreText(kind, w.value)}</strong>
            <IcClock size={12} />
            {clock(w.at * 1000)}
          </button>
        ))}
      </div>
    </div>
  );
}
