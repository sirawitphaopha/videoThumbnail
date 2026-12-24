/* ตารางผลของห้องลองค่า แถวละระดับ ภาพ ขนาด เวลา คะแนน และปุ่มใช้ค่านี้ (แผน encode ชั้น 4.2)
   ทุกแถวขึ้นตั้งแต่กดเริ่ม ช่องที่ยังไม่เสร็จเป็นโครงจาง ระดับที่ล้มบอกเหตุผลในแถวของมันแล้วระดับอื่นทำต่อ */
import { memo } from "react";
import { IbTick, IcClock, IcCompare, IcInfo } from "../../../components/icons";
import { IcDrive, IcGauge, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Phr, Skel } from "../../../components/ui";
import { thumbUrl } from "../../../lib/api";
import type { LabCell, Score, ScoreKind } from "../../../lib/api/lab";
import { longText } from "../../../lib/encode/describe";
import { filesToCompare, sceneFrames } from "../../../lib/encode/labScenes";
import { scoreRemarks, SCORES, scoreText, scoreWord } from "../../../lib/encode/labScore";
import { labName, valueName } from "../../../lib/encode/labValues";
import { sendCompare } from "../../../lib/encodeBus";
import { fmtSize } from "../../../lib/format";
import { tip } from "../../../lib/tips";
import { useSame } from "../../scene/useSame";
import { stateMark } from "../marks";
import { savedText } from "../RowStatus";
import { IcLab, kindMark, SCENES } from "./labMarks";
import type { Lab, LabRun } from "./useLab";

/** ยาวกว่านี้เป็นชื่อตัวเข้ารหัสหรือคำอธิบายตัวเลือก ช่องค่าต้องกว้างขึ้น */
const LONG_NAME = 12;

type Props = { lab: Lab; onUse: (value: string) => void };
export default function LabTable({ lab, onUse }: Props) {
  const { run, what, now, item, job, fps, failed } = lab;
  const use = useSame(onUse);
  const compare = useSame((value: string, at: number) => {
    const scene = run?.scenes[at],
      shot = run?.cells.find((c) => c.value === value)?.shots[at];
    if (!run || !scene || !shot) return;
    const time = scene.from + shot.pts,
      // ไฟล์ลองมีแค่ช่วงของฉากนี้ หน้าเทียบจึงได้รายการเฟรมไปด้วย ไม่ต้องหาเฟรมทั้งเรื่อง
      ask = {
        files: filesToCompare(job.src, run.cells, value, at).map((path) => ({ path })),
        at: time,
        on: shot.path,
        frames: sceneFrames(scene, time, fps),
      };
    sendCompare(ask);
  });
  if (!run) return failed ? <Refused title={failed.title} detail={failed.detail} /> : <Idle lab={lab} />;
  // ตัดมาช่วงเดียว เทียบขนาดกับต้นฉบับทั้งเรื่องไม่ได้
  const was = job.cut ? 0 : (item.source?.size ?? 0),
    wide = run.cells.some((c) => valueName(what, c.value).length > LONG_NAME);
  return (
    <div className="lab-results">
      <table className={"lab-table" + (wide ? " wide" : "")}>
        <Heads run={run} name={labName(what)} />
        <tbody>
          {run.cells.map((c) => (
            <Row
              key={c.value}
              c={c}
              name={valueName(what, c.value)}
              mine={c.value === now}
              scenes={run.scenes}
              kinds={run.scores}
              was={was}
              onUse={use}
              onCompare={compare}
            />
          ))}
        </tbody>
      </table>
      <Remarks cells={run.cells} />
    </div>
  );
}

function Heads({ run, name }: { run: LabRun; name: string }) {
  return (
    <>
      <colgroup>
        <col className="lab-c-value" />
        {run.scenes.map((_, i) => (
          <col key={i} />
        ))}
        <col className="lab-c-size" />
        <col className="lab-c-time" />
        <col className="lab-c-score" />
        <col className="lab-c-use" />
      </colgroup>
      <thead>
        <tr>
          <th>
            <span className="lab-th">
              <IcLab size={14} />
              <span data-elip title={name}>
                {name}
              </span>
            </span>
          </th>
          {run.scenes.map((s, i) => {
            const { name, Mark } = SCENES[s.why];
            return (
              <th key={i}>
                <span className="lab-th">
                  <Mark size={14} />
                  <span data-elip title={s.name || name}>
                    {s.name || name}
                  </span>
                </span>
              </th>
            );
          })}
          <th>
            <span className="lab-th">
              <IcDrive size={14} />
              ขนาดทั้งเรื่อง
            </span>
          </th>
          <th>
            <span className="lab-th">
              <IcClock size={14} />
              เวลาทั้งเรื่อง
            </span>
          </th>
          <th>
            <span className="lab-th">
              <IcGauge size={14} />
              ความเหมือนต้นฉบับ
              <InfoTip title="คะแนนภาพ" tip={tip("encode.lab.kinds")} />
            </span>
          </th>
          <th aria-label="ใช้ค่านี้" />
        </tr>
      </thead>
    </>
  );
}

type RowProps = {
  c: LabCell;
  name: string;
  /** ค่าที่ใช้อยู่ตอนเปิดห้อง */
  mine: boolean;
  scenes: LabRun["scenes"];
  kinds: ScoreKind[];
  /** ขนาดต้นฉบับ ไม่รู้หรือเทียบไม่ได้คือ 0 */
  was: number;
  onUse: (value: string) => void;
  onCompare: (value: string, scene: number) => void;
};
const Row = memo(function Row(p: RowProps) {
  const { c, name, mine, scenes, was, onUse, onCompare } = p,
    { whole } = c,
    said = c.state === "fail" || (c.state === "stop" && !whole);
  return (
    <tr className={c.state} data-lab-row={c.value} data-state={c.state}>
      <td>
        <span className="lab-value">
          <b>
            {name}
            {c.state === "work" && <span className="spinner" aria-hidden="true" />}
          </b>
          {mine && (
            <span className="lab-mine">
              <IbTick size={11} />
              ใช้อยู่
            </span>
          )}
        </span>
      </td>
      {said ? (
        <td colSpan={scenes.length + 4}>
          <span className={"lab-why " + c.state} role={c.state === "fail" ? "alert" : undefined} data-lab-why>
            {c.state === "fail" ? <IcWarn size={16} /> : stateMark("stop", 14)}
            <span>
              <Phr>{c.state === "fail" ? c.why : "หยุดก่อนลองค่านี้"}</Phr>
            </span>
          </span>
        </td>
      ) : (
        <>
          {scenes.map((s, i) => {
            const url = thumbUrl(c.shots[i]?.file ?? null);
            return (
              <td key={i}>
                {url ? (
                  <button
                    type="button"
                    className="lab-shot"
                    aria-label={`เทียบ ${name} กับต้นฉบับ ${s.name || SCENES[s.why].name}`}
                    title="กดเพื่อเทียบเต็มจอกับต้นฉบับและระดับใกล้เคียง"
                    onClick={() => onCompare(c.value, i)}
                    data-lab-shot={i}
                  >
                    <img src={url} alt="" draggable={false} />
                    <i>
                      <IcCompare size={13} />
                    </i>
                  </button>
                ) : (
                  <span className="lab-shot skel" aria-hidden="true" />
                )}
              </td>
            );
          })}
          <td>
            {whole ? (
              <span className="lab-facts" data-lab-size>
                <b>ราว {fmtSize(whole.bytes)}</b>
                {was > 0 && <span className={whole.bytes > was ? "grew" : "saved"}>{savedText(was, whole.bytes)}</span>}
                <small>
                  {fmtSize(whole.low)} ถึง {fmtSize(whole.high)}
                </small>
              </span>
            ) : (
              <Ghost widths={[78, 58, 104]} />
            )}
          </td>
          <td>
            {whole ? (
              <span className="lab-facts" data-lab-time>
                <b>ราว {longText(c.seconds)}</b>
                <small>{c.fps < 10 ? c.fps.toFixed(1) : Math.round(c.fps)} fps</small>
              </span>
            ) : (
              <Ghost widths={[92, 44]} />
            )}
          </td>
          <td>
            <Scores c={c} kinds={p.kinds} />
          </td>
          <td>
            {c.state === "done" && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onUse(c.value)} data-lab-use>
                <IbTick size={14} />
                ใช้ค่านี้
              </button>
            )}
          </td>
        </>
      )}
    </tr>
  );
});

const Ghost = ({ widths }: { widths: number[] }) => (
  <span className="lab-facts" aria-hidden="true">
    {widths.map((w) => (
      <Skel key={w} w={w} h={11} />
    ))}
  </span>
);

/** แบบวัดละบรรทัด ชื่อแบบอยู่หน้าเลขเสมอ */
function Scores({ c, kinds }: { c: LabCell; kinds: ScoreKind[] }) {
  if (!kinds.length) return <span className="lab-none">—</span>;
  return (
    <span className="lab-scores">
      {kinds.map((kind) => {
        const s = c.scores.find((x) => x.kind === kind);
        return s ? (
          <OneScore key={kind} s={s} />
        ) : (
          <span key={kind} className="lab-score" aria-hidden="true">
            <Skel w={82} h={11} />
            <Skel w={34} h={11} />
          </span>
        );
      })}
    </span>
  );
}
function OneScore({ s: { kind, mean, low1, why } }: { s: Score }) {
  const { name, lowerBetter } = SCORES[kind];
  return (
    <span className="lab-score" title={mean === null ? why : undefined} data-lab-score={kind}>
      <span className="lab-kind">
        {kindMark(kind, 13)}
        {name}
      </span>
      {mean === null ? (
        <span className="lab-nomeasure">วัดไม่ได้</span>
      ) : (
        <>
          <b title={`${name} เฉลี่ยทุกเฟรมที่ลอง${lowerBetter ? " เลขน้อยดีกว่า" : ""}`}>{scoreText(kind, mean)}</b>
          <span className="lab-low" title={`${name} เฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง`}>
            {low1 !== null && `แย่สุด 1% ${scoreText(kind, low1)}`}
          </span>
          <span className="lab-word">{scoreWord(kind, mean)}</span>
        </>
      )}
    </span>
  );
}

/** ปรับอะไรก่อนวัด หรือวัดไม่ได้เพราะอะไร */
function Remarks({ cells }: { cells: LabCell[] }) {
  const list = scoreRemarks(cells);
  if (!list.length) return null;
  return (
    <ul className="lab-remarks">
      {list.map(({ bad, text }) => (
        <li key={text} className={bad ? "bad" : ""}>
          {bad ? <IcWarn size={14} /> : <IcInfo size={14} />}
          <span>
            <Phr>{text}</Phr>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** เริ่มไม่ได้ทั้งงาน ต่างจากระดับเดียวที่ล้ม */
const Refused = ({ title, detail }: { title: string; detail: string[] }) => (
  <div className="lab-results">
    <div className="stat bad" role="alert" data-lab-why>
      <CardIcon kind="bad" />
      <div>
        <b>{title}</b>
        <Phr>{detail.join(" ")}</Phr>
      </div>
    </div>
  </div>
);

function Idle({ lab: { what } }: { lab: Lab }) {
  return (
    <div className="lab-results lab-idle">
      <span className="lab-badge">
        <IcLab size={30} />
      </span>
      <b>เห็นภาพกับขนาดจริงของแต่ละค่าก่อนเลือก</b>
      <p>
        <Phr>{`โปรแกรมเข้ารหัสฉากทางขวาบนด้วย ${labName(what)} ทุกค่าที่ใส่ไว้ แล้วขึ้นผลให้ทีละแถว`}</Phr>
      </p>
    </div>
  );
}
