/* ฝั่งขวาของหน้า encode ตั้งค่าให้ทั้งคิวหรือเรื่องที่เลือก (BUGS ข้อ 1069)
   เรียงตามที่คนตัดสินใจ ชุด ไฟล์จะออกมาเป็นอะไร คุณภาพ แทร็ก แล้วเรื่องที่ควรรู้ก่อนเริ่ม */
import { useRef } from "react";
import { CardIcon, Phr } from "../../components/ui";
import OutSec from "./OutSec";
import PictureSec from "./PictureSec";
import PresetSec from "./PresetSec";
import ProblemSec, { problemsOf } from "./ProblemSec";
import QualitySec from "./QualitySec";
import RuleSec from "./RuleSec";
import SpeedSec from "./segment/SpeedSec";
import TrackSec from "./TrackSec";
import type { EncodePg } from "./useEncodePage";
import { IbBack, IbProps } from "../../components/icons";
import { IcCodec } from "../../components/icons/guide";

export default function SetPane({ pg }: { pg: EncodePg }) {
  const { target } = pg,
    one = target.kind === "one" ? target.items[0] : undefined,
    // ทั้งคิวมีเรื่องเดียว เทียบกับของเดิมให้เห็นได้เลยโดยไม่ต้องเลือกแถว
    alone = target.items.length === 1 ? target.items[0]! : null,
    found = problemsOf(pg),
    know = useRef<HTMLDivElement>(null);
  return (
    <aside className="enc-set" aria-label="ตั้งค่าการแปลง">
      <TargetHead pg={pg} />
      <div className="enc-setbody">
        {target.locked && (
          <div className="stat info">
            <CardIcon kind="info" />
            <div>{target.locked}</div>
          </div>
        )}
        {one?.state === "done" && !target.locked && (
          <div className="stat info">
            <CardIcon kind="info" />
            <div>
              <Phr>เรื่องนี้แปลงเสร็จแล้ว แก้ค่าแล้วจะกลับไปรอแปลงอีกรอบ ไฟล์ที่ได้ไปแล้วยังอยู่</Phr>
              {one.result?.encoder && (
                <span className="enc-made" data-enc-encoder>
                  <IcCodec size={14} />
                  <span>เข้ารหัสด้วย {one.result.encoder}</span>
                </span>
              )}
            </div>
          </div>
        )}
        {found.blocks > 0 && (
          <button
            type="button"
            className="stat bad stat-button"
            onClick={() => know.current?.scrollIntoView({ block: "nearest" })}
            data-enc-tostop
          >
            <CardIcon kind="bad" />
            <span>ค่าที่ตั้งไว้ใช้ด้วยกันไม่ได้ {found.blocks} ข้อ ต้องแก้ก่อนเริ่ม</span>
          </button>
        )}
        <div className="enc-secs" inert={!!target.locked}>
          <PresetSec pg={pg} />
          {!target.mixed && <PictureSec pg={pg} />}
          {!target.mixed && <OutSec pg={pg} it={one ?? alone} />}
          {!target.mixed && <QualitySec pg={pg} />}
          <SpeedSec pg={pg} />
          {one ? <TrackSec pg={pg} it={one} /> : <RuleSec pg={pg} />}
        </div>
        <div ref={know}>
          <ProblemSec found={found} />
        </div>
      </div>
    </aside>
  );
}

/** หัวบอกว่ากำลังตั้งให้ใคร */
function TargetHead({ pg }: { pg: EncodePg }) {
  const { target, select } = pg,
    n = target.items.length,
    { kind } = target;
  const text = {
    new: ["กำลังตั้งให้", "ไฟล์ที่จะเพิ่ม"],
    all: ["กำลังตั้งให้ทั้งคิว", `${n} เรื่องที่ยังไม่เสร็จ`],
    many: ["กำลังตั้งให้เรื่องที่เลือก", `${n} เรื่อง`],
    one: ["กำลังตั้งให้", target.items[0]?.title ?? ""],
  }[kind];
  return (
    <header className="enc-target" data-enc-target data-kind={kind} data-n={n}>
      <IbProps size={15} />
      <span className="enc-target-k">{text[0]}</span>
      <b data-elip title={kind === "one" ? text[1] : undefined}>
        {text[1]}
      </b>
      {(kind === "one" || kind === "many") && (
        <button type="button" className="enc-link" onClick={select.clear} data-enc-target-all>
          <IbBack size={13} />
          กลับไปตั้งทั้งคิว
        </button>
      )}
    </header>
  );
}
