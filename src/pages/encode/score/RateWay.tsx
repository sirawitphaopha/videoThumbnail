/* เลือกว่าจะตั้ง crf เอง หรือตั้งคะแนนแล้วให้โปรแกรมหา crf (แผน encode ชั้น 4.3)
   วิธีอื่นมากับชุดหรือหน้าตั้งค่าละเอียด ใช้อยู่จึงขึ้นเป็นปุ่มที่กดอยู่ ไม่งั้นดูเหมือนไม่ได้เลือกวิธีไหนเลย */
import { IbFilm, IbProps, IcBitrate } from "../../../components/icons";
import { IcDrive, IcGauge, IcSteady } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import type { EncodeCodec, EncodeRate } from "../../../lib/api";
import { MODE_NAME } from "../../../lib/encode/advBinds";
import { noCrfWhy } from "../../../lib/encode/aim";
import { tip } from "../../../lib/tips";
import Picks, { type PickOption } from "./Picks";

type Mode = EncodeRate["mode"];
export type SetRate = (patch: Partial<EncodeRate>) => void;

const MARK: Record<Mode, React.ReactNode> = {
  crf: <IbProps size={14} />,
  score: <IcGauge size={14} />,
  bitrate: <IcBitrate size={14} />,
  size: <IcDrive size={14} />,
  lossless: <IcSteady size={14} />,
  fixed: <IbFilm size={14} />,
};

type Props = { codec: EncodeCodec | undefined; rate: EncodeRate; set: SetRate };
export default function RateWay({ codec, rate, set }: Props) {
  const why = noCrfWhy(codec),
    { mode } = rate;
  const ways: PickOption<Mode>[] = [
    {
      value: "crf",
      icon: MARK.crf,
      text: codec?.hardware ? "ตั้งค่าคุณภาพ" : "ตั้ง crf",
      title: "เลือกเลขเอง ทุกเรื่องใช้เลขเดียวกัน",
      off: why,
    },
    {
      value: "score",
      icon: MARK.score,
      text: MODE_NAME.score,
      title: "บอกว่าภาพต้องเหมือนต้นฉบับแค่ไหน แล้วโปรแกรมหา crf ของแต่ละเรื่องให้",
      off: why && `${why} จึงตั้งคะแนนไม่ได้`,
    },
  ];
  if (mode !== "crf" && mode !== "score") ways.push({ value: mode, icon: MARK[mode], text: MODE_NAME[mode] });
  return (
    <div className="enc-ways">
      <Picks label="วิธีคุมคุณภาพ" mark="data-enc-by" options={ways} value={mode} onPick={(way) => set({ mode: way })} />
      <InfoTip title="ตั้งคะแนน" tip={tip("encode.score")} />
    </div>
  );
}
