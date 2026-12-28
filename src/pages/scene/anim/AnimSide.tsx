/* ค่าทั้งหมดของภาพเคลื่อนไหว (BUGS ข้อ 1113) · ทุกชนิดเห็นทุกช่อง ช่องที่ชนิดนั้นไม่ใช้จางพร้อมเหตุผล
   ระหว่างทำไฟล์แก้ค่าไม่ได้ ไม่งั้นไฟล์ที่ได้ไม่ตรงกับที่เห็น */
import { IbProps, IbShiftTime, IbUndo } from "../../../components/icons";
import { IcAdjust, IcGrain, IcRatio } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import LIMITS from "../../../lib/scene/animLimits.json";
import { KIND_NAME, KINDS } from "../../../lib/scene/animSpec";
import { fillTip, tip } from "../../../lib/tips";
import Sec from "../../encode/Sec";
import { FileFields, GifFields } from "./AnimFile";
import { ShapeFields } from "./AnimShape";
import { KIND_MARK, KIND_SAY } from "./animMarks";
import AnimPicture from "./AnimPicture";
import { RangeFields } from "./AnimRange";
import type { AnimPg } from "./useAnim";

const { gif, webp } = LIMITS.kinds,
  CAPS = { colors: gif.colors, fps: gif.fps, side: webp.side.toLocaleString("en-US"), seconds: LIMITS.seconds.most };

export default function AnimSide({ pg }: { pg: AnimPg }) {
  const { kind, making } = pg;
  return (
    <aside className="pic-side an-side" inert={making.making} data-busy={making.making ? "" : undefined}>
      <header className="an-head">
        <div className="seg" role="group" aria-label="ชนิดไฟล์">
          {KINDS.map((k) => {
            const M = KIND_MARK[k];
            return (
              <button
                key={k}
                type="button"
                className={k === kind ? "on" : ""}
                aria-pressed={k === kind}
                title={KIND_SAY[k]}
                onClick={() => pg.choose(k)}
                data-an-kind={k}
              >
                {k === kind && pg.trial.busy ? <span className="spinner" aria-hidden="true" /> : <M size={15} />}
                {KIND_NAME[k]}
              </button>
            );
          })}
        </div>
        <InfoTip title="ชนิดไฟล์" tip={fillTip(tip("scene.ANIM_KIND"), CAPS)} />
        <button
          type="button"
          className="enc-link"
          title={`ขนาดกับคุณภาพของ ${KIND_NAME[kind]} กลับเป็นค่าตั้งต้น ช่วงกับการปรับภาพคงเดิม`}
          onClick={pg.resetFile}
          data-an-reset
        >
          <IbUndo size={13} />
          ค่าตั้งต้น
        </button>
      </header>
      <div className="pic-scroll">
        <div className="enc-secs">
          <Sec icon={<IbShiftTime size={15} />} title="ช่วงของหนัง" tip={fillTip(tip("scene.ANIM_RANGE"), CAPS)}>
            <RangeFields pg={pg} />
          </Sec>
          <Sec icon={<IcRatio size={15} />} title="ขนาดและจังหวะ">
            <ShapeFields pg={pg} />
          </Sec>
          <Sec icon={<IcAdjust size={15} />} title="ภาพ" tip={tip("scene.ANIM_PICTURE")}>
            <AnimPicture pg={pg} />
          </Sec>
          <Sec icon={<IbProps size={15} />} title="คุณภาพและขนาดไฟล์">
            <FileFields pg={pg} />
          </Sec>
          <Sec icon={<IcGrain size={15} />} title="สีและการบีบของ GIF" tip={tip("scene.ANIM_GIF")}>
            <GifFields pg={pg} />
          </Sec>
        </div>
      </div>
    </aside>
  );
}
