/* ส่วนบนของหน้าต่างหาเรื่องที่คุ้ม เลือกคลัง ตัวเลขคิดจากอะไร จะใส่คิวด้วยชุดไหน และข้ามเรื่องไหนไปบ้าง (แผน encode ชั้น 4.3) */
import { IbToEnd, IcAdult, IcFile, IcLayers, IcShelf, IcUnknown } from "../../../components/icons";
import { IcOut, IcSteady, IcWarn } from "../../../components/icons/encode";
import { IcCodec } from "../../../components/icons/guide";
import type { Worth, WorthSkipWhy } from "../../../lib/api/aim";
import { codecIn } from "../../../lib/encode/describe";
import { SKIP_NAME } from "../../../lib/encode/worth";
import Picks from "../score/Picks";
import type { EncodePg } from "../useEncodePage";
import type { WorthPg } from "./useWorth";

const LIBS = [
  { value: "normal", icon: <IcShelf size={14} />, text: "คลังหนังทั่วไป" },
  { value: "adult", icon: <IcAdult size={14} />, text: "คลังหนังผู้ใหญ่" },
] as const;

export default function WorthHead({ pg, w }: { pg: EncodePg; w: WorthPg }) {
  const { view } = w;
  return (
    <>
      <div className="worth-top">
        <Picks
          label="คลังที่จะไล่ดู"
          mark="data-worth-lib"
          options={[...LIBS]}
          value={w.adult ? "adult" : "normal"}
          onPick={(lib) => w.choose(lib === "adult")}
        />
        {view.state === "done" && <Basis pg={pg} worth={view.worth} />}
      </div>
      {view.state === "done" && <Skipped skipped={view.worth.skipped} />}
    </>
  );
}

/** ชุดที่จะใช้ตอนใส่คิวคือชุดที่ตั้งอยู่ในหน้า คนละชนิดกับที่ใช้คิดแล้วตัวเลขจะไม่ตรง ต้องบอก */
function Basis({ pg, worth: { to, real } }: { pg: EncodePg; worth: Worth }) {
  const { spec, presetName } = pg.forNew(),
    format = codecIn(pg.table, spec.video.encoder)?.format,
    other = !!format && format !== to;
  return (
    <div className="worth-basis">
      <span className="enc-iconed">
        <IcLayers size={14} />
        {presetName ? `ใส่คิวด้วยชุด ${presetName}` : "ใส่คิวด้วยค่าที่ตั้งไว้"}
      </span>
      <span className="enc-iconed">
        {other ? <IcWarn size={14} /> : <IcCodec size={14} />}
        {other
          ? `ตัวเลขคิดจาก ${to} แต่ค่าที่ตั้งไว้ได้ ${format} ที่ได้คืนจึงไม่เท่านี้`
          : `คิดจากการแปลงเป็น ${to} ${real ? `ด้วยผลจริงของ ${real} ไฟล์ที่เคยแปลง` : "ด้วยค่ากลางที่มากับโปรแกรม"}`}
      </span>
    </div>
  );
}

const SKIP_MARK: Record<WorthSkipWhy, React.ReactNode> = {
  modern: <IcCodec size={13} />,
  small: <IcSteady size={13} />,
  bad: <IcWarn size={13} />,
  made: <IcOut size={13} />,
  gone: <IcFile size={13} />,
  unknown: <IcUnknown size={13} />,
};
function Skipped({ skipped }: Pick<Worth, "skipped">) {
  if (!skipped.length) return null;
  return (
    <div className="worth-skipped" data-worth-skipped>
      <b className="enc-iconed">
        <IbToEnd size={14} />
        ข้าม {skipped.reduce((n, s) => n + s.count, 0)} เรื่อง
      </b>
      {skipped.map(({ why, count }) => (
        <span key={why} className="enc-iconed" data-worth-skip={why}>
          {SKIP_MARK[why]}
          <b>{count}</b>
          {SKIP_NAME[why]}
        </span>
      ))}
    </div>
  );
}
