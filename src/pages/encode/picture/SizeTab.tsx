/* หมวดขนาดและสัดส่วน ย่อ ทำเป็นแนวตั้งสามวิธี หมุน และเติมขอบ (BUGS ข้อ 1074 · รายงานข้อ 12.11 18.6.5)
   เลขที่ย่อคือด้านสั้น วิดีโอแนวตั้งจึงใช้เลขเดียวกับแนวนอน */
import { IbFlip, IbResample, IbRotR, IbTools } from "../../../components/icons";
import { IcFit, IcPadTop, IcRatio, IcUpscale } from "../../../components/icons/encode";
import { IbTextAcross } from "../../../components/icons/text";
import type { PictureFilters } from "../../../lib/api";
import { SIDE_NAME, SIDES } from "../../../lib/encode/filters";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import { FlagFld, NumFld, PartFld, PickFld } from "./Fld";
import { ASPECTS, FITS, FLIPS, PAD_MARK, SCALERS, SHORTS, TURNS } from "./picMarks";
import type { Pic } from "./usePicture";

const partText = (v: number, along: "x" | "y") => {
  const [first, last] = along === "y" ? ["บนสุด", "ล่างสุด"] : ["ซ้ายสุด", "ขวาสุด"];
  return v === 0 ? first : v === 0.5 ? "กลางภาพ" : v === 1 ? last : `${Math.round(v * 100)}%`;
};
/** เลขหรือสัดส่วนที่ไม่อยู่ในรายการ เช่นมาจากชุดของฉัน ต้องเห็นว่าตั้งอะไรอยู่ */
const withOwn = (list: typeof SHORTS, value: string) =>
  list.some((o) => o.value === value) ? list : [...list, { value, label: value, icon: list[1]?.icon }];

export default function SizeTab({ pic }: { pic: Pic }) {
  const { draft, edit, setFilter, layout } = pic,
    { short, aspect, aspectFit, filters: f } = draft,
    fit = aspectFit || "crop",
    noShape = !short && !aspect && "เลือกด้านสั้นหรือสัดส่วนก่อน";
  return (
    <>
      <Sec icon={<IbResample size={15} />} title="ย่อขนาด">
        <PickFld
          f="short"
          icon={<IbResample size={14} />}
          label="ด้านสั้น"
          tip={tip("encode.pic.short")}
          value={String(short)}
          options={withOwn(SHORTS, String(short))}
          onChange={(v) => edit((d) => ({ ...d, short: Number(v) }))}
        />
        <NumFld
          f="short.own"
          icon={<IbTools size={14} />}
          label="กำหนดเอง"
          off={!short && "เลือกด้านสั้นก่อน แล้วพิมพ์เลขอื่นได้"}
          value={short}
          min={16}
          max={4320}
          unit="px"
          onChange={(v) => edit((d) => ({ ...d, short: v }))}
        />
        <FlagFld
          f="enlarge"
          icon={<IcUpscale size={14} />}
          label="ขยายภาพที่เล็กกว่า"
          tip={tip("encode.pic.enlarge")}
          on={f.enlarge}
          onChange={(enlarge) => setFilter({ enlarge })}
        />
        <PickFld
          f="scaler"
          icon={<IbTools size={14} />}
          label="วิธีย่อ"
          tip={tip("encode.pic.scaler")}
          off={noShape}
          value={f.scaler}
          options={SCALERS}
          onChange={(scaler) => setFilter({ scaler })}
        />
      </Sec>
      <Sec icon={<IcRatio size={15} />} title="สัดส่วน" tip={tip("encode.pic.aspect")}>
        <PickFld
          f="aspect"
          icon={<IcRatio size={14} />}
          label="กว้างต่อสูง"
          value={aspect}
          options={withOwn(ASPECTS, aspect)}
          onChange={(v) => edit((d) => ({ ...d, aspect: v, aspectFit: v ? d.aspectFit || "crop" : "" }))}
        />
        <PickFld
          f="aspectFit"
          icon={<IcFit size={14} />}
          label="วิธีจัดภาพ"
          off={!aspect && "เลือกสัดส่วนก่อน"}
          value={fit}
          options={FITS}
          onChange={(v) => edit((d) => ({ ...d, aspectFit: v }))}
        />
        <PartFld
          f="aspectX"
          icon={<IbTextAcross size={14} />}
          label="ส่วนที่เก็บ"
          off={!aspect ? "เลือกสัดส่วนก่อน" : fit !== "crop" && "ใช้กับวิธีตัดส่วนเกินเท่านั้น วิธีอื่นเห็นภาพครบอยู่แล้ว"}
          value={f.aspectX}
          say={(v) => partText(v, layout?.along ?? "x")}
          onChange={(aspectX) => setFilter({ aspectX })}
        />
      </Sec>
      <Sec icon={<IbRotR size={15} />} title="หมุนและกลับด้าน">
        <PickFld
          f="rotate"
          icon={<IbRotR size={14} />}
          label="หมุน"
          value={String(f.rotate)}
          options={TURNS}
          onChange={(v) => setFilter({ rotate: Number(v) as PictureFilters["rotate"] })}
        />
        <PickFld
          f="flip"
          icon={<IbFlip size={14} />}
          label="กลับด้าน"
          value={f.flip}
          options={FLIPS}
          onChange={(flip) => setFilter({ flip })}
        />
      </Sec>
      <Sec icon={<IcPadTop size={15} />} title="เติมขอบดำ" tip={tip("encode.pic.pad")}>
        <div className="pic-pair">
          {SIDES.map((s) => {
            const M = PAD_MARK[s];
            return (
              <NumFld
                key={s}
                f={`pad.${s}`}
                icon={<M size={14} />}
                label={SIDE_NAME[s]}
                value={f.pad[s]}
                min={0}
                max={4320}
                unit="px"
                onChange={(v) => setFilter({ pad: { ...f.pad, [s]: v } })}
              />
            );
          })}
        </div>
      </Sec>
    </>
  );
}
