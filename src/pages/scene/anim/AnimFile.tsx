/* คุณภาพกับขนาดไฟล์ และค่าของ GIF (BUGS ข้อ 1113) */
import { IbEraser, IcPalette } from "../../../components/icons";
import { IcCap, IcDisc, IcDrive, IcGauge, IcGrain, IcSmooth, IcSparkle } from "../../../components/icons/encode";
import LIMITS from "../../../lib/scene/animLimits.json";
import { EFFORT } from "../../../lib/scene/animSpec";
import { tip } from "../../../lib/tips";
import { AnFlag, AnNum, AnPick, AnSay } from "./AnFld";
import { BITS, DITHERS, effortText } from "./animMarks";
import type { AnimPg } from "./useAnim";

/** เปิดจำกัดขนาดครั้งแรกเริ่มที่เท่านี้ */
const FIRST_KB = 10 * 1024;

export function FileFields({ pg: { spec, off, change } }: { pg: AnimPg }) {
  return (
    <>
      <AnNum
        f="quality"
        icon={<IcSparkle size={14} />}
        label="คุณภาพ"
        tip={tip("scene.ANIM_QUALITY")}
        off={off.quality}
        slide
        value={spec.quality}
        min={1}
        max={100}
        onChange={(quality) => change({ quality })}
      />
      <AnFlag
        f="lossless"
        icon={<IcDisc size={14} />}
        label="ไม่เสียคุณภาพ"
        off={off.lossless}
        on={spec.lossless && !off.lossless}
        onChange={(lossless) => change({ lossless })}
      />
      <AnPick
        f="bits"
        icon={<IcGrain size={14} />}
        label="ความลึกสี"
        off={off.bits}
        value={off.bits ? "8" : String(spec.bits)}
        options={BITS}
        onChange={(v) => change({ bits: v === "10" ? 10 : 8 })}
      />
      <AnSay
        f="effort"
        icon={<IcGauge size={14} />}
        label="ใช้เวลาทำ"
        tip={tip("scene.ANIM_EFFORT")}
        off={off.effort}
        value={spec.effort}
        max={EFFORT[spec.kind].most}
        say={(v) => effortText(spec.kind, v)}
        onChange={(effort) => change({ effort })}
      />
      <div data-an-f="maxKb">
        <AnFlag
          icon={<IcCap size={14} />}
          label="จำกัดขนาด"
          tip={tip("scene.ANIM_MAX")}
          on={spec.maxKb > 0}
          onChange={(on) => change({ maxKb: on ? FIRST_KB : 0 })}
        />
        <AnNum
          part="maxKb"
          icon={<IcDrive size={14} />}
          label="ขนาดสูงสุด"
          note=""
          off={!spec.maxKb && "เปิดจำกัดขนาดก่อน"}
          value={+((spec.maxKb || FIRST_KB) / 1024).toFixed(2)}
          min={0.1}
          max={1024}
          digits={2}
          step={1}
          unit="MB"
          onChange={(mb) => change({ maxKb: Math.round(mb * 1024) })}
        />
      </div>
    </>
  );
}

export function GifFields({ pg: { spec, off, change } }: { pg: AnimPg }) {
  return (
    <>
      <AnNum
        f="colors"
        icon={<IcPalette size={14} />}
        label="จำนวนสี"
        off={off.colors}
        slide
        value={spec.colors}
        min={2}
        max={LIMITS.kinds.gif.colors}
        why={`GIF เก็บได้ไม่เกิน ${LIMITS.kinds.gif.colors} สีต่อเฟรม`}
        onChange={(colors) => change({ colors })}
      />
      <AnPick
        f="dither"
        icon={<IcGrain size={14} />}
        label="ไล่สี"
        off={off.dither}
        value={spec.dither}
        options={DITHERS}
        onChange={(dither) => change({ dither })}
      />
      <AnNum
        f="motion"
        icon={<IcSmooth size={14} />}
        label="ภาพที่ขยับ"
        off={off.motion}
        slide
        value={spec.motion}
        min={1}
        max={100}
        onChange={(motion) => change({ motion })}
      />
      <AnNum
        f="lossy"
        icon={<IbEraser size={14} />}
        label="ความสะอาด"
        off={off.lossy}
        slide
        value={spec.lossy}
        min={1}
        max={100}
        onChange={(lossy) => change({ lossy })}
      />
    </>
  );
}
