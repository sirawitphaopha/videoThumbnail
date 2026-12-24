/* crf ที่โปรแกรมหาให้กับคะแนนของมัน ในแถวคิวและในรายละเอียดไฟล์ที่แปลง (แผน encode ชั้น 4.3)
   คะแนนนี้วัดจากฉากที่ลอง คนละเลขกับแถวคะแนนที่วัดทั้งไฟล์ (lab/MadeScore.tsx) */
import { IcGauge } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import type { EncodeItem } from "../../../lib/api";
import type { AimedCrf } from "../../../lib/api/aim";
import { MODE_NAME } from "../../../lib/encode/advBinds";
import { firstAim, gotText, lowText } from "../../../lib/encode/aim";
import { codecIn, qualityWord } from "../../../lib/encode/describe";
import { useCrfRounds } from "../../../lib/encode/queue";
import { encodeTable } from "../../../lib/encode/shared";
import { tip } from "../../../lib/tips";

/** คำเรียกเลขคุณภาพของตัวเข้ารหัสนี้ */
const useWord = (encoder: string) => qualityWord(codecIn(encodeTable.use().data, encoder));
type Props = { found: AimedCrf; encoder: string };
const text = (word: string, { crf, kind, got }: AimedCrf) => `${word} ${crf} ได้ ${gotText(kind, got)}`;
const from = (word: string, { target }: AimedCrf) =>
  `ตั้งไว้ ${target} โปรแกรมหา${word === "crf" ? " crf " : word}ให้ คะแนนวัดจากฉากที่ลอง ไม่ใช่ทั้งไฟล์`;

/** ในแถวของเรื่องที่เสร็จแล้ว */
export default function Aimed({ found, encoder }: Props) {
  const word = useWord(encoder);
  return (
    <span className="aim-made" title={from(word, found)} data-enc-aimed>
      <IcGauge size={12} />
      {text(word, found)} <small>{lowText(found.kind, found.low1)}</small>
    </span>
  );
}

/** ในแถวของเรื่องที่คิวกำลังหา crf ให้ รอบล่าสุดได้เท่าไหร่ */
export function LastRound({ it }: { it: EncodeItem }) {
  const last = useCrfRounds(it.id).at(-1),
    word = useWord(it.job.spec.video.encoder),
    { kind, value } = it.job.spec.video.rate.score ?? firstAim();
  if (!last) return null;
  return (
    <span
      className="enc-iconed"
      title={`รอบที่ ${last.round} ลอง ${word} ${last.crf} ${lowText(kind, last.low1)} คะแนนที่ต้องได้คือ ${value}`}
    >
      <IcGauge size={12} />
      รอบก่อนได้ {gotText(kind, last.got)}
    </span>
  );
}

/** แถวในรายละเอียดของไฟล์ที่แปลง */
export function MadeAimed({ found, encoder }: Props) {
  const word = useWord(encoder);
  return (
    <div className="enc-outrow" data-es-aimed>
      <dt>
        <IcGauge size={14} />
        {MODE_NAME.score}
        <InfoTip title={MODE_NAME.score} tip={tip("encode.score")} />
      </dt>
      <dd>
        <b title={from(word, found)}>{text(word, found)}</b> <small>{lowText(found.kind, found.low1)}</small>
      </dd>
    </div>
  );
}
