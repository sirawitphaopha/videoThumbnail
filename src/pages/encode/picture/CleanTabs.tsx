/* หมวดทำความสะอาดกับหมวดคม (BUGS ข้อ 1074 · รายงานข้อ 7.4.9 ถึง 7.4.11 8.2.4) */
import { IbEraser, IbProps, IcCoverM } from "../../../components/icons";
import { IcBands, IcChroma, IcFlicker, IcGrain, IcShake, IcSharp } from "../../../components/icons/encode";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import { FlagFld, PickFld, SlideFld } from "./Fld";
import { NOISES, SHARPENS } from "./picMarks";
import type { Pic } from "./usePicture";

export function CleanTab({ pic }: { pic: Pic }) {
  const { draft, setFilter } = pic,
    f = draft.filters;
  return (
    <>
      <Sec icon={<IcGrain size={15} />} title="ลดนอยส์" tip={tip("encode.pic.noise")}>
        <PickFld
          f="noise.kind"
          icon={<IcGrain size={14} />}
          label="วิธี"
          value={f.noise.kind}
          options={NOISES}
          onChange={(kind) => setFilter({ noise: { ...f.noise, kind } })}
        />
        <SlideFld
          f="noise.level"
          icon={<IbProps size={14} />}
          label="ระดับ"
          off={!f.noise.kind && "เลือกวิธีลดนอยส์ก่อน"}
          value={f.noise.level}
          min={1}
          max={5}
          onChange={(level) => setFilter({ noise: { ...f.noise, level } })}
        />
      </Sec>
      <Sec icon={<IbEraser size={15} />} title="รอยจากการบีบไฟล์">
        <SlideFld
          f="deblock"
          icon={<IcCoverM size={14} />}
          label="ภาพเป็นบล็อก"
          tip={tip("encode.pic.deblock")}
          value={f.deblock}
          min={0}
          max={5}
          onChange={(deblock) => setFilter({ deblock })}
        />
        <SlideFld
          f="deband"
          icon={<IcBands size={14} />}
          label="สีเป็นขั้น"
          tip={tip("encode.pic.deband")}
          value={f.deband}
          min={0}
          max={5}
          onChange={(deband) => setFilter({ deband })}
        />
      </Sec>
      <Sec icon={<IcShake size={15} />} title="ภาพไม่นิ่ง">
        <FlagFld
          f="deflicker"
          icon={<IcFlicker size={14} />}
          label="แก้ภาพวูบวาบ"
          tip={tip("encode.pic.deflicker")}
          on={f.deflicker}
          onChange={(deflicker) => setFilter({ deflicker })}
        />
        <FlagFld
          f="deshake"
          icon={<IcShake size={14} />}
          label="กันภาพสั่น"
          tip={tip("encode.pic.deshake")}
          on={f.deshake}
          onChange={(deshake) => setFilter({ deshake })}
        />
      </Sec>
    </>
  );
}

export function SharpTab({ pic }: { pic: Pic }) {
  const { draft, setFilter } = pic,
    f = draft.filters;
  return (
    <>
      <Sec icon={<IcSharp size={15} />} title="เพิ่มความคม" tip={tip("encode.pic.sharpen")}>
        <PickFld
          f="sharpen.kind"
          icon={<IcSharp size={14} />}
          label="วิธี"
          value={f.sharpen.kind}
          options={SHARPENS}
          onChange={(kind) => setFilter({ sharpen: { ...f.sharpen, kind } })}
        />
        <SlideFld
          f="sharpen.level"
          icon={<IbProps size={14} />}
          label="ระดับ"
          off={!f.sharpen.kind && "เลือกวิธีเพิ่มความคมก่อน"}
          value={f.sharpen.level}
          min={1}
          max={5}
          onChange={(level) => setFilter({ sharpen: { ...f.sharpen, level } })}
        />
      </Sec>
      <Sec icon={<IcChroma size={15} />} title="เกลี่ยเฉพาะสี" tip={tip("encode.pic.chroma")}>
        <SlideFld
          f="chroma"
          icon={<IcChroma size={14} />}
          label="ระดับ"
          value={f.chroma}
          min={0}
          max={5}
          onChange={(chroma) => setFilter({ chroma })}
        />
      </Sec>
    </>
  );
}
