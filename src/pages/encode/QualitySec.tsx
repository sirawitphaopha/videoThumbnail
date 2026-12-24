/* คุณภาพ แถบ crf หรือช่องบิตเรตกับขนาดไฟล์ตามวิธีคุมของชุด และปุ่มลองคาดขนาด (BUGS ข้อ 1069 · รายงานข้อ 18.5.5)
   ไม่คาดเองทุกครั้งที่ปรับ เพราะต้องลองเข้ารหัสจริงหลายช่วง */
import InfoTip from "../../components/InfoTip";
import { IbProps, IbStop, IbTools, IcBitrate } from "../../components/icons";
import { Range } from "../../components/ui";
import type { EncodeCodec, EncodeRate } from "../../lib/api";
import { withRate } from "../../lib/encode/aim";
import { useFinding } from "../../lib/encode/aimFind";
import { codecIn, longText, qualityWord } from "../../lib/encode/describe";
import { estimateOf, stopEstimates, tryEstimates, useEstimates } from "../../lib/encode/estimates";
import { useEncodeStep } from "../../lib/encode/queue";
import { fmtSize } from "../../lib/format";
import { tip } from "../../lib/tips";
import { QualityLabLink } from "./lab/QualityLab";
import NumBox from "./NumBox";
import { problemOf } from "./problem";
import { savedText } from "./RowStatus";
import RateWay from "./score/RateWay";
import ScoreSec from "./score/ScoreSec";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";
import { IcDrive, IcGauge } from "../../components/icons/encode";

export default function QualitySec({ pg }: { pg: EncodePg }) {
  const { target, table, setSpec } = pg,
    { video } = target.chosen.spec,
    codec = codecIn(table, video.encoder),
    { rate } = video;
  const set = (patch: Partial<EncodeRate>) =>
    setSpec((s) => ({ ...s, video: { ...s.video, rate: withRate(s.video.rate, patch) } }));
  return (
    <Sec
      icon={<IcGauge size={15} />}
      title="คุณภาพ"
      tip={tip("encode.quality")}
      right={
        <button
          type="button"
          className="enc-link"
          title={table ? "ปรับทุกค่าของตัวเข้ารหัส เลือกตัวเข้ารหัส และดูคำสั่งจริง" : "กำลังโหลดรายการตัวเข้ารหัส"}
          aria-disabled={!table || undefined}
          onClick={() => table && pg.setDlg({ kind: "adv" })}
          data-enc-adv
        >
          <IbTools size={13} />
          ตั้งค่าละเอียด
        </button>
      }
      data-enc-quality=""
      data-mode={rate.mode}
    >
      <RateWay codec={codec} rate={rate} set={set} />
      {rate.mode === "score" && <ScoreSec pg={pg} codec={codec} set={set} />}
      {rate.mode === "crf" && <Crf codec={codec} value={rate.crf} onChange={(crf) => set({ crf })} />}
      {rate.mode === "bitrate" && (
        <div className="enc-qrow">
          <span className="enc-qlabel">
            <IcBitrate size={14} />
            บิตเรตเฉลี่ยของภาพ
            <InfoTip title="บิตเรตเฉลี่ย" tip={tip("encode.bitrate")} />
          </span>
          <NumBox
            value={rate.kbps}
            min={50}
            max={800000}
            unit="kbps"
            label="บิตเรตเฉลี่ยของภาพ"
            onCommit={(kbps) => set({ kbps })}
            mark="data-enc-kbps"
          />
        </div>
      )}
      {rate.mode === "size" && (
        <div className="enc-qrow">
          <span className="enc-qlabel">
            <IcDrive size={14} />
            ขนาดไฟล์ต้องไม่เกิน
            <InfoTip title="จำกัดขนาดไฟล์" tip={tip("encode.target")} />
          </span>
          <NumBox
            value={rate.sizeMb}
            min={1}
            max={500000}
            unit="MB"
            label="ขนาดไฟล์สูงสุด"
            onCommit={(sizeMb) => set({ sizeMb })}
            mark="data-enc-mb"
          />
        </div>
      )}
      {rate.mode === "lossless" && <p className="enc-note">ภาพตรงกับต้นฉบับทุกจุด จึงไม่มีค่าคุณภาพให้ปรับ</p>}
      {rate.mode === "fixed" && (
        <p className="enc-note">ขนาดไฟล์มากับชนิดของ {codec?.label ?? "ตัวเข้ารหัส"} จึงไม่มีค่าคุณภาพให้ปรับ</p>
      )}
      <QualityLabLink pg={pg} onOpen={(bind) => pg.setDlg({ kind: "lab", bind })} />
      {/* ตั้งคะแนนให้เรื่องเดียว ลองหา crf บอกขนาดให้แล้ว */}
      {(rate.mode !== "score" || target.items.length > 1) && <Estimate pg={pg} />}
    </Sec>
  );
}

/** แถบเรียงให้ซ้ายคือชัดกว่าเสมอ ตัวเข้ารหัสที่เลขมากคือชัดกว่าจึงกลับด้าน */
function Crf({
  codec,
  value,
  onChange,
}: {
  codec: EncodeCodec | undefined;
  value: number;
  onChange: (v: number) => void;
}) {
  const { min, max, step, higherIsBetter } = codec?.crf ?? { min: 0, max: 51, step: 1, higherIsBetter: false },
    name = qualityWord(codec),
    flip = (v: number) => (higherIsBetter ? max + min - v : v);
  return (
    <>
      <div className="enc-qrow">
        <span className="enc-qlabel">
          <IbProps size={14} />
          {name}
          <InfoTip title={name} tip={tip("encode.crf")} />
        </span>
        <NumBox
          value={value}
          min={min}
          max={max}
          snap={step}
          step={step}
          label={name}
          onCommit={onChange}
          mark="data-enc-crf-in"
        />
      </div>
      <div className="enc-crf" data-enc-crf>
        <Range
          value={flip(value)}
          min={min}
          max={max}
          label={name}
          format={(v) => `${name} ${flip(v)}`}
          onChange={(v) => onChange(flip(v))}
        />
      </div>
      <div className="enc-ends">
        <span data-enc-endl>ชัดขึ้น ไฟล์ใหญ่ขึ้น</span>
        <span data-enc-endr>ไฟล์เล็กลง ภาพหยาบขึ้น</span>
      </div>
    </>
  );
}

function Estimate({ pg }: { pg: EncodePg }) {
  const { target, acts, set } = pg,
    { trying, got } = useEstimates(),
    step = useEncodeStep(trying?.now ?? null),
    finding = useFinding(),
    aiming = target.chosen.spec.video.rate.mode === "score";
  const able = target.items.filter((x) => x.source && !x.bad && x.state !== "work" && x.state !== "done"),
    known = able.map((x) => ({ x, est: estimateOf(x, got) })).filter((k) => k.est),
    one = target.kind === "one" ? known[0] : undefined;
  const why = !able.length
    ? target.items.length
      ? "เรื่องที่เลือกยังลองไม่ได้ในตอนนี้"
      : "เพิ่มไฟล์เข้าคิวก่อน จึงลองคาดขนาดได้"
    : finding
      ? "กำลังลองหา crf อยู่ รอให้เสร็จหรือหยุดก่อน"
      : null;
  const go = async () => {
    if (why) return;
    const left = able.filter((x) => !estimateOf(x, got)),
      failed = await tryEstimates(left.length ? left : able);
    const first = failed[0];
    if (first)
      acts.toast({
        kind: "bad",
        title: failed.length > 1 ? `ลองคาดขนาดไม่ได้ ${failed.length} เรื่อง` : `ลองคาดขนาด ${first.item.title} ไม่ได้`,
        detail: problemOf(first.error, "").detail.join("  "),
      });
  };
  return (
    <div className="enc-est">
      {trying ? (
        <button
          type="button"
          className="btn btn-bad btn-sm"
          aria-disabled={trying.stopping || undefined}
          onClick={stopEstimates}
          data-enc-est-stop
        >
          <IbStop size={12} />
          {trying.stopping ? "กำลังหยุด…" : "หยุดลอง"}
        </button>
      ) : (
        <button
          type="button"
          className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!why || undefined}
          title={
            why ??
            (aiming
              ? "หา crf ของแต่ละเรื่องให้ถึงคะแนนที่ตั้งก่อน แล้วจึงบอกขนาด ใช้เวลานานกว่าแบบตั้ง crf"
              : "ลองเข้ารหัสจริงสี่ช่วงสั้น ๆ แล้วคูณขยาย ใช้เวลาไม่กี่วินาทีต่อเรื่อง")
          }
          onClick={() => void go()}
          data-enc-est
        >
          <IcBitrate size={14} />
          ลองคาดขนาด
        </button>
      )}
      <span
        className="enc-estout"
        data-grew={(!trying && one?.est && one.est.bytes > one.x.source!.size) || undefined}
        data-enc-est-out
        role="status"
      >
        {trying ? (
          <>
            กำลังลอง {trying.at} จาก {trying.all} เรื่อง
            {step ? ` ${Math.floor(step.pct)}%` : ""}
          </>
        ) : one?.est ? (
          <>
            <b>ราว {fmtSize(one.est.bytes)}</b> {savedText(one.x.source!.size, one.est.bytes)}
            <small>
              อยู่ระหว่าง {fmtSize(one.est.low)} ถึง {fmtSize(one.est.high)} ใช้เวลาราว {longText(one.est.seconds)}
            </small>
          </>
        ) : known.length ? (
          <>
            <b>รวมราว {fmtSize(known.reduce((n, k) => n + k.est!.bytes, 0))}</b>
            <small>
              คาดแล้ว {known.length} จาก {able.length} เรื่อง ใช้เวลาราว{" "}
              {longText(known.reduce((n, k) => n + k.est!.seconds, 0) / Math.max(1, set.jobs))}
            </small>
          </>
        ) : (
          <small>{why ?? "ยังไม่ได้ลอง ขนาดขึ้นกับเนื้อภาพของแต่ละเรื่อง"}</small>
        )}
      </span>
    </div>
  );
}
