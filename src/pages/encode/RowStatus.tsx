/* บรรทัดสภาพของเรื่องในคิว (BUGS ข้อ 1069) · ความคืบหน้ามาถี่ อ่านเองเฉพาะแถวที่กำลังทำ แถวอื่นไม่วาดใหม่ */
import type { EncodeItem } from "../../lib/api";
import { longText, savedPercent } from "../../lib/encode/describe";
import { estimateOf, useEstimates } from "../../lib/encode/estimates";
import { useEncodeStep } from "../../lib/encode/queue";
import { fmtSize } from "../../lib/format";

const Pill = ({ kind, children }: { kind: "wait" | "ok" | "bad" | "warn"; children: string }) => (
  <span className={"encpill " + kind}>{children}</span>
);

/** เล็กลงหรือใหญ่ขึ้นกี่เปอร์เซ็นต์ */
export function savedText(from: number, to: number): string {
  const p = savedPercent(from, to);
  return p > 0 ? `เล็กลง ${p}%` : p < 0 ? `ใหญ่ขึ้น ${-p}%` : "ขนาดเท่าเดิม";
}

function Working({ id }: { id: string }) {
  const step = useEncodeStep(id),
    pct = step?.pct ?? 0;
  return (
    <div className="encrow-s work" data-enc-status>
      <progress className="encbar" max={100} value={pct} aria-label="ความคืบหน้า" data-enc-bar />
      <span className="encrow-nums">
        <b data-enc-pct>{Math.floor(pct)}%</b>
        <span data-elip data-enc-phase>
          {step?.phase ?? "กำลังเริ่ม"}
        </span>
        {step?.fps != null && (
          <span data-enc-fps>{step.fps < 10 ? step.fps.toFixed(1) : Math.round(step.fps)} fps</span>
        )}
        {step?.eta != null && <span data-enc-eta>เหลือราว {longText(step.eta)}</span>}
      </span>
    </div>
  );
}

export default function RowStatus({ it }: { it: EncodeItem }) {
  const { got } = useEstimates(),
    // เรื่องที่รออยู่มีความคืบหน้าได้ ตอนกดลองคาดขนาด หรือตอน Rust คาดเองก่อนเริ่มเมื่อที่ว่างตึง
    step = useEncodeStep(it.id);
  if (it.state === "work") return <Working id={it.id} />;
  const est = it.source && estimateOf(it, got),
    size = it.source?.size ?? 0;
  return (
    <div className="encrow-s" data-enc-status>
      {it.bad ? (
        <Pill kind="bad">อ่านไฟล์ไม่ได้</Pill>
      ) : it.state === "done" ? (
        <Done it={it} />
      ) : it.state === "fail" ? (
        <Pill kind="bad">{it.problem?.kind === "missing" ? "หาไฟล์ไม่เจอ" : "ไม่สำเร็จ"}</Pill>
      ) : it.state === "stop" ? (
        <>
          <Pill kind="warn">หยุดแล้ว</Pill>
          <span>ไฟล์ที่ทำค้างถูกลบ</span>
        </>
      ) : (
        <Pill kind="wait">{!it.source ? "กำลังอ่านไฟล์" : step ? `${step.phase} ${Math.floor(step.pct)}%` : "รอ"}</Pill>
      )}
      {it.state !== "done" && it.source && (
        <span>
          {est ? `${fmtSize(size)} → ราว ${fmtSize(est.bytes)} ${savedText(size, est.bytes)}` : fmtSize(size)}
        </span>
      )}
      {it.state !== "done" && (
        <span className="encrow-p" data-elip>
          {it.presetName}
        </span>
      )}
    </div>
  );
}

function Done({ it }: { it: EncodeItem }) {
  const r = it.result;
  if (!r) return <Pill kind="ok">เสร็จ</Pill>;
  const grew = r.size > r.srcSize;
  return (
    <>
      {r.damaged ? <Pill kind="warn">เสร็จ ภาพมีจุดเสีย</Pill> : <Pill kind="ok">เสร็จ</Pill>}
      <span>
        {fmtSize(r.srcSize)} → {fmtSize(r.size)}
      </span>
      <b className={grew ? "grew" : "saved"} data-enc-saved>
        {savedText(r.srcSize, r.size)}
      </b>
      {it.trashed && <span data-enc-trashed>ต้นฉบับอยู่ในถังขยะ</span>}
    </>
  );
}
