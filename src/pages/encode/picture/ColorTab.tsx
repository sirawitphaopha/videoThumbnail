/* หมวดสี แสง คอนทราสต์ ความสด แยกเงา กลาง สว่าง LUT และขาวดำ (BUGS ข้อ 1074 · รายงานข้อ 7.4.12 8.2.5) */
import { IcPalette } from "../../../components/icons";
import {
  IcBright,
  IcChannel,
  IcContrast,
  IcDark,
  IcGamma,
  IcGray,
  IcLight,
  IcLut,
  IcMid,
  IcVivid,
  IcWarmth,
} from "../../../components/icons/encode";
import type { PictureFilters, Rgb } from "../../../lib/api";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import FileFld from "./FileFld";
import { FlagFld, SlideFld } from "./Fld";
import type { Pic } from "./usePicture";

type Color = PictureFilters["color"];
const TONES = [
  { key: "brightness", label: "ความสว่าง", Mark: IcBright, tip: undefined },
  { key: "contrast", label: "คอนทราสต์", Mark: IcContrast, tip: undefined },
  { key: "saturation", label: "ความสด", Mark: IcVivid, tip: undefined },
  { key: "gamma", label: "แกมมา", Mark: IcGamma, tip: tip("encode.pic.gamma") },
  { key: "temperature", label: "อุณหภูมิสี", Mark: IcWarmth, tip: tip("encode.pic.temperature") },
] as const;
const PARTS = [
  { key: "shadows", label: "เงา", Mark: IcDark },
  { key: "mids", label: "กลาง", Mark: IcMid },
  { key: "highs", label: "สว่าง", Mark: IcLight },
] as const;
const CHANNELS = [
  { label: "แดง", tone: "red" },
  { label: "เขียว", tone: "green" },
  { label: "น้ำเงิน", tone: "blue" },
];

export default function ColorTab({ pic }: { pic: Pic }) {
  const { draft, setFilter } = pic,
    { color, lut } = draft.filters,
    set = (patch: Partial<Color>) => setFilter({ color: { ...color, ...patch } });
  return (
    <>
      <Sec icon={<IcPalette size={15} />} title="แสงและสี">
        {TONES.map(({ key, label, Mark, tip: about }) => (
          <SlideFld
            key={key}
            f={`color.${key}`}
            icon={<Mark size={14} />}
            label={label}
            tip={about}
            value={color[key]}
            min={-100}
            max={100}
            onChange={(v) => set({ [key]: v })}
          />
        ))}
        <FlagFld
          f="color.gray"
          icon={<IcGray size={14} />}
          label="ขาวดำ"
          on={color.gray}
          onChange={(gray) => set({ gray })}
        />
      </Sec>
      <Sec icon={<IcLut size={15} />} title="LUT" tip={tip("encode.pic.lut")}>
        <FileFld
          f="lut"
          kind="lut"
          icon={<IcLut size={14} />}
          label="ไฟล์"
          what="LUT"
          path={lut}
          onChange={(path) => setFilter({ lut: path })}
        />
      </Sec>
      {PARTS.map(({ key, label, Mark }, n) => (
        <Sec
          key={key}
          icon={<Mark size={15} />}
          title={`เกรดสีส่วน${label}`}
          tip={n === 0 ? tip("encode.pic.grade") : undefined}
        >
          {CHANNELS.map((c, i) => (
            <SlideFld
              key={c.tone}
              f={`color.${key}.${i}`}
              icon={
                <span className={"pic-dot " + c.tone}>
                  <IcChannel size={14} />
                </span>
              }
              label={c.label}
              value={color[key][i] ?? 0}
              min={-100}
              max={100}
              onChange={(v) => set({ [key]: color[key].map((old, at) => (at === i ? v : old)) as Rgb })}
            />
          ))}
        </Sec>
      ))}
    </>
  );
}
