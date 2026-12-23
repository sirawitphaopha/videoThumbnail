/* ความกว้าง เฟรมเรต ความเร็ว ทิศที่เล่น และจำนวนรอบ (BUGS ข้อ 1113) */
import { IbLoop, IbPlay, IbResample, IbShiftTime, IbTools } from "../../../components/icons";
import { IcDouble, IcUpscale } from "../../../components/icons/encode";
import { Phr } from "../../../components/ui";
import { filtersOf } from "../../../lib/encode/filtersOff";
import LIMITS from "../../../lib/scene/animLimits.json";
import { fpsCap, rhythmOf, KIND_NAME, rateOf, widthCap } from "../../../lib/scene/animSpec";
import { tip } from "../../../lib/tips";
import { AnFlag, AnNum, AnPick } from "./AnFld";
import { firstOwn, LOOPS, num, PLAYS, rateOptions } from "./animMarks";
import type { AnimPg } from "./useAnim";

export function ShapeFields({ pg }: { pg: AnimPg }) {
  const { spec, movie, change } = pg,
    { film } = movie,
    name = KIND_NAME[spec.kind],
    filters = filtersOf(spec.picture),
    cap = film ? widthCap(spec, film) : { most: LIMITS.kinds[spec.kind].side, by: "side" as const };
  return (
    <>
      <AnNum
        f="width"
        icon={<IbResample size={14} />}
        label="ความกว้าง"
        value={spec.width}
        min={Math.min(LIMITS.width.least, cap.most)}
        max={cap.most}
        step={2}
        unit="px"
        why={
          cap.by === "film"
            ? `ภาพที่ตัดแล้วกว้าง ${num(cap.most)} จุด เปิดขยายเกินต้นฉบับถ้าต้องการใหญ่กว่านี้`
            : `${name} ด้านยาวได้ไม่เกิน ${num(LIMITS.kinds[spec.kind].side)} จุด`
        }
        onChange={(width) => change({ width })}
      />
      <AnFlag
        f="enlarge"
        icon={<IcUpscale size={14} />}
        label="ขยายเกินต้นฉบับ"
        on={filters.enlarge}
        onChange={(enlarge) => change({ picture: { ...spec.picture, filters: { ...filters, enlarge } } })}
      />
      <Rate pg={pg} />
      <AnNum
        f="speed"
        icon={<IcDouble size={14} />}
        label="ความเร็ว"
        value={spec.speed}
        min={LIMITS.speed.least}
        max={LIMITS.speed.most}
        digits={2}
        step={0.25}
        unit="เท่า"
        why={`ช้าสุด ${LIMITS.speed.least} เท่า เร็วสุด ${LIMITS.speed.most} เท่า`}
        onChange={(speed) => change({ speed })}
      />
      <AnPick
        f="play"
        icon={<IbPlay size={14} />}
        label="ทิศที่เล่น"
        value={spec.play}
        options={PLAYS}
        onChange={(play) => change({ play })}
      />
      <AnPick
        f="loop"
        icon={<IbLoop size={14} />}
        label="เล่นซ้ำ"
        value={String(spec.loop)}
        options={LOOPS}
        onChange={(v) => change({ loop: Number(v) })}
      />
    </>
  );
}

const RHYTHM = {
  even: "เว้นเฟรมเท่ากันทุกครั้ง",
  uneven: "หารไม่ลงตัว ภาพจะกระตุกเป็นช่วง",
  repeat: "ส่วนที่เกินเป็นเฟรมซ้ำ",
};
/** เลือกแบบ หรือพิมพ์เลขเอง สองแถวเป็นช่องเดียวกัน พิมพ์เลขแล้วเป็นกำหนดเองทันที */
function Rate({ pg: { spec, movie, change } }: { pg: AnimPg }) {
  const film = movie.film?.fps ?? null,
    cap = fpsCap(spec.kind),
    rate = film ? rateOf(spec, film) : spec.fps.value || cap,
    rhythm = film ? rhythmOf(rate, film) : null;
  return (
    <div data-an-f="fps">
      <AnPick
        icon={<IbShiftTime size={14} />}
        label="เฟรมเรต"
        tip={tip("scene.ANIM_FPS")}
        value={spec.fps.mode}
        options={rateOptions(spec.kind, film)}
        onChange={(mode) => change({ fps: { mode, value: mode === "own" ? firstOwn(spec.kind, film) : 0 } })}
      />
      <AnNum
        part="fps"
        icon={<IbTools size={14} />}
        label="เฟรมต่อวินาที"
        value={+rate.toFixed(3)}
        min={1}
        max={cap}
        digits={3}
        unit="fps"
        why={`${KIND_NAME[spec.kind]} เล่นได้ไม่เกิน ${cap} เฟรมต่อวินาที`}
        onChange={(value) => change({ fps: { mode: "own", value } })}
      />
      <p className="an-note" data-an-rhythm={rhythm ?? undefined}>
        <Phr>{film && rhythm ? `หนัง ${num(film)} เฟรมต่อวินาที ${RHYTHM[rhythm]}` : ""}</Phr>
      </p>
    </div>
  );
}
