/* แถวคะแนนภาพในรายละเอียดของไฟล์ที่แปลง วัดเมื่อกดเท่านั้น (แผน encode ชั้น 4.2)
   Rust จดผลลงรายการเอง เปิดโปรแกรมใหม่แล้วเลขยังอยู่ · เพิ่งวัดในรอบนี้ใช้ผลที่เพิ่งได้ รายละเอียดที่อ่านไว้ก่อนหน้ายังเป็นเลขเก่า */
import "../../../styles/encode/lab.css";
import { IbPlay, IbStop } from "../../../components/icons";
import { IcGauge, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Phr, Skel } from "../../../components/ui";
import type { EncodedItem, EncodedMore } from "../../../lib/api";
import { measure, stopMeasure, useMeasure, type Pair } from "../../../lib/encode/labMeasure";
import { scoreName, scoreText } from "../../../lib/encode/labScore";
import { awayWhy, fileAway, sourceAway } from "../../../lib/encode/shelf";
import { tip } from "../../../lib/tips";

/** ช่องคะแนนที่จดไว้ รายการเก่าไม่มี low1 */
type Kept = { kind: string; value: number; low1?: number | null };

export default function MadeScore({ it, more }: { it: EncodedItem; more: EncodedMore | null }) {
  // ระยะที่ตัดหัวเรื่องออก Rust รู้จากรายการนี้อยู่แล้ว
  const pair: Pair = { a: it.src, b: it.path, kind: "ssimulacra2" },
    { busy, other, run, why } = useMeasure(pair),
    kept: Kept | null = run?.mean != null ? { kind: run.kind, value: run.mean, low1: run.low1 } : (more?.score ?? null);
  const off = fileAway(it)
    ? `${awayWhy(fileAway(it), it.path)} จึงวัดคะแนนไม่ได้`
    : sourceAway(it)
      ? `${awayWhy(sourceAway(it), it.src, "ต้นฉบับ")} จึงไม่มีอะไรให้เทียบ`
      : other
        ? "กำลังวัดไฟล์อื่นอยู่ รอให้เสร็จหรือหยุดก่อน"
        : null;
  return (
    <div className="enc-outrow" data-es-out="score">
      <dt>
        <IcGauge size={14} />
        คะแนน
        <InfoTip title="คะแนนภาพ" tip={tip("encode.lab.kinds")} />
      </dt>
      <dd className="score-made">
        {busy ? (
          <span role="status">กำลังวัด {Math.floor(busy.step?.pct ?? 0)}%</span>
        ) : !more ? (
          <Skel w={110} h={11} />
        ) : (
          kept && (
            <b title={kept.low1 != null ? `เฟรมที่แย่สุดร้อยละหนึ่งได้ ${scoreText(kept.kind, kept.low1)}` : undefined}>
              {scoreName(kept.kind)} {scoreText(kept.kind, kept.value)}
            </b>
          )
        )}
        {busy ? (
          <button
            type="button"
            className="enc-link bad"
            aria-disabled={busy.stopping || undefined}
            onClick={stopMeasure}
            data-score-stop
          >
            <IbStop size={12} />
            {busy.stopping ? "กำลังหยุด…" : "หยุดวัด"}
          </button>
        ) : (
          <button
            type="button"
            className={"enc-link" + (off ? " off" : "")}
            aria-disabled={!!off || undefined}
            title={off ?? "วัด SSIMULACRA2 ทั้งไฟล์เทียบกับต้นฉบับ ใช้เวลาหลายนาที"}
            onClick={() => !off && void measure(pair)}
            data-score-go
          >
            <IbPlay size={12} />
            {kept ? "วัดใหม่" : "วัดคะแนน"}
          </button>
        )}
      </dd>
      {why && !busy && (
        <dd className="score-why" role="alert">
          <IcWarn size={13} />
          <span>
            <Phr>{why}</Phr>
          </span>
        </dd>
      )}
    </div>
  );
}
