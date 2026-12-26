/* บรรทัดสภาพของเรื่องในคิว (BUGS ข้อ 1069) · ความคืบหน้ามาถี่ อ่านเองเฉพาะแถวที่กำลังทำ แถวอื่นไม่วาดใหม่ */
import type { EncodeItem } from "../../lib/api";
import { longText, savedPercent } from "../../lib/encode/describe";
import { estimateOf, useEstimates } from "../../lib/encode/estimates";
import { useEncodeStep } from "../../lib/encode/queue";
import { adjustedOf } from "../../lib/encode/filters";
import Aimed, { LastRound } from "./score/Aimed";
import SegmentBar, { SegmentCount } from "./segment/SegmentBar";
import { countOf, keptOf } from "../../lib/encode/segments";
import { fmtSize } from "../../lib/format";
import { IbTrash, IcClock } from "../../components/icons";
import { IcAdjust } from "../../components/icons/encode";
import { phaseMark, stateMark } from "./marks";

type PillProps = { kind: "wait" | "ok" | "bad" | "warn"; icon: React.ReactNode; children: string };
const Pill = ({ kind, icon, children }: PillProps) => (
  <span className={"encpill " + kind}>
    {icon}
    {children}
  </span>
);

/** เล็กลงหรือใหญ่ขึ้นกี่เปอร์เซ็นต์ */
export function savedText(from: number, to: number): string {
  const p = savedPercent(from, to);
  return p > 0 ? `เล็กลง ${p}%` : p < 0 ? `ใหญ่ขึ้น ${-p}%` : "ขนาดเท่าเดิม";
}

function Working({ it }: { it: EncodeItem }) {
  const step = useEncodeStep(it.id),
    pct = step?.pct ?? 0,
    aiming = it.job.spec.video.rate.mode === "score" && !it.found,
    split = step?.segments,
    // จำนวนท่อนบอกขั้นอยู่ในตัว ขึ้นคู่กับชื่อขั้นแล้วจอ 1280 ตัดชื่อขั้น
    inParts = !!split && countOf(split.rows, "run") > 0;
  return (
    <div className="encrow-s work" data-enc-status>
      {split ? (
        <SegmentBar run={split} pct={pct} />
      ) : (
        <progress className="encbar" max={100} value={pct} aria-label="ความคืบหน้า" data-enc-bar />
      )}
      <span className="encrow-nums">
        <b data-enc-pct>{Math.floor(pct)}%</b>
        {inParts ? (
          <SegmentCount run={split} phase={step!.phase} />
        ) : (
          <>
            {phaseMark(step?.phase)}
            <span data-elip data-enc-phase>
              {step?.phase ?? "กำลังเริ่ม"}
            </span>
          </>
        )}
        {aiming && <LastRound it={it} />}
        {!aiming && step?.fps != null && (
          <span data-enc-fps>{step.fps < 10 ? step.fps.toFixed(1) : Math.round(step.fps)} fps</span>
        )}
        {/* ระหว่างหา crf เวลาที่เหลือเป็นของขั้นนี้ ขึ้นคู่กับร้อยละของทั้งเรื่องแล้วเข้าใจผิดว่าใกล้เสร็จ */}
        {!aiming && step?.eta != null && (
          <span className="enc-iconed" data-enc-eta>
            <IcClock size={12} />
            เหลือราว {longText(step.eta)}
          </span>
        )}
      </span>
    </div>
  );
}

export default function RowStatus({ it }: { it: EncodeItem }) {
  const { got } = useEstimates(),
    // เรื่องที่รออยู่มีความคืบหน้าได้ ตอนกดลองคาดขนาด หรือตอน Rust คาดเองก่อนเริ่มเมื่อที่ว่างตึง
    step = useEncodeStep(it.id);
  if (it.state === "work") return <Working it={it} />;
  const est = it.source && estimateOf(it, got),
    size = it.source?.size ?? 0;
  return (
    <div className="encrow-s" data-enc-status>
      {it.bad ? (
        <Pill kind="bad" icon={stateMark("fail")}>
          อ่านไฟล์ไม่ได้
        </Pill>
      ) : it.state === "done" ? (
        <Done it={it} />
      ) : it.state === "fail" ? (
        <Pill kind="bad" icon={stateMark("fail")}>
          {it.problem?.kind === "missing" ? "หาไฟล์ไม่เจอ" : "ไม่สำเร็จ"}
        </Pill>
      ) : it.state === "stop" ? (
        <>
          <Pill kind="warn" icon={stateMark("stop")}>
            หยุดแล้ว
          </Pill>
          {!keptOf(it) && <span>ไฟล์ที่ทำค้างถูกลบ</span>}
        </>
      ) : (
        <Pill kind="wait" icon={!it.source ? stateMark("read") : step ? phaseMark(step.phase, 12) : stateMark("wait")}>
          {!it.source ? "กำลังอ่านไฟล์" : step ? `${step.phase} ${Math.floor(step.pct)}%` : "รอ"}
        </Pill>
      )}
      {it.state !== "done" && it.source && (
        <span>
          {est ? `${fmtSize(size)} → ราว ${fmtSize(est.bytes)} ${savedText(size, est.bytes)}` : fmtSize(size)}
        </span>
      )}
      <Adjusted it={it} />
      {it.state !== "done" && (
        <span className="encrow-p" data-elip>
          {it.presetName}
        </span>
      )}
    </div>
  );
}

/** เรื่องนี้ปรับภาพอะไรไว้บ้าง ไม่ได้ปรับไม่ขึ้น */
function Adjusted({ it }: { it: EncodeItem }) {
  const list = adjustedOf(it);
  if (!list.length) return null;
  const text = list.join(", ");
  return (
    <span className="encrow-pics" title={`ปรับภาพ ${text}`} data-enc-pics>
      <IcAdjust size={12} />
      <span data-elip>{text}</span>
    </span>
  );
}

function Done({ it }: { it: EncodeItem }) {
  const r = it.result;
  if (!r)
    return (
      <Pill kind="ok" icon={stateMark("done")}>
        เสร็จ
      </Pill>
    );
  const more = r.rest?.length ?? 0,
    size = (r.rest ?? []).reduce((sum, f) => sum + f.size, r.size),
    grew = size > r.srcSize;
  return (
    <>
      {r.damaged ? (
        <Pill kind="warn" icon={stateMark("fail")}>
          เสร็จ ต้นฉบับมีจุดเสีย
        </Pill>
      ) : (
        <Pill kind="ok" icon={stateMark("done")}>
          เสร็จ
        </Pill>
      )}
      <span>
        {/* ต้นฉบับที่เป็นสคริปต์ไม่มีขนาดของหนังให้เทียบ */}
        {r.srcSize > 0 && `${fmtSize(r.srcSize)} → `}
        {fmtSize(size)}
        {more > 0 && <span data-enc-pieces> แบ่งเป็น {more + 1} ไฟล์</span>}
      </span>
      {r.srcSize > 0 && (
        <b className={grew ? "grew" : "saved"} data-enc-saved>
          {savedText(r.srcSize, size)}
        </b>
      )}
      {r.found && <Aimed found={r.found} encoder={it.job.spec.video.encoder} />}
      {it.trashed && (
        <span className="enc-iconed" data-enc-trashed>
          <IbTrash size={12} />
          ต้นฉบับอยู่ในถังขยะ
        </span>
      )}
    </>
  );
}
