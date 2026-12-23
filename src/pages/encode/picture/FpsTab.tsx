/* หมวดเฟรมเรต เฟรมเรตของไฟล์ใหม่ เฟรมซ้ำ และการเข้าออกจอดำ (BUGS ข้อ 1074 · รายงานข้อ 7.4.7 7.4.8 8.2.4 8.2.6) */
import { IbShiftTime } from "../../../components/icons";
import { IcDedup, IcFadeIn, IcFadeOut } from "../../../components/icons/encode";
import type { PictureFilters } from "../../../lib/api";
import { fpsText, nearestRate, outFps } from "../../../lib/encode/fps";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import { Said } from "./CropTab";
import { FlagFld, NumFld, PickFld } from "./Fld";
import { FPS_MODES, RATE_LIST } from "./picMarks";
import type { Pic } from "./usePicture";

/** ค่าแรกตอนเปิดแต่ละแบบ แทรกเฟรมเริ่มที่สองเท่าขึ้นไป */
const FIRST = { cfr: 1, cap: 1, smooth: 2.5 };

export default function FpsTab({ pic }: { pic: Pic }) {
  const { draft, setFilter, src, fps, look } = pic,
    f = draft.filters,
    { mode, value } = f.fps;
  const setMode = (m: PictureFilters["fps"]["mode"]) =>
    setFilter({ fps: { mode: m, value: m ? value || nearestRate(fps * FIRST[m]) : "" } });
  return (
    <>
      <Sec icon={<IbShiftTime size={15} />} title="เฟรมเรต" tip={tip("encode.pic.fps")}>
        <PickFld
          f="fps.mode"
          icon={<IbShiftTime size={14} />}
          label="แบบ"
          value={mode}
          options={FPS_MODES}
          onChange={setMode}
        />
        <PickFld
          f="fps.value"
          icon={<IbShiftTime size={14} />}
          label="เฟรมต่อวินาที"
          off={!mode && "เลือกแบบก่อน"}
          value={value}
          options={RATE_LIST}
          display={(o) => o?.label ?? (src ? fpsText(src.video.fps) : "ตามต้นฉบับ")}
          onChange={(v) => setFilter({ fps: { mode, value: v } })}
        />
        {src && (
          <p className="enc-note">
            ต้นฉบับ {fpsText(src.video.fps)}
            {src.video.vfr ? " แบบไม่คงที่" : ""} ไฟล์ใหม่ {fpsText(outFps(f, src.video))}
          </p>
        )}
        <FlagFld
          f="dedup"
          icon={<IcDedup size={14} />}
          label="ลบเฟรมซ้ำ"
          tip={tip("encode.pic.dedup")}
          on={f.dedup}
          onChange={(dedup) => setFilter({ dedup })}
        />
      </Sec>
      <Sec icon={<IcFadeIn size={15} />} title="เข้าและออกจากจอดำ" tip={tip("encode.pic.fade")}>
        <NumFld
          f="fadeIn"
          icon={<IcFadeIn size={14} />}
          label="ต้นเรื่อง"
          value={f.fadeIn}
          min={0}
          max={60}
          digits={1}
          unit="วินาที"
          onChange={(fadeIn) => setFilter({ fadeIn })}
        />
        <NumFld
          f="fadeOut"
          icon={<IcFadeOut size={14} />}
          label="ท้ายเรื่อง"
          value={f.fadeOut}
          min={0}
          max={60}
          digits={1}
          unit="วินาที"
          onChange={(fadeOut) => setFilter({ fadeOut })}
        />
        {(look.black.start > 0 || look.black.end > 0) && (
          <Said kind="info" text={`ต้นฉบับมีจอดำอยู่แล้ว\nต้นเรื่อง ${look.black.start} วินาที ท้ายเรื่อง ${look.black.end} วินาที`} />
        )}
      </Sec>
    </>
  );
}
